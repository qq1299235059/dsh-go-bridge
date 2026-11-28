import { EventEmitter } from "node:events";
import { createReadStream, existsSync } from "node:fs";
import type { Adb } from "@yume-chan/adb";
import { AdbScrcpyClient, AdbScrcpyOptions3_2 } from "@yume-chan/adb-scrcpy";
import {
  AndroidKeyCode,
  AndroidKeyEventAction,
  AndroidKeyEventMeta,
  AndroidMotionEventAction,
  AndroidMotionEventButton,
  AndroidScreenPowerMode,
  ScrcpyPointerId,
} from "@yume-chan/scrcpy";
import { ReadableStream } from "@yume-chan/stream-extra";
import type { AdbManager } from "../adb/adb-manager.js";
import type {
  PhoneBridgeClient,
  PhoneScreenStreamHandle,
  PhoneScreenStreamStatus,
} from "../bridge/phone-bridge-client.js";
import type {
  AdaptiveStreamState,
  ControlMode,
  QualityMode,
  ScreenControlCommand,
  ScreenTransportKind,
  VideoFramePacket,
} from "../types.js";
import { AdaptiveStreamController, QUALITY_PROFILES } from "./adaptive-stream.js";
import { InputGate } from "./input-gate.js";

const REMOTE_SERVER_PATH = "/data/local/tmp/dsh-bridge-scrcpy-server.jar";

export interface ScreenSessionOptions {
  adbManager?: AdbManager;
  serial?: string;
  phoneClient?: PhoneBridgeClient;
  preferShizuku?: boolean;
  shizukuStreamReady?: boolean;
  scrcpyServerPath?: string;
  displayId?: number;
  initialControlMode?: ControlMode;
  initialQualityMode?: QualityMode;
}

/**
 * Manages live Android screen streaming across 4 adaptive transports:
 *   1. `adb-scrcpy` (USB 60fps L1)
 *   2. `shizuku-h264` (zero-PC-ADB phone-side H.264 stream over PhoneBridgeClient WS)
 *   3. `shizuku-snapshot` (phone-side Shizuku screencap/tool snapshot fallback)
 *   4. `adb-snapshot` (ADB screencap fallback)
 * paired with a zero-flicker `InputGate` (`view-only` <-> `takeover`).
 */
export class ScreenStreamSession extends EventEmitter {
  readonly serial?: string;
  readonly inputGate: InputGate;
  readonly adaptive: AdaptiveStreamController;

  private readonly adbManager?: AdbManager;
  private readonly phoneClient?: PhoneBridgeClient;
  private readonly preferShizuku: boolean;
  private readonly shizukuStreamReady?: boolean;
  private readonly scrcpyServerPath?: string;
  private displayId: number;
  private adbClient: Adb | null = null;
  private scrcpyClient: AdbScrcpyClient<AdbScrcpyOptions3_2<true>> | null = null;
  private phoneScreenStream: PhoneScreenStreamHandle | null = null;
  private snapshotTimer: NodeJS.Timeout | null = null;
  private running = false;
  private restarting = false;
  private suppressAdaptiveRestart = false;
  private _activeTransport: ScreenTransportKind | null = null;
  private videoWidth = 1080;
  private videoHeight = 2400;
  private firstFrameTimer: NodeJS.Timeout | null = null;
  private gotVideoFrame = false;

  constructor(options: ScreenSessionOptions) {
    super();
    this.adbManager = options.adbManager;
    this.serial = options.serial;
    this.phoneClient = options.phoneClient;
    this.preferShizuku = Boolean(options.preferShizuku);
    this.shizukuStreamReady = options.shizukuStreamReady;
    this.scrcpyServerPath = options.scrcpyServerPath;
    this.displayId = options.displayId ?? 0;
    this.inputGate = new InputGate(options.initialControlMode ?? "view-only");
    this.adaptive = new AdaptiveStreamController(options.initialQualityMode ?? "auto", "balanced");

    this.adaptive.on("change", (state: AdaptiveStreamState) => {
      this.emit("quality-change", state);
      if (!this.running || this.suppressAdaptiveRestart) return;
      if (this.phoneScreenStream && !this.shouldPreferAdbScrcpy(state)) {
        this.phoneScreenStream.setQuality(state.activePreset);
        return;
      }
      void this.restartTransport();
    });
    this.inputGate.on("mode-changed", (mode: ControlMode) => {
      this.emit("control-mode-change", mode);
    });
  }

  get currentDisplayId(): number {
    return this.displayId;
  }

  get activeTransport(): ScreenTransportKind | null {
    return this._activeTransport;
  }

  get dimensions(): { width: number; height: number } {
    return { width: this.videoWidth, height: this.videoHeight };
  }

  private setActiveTransport(next: ScreenTransportKind | null): void {
    if (this._activeTransport === next) return;
    this._activeTransport = next;
    this.emit("transport-change", next);
  }

  private shouldPreferAdbScrcpy(state: AdaptiveStreamState): boolean {
    if (!this.adbManager || !this.serial) return false;
    if (this.serial.startsWith("direct:")) return false;
    const hasServer = Boolean(this.scrcpyServerPath && existsSync(this.scrcpyServerPath));
    if (!hasServer || state.profile.transport !== "scrcpy") return false;
    // 若手机端 rish 不可用，强制优先走 ADB scrcpy（含无线 ADB）
    if (this.shizukuStreamReady === false) return true;
    return !this.preferShizuku;
  }

  /**
   * Silky 0ms mode toggle (`view-only` <-> `takeover`): never restarts underlying transport;
   * automatically flushes `touch-up` for any active pointers when leaving `takeover`.
   */
  setControlMode(mode: ControlMode): ControlMode {
    this.inputGate.setMode(mode, (upCmd) => {
      void this.dispatchControlToTransport(upCmd);
    });
    return this.inputGate.mode;
  }

  setQualityMode(mode: QualityMode): AdaptiveStreamState {
    this.adaptive.setMode(mode);
    return this.adaptive.getState();
  }

  async setDisplayId(displayId: number): Promise<void> {
    if (displayId === this.displayId && this.running) return;
    this.displayId = displayId;
    this.emit("display-change", displayId);
    if (this.running) {
      if (this.phoneScreenStream) {
        this.phoneScreenStream.setDisplay(displayId);
        return;
      }
      await this.restartTransport();
    }
  }

  async start(): Promise<void> {
    if (this.running) return;
    this.running = true;
    await this.startActiveTransport();
  }

  async stop(): Promise<void> {
    this.running = false;
    this.inputGate.resetPointers();
    await this.stopActiveTransport();
    this.setActiveTransport(null);
    if (this.adbClient) {
      try {
        await this.adbClient.close();
      } catch {
        // Ignore.
      }
      this.adbClient = null;
    }
  }

  /** Send a user or agent control command through `InputGate`. */
  async sendControl(command: ScreenControlCommand): Promise<{ ok: boolean; code?: string; message?: string }> {
    const verdict = this.inputGate.admit(command);
    if (!verdict.allowed) {
      return { ok: false, code: verdict.code, message: verdict.message };
    }
    await this.dispatchControlToTransport(command);
    // In ADB snapshot mode, trigger an immediate fresh frame right after input.
    if (this.adaptive.getState().profile.transport === "snapshot" && this.running && !this.phoneScreenStream) {
      setTimeout(() => {
        if (this.running) void this.captureAndEmitSnapshot();
      }, 180);
    }
    return { ok: true };
  }

  private async restartTransport(): Promise<void> {
    if (this.restarting || !this.running) return;
    this.restarting = true;
    try {
      await this.stopActiveTransport();
      if (this.running) {
        await this.startActiveTransport();
      }
    } finally {
      this.restarting = false;
    }
  }

  private async startActiveTransport(): Promise<void> {
    const state = this.adaptive.getState();
    const hasServer = Boolean(this.scrcpyServerPath && existsSync(this.scrcpyServerPath));

    // (a) ADB device (USB or wireless) + scrcpy-server.jar + scrcpy preset -> 60fps adb-scrcpy
    if (this.shouldPreferAdbScrcpy(state)) {
      try {
        this.setActiveTransport("adb-scrcpy");
        await this.startScrcpy(state.profile);
        return;
      } catch (err) {
        this.emit("status", {
          level: "warn",
          message: `Scrcpy 启动失败，自动切换兜底通道：${err instanceof Error ? err.message : String(err)}`,
        });
        this.suppressAdaptiveRestart = true;
        try {
          this.adaptive.recordTelemetry({ rttMs: state.lastRttMs ?? 999, scrcpyFailed: true });
        } finally {
          this.suppressAdaptiveRestart = false;
        }
      }
    }

    // (b) PhoneBridgeClient direct Shizuku H.264 / snapshot WebSocket stream
    if (this.phoneClient) {
      this.startPhoneScreenStream(this.adaptive.getState());
      return;
    }

    // (c) Fallback to ADB scrcpy (wireless/remote) or ADB snapshot
    if (this.adbManager && this.serial) {
      if (state.profile.transport === "scrcpy" && hasServer) {
        try {
          this.setActiveTransport("adb-scrcpy");
          await this.startScrcpy(state.profile);
          return;
        } catch (err) {
          this.emit("status", {
            level: "warn",
            message: `Scrcpy 启动失败，自动切换为静态帧兜底：${err instanceof Error ? err.message : String(err)}`,
          });
          this.suppressAdaptiveRestart = true;
          try {
            this.adaptive.recordTelemetry({ rttMs: state.lastRttMs ?? 999, scrcpyFailed: true });
          } finally {
            this.suppressAdaptiveRestart = false;
          }
        }
      } else if (state.profile.transport === "scrcpy" && !hasServer) {
        this.emit("status", {
          level: "info",
          message: "未检测到 scrcpy-server.jar，已自动启用静态帧模式（可运行 pnpm fetch:scrcpy 获取 60fps 投屏组件）",
        });
      }
      this.setActiveTransport("adb-snapshot");
      this.startSnapshotLoop(QUALITY_PROFILES.snapshot.snapshotIntervalMs ?? 800);
      return;
    }

    this.setActiveTransport(null);
    this.emit("status", {
      level: "warn",
      message: "无可用投屏通道（缺少 ADB 设备或直连客户端）",
    });
  }

  private startPhoneScreenStream(state: AdaptiveStreamState): void {
    if (!this.phoneClient) return;
    const initialTransport: ScreenTransportKind =
      this.shizukuStreamReady === false
        ? "phone-tool-snapshot"
        : state.activePreset === "snapshot"
          ? "shizuku-snapshot"
          : "shizuku-h264";
    this.setActiveTransport(initialTransport);

    const stream = this.phoneClient.openScreenStream({
      quality: state.activePreset,
      displayId: this.displayId,
    });
    this.phoneScreenStream = stream;

    stream.on("frame", (pkt: VideoFramePacket) => {
      if (!this.running || this.phoneScreenStream !== stream) return;
      if (pkt.kind === "scrcpy-config" || pkt.kind === "snapshot") {
        if (pkt.width > 0 && pkt.height > 0) {
          this.videoWidth = pkt.width;
          this.videoHeight = pkt.height;
        }
      }
      if (pkt.kind === "scrcpy-config" || pkt.kind === "scrcpy-frame") {
        this.setActiveTransport("shizuku-h264");
      } else if (pkt.kind === "snapshot") {
        if (this._activeTransport !== "phone-tool-snapshot" && this._activeTransport !== "shizuku-snapshot") {
          this.setActiveTransport(this.shizukuStreamReady === false ? "phone-tool-snapshot" : "shizuku-snapshot");
        }
      }
      this.emit("frame", pkt);
    });

    stream.on("status", (st: PhoneScreenStreamStatus) => {
      if (!this.running || this.phoneScreenStream !== stream) return;
      if (typeof st.width === "number" && st.width > 0 && typeof st.height === "number" && st.height > 0) {
        this.videoWidth = st.width;
        this.videoHeight = st.height;
      }
      if (
        st.transport === "shizuku-h264" ||
        st.transport === "shizuku-snapshot" ||
        st.transport === "phone-tool-snapshot"
      ) {
        this.setActiveTransport(st.transport);
      }
      const defaultMsg =
        st.transport === "shizuku-h264"
          ? "Shizuku H.264 投屏已连接"
          : st.transport === "phone-tool-snapshot"
            ? "当前经 dsh-Go 手机通道静帧回传（未配置 rish，非流畅 H.264 流）"
            : "Shizuku 静态帧预览已连接";
      this.emit("status", {
        level: st.level ?? "info",
        transport: st.transport,
        width: st.width,
        height: st.height,
        message: st.detail ?? defaultMsg,
      });
    });

    stream.on("revoked", (msg) => {
      if (this.phoneScreenStream !== stream) return;
      this.phoneScreenStream = null;
      this.emit("status", {
        level: "warn",
        message: "手机端授权已撤销，投屏流已断开",
      });
      this.emit("revoked", msg);
    });

    stream.on("close", (code: number) => {
      if (this.phoneScreenStream !== stream) return;
      this.phoneScreenStream = null;
      if (this.running && !this.restarting) {
        this.emit("status", {
          level: "warn",
          message: `Shizuku 投屏流已断开 (${code})`,
        });
      }
    });
  }

  private async stopActiveTransport(): Promise<void> {
    if (this.firstFrameTimer) {
      clearTimeout(this.firstFrameTimer);
      this.firstFrameTimer = null;
    }
    if (this.snapshotTimer) {
      clearInterval(this.snapshotTimer);
      this.snapshotTimer = null;
    }
    if (this.phoneScreenStream) {
      const ps = this.phoneScreenStream;
      this.phoneScreenStream = null;
      try {
        ps.removeAllListeners();
        ps.close();
      } catch {
        // Ignore.
      }
    }
    if (this.scrcpyClient) {
      const client = this.scrcpyClient;
      this.scrcpyClient = null;
      try {
        await client.close();
      } catch {
        // Ignore.
      }
    }
  }

  private async startScrcpy(profile: (typeof QUALITY_PROFILES)[keyof typeof QUALITY_PROFILES]): Promise<void> {
    if (!this.scrcpyServerPath) throw new Error("Missing scrcpy-server.jar");
    if (!this.adbManager || !this.serial) throw new Error("Missing ADB device");
    if (!this.adbClient) {
      this.adbClient = await this.adbManager.createAdbClient(this.serial);
    }

    // Push server JAR over ADB sync
    const nodeStream = createReadStream(this.scrcpyServerPath);
    const webStream = new ReadableStream<Uint8Array>({
      start(controller) {
        nodeStream.on("data", (chunk) => {
          controller.enqueue(chunk instanceof Uint8Array ? chunk : new Uint8Array(Buffer.from(chunk)));
        });
        nodeStream.on("end", () => controller.close());
        nodeStream.on("error", (err) => controller.error(err));
      },
      cancel() {
        nodeStream.destroy();
      },
    });
    await AdbScrcpyClient.pushServer(this.adbClient, webStream, REMOTE_SERVER_PATH);

    const options = new AdbScrcpyOptions3_2({
      video: true,
      audio: false,
      control: true,
      maxSize: profile.maxSize,
      videoBitRate: profile.bitRate,
      maxFps: profile.maxFps,
      displayId: this.displayId,
      videoCodec: "h264",
      tunnelForward: true,
      sendDeviceMeta: false,
      sendFrameMeta: true,
      sendCodecMeta: true,
      cleanup: true,
    });

    const client = await AdbScrcpyClient.start(this.adbClient, REMOTE_SERVER_PATH, options);
    this.scrcpyClient = client;
    this.gotVideoFrame = false;

    // Virtual displays on some OEM ROMs refuse H.264 capture; auto-fallback after 3.5s without first frame.
    this.firstFrameTimer = setTimeout(() => {
      if (this.running && this.scrcpyClient === client && !this.gotVideoFrame) {
        this.emit("status", {
          level: "warn",
          message: `显示屏 ${this.displayId} 在 3.5 秒内未返回视频帧，自动降级为静态帧预览`,
        });
        this.adaptive.recordTelemetry({ rttMs: this.adaptive.getState().lastRttMs ?? 150, scrcpyFailed: true });
      }
    }, 3500);
    this.firstFrameTimer.unref?.();

    const videoPromise = client.videoStream;
    if (!videoPromise) throw new Error("Scrcpy video stream unavailable");

    const video = await videoPromise;
    this.videoWidth = video.width || this.videoWidth;
    this.videoHeight = video.height || this.videoHeight;

    void (async () => {
      const reader = video.stream.getReader();
      try {
        while (this.running && this.scrcpyClient === client) {
          const { done, value } = await reader.read();
          if (done || !value) break;
          this.gotVideoFrame = true;
          if (this.firstFrameTimer) {
            clearTimeout(this.firstFrameTimer);
            this.firstFrameTimer = null;
          }
          if (value.type === "configuration") {
            const pkt: VideoFramePacket = {
              kind: "scrcpy-config",
              codec: "h264",
              width: this.videoWidth,
              height: this.videoHeight,
              displayId: this.displayId,
              data: value.data,
            };
            this.emit("frame", pkt);
          } else {
            const pkt: VideoFramePacket = {
              kind: "scrcpy-frame",
              codec: "h264",
              keyframe: Boolean(value.keyframe),
              pts: value.pts ?? 0n,
              displayId: this.displayId,
              data: value.data,
            };
            this.emit("frame", pkt);
          }
        }
      } catch (err) {
        if (this.running && this.scrcpyClient === client) {
          this.emit("status", {
            level: "warn",
            message: `Scrcpy 视频流中断：${err instanceof Error ? err.message : String(err)}`,
          });
          this.adaptive.recordTelemetry({ rttMs: this.adaptive.getState().lastRttMs ?? 300, scrcpyFailed: true });
        }
      } finally {
        reader.releaseLock();
      }
    })();
  }

  private startSnapshotLoop(intervalMs: number): void {
    void this.captureAndEmitSnapshot();
    this.snapshotTimer = setInterval(() => {
      if (this.running) void this.captureAndEmitSnapshot();
    }, intervalMs);
    this.snapshotTimer.unref?.();
  }

  private snapshotBusy = false;
  private async captureAndEmitSnapshot(): Promise<void> {
    if (this.snapshotBusy || !this.running || !this.adbManager || !this.serial) return;
    this.snapshotBusy = true;
    try {
      const png = await this.adbManager.captureScreenshotPng(this.serial, this.displayId);
      // Read PNG IHDR width/height from bytes 16..24
      if (png.byteLength >= 24) {
        const w = png.readUInt32BE(16);
        const h = png.readUInt32BE(20);
        if (w > 0 && h > 0) {
          this.videoWidth = w;
          this.videoHeight = h;
        }
      }
      const pkt: VideoFramePacket = {
        kind: "snapshot",
        mimeType: "image/png",
        width: this.videoWidth,
        height: this.videoHeight,
        displayId: this.displayId,
        data: new Uint8Array(png.buffer, png.byteOffset, png.byteLength),
      };
      this.emit("frame", pkt);
    } catch (err) {
      this.emit("status", {
        level: "warn",
        message: `ADB 截屏失败 (display=${this.displayId})：${err instanceof Error ? err.message : String(err)}`,
      });
    } finally {
      this.snapshotBusy = false;
    }
  }

  private async dispatchControlToTransport(command: ScreenControlCommand): Promise<void> {
    if (this.phoneScreenStream) {
      this.phoneScreenStream.sendControl(command);
      return;
    }

    const controller = this.scrcpyClient?.controller;
    if (command.type === "adb-action") {
      if (this.adbManager && this.serial) {
        await this.adbManager.runInputCommand(this.serial, command.action, command.params, this.displayId);
        return;
      }
      if (this.phoneClient) {
        await this.phoneClient.sendBridgeScreenControl(command);
        return;
      }
      return;
    }

    if (controller) {
      if (command.type === "touch-down" || command.type === "touch-move" || command.type === "touch-up") {
        const action =
          command.type === "touch-down"
            ? AndroidMotionEventAction.Down
            : command.type === "touch-move"
              ? AndroidMotionEventAction.Move
              : AndroidMotionEventAction.Up;
        await controller.injectTouch({
          action,
          pointerId: BigInt(command.pointerId) || ScrcpyPointerId.Finger,
          pointerX: Math.max(0, Math.round(command.x)),
          pointerY: Math.max(0, Math.round(command.y)),
          videoWidth: command.width || this.videoWidth,
          videoHeight: command.height || this.videoHeight,
          pressure: command.type === "touch-up" ? 0 : 1,
          actionButton: AndroidMotionEventButton.Primary,
          buttons: command.type === "touch-up" ? 0 : AndroidMotionEventButton.Primary,
        });
        return;
      }
      if (command.type === "scroll") {
        await controller.injectScroll({
          pointerX: Math.max(0, Math.round(command.x)),
          pointerY: Math.max(0, Math.round(command.y)),
          videoWidth: command.width || this.videoWidth,
          videoHeight: command.height || this.videoHeight,
          scrollX: Math.max(-1, Math.min(1, command.deltaX)),
          scrollY: Math.max(-1, Math.min(1, command.deltaY)),
          buttons: 0,
        });
        return;
      }
      if (command.type === "key") {
        const keyCode = command.keyCode as AndroidKeyCode;
        const metaState = (command.metaState ?? 0) as AndroidKeyEventMeta;
        if (command.action === "down") {
          await controller.injectKeyCode({
            action: AndroidKeyEventAction.Down,
            keyCode,
            repeat: 0,
            metaState,
          });
        } else if (command.action === "up") {
          await controller.injectKeyCode({
            action: AndroidKeyEventAction.Up,
            keyCode,
            repeat: 0,
            metaState,
          });
        } else {
          await controller.injectKeyCode({
            action: AndroidKeyEventAction.Down,
            keyCode,
            repeat: 0,
            metaState,
          });
          await controller.injectKeyCode({
            action: AndroidKeyEventAction.Up,
            keyCode,
            repeat: 0,
            metaState,
          });
        }
        return;
      }
      if (command.type === "text") {
        // Use clipboard+paste for non-ASCII (Chinese IME) since scrcpy injectText only supports ASCII.
        if (/[^\x20-\x7e]/.test(command.text)) {
          await controller.setClipboard({
            sequence: BigInt(Date.now()),
            paste: true,
            content: command.text,
          });
        } else {
          await controller.injectText(command.text);
        }
        return;
      }
      if (command.type === "clipboard-set") {
        await controller.setClipboard({
          sequence: BigInt(Date.now()),
          paste: Boolean(command.paste),
          content: command.text,
        });
        return;
      }
      if (command.type === "screen-power") {
        await controller.setScreenPowerMode(
          command.on ? AndroidScreenPowerMode.Normal : AndroidScreenPowerMode.Off
        );
        return;
      }
    }

    if (this.phoneClient) {
      await this.phoneClient.sendBridgeScreenControl(command);
      return;
    }

    if (this.adbManager && this.serial) {
      // Snapshot / ADB fallback control path
      if (command.type === "touch-up") {
        await this.adbManager.runInputCommand(this.serial, "tap", { x: command.x, y: command.y }, this.displayId);
      } else if (command.type === "key") {
        await this.adbManager.runInputCommand(this.serial, "keyevent", { keyCode: command.keyCode }, this.displayId);
      } else if (command.type === "text") {
        await this.adbManager.runInputCommand(this.serial, "text", { text: command.text }, this.displayId);
      } else if (command.type === "screen-power") {
        await this.adbManager.runInputCommand(this.serial, "keyevent", { keyCode: "KEYCODE_POWER" }, this.displayId);
      }
    }
  }
}
