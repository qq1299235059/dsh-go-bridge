const AUDIO_PACKET_KIND = 5;
const TARGET_JITTER_SEC = 0.04;
const MAX_LAG_SEC = 0.25;

export interface PcmAudioPlayerOptions {
  onNeedsUnlockChange?: (needsUnlock: boolean) => void;
}

/**
 * Ultra-low-latency Web Audio API player for scrcpy raw 16-bit LE interleaved PCM (`kind = 5`).
 * - Decodes raw PCM directly with zero codec/WebCodecs AudioDecoder quirks across all browsers.
 * - Uses jitter-bounded Web Audio scheduling (40ms target buffer, drops stale frames beyond 250ms)
 *   so audio stays lip-synced with video and never accumulates lag when tabs are backgrounded.
 * - Handles browser Autoplay Policy cleanly via `unlock()` and `onNeedsUnlockChange`.
 */
export class PcmAudioPlayer {
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  private nextPlayTime = 0;
  private enabled = false;
  private needsUnlock = false;
  private disposed = false;
  private readonly onNeedsUnlockChange?: (needsUnlock: boolean) => void;

  constructor(options: PcmAudioPlayerOptions = {}) {
    this.onNeedsUnlockChange = options.onNeedsUnlockChange;
  }

  private setNeedsUnlock(next: boolean): void {
    if (this.needsUnlock === next) return;
    this.needsUnlock = next;
    this.onNeedsUnlockChange?.(next);
  }

  private ensureContext(sampleRate = 48000): AudioContext | null {
    if (this.disposed || typeof window === "undefined") return null;
    if (this.ctx && this.ctx.state !== "closed") return this.ctx;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      const ctx = new AudioCtx({ sampleRate, latencyHint: "interactive" });
      const gain = ctx.createGain();
      gain.gain.value = this.enabled ? 1 : 0;
      gain.connect(ctx.destination);
      ctx.addEventListener("statechange", () => {
        if (this.disposed) return;
        this.setNeedsUnlock(this.enabled && ctx.state === "suspended");
      });
      this.ctx = ctx;
      this.gain = gain;
      this.nextPlayTime = 0;
      return ctx;
    } catch {
      return null;
    }
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.nextPlayTime = 0;
      if (this.gain && this.ctx && this.ctx.state !== "closed") {
        try {
          this.gain.gain.setValueAtTime(0, this.ctx.currentTime);
        } catch {
          this.gain.gain.value = 0;
        }
      }
      this.setNeedsUnlock(false);
      return;
    }

    if (this.gain && this.ctx && this.ctx.state !== "closed") {
      try {
        this.gain.gain.setValueAtTime(1, this.ctx.currentTime);
      } catch {
        this.gain.gain.value = 1;
      }
      if (this.ctx.state === "suspended") {
        this.setNeedsUnlock(true);
      }
    }
  }

  /** Call inside a user click/pointer gesture to satisfy browser Autoplay Policy. */
  async unlock(): Promise<boolean> {
    if (this.disposed) return false;
    const ctx = this.ensureContext(48000);
    if (!ctx) return false;
    if (ctx.state === "suspended") {
      try {
        await ctx.resume();
      } catch {
        // Browser still requires user interaction.
      }
    }
    const unlocked = ctx.state === "running";
    this.setNeedsUnlock(this.enabled && !unlocked);
    return unlocked;
  }

  /** Feed a raw binary WS frame; non-audio frames are ignored in O(1). */
  feedFrame(buf: ArrayBuffer): void {
    if (this.disposed || !this.enabled || buf.byteLength <= 14) return;
    const view = new DataView(buf);
    if (view.getUint8(0) !== AUDIO_PACKET_KIND) return;

    const sampleRate = view.getUint32(1, false) || 48000;
    const channels = Math.max(1, Math.min(2, view.getUint32(5, false) || 2));
    const pcmBytes = buf.byteLength - 14;
    const bytesPerFrame = channels * 2;
    const frameCount = Math.floor(pcmBytes / bytesPerFrame);
    if (frameCount <= 0) return;

    const ctx = this.ensureContext(sampleRate);
    if (!ctx || !this.gain) return;

    if (ctx.state === "suspended") {
      this.setNeedsUnlock(true);
      return;
    }

    const now = ctx.currentTime;
    if (this.nextPlayTime > now + MAX_LAG_SEC) {
      // Drop stale packet instead of building multi-second latency
      return;
    }
    if (this.nextPlayTime < now + 0.005) {
      this.nextPlayTime = now + TARGET_JITTER_SEC;
    }

    const audioBuf = ctx.createBuffer(channels, frameCount, sampleRate);
    if (channels === 2) {
      const left = audioBuf.getChannelData(0);
      const right = audioBuf.getChannelData(1);
      let offset = 14;
      for (let i = 0; i < frameCount; i++) {
        left[i] = view.getInt16(offset, true) / 32768;
        right[i] = view.getInt16(offset + 2, true) / 32768;
        offset += 4;
      }
    } else {
      const ch0 = audioBuf.getChannelData(0);
      let offset = 14;
      for (let i = 0; i < frameCount; i++) {
        ch0[i] = view.getInt16(offset, true) / 32768;
        offset += 2;
      }
    }

    const src = ctx.createBufferSource();
    src.buffer = audioBuf;
    src.connect(this.gain);
    try {
      src.start(this.nextPlayTime);
      this.nextPlayTime += frameCount / sampleRate;
    } catch {
      this.nextPlayTime = 0;
    }
  }

  dispose(): void {
    this.disposed = true;
    this.enabled = false;
    this.nextPlayTime = 0;
    this.setNeedsUnlock(false);
    const ctx = this.ctx;
    this.ctx = null;
    this.gain = null;
    if (ctx && ctx.state !== "closed") {
      void ctx.close().catch(() => {});
    }
  }
}
