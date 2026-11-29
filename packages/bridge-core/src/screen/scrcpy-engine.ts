import { EventEmitter } from "node:events";
import { createReadStream, existsSync } from "node:fs";
import type { Adb } from "@yume-chan/adb";
import { AdbScrcpyClient, AdbScrcpyOptions3_3_3 } from "@yume-chan/adb-scrcpy";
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
import type { AdbManager } from "../connection/adb-manager.js";
import {
  SCRCPY_QUALITY_PROFILES,
  normalizeAudioOutputMode,
  normalizeQualityPreset,
  type AudioOutputMode,
  type AudioStreamState,
  type ControlMode,
  type QualityPreset,
  type QualityProfile,
  type ScreenControlCommand,
  type VideoFramePacket,
} from "../types.js";
import { InputGate } from "./input-gate.js";

const REMOTE_SERVER_PATH = "/data/local/tmp/dsh-bridge-scrcpy-server-v3.3.3.jar";
const SELF_HEAL_DELAYS_MS = [500, 1000, 2000, 4000] as const;
const SCRCPY_RAW_AUDIO_SAMPLE_RATE = 48000;
const SCRCPY_RAW_AUDIO_CHANNELS = 2;

interface AudioCaptureProfile {
  enabled: boolean;
  source: "output" | "playback";
  dup: boolean;
  forwardToPc: boolean;
}

function resolveAudioCaptureProfile(mode: AudioOutputMode): AudioCaptureProfile {
  switch (mode) {
    case "pc-only":
      return { enabled: true, source: "output", dup: false, forwardToPc: true };
    case "both":
      return { enabled: true, source: "playback", dup: true, forwardToPc: true };
    case "mute-all":
      return { enabled: true, source: "output", dup: false, forwardToPc: false };
    case "phone-only":
    default:
      return { enabled: false, source: "output", dup: false, forwardToPc: false };
  }
}

export function align16(size: number): number {
  const clamped = Math.max(160, Math.floor(size));
  return Math.max(160, clamped - (clamped % 16));
}

export interface ScrcpyEngineOptions {
  adbManager: AdbManager;
  serial: string;
  scrcpyServerPath: string;
  displayId?: number;
  initialControlMode?: ControlMode;
  initialQuality?: QualityPreset;
  initialAudioMode?: AudioOutputMode;
  /** Interval for 1-byte heartbeat frames while streaming (default 2000ms). */
  heartbeatIntervalMs?: number;
  /** Virtual display (displayId > 0) no-frame fallback timeout (default 3000ms). */
  virtualDisplayTimeoutMs?: number;
  /** Keyframe request timeout before seamlessly restarting encoder pipeline (default 2000ms). */
  keyframeRecoveryTimeoutMs?: number;
  /** Optional custom starter for unit tests. */
  startScrcpyClient?: (
    adbClient: Adb,
    options: AdbScrcpyOptions3_3_3<true>
  ) => Promise<AdbScrcpyClient<AdbScrcpyOptions3_3_3<true>>>;
}

export interface ScrcpyEngineStatus {
  running: boolean;
  streaming: boolean;
  displayId: number;
  quality: QualityPreset;
  profile: QualityProfile;
  width: number;
  height: number;
  controlMode: ControlMode;
  audioMode: AudioOutputMode;
  audioState: AudioStreamState;
  audioError: string | null;
  restartCount: number;
}

/**
 * Pure, rock-solid `scrcpy-server` v3.2 over ADB screen engine.
 * - Default strictly binds physical main screen (`displayId = 0`).
 * - Never falls back silently to snapshot polling or `rish`.
 * - Caches latest `SPS/PPS` config packet & keyframe for instant replay and recovery.
 * - Emits 1-byte heartbeat every 2s so frontend distinguishes static screen vs stalled stream.
 * - Auto-falls back to `displayId = 0` if a manually selected virtual display stops producing frames for > 3s.
 * - Exponential backoff self-heal (`500ms -> 1s -> 2s -> 4s`) on unexpected stream end/error.
 */
export class ScrcpyEngine extends EventEmitter {
  readonly serial: string;
  readonly inputGate: InputGate;

  private readonly adbManager: AdbManager;
  private readonly scrcpyServerPath: string;
  private readonly heartbeatIntervalMs: number;
  private readonly virtualDisplayTimeoutMs: number;
  private readonly keyframeRecoveryTimeoutMs: number;
  private readonly startScrcpyClientFn?: ScrcpyEngineOptions["startScrcpyClient"];

  private displayId: number;
  private quality: QualityPreset;
  private audioMode: AudioOutputMode;
  private audioState: AudioStreamState = "off";
  private audioError: string | null = null;
  private audioFallbackVideoOnly = false;
  private adbClient: Adb | null = null;
  private scrcpyClient: AdbScrcpyClient<AdbScrcpyOptions3_3_3<true>> | null = null;
  private serverPushed = false;

  private running = false;
  private streaming = false;
  private pipelineStarting = false;
  private pendingRestartReason: string | null = null;
  private videoWidth = 1080;
  private videoHeight = 2400;
  private lastConfigPacket: Extract<VideoFramePacket, { kind: "scrcpy-config" }> | null = null;
  private lastKeyframePacket: Extract<VideoFramePacket, { kind: "scrcpy-frame" }> | null = null;
  private lastFrameAt = 0;

  private heartbeatTimer: NodeJS.Timeout | null = null;
  private virtualWatchdogTimer: NodeJS.Timeout | null = null;
  private keyframeRecoveryTimer: NodeJS.Timeout | null = null;
  private selfHealTimer: NodeJS.Timeout | null = null;
  private healAttempt = 0;
  private restartCount = 0;

  constructor(options: ScrcpyEngineOptions) {
    super();
    this.adbManager = options.adbManager;
    this.serial = options.serial;
    this.scrcpyServerPath = options.scrcpyServerPath;
    this.displayId = options.displayId ?? 0;
    this.quality = normalizeQualityPreset(options.initialQuality, "balanced");
    this.audioMode = normalizeAudioOutputMode(options.initialAudioMode, "phone-only");
    this.heartbeatIntervalMs = options.heartbeatIntervalMs ?? 2000;
    this.virtualDisplayTimeoutMs = options.virtualDisplayTimeoutMs ?? 3000;
    this.keyframeRecoveryTimeoutMs = options.keyframeRecoveryTimeoutMs ?? 2000;
    this.startScrcpyClientFn = options.startScrcpyClient;

    this.inputGate = new InputGate(options.initialControlMode ?? "view-only");
    this.inputGate.on("mode-changed", (mode: ControlMode) => {
      this.emit("control-mode-change", mode);
    });
  }

  get currentDisplayId(): number {
    return this.displayId;
  }

  get currentQuality(): QualityPreset {
    return this.quality;
  }

  get currentAudioMode(): AudioOutputMode {
    return this.audioMode;
  }

  get currentAudioState(): { mode: AudioOutputMode; state: AudioStreamState; error: string | null } {
    return {
      mode: this.audioMode,
      state: this.audioState,
      error: this.audioError,
    };
  }

  get dimensions(): { width: number; height: number } {
    return { width: this.videoWidth, height: this.videoHeight };
  }

  getCachedConfig(): Extract<VideoFramePacket, { kind: "scrcpy-config" }> | null {
    return this.lastConfigPacket;
  }

  getCachedKeyframe(): Extract<VideoFramePacket, { kind: "scrcpy-frame" }> | null {
    return this.lastKeyframePacket;
  }

  getStatus(): ScrcpyEngineStatus {
    return {
      running: this.running,
      streaming: this.streaming,
      displayId: this.displayId,
      quality: this.quality,
      profile: SCRCPY_QUALITY_PROFILES[this.quality],
      width: this.videoWidth,
      height: this.videoHeight,
      controlMode: this.inputGate.mode,
      audioMode: this.audioMode,
      audioState: this.audioState,
      audioError: this.audioError,
      restartCount: this.restartCount,
    };
  }

  /** Silky 0ms human control mode toggle (`view-only` <-> `takeover`). Never restarts video. */
  setControlMode(mode: ControlMode): ControlMode {
    this.inputGate.setMode(mode, (upCmd) => {
      void this.dispatchControl(upCmd);
    });
    return this.inputGate.mode;
  }

  async setQuality(next: QualityPreset): Promise<QualityProfile> {
    const normalized = normalizeQualityPreset(next, this.quality);
    const changed = normalized !== this.quality;
    this.quality = normalized;
    this.emit("quality-change", SCRCPY_QUALITY_PROFILES[this.quality]);
    if (changed && this.running) {
      await this.restartPipeline("quality-change");
    }
    return SCRCPY_QUALITY_PROFILES[this.quality];
  }

  /**
   * Switch 4-way audio routing (`phone-only` | `pc-only` | `both` | `mute-all`).
   * Switching between `pc-only` and `mute-all` shares the same scrcpy capture config
   * (`audio=true, audioSource=output, audioDup=false`), so it takes effect in 0ms without restarting scrcpy.
   */
  async setAudioMode(next: AudioOutputMode): Promise<AudioOutputMode> {
    const normalized = normalizeAudioOutputMode(next, this.audioMode);
    const prevProfile = resolveAudioCaptureProfile(this.audioMode);
    const nextProfile = resolveAudioCaptureProfile(normalized);
    const modeChanged = normalized !== this.audioMode;
    const wasFallback = this.audioFallbackVideoOnly;
    this.audioMode = normalized;
    this.audioFallbackVideoOnly = false;

    const needsRestart =
      (wasFallback && nextProfile.enabled) ||
      prevProfile.enabled !== nextProfile.enabled ||
      (nextProfile.enabled && (prevProfile.source !== nextProfile.source || prevProfile.dup !== nextProfile.dup));

    if (!nextProfile.enabled) {
      this.audioState = "off";
      this.audioError = null;
    } else if (needsRestart) {
      this.audioState = this.running ? "starting" : "off";
      this.audioError = null;
    }

    if (modeChanged || needsRestart) {
      this.emit("audio-change", this.currentAudioState);
    }

    if (needsRestart && this.running) {
      await this.restartPipeline("audio-mode-change");
    }
    return this.audioMode;
  }

  async setDisplayId(displayId: number): Promise<void> {
    const target = Number.isInteger(displayId) && displayId >= 0 ? displayId : 0;
    if (target === this.displayId && this.running) return;
    this.displayId = target;
    this.lastConfigPacket = null;
    this.lastKeyframePacket = null;
    this.emit("display-change", target);
    if (this.running) {
      await this.restartPipeline("display-change");
    }
  }

  async start(): Promise<void> {
    if (this.running) return;
    this.running = true;
    this.healAttempt = 0;
    await this.startPipeline();
  }

  async stop(): Promise<void> {
    this.running = false;
    this.streaming = false;
    this.clearTimers();
    this.inputGate.resetPointers();
    await this.stopPipeline();
    if (this.adbClient) {
      try {
        await this.adbClient.close();
      } catch {
        // Ignore.
      }
      this.adbClient = null;
    }
    this.serverPushed = false;
  }

  /**
   * Called when browser WS reconnects or WebCodecs decoder requests keyframe recovery.
   * Immediately replays cached `SPS/PPS` config (and cached IDR if available).
   * If no fresh video frame arrives within `keyframeRecoveryTimeoutMs` (2s), seamlessly
   * restarts the scrcpy encoder pipeline without dropping ADB or tools.
   */
  requestKeyframe(): void {
    if (!this.running) return;
    if (this.lastConfigPacket) {
      this.emit("frame", this.lastConfigPacket);
    }
    if (this.lastKeyframePacket) {
      this.emit("frame", this.lastKeyframePacket);
    }
    // If stream is already healthy and we just replayed cached SPS/PPS + IDR, do NOT arm a
    // destructive 2s restart timer that would kill a static phone screen during dock <-> float switches!
    if (this.streaming && this.lastConfigPacket && this.lastKeyframePacket) {
      return;
    }
    const requestedAt = Date.now();
    if (this.keyframeRecoveryTimer) clearTimeout(this.keyframeRecoveryTimer);
    this.keyframeRecoveryTimer = setTimeout(() => {
      this.keyframeRecoveryTimer = null;
      if (!this.running) return;
      if (this.lastFrameAt < requestedAt) {
        void this.restartPipeline("keyframe-timeout");
      }
    }, this.keyframeRecoveryTimeoutMs);
    this.keyframeRecoveryTimer.unref?.();
  }

  /** Gate and dispatch a human UI control command (`view-only` blocks human panel inputs only). */
  async sendHumanControl(command: ScreenControlCommand): Promise<{ ok: boolean; code?: string; message?: string }> {
    const verdict = this.inputGate.admit(command);
    if (!verdict.allowed) {
      return { ok: false, code: verdict.code, message: verdict.message };
    }
    await this.dispatchControl(command);
    return { ok: true };
  }

  /** Direct control dispatch without human `InputGate` (for explicit system/navigation actions if needed). */
  async dispatchControl(command: ScreenControlCommand): Promise<void> {
    if (command.type === "adb-action") {
      await this.adbManager.runInputCommand(this.serial, command.action, command.params, this.displayId);
      return;
    }

    const controller = this.scrcpyClient?.controller;
    if (!controller) {
      // Fallback to ADB input when scrcpy controller is mid-restart
      if (command.type === "touch-up") {
        await this.adbManager.runInputCommand(this.serial, "tap", { x: command.x, y: command.y }, this.displayId);
      } else if (command.type === "key") {
        await this.adbManager.runInputCommand(this.serial, "keyevent", { keyCode: command.keyCode }, this.displayId);
      } else if (command.type === "text") {
        await this.adbManager.runInputCommand(this.serial, "text", { text: command.text }, this.displayId);
      } else if (command.type === "screen-power") {
        await this.adbManager.runInputCommand(this.serial, "keyevent", { keyCode: "KEYCODE_POWER" }, this.displayId);
      }
      return;
    }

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
        await controller.injectKeyCode({ action: AndroidKeyEventAction.Down, keyCode, repeat: 0, metaState });
      } else if (command.action === "up") {
        await controller.injectKeyCode({ action: AndroidKeyEventAction.Up, keyCode, repeat: 0, metaState });
      } else {
        await controller.injectKeyCode({ action: AndroidKeyEventAction.Down, keyCode, repeat: 0, metaState });
        await controller.injectKeyCode({ action: AndroidKeyEventAction.Up, keyCode, repeat: 0, metaState });
      }
      return;
    }

    if (command.type === "text") {
      // Non-ASCII (e.g., Chinese IME) uses scrcpy native clipboard+paste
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
    }
  }

  private async restartPipeline(reason: string): Promise<void> {
    if (!this.running) return;
    if (this.pipelineStarting) {
      this.pendingRestartReason = reason;
      return;
    }
    this.restartCount += 1;
    this.lastConfigPacket = null;
    this.lastKeyframePacket = null;
    this.emit("status", { level: "info", message: `正在重建投屏管线 (${reason})…` });
    await this.stopPipeline();
    if (this.running) {
      await this.startPipeline();
    }
  }

  private async startPipeline(): Promise<void> {
    if (!this.running || this.pipelineStarting) return;
    this.pipelineStarting = true;
    try {
      if (!this.startScrcpyClientFn && (!this.scrcpyServerPath || !existsSync(this.scrcpyServerPath))) {
        throw new Error("未找到 scrcpy-server.jar，请运行 pnpm fetch:scrcpy 下载");
      }

      if (!this.adbClient) {
        this.adbClient = await this.adbManager.createAdbClient(this.serial);
      }

      if (!this.startScrcpyClientFn && !this.serverPushed) {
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
        this.serverPushed = true;
      }

      const profile = SCRCPY_QUALITY_PROFILES[this.quality];
      const audioProfile = resolveAudioCaptureProfile(this.audioMode);
      const wantAudio = audioProfile.enabled && !this.audioFallbackVideoOnly;
      const options = new AdbScrcpyOptions3_3_3({
        video: true,
        audio: wantAudio,
        ...(wantAudio
          ? {
              audioCodec: "raw" as const,
              audioSource: audioProfile.source,
              audioDup: audioProfile.dup,
            }
          : {}),
        control: true,
        videoCodec: "h264",
        maxFps: profile.maxFps,
        maxSize: align16(profile.maxSize),
        videoBitRate: profile.bitRate,
        displayId: this.displayId,
        sendCodecMeta: true,
        sendFrameMeta: true,
        sendDeviceMeta: false,
        powerOffOnClose: false,
        stayAwake: false,
        tunnelForward: true,
        // Keep scrcpy-server.jar cached in /data/local/tmp across quality/FPS/display restarts
        // so switching 60fps <-> 30fps <-> 15fps never fails with missing remote jar.
        cleanup: false,
      });

      if (wantAudio) {
        this.audioState = "starting";
        this.audioError = null;
      } else if (!audioProfile.enabled) {
        this.audioState = "off";
        this.audioError = null;
      }
      this.emit("audio-change", this.currentAudioState);

      let startedClient: AdbScrcpyClient<AdbScrcpyOptions3_3_3<true>> | null = null;
      const serverLogs: string[] = [];
      try {
        const client = this.startScrcpyClientFn
          ? await this.startScrcpyClientFn(this.adbClient, options)
          : await AdbScrcpyClient.start(this.adbClient, REMOTE_SERVER_PATH, options);
        startedClient = client;

        // Always drain server stdout/stderr so Android never blocks on a full pipe and diagnostics stay available
        if (client.output) {
          void (async () => {
            const reader = client.output.getReader();
            try {
              while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                if (typeof value === "string" && value.trim()) {
                  serverLogs.push(value.trim());
                  if (serverLogs.length > 20) serverLogs.shift();
                }
              }
            } catch {
              // Stream closed.
            } finally {
              reader.releaseLock();
            }
          })();
        }

        if (!this.running) {
          await client.close().catch(() => {});
          return;
        }

        const videoPromise = client.videoStream;
        if (!videoPromise) throw new Error("Scrcpy videoStream 不可用");
        const video = await videoPromise;

        this.scrcpyClient = client;
        this.streaming = true;
        this.healAttempt = 0;
        this.lastFrameAt = Date.now();
        this.startHeartbeatLoop();
        this.armVirtualDisplayWatchdog();

        if (video.width > 0) this.videoWidth = video.width;
        if (video.height > 0) this.videoHeight = video.height;

        this.emit("status", {
          level: "info",
          message: `Scrcpy H.264 投屏已就绪 (${profile.shortLabel} · display=${this.displayId})`,
        });

        this.consumeVideoStream(client, video.stream);
        if (wantAudio && client.audioStream) {
          this.attachAudioStream(client, client.audioStream);
        }
      } catch (err) {
        if (startedClient && this.scrcpyClient !== startedClient) {
          await startedClient.close().catch(() => {});
        }
        if (wantAudio && this.running) {
          this.audioFallbackVideoOnly = true;
          this.audioState = "unsupported";
          const detail = serverLogs.find((l) => /ERROR|Exception/i.test(l));
          this.audioError = detail
            ? `当前手机不支持此音频采集模式（${detail.slice(0, 80)}），已自动切回纯画面高清投屏`
            : "当前手机系统暂不支持此音频采集模式，已自动切回纯画面高清投屏";
          this.emit("audio-change", this.currentAudioState);
          this.emit("status", { level: "warn", message: this.audioError });
          this.pendingRestartReason = "audio-fallback-video-only";
          return;
        }
        throw err;
      }
    } catch (err) {
      this.streaming = false;
      this.serverPushed = false;
      this.emit("status", {
        level: "warn",
        message: `Scrcpy 启动失败，准备自动重试：${err instanceof Error ? err.message : String(err)}`,
      });
      this.scheduleSelfHeal();
    } finally {
      this.pipelineStarting = false;
      const queuedReason = this.pendingRestartReason;
      this.pendingRestartReason = null;
      if (queuedReason && this.running) {
        void this.restartPipeline(queuedReason);
      }
    }
  }

  private consumeVideoStream(
    client: AdbScrcpyClient<AdbScrcpyOptions3_3_3<true>>,
    stream: ReadableStream<{
      type: "configuration" | "data";
      data: Uint8Array;
      keyframe?: boolean;
      pts?: bigint;
    }>
  ): void {
    void (async () => {
      const reader = stream.getReader();
      try {
        while (this.running && this.scrcpyClient === client) {
          const { done, value } = await reader.read();
          if (done || !value) break;

          this.lastFrameAt = Date.now();
          this.healAttempt = 0;
          if (this.keyframeRecoveryTimer) {
            clearTimeout(this.keyframeRecoveryTimer);
            this.keyframeRecoveryTimer = null;
          }
          this.armVirtualDisplayWatchdog();

          if (value.type === "configuration") {
            const pkt: Extract<VideoFramePacket, { kind: "scrcpy-config" }> = {
              kind: "scrcpy-config",
              codec: "h264",
              width: this.videoWidth,
              height: this.videoHeight,
              displayId: this.displayId,
              data: value.data.slice(),
            };
            this.lastConfigPacket = pkt;
            this.emit("frame", pkt);
          } else {
            const keyframe = Boolean(value.keyframe);
            const pkt: Extract<VideoFramePacket, { kind: "scrcpy-frame" }> = {
              kind: "scrcpy-frame",
              codec: "h264",
              keyframe,
              pts: value.pts ?? 0n,
              displayId: this.displayId,
              data: value.data,
            };
            if (keyframe) {
              this.lastKeyframePacket = { ...pkt, data: value.data.slice() };
            }
            this.emit("frame", pkt);
          }
        }
      } catch (err) {
        if (this.running && this.scrcpyClient === client) {
          this.emit("status", {
            level: "warn",
            message: `Scrcpy 视频流异常中断：${err instanceof Error ? err.message : String(err)}`,
          });
        }
      } finally {
        reader.releaseLock();
        if (this.running && this.scrcpyClient === client) {
          this.streaming = false;
          // If virtual display ended unexpectedly, fall back to physical main screen displayId=0 immediately
          if (this.displayId !== 0) {
            void this.fallbackToMainDisplay("虚拟屏已销毁，已自动切回物理主屏");
          } else {
            this.scheduleSelfHeal();
          }
        }
      }
    })();
  }

  private attachAudioStream(
    client: AdbScrcpyClient<AdbScrcpyOptions3_3_3<true>>,
    audioPromise: NonNullable<AdbScrcpyClient<AdbScrcpyOptions3_3_3<true>>["audioStream"]>
  ): void {
    void (async () => {
      try {
        const meta = await audioPromise;
        if (!this.running || this.scrcpyClient !== client) return;

        if (meta.type === "disabled") {
          this.audioState = "unsupported";
          this.audioError = "当前设备不支持音频转发（需 Android 11+）";
          this.emit("audio-change", this.currentAudioState);
          this.emit("status", { level: "warn", message: this.audioError });
          return;
        }
        if (meta.type === "errored") {
          this.audioState = "error";
          this.audioError =
            this.audioMode === "both"
              ? "当前设备不支持「两边同时出声」（需 Android 13+），可改选「仅电脑出声」或「仅手机出声」"
              : "手机端音频采集失败（需 Android 11+，部分通话/加密应用禁止采集）";
          this.emit("audio-change", this.currentAudioState);
          this.emit("status", { level: "warn", message: this.audioError });
          return;
        }

        this.audioState = "streaming";
        this.audioError = null;
        this.emit("audio-change", this.currentAudioState);

        const reader = meta.stream.getReader();
        try {
          while (this.running && this.scrcpyClient === client) {
            const { done, value } = await reader.read();
            if (done || !value) break;
            if (value.type === "configuration") continue;
            if (!value.data || value.data.byteLength === 0) continue;
            // In `mute-all`, keep draining the ADB audio pipe so the phone stays quiet without sending bytes over WS
            if (!resolveAudioCaptureProfile(this.audioMode).forwardToPc) continue;
            this.emit("frame", {
              kind: "scrcpy-audio",
              codec: "raw",
              sampleRate: SCRCPY_RAW_AUDIO_SAMPLE_RATE,
              channels: SCRCPY_RAW_AUDIO_CHANNELS,
              pts: value.pts ?? 0n,
              data: value.data,
            } satisfies VideoFramePacket);
          }
        } finally {
          reader.releaseLock();
        }
      } catch (err) {
        if (this.running && this.scrcpyClient === client) {
          this.audioState = "error";
          this.audioError = `音频流中断：${err instanceof Error ? err.message : String(err)}`;
          this.emit("audio-change", this.currentAudioState);
        }
      }
    })();
  }

  private armVirtualDisplayWatchdog(): void {
    if (this.virtualWatchdogTimer) {
      clearTimeout(this.virtualWatchdogTimer);
      this.virtualWatchdogTimer = null;
    }
    if (!this.running || this.displayId === 0) return;
    this.virtualWatchdogTimer = setTimeout(() => {
      this.virtualWatchdogTimer = null;
      if (!this.running || this.displayId === 0) return;
      if (Date.now() - this.lastFrameAt >= this.virtualDisplayTimeoutMs - 100) {
        void this.fallbackToMainDisplay(`后台虚拟屏 #${this.displayId} 超过 3 秒无新画面，已自动切回主屏`);
      }
    }, this.virtualDisplayTimeoutMs);
    this.virtualWatchdogTimer.unref?.();
  }

  private async fallbackToMainDisplay(reason: string): Promise<void> {
    const prevDisplay = this.displayId;
    this.displayId = 0;
    this.lastConfigPacket = null;
    this.lastKeyframePacket = null;
    this.emit("display-fallback", { fromDisplayId: prevDisplay, toDisplayId: 0, reason });
    this.emit("display-change", 0);
    await this.restartPipeline("virtual-display-fallback");
  }

  private startHeartbeatLoop(): void {
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = setInterval(() => {
      if (!this.running || !this.streaming) return;
      this.emit("frame", { kind: "heartbeat", displayId: this.displayId } satisfies VideoFramePacket);
    }, this.heartbeatIntervalMs);
    this.heartbeatTimer.unref?.();
  }

  private scheduleSelfHeal(): void {
    if (!this.running || this.selfHealTimer) return;
    const delay = SELF_HEAL_DELAYS_MS[Math.min(this.healAttempt, SELF_HEAL_DELAYS_MS.length - 1)];
    this.healAttempt = Math.min(this.healAttempt + 1, SELF_HEAL_DELAYS_MS.length - 1);
    this.selfHealTimer = setTimeout(() => {
      this.selfHealTimer = null;
      if (!this.running) return;
      void this.restartPipeline(`self-heal-${delay}ms`);
    }, delay);
    this.selfHealTimer.unref?.();
  }

  private async stopPipeline(): Promise<void> {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.virtualWatchdogTimer) {
      clearTimeout(this.virtualWatchdogTimer);
      this.virtualWatchdogTimer = null;
    }
    if (this.keyframeRecoveryTimer) {
      clearTimeout(this.keyframeRecoveryTimer);
      this.keyframeRecoveryTimer = null;
    }
    this.streaming = false;
    if (!this.running || !this.audioFallbackVideoOnly) {
      this.audioState = "off";
      this.audioError = null;
    }
    const client = this.scrcpyClient;
    this.scrcpyClient = null;
    if (client) {
      try {
        await client.close();
      } catch {
        // Ignore.
      }
    }
  }

  private clearTimers(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.virtualWatchdogTimer) {
      clearTimeout(this.virtualWatchdogTimer);
      this.virtualWatchdogTimer = null;
    }
    if (this.keyframeRecoveryTimer) {
      clearTimeout(this.keyframeRecoveryTimer);
      this.keyframeRecoveryTimer = null;
    }
    if (this.selfHealTimer) {
      clearTimeout(this.selfHealTimer);
      this.selfHealTimer = null;
    }
  }
}
