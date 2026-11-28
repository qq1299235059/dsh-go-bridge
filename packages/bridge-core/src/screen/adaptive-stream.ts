import { EventEmitter } from "node:events";
import type { AdaptiveStreamState, QualityMode, QualityPreset, QualityProfile, TelemetrySample } from "../types.js";

export const QUALITY_ORDER: readonly QualityPreset[] = [
  "ultra",
  "balanced",
  "low-bandwidth",
  "snapshot",
] as const;

export const QUALITY_PROFILES: Record<QualityPreset, QualityProfile> = {
  ultra: {
    id: "ultra",
    label: "超清 60fps",
    shortLabel: "超清",
    transport: "scrcpy",
    maxSize: 1080,
    maxFps: 60,
    bitRate: 8_000_000,
  },
  balanced: {
    id: "balanced",
    label: "均衡 30fps",
    shortLabel: "均衡",
    transport: "scrcpy",
    maxSize: 720,
    maxFps: 30,
    bitRate: 2_500_000,
  },
  "low-bandwidth": {
    id: "low-bandwidth",
    label: "跨网省流",
    shortLabel: "省流",
    transport: "scrcpy",
    maxSize: 540,
    maxFps: 15,
    bitRate: 800_000,
  },
  snapshot: {
    id: "snapshot",
    label: "静态帧兜底",
    shortLabel: "静态帧",
    transport: "snapshot",
    maxSize: 720,
    maxFps: 2,
    bitRate: 0,
    snapshotIntervalMs: 800,
  },
};

export interface AdaptiveThresholds {
  /** RTT thresholds (ms) mapping to ultra -> balanced -> low-bandwidth -> snapshot */
  balancedRttMs: number;
  lowBandwidthRttMs: number;
  snapshotRttMs: number;
  /** Consecutive degraded samples required before auto-downgrade */
  downgradeStreak: number;
  /** Consecutive healthy samples required before auto-upgrade (hysteresis) */
  upgradeStreak: number;
}

const DEFAULT_THRESHOLDS: AdaptiveThresholds = {
  balancedRttMs: 20,
  lowBandwidthRttMs: 65,
  snapshotRttMs: 220,
  downgradeStreak: 3,
  upgradeStreak: 8,
};

/**
 * 4-tier adaptive streaming controller supporting both automatic cross-network
 * degradation with hysteresis and instant manual preset override.
 */
export class AdaptiveStreamController extends EventEmitter {
  private mode: QualityMode;
  private activePreset: QualityPreset;
  private lastRttMs: number | null = null;
  private reason: string | null = null;
  private changedAt: number = Date.now();
  private degradeStreak = 0;
  private recoverStreak = 0;
  private readonly thresholds: AdaptiveThresholds;

  constructor(
    initialMode: QualityMode = "auto",
    initialPreset: QualityPreset = "balanced",
    thresholds: Partial<AdaptiveThresholds> = {}
  ) {
    super();
    this.thresholds = { ...DEFAULT_THRESHOLDS, ...thresholds };
    this.mode = initialMode;
    this.activePreset = initialMode === "auto" ? initialPreset : initialMode;
  }

  getState(): AdaptiveStreamState {
    return {
      mode: this.mode,
      activePreset: this.activePreset,
      profile: QUALITY_PROFILES[this.activePreset],
      lastRttMs: this.lastRttMs,
      reason: this.reason,
      changedAt: this.changedAt,
    };
  }

  /** User manual override (`auto` re-enables adaptive selection; explicit preset locks it). */
  setMode(nextMode: QualityMode, now = Date.now()): boolean {
    const prevMode = this.mode;
    const prevPreset = this.activePreset;
    this.mode = nextMode;
    this.degradeStreak = 0;
    this.recoverStreak = 0;
    if (nextMode !== "auto") {
      this.activePreset = nextMode;
      this.reason = `已手动锁定「${QUALITY_PROFILES[nextMode].label}」`;
    } else {
      this.reason = "已开启自动跨网自适应";
    }
    const changed = prevMode !== this.mode || prevPreset !== this.activePreset;
    if (changed) {
      this.changedAt = now;
      this.emit("change", this.getState());
    }
    return prevPreset !== this.activePreset;
  }

  /** Suggest an initial preset based on connection transport before RTT samples arrive. */
  hintTransport(transport: "usb" | "wireless" | "remote", now = Date.now()): boolean {
    if (this.mode !== "auto") return false;
    const target: QualityPreset =
      transport === "usb" ? "ultra" : transport === "wireless" ? "balanced" : "low-bandwidth";
    if (target === this.activePreset) return false;
    this.activePreset = target;
    this.reason =
      transport === "usb"
        ? "USB 直连，默认启用超清 60fps"
        : transport === "wireless"
          ? "无线局域网连接，默认启用均衡 30fps"
          : "检测到跨网连接，默认启用跨网省流档";
    this.changedAt = now;
    this.emit("change", this.getState());
    return true;
  }

  /** Record live link telemetry; returns true when active streaming preset actually changed. */
  recordTelemetry(sample: TelemetrySample, now = Date.now()): boolean {
    this.lastRttMs = Math.round(sample.rttMs);

    // Immediate fallback on scrcpy encoder/server failure regardless of streak.
    if (sample.scrcpyFailed) {
      if (this.activePreset !== "snapshot") {
        this.activePreset = "snapshot";
        this.degradeStreak = 0;
        this.recoverStreak = 0;
        this.reason = "Scrcpy 编码器不可用，已自动降级为「静态帧兜底」";
        this.changedAt = now;
        this.emit("change", this.getState());
        return true;
      }
      return false;
    }

    if (this.mode !== "auto") {
      return false;
    }

    const desired = this.classifyDesiredPreset(sample);
    const currentIdx = QUALITY_ORDER.indexOf(this.activePreset);
    const desiredIdx = QUALITY_ORDER.indexOf(desired);

    if (desiredIdx > currentIdx) {
      this.degradeStreak++;
      this.recoverStreak = 0;
      if (this.degradeStreak >= this.thresholds.downgradeStreak) {
        const nextPreset = QUALITY_ORDER[Math.min(currentIdx + 1, QUALITY_ORDER.length - 1)];
        this.activePreset = nextPreset;
        this.degradeStreak = 0;
        this.reason = `检测到高延迟 (${this.lastRttMs}ms)，已自动降至「${QUALITY_PROFILES[nextPreset].label}」`;
        this.changedAt = now;
        this.emit("change", this.getState());
        return true;
      }
    } else if (desiredIdx < currentIdx) {
      this.recoverStreak++;
      this.degradeStreak = 0;
      if (this.recoverStreak >= this.thresholds.upgradeStreak) {
        const nextPreset = QUALITY_ORDER[Math.max(currentIdx - 1, 0)];
        this.activePreset = nextPreset;
        this.recoverStreak = 0;
        this.reason = `网络稳定 (${this.lastRttMs}ms)，已平滑升至「${QUALITY_PROFILES[nextPreset].label}」`;
        this.changedAt = now;
        this.emit("change", this.getState());
        return true;
      }
    } else {
      this.degradeStreak = 0;
      this.recoverStreak = 0;
    }

    return false;
  }

  private classifyDesiredPreset(sample: TelemetrySample): QualityPreset {
    const rtt = sample.rttMs;
    const heavyDrop = (sample.droppedFrames ?? 0) >= 8 || (sample.decodeQueueDepth ?? 0) >= 6;
    if (rtt >= this.thresholds.snapshotRttMs) return "snapshot";
    if (rtt >= this.thresholds.lowBandwidthRttMs || heavyDrop) return "low-bandwidth";
    if (rtt >= this.thresholds.balancedRttMs) return "balanced";
    return "ultra";
  }
}
