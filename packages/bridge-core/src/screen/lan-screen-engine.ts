import { EventEmitter } from "node:events";
import WebSocket from "ws";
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
import { decodeBinaryVideoFrame } from "./video-frame.js";

const RECONNECT_DELAYS_MS = [500, 1000, 2000, 4000] as const;

export interface LanScreenEngineOptions {
  host: string;
  port: number;
  token: string;
  wsPath?: string;
  displayId?: number;
  initialControlMode?: ControlMode;
  initialQuality?: QualityPreset;
  initialAudioMode?: AudioOutputMode;
  connectTimeoutMs?: number;
}

export class LanScreenStartError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "LanScreenStartError";
    this.code = code;
  }
}

/**
 * Zero-PC-ADB direct LAN screen streaming engine.
 *
 * Connects over an authenticated LAN WebSocket directly to the phone plugin's
 * `PhoneLocalScrcpyStreamer` (default `:3092/bridge/v1/screen/ws`), receives
 * pre-framed 60fps H.264 + 48kHz PCM binary packets, and sends human touch/key/scroll
 * control commands straight to the phone's local scrcpy control socket.
 */
export class LanScreenEngine extends EventEmitter {
  readonly host: string;
  readonly port: number;
  readonly wsPath: string;
  readonly inputGate: InputGate;

  private readonly token: string;
  private readonly connectTimeoutMs: number;
  private ws: WebSocket | null = null;
  private running = false;
  private streaming = false;
  private displayId: number;
  private quality: QualityPreset;
  private audioMode: AudioOutputMode;
  private audioState: AudioStreamState = "off";
  private audioError: string | null = null;
  private videoWidth = 1080;
  private videoHeight = 2400;
  private lastConfigPacket: Extract<VideoFramePacket, { kind: "scrcpy-config" }> | null = null;
  private lastKeyframePacket: Extract<VideoFramePacket, { kind: "scrcpy-frame" }> | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private reconnectAttempt = 0;

  constructor(options: LanScreenEngineOptions) {
    super();
    this.host = options.host;
    this.port = options.port;
    this.token = options.token;
    this.wsPath = options.wsPath ?? "/bridge/v1/screen/ws";
    this.displayId = options.displayId ?? 0;
    this.quality = normalizeQualityPreset(options.initialQuality, "balanced");
    this.audioMode = normalizeAudioOutputMode(options.initialAudioMode, "phone-only");
    this.connectTimeoutMs = options.connectTimeoutMs ?? 9000;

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

  setControlMode(mode: ControlMode): ControlMode {
    this.inputGate.setMode(mode, (upCmd) => {
      this.sendJson({ type: "control", command: upCmd });
    });
    return this.inputGate.mode;
  }

  async setQuality(next: QualityPreset): Promise<QualityProfile> {
    const normalized = normalizeQualityPreset(next, this.quality);
    const changed = normalized !== this.quality;
    this.quality = normalized;
    this.emit("quality-change", SCRCPY_QUALITY_PROFILES[this.quality]);
    if (changed && this.running) {
      this.lastConfigPacket = null;
      this.lastKeyframePacket = null;
      this.sendJson({ type: "set-quality", quality: this.quality });
    }
    return SCRCPY_QUALITY_PROFILES[this.quality];
  }

  async setAudioMode(next: AudioOutputMode): Promise<AudioOutputMode> {
    const normalized = normalizeAudioOutputMode(next, this.audioMode);
    this.audioMode = normalized;
    if (normalized === "phone-only") {
      this.audioState = "off";
      this.audioError = null;
      this.emit("audio-change", this.currentAudioState);
    }
    if (this.running) {
      this.sendJson({ type: "set-audio-mode", mode: this.audioMode });
    }
    return this.audioMode;
  }

  async setDisplayId(nextDisplayId: number): Promise<void> {
    const target = Number.isInteger(nextDisplayId) && nextDisplayId >= 0 ? nextDisplayId : 0;
    if (target === this.displayId) return;
    this.displayId = target;
    this.lastConfigPacket = null;
    this.lastKeyframePacket = null;
    this.emit("display-change", this.displayId);
    if (this.running) {
      this.sendJson({ type: "set-display", displayId: this.displayId });
    }
  }

  requestKeyframe(): void {
    if (this.running) {
      this.sendJson({ type: "request-keyframe" });
    }
  }

  async sendHumanControl(command: ScreenControlCommand): Promise<{ ok: boolean; code?: string; message?: string }> {
    const decision = this.inputGate.admit(command);
    if (!decision.allowed) {
      return {
        ok: false,
        code: decision.code,
        message: decision.message,
      };
    }
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return { ok: false, code: "not_connected", message: "局域网视频流未连接" };
    }
    this.sendJson({ type: "control", command });
    return { ok: true };
  }

  async start(): Promise<void> {
    if (this.running) return;
    this.running = true;
    this.reconnectAttempt = 0;
    await this.connectAndStart(true);
  }

  async stop(): Promise<void> {
    this.running = false;
    this.streaming = false;
    this.clearReconnectTimer();
    this.lastConfigPacket = null;
    this.lastKeyframePacket = null;
    this.audioState = "off";
    this.audioError = null;
    const cur = this.ws;
    this.ws = null;
    if (cur) {
      try {
        if (cur.readyState === WebSocket.OPEN) {
          cur.send(JSON.stringify({ type: "stop" }), () => {});
        }
        cur.removeAllListeners();
        cur.close();
      } catch {
        // Ignore close errors.
      }
    }
  }

  private connectAndStart(isInitialStart: boolean): Promise<void> {
    return new Promise<void>((resolveStart, rejectStart) => {
      if (!this.running) {
        resolveStart();
        return;
      }
      const wsUrl = `ws://${this.host}:${this.port}${this.wsPath}`;
      const ws = new WebSocket(wsUrl, {
        headers: { Authorization: `Bearer ${this.token}` },
        handshakeTimeout: Math.min(4000, this.connectTimeoutMs),
      });
      this.ws = ws;

      let settled = false;
      const finishOk = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolveStart();
      };
      const finishErr = (err: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (isInitialStart) {
          this.running = false;
          this.ws = null;
          try {
            ws.removeAllListeners();
            ws.close();
          } catch {
            // Ignore.
          }
        }
        rejectStart(err);
      };

      const timer = setTimeout(() => {
        finishErr(new LanScreenStartError("lan_stream_timeout", `连接手机直推视频端口 ${this.host}:${this.port} 超时`));
      }, this.connectTimeoutMs);
      timer.unref?.();

      ws.on("open", () => {
        if (this.ws !== ws || !this.running) {
          ws.close();
          return;
        }
        this.reconnectAttempt = 0;
        this.sendJson({
          type: "start",
          quality: this.quality,
          audioMode: this.audioMode,
          displayId: this.displayId,
        });
      });

      ws.on("message", (raw, isBinary) => {
        if (this.ws !== ws || !this.running) return;
        if (isBinary) {
          const buf = Buffer.isBuffer(raw)
            ? raw
            : Array.isArray(raw)
              ? Buffer.concat(raw)
              : Buffer.from(raw as ArrayBuffer);
          const pkt = decodeBinaryVideoFrame(buf);
          if (!pkt) return;
          if (pkt.kind === "scrcpy-config") {
            if (pkt.width > 0) this.videoWidth = pkt.width;
            if (pkt.height > 0) this.videoHeight = pkt.height;
            this.lastConfigPacket = pkt;
            this.lastKeyframePacket = null;
            this.streaming = true;
            finishOk();
          } else if (pkt.kind === "scrcpy-frame") {
            if (pkt.keyframe) this.lastKeyframePacket = pkt;
            this.streaming = true;
            finishOk();
          }
          this.emit("frame", pkt);
          return;
        }

        try {
          const msg = JSON.parse(raw.toString("utf8")) as Record<string, unknown>;
          if (msg.type === "screen-status") {
            if (typeof msg.width === "number" && msg.width > 0) this.videoWidth = msg.width;
            if (typeof msg.height === "number" && msg.height > 0) this.videoHeight = msg.height;
            const nextAudioState =
              msg.audioState === "off" ||
              msg.audioState === "starting" ||
              msg.audioState === "streaming" ||
              msg.audioState === "unsupported" ||
              msg.audioState === "error"
                ? msg.audioState
                : this.audioState;
            const nextAudioError = typeof msg.audioError === "string" ? msg.audioError : null;
            if (nextAudioState !== this.audioState || nextAudioError !== this.audioError) {
              this.audioState = nextAudioState;
              this.audioError = nextAudioError;
              this.emit("audio-change", this.currentAudioState);
            }
            if (msg.streaming === true) {
              this.streaming = true;
              finishOk();
            }
          } else if (msg.type === "screen-error") {
            const code = typeof msg.code === "string" ? msg.code : "lan_stream_error";
            const message = typeof msg.message === "string" ? msg.message : "手机直推视频流启动失败";
            const err = new LanScreenStartError(code, message);
            if (!settled) {
              finishErr(err);
            } else {
              this.emit("error", err);
            }
          }
        } catch {
          // Ignore malformed JSON frame.
        }
      });

      ws.on("error", (err) => {
        if (!settled) {
          finishErr(new LanScreenStartError("ws_connect_failed", err.message || "无法连接手机视频流端口"));
        }
      });

      ws.on("close", (code) => {
        if (this.ws === ws) this.ws = null;
        this.streaming = false;
        if (!settled) {
          finishErr(new LanScreenStartError("ws_closed", `手机视频流连接已关闭 (${code})`));
          return;
        }
        if (this.running && code !== 4401 && code !== 1000) {
          this.scheduleReconnect();
        }
      });
    });
  }

  private scheduleReconnect(): void {
    if (!this.running || this.reconnectTimer) return;
    const delay = RECONNECT_DELAYS_MS[Math.min(this.reconnectAttempt, RECONNECT_DELAYS_MS.length - 1)];
    this.reconnectAttempt += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.running) return;
      void this.connectAndStart(false).catch(() => {
        if (this.running) this.scheduleReconnect();
      });
    }, delay);
    this.reconnectTimer.unref?.();
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private sendJson(obj: Record<string, unknown>): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      this.ws.send(JSON.stringify(obj), () => {});
    } catch {
      // Ignore transient write errors.
    }
  }
}
