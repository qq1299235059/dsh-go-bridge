import { execFile, spawn } from "node:child_process";
import { EventEmitter } from "node:events";
import { promisify } from "node:util";
import { findRishBinary } from "./adb-shizuku-check.js";

const execFileAsync = promisify(execFile);

export const QUALITY_PRESETS = {
  ultra: { id: "ultra", maxLongEdge: 1280, bitRate: 4_000_000, snapshot: false },
  balanced: { id: "balanced", maxLongEdge: 960, bitRate: 2_000_000, snapshot: false },
  "low-bandwidth": { id: "low-bandwidth", maxLongEdge: 640, bitRate: 800_000, snapshot: false },
  snapshot: { id: "snapshot", maxLongEdge: 960, bitRate: 0, snapshot: true },
};

const START_CODE_4 = Buffer.from([0x00, 0x00, 0x00, 0x01]);
const DEFAULT_WIDTH = 1080;
const DEFAULT_HEIGHT = 2400;
const DEFAULT_RESPAWN_MS = 165_000;
const DEFAULT_RISH_SNAPSHOT_INTERVAL_MS = 800;
const DEFAULT_TOOL_SNAPSHOT_INTERVAL_MS = 2000;
const SNAPSHOT_CACHE_TTL_MS = 1200;
const DEFAULT_SNAPSHOT_TIMEOUT_MS = 15_000;
const FAST_FAIL_THRESHOLD_MS = 4000;

/**
 * Round both dimensions down to multiples of 16 (min 160) while fitting inside
 * `maxLongEdge`, avoiding Android 13-15 QHD+ MediaCodec `err=-22`.
 */
export function computeAlignedSize(physW, physH, maxLongEdge = 960) {
  const w = Number.isFinite(physW) && physW > 0 ? physW : DEFAULT_WIDTH;
  const h = Number.isFinite(physH) && physH > 0 ? physH : DEFAULT_HEIGHT;
  const longEdge = Math.max(w, h);
  const scale = maxLongEdge > 0 && longEdge > maxLongEdge ? maxLongEdge / longEdge : 1;
  const align16 = (val) => Math.max(160, Math.floor(val / 16) * 16);
  return {
    width: align16(w * scale),
    height: align16(h * scale),
  };
}

/**
 * Shared 14-byte binary video packet encoder matching PC Bridge WebRoutes / ScreenCanvas:
 *   byte 0: kind (1 = scrcpy-config, 2 = scrcpy-frame, 3 = snapshot PNG)
 *   bytes 1..4: width uint32 BE
 *   bytes 5..8: height uint32 BE
 *   bytes 9..12: displayId uint32 BE
 *   byte 13: flags (bit 0 = keyframe)
 *   bytes 14..: payload
 */
export function encodeBinaryVideoFrame(pkt) {
  const header = Buffer.alloc(14);
  if (pkt.kind === "scrcpy-config") {
    header[0] = 1;
    header.writeUInt32BE((pkt.width ?? 0) >>> 0, 1);
    header.writeUInt32BE((pkt.height ?? 0) >>> 0, 5);
    header.writeUInt32BE((pkt.displayId ?? 0) >>> 0, 9);
    header[13] = 0;
  } else if (pkt.kind === "scrcpy-frame") {
    header[0] = 2;
    header.writeUInt32BE((pkt.width ?? 0) >>> 0, 1);
    header.writeUInt32BE((pkt.height ?? 0) >>> 0, 5);
    header.writeUInt32BE((pkt.displayId ?? 0) >>> 0, 9);
    header[13] = pkt.keyframe ? 1 : 0;
  } else {
    header[0] = 3;
    header.writeUInt32BE((pkt.width ?? 0) >>> 0, 1);
    header.writeUInt32BE((pkt.height ?? 0) >>> 0, 5);
    header.writeUInt32BE((pkt.displayId ?? 0) >>> 0, 9);
    header[13] = pkt.mimeType === "image/jpeg" ? 1 : pkt.mimeType === "image/webp" ? 2 : 0;
  }
  const payload = Buffer.isBuffer(pkt.data)
    ? pkt.data
    : Buffer.from(pkt.data.buffer, pkt.data.byteOffset, pkt.data.byteLength);
  return Buffer.concat([header, payload]);
}

/**
 * Find next Annex-B start code (`00 00 00 01` or `00 00 01`) at or after `fromIndex`.
 */
function findStartCode(buf, fromIndex) {
  const len = buf.length;
  for (let i = fromIndex; i <= len - 3; i++) {
    if (buf[i] === 0 && buf[i + 1] === 0) {
      if (buf[i + 2] === 1) {
        return { index: i, length: 3 };
      }
      if (i <= len - 4 && buf[i + 2] === 0 && buf[i + 3] === 1) {
        return { index: i, length: 4 };
      }
    }
  }
  return null;
}

/**
 * Splits an Annex-B H.264 byte stream (`0x00000001` / `0x000001`) into NALUs
 * normalized with 4-byte `00 00 00 01` start codes. Caches SPS (7) + PPS (8)
 * to emit `scrcpy-config`, and emits IDR (5) and non-IDR slice (1) frames.
 */
export class AnnexBNalSplitter extends EventEmitter {
  constructor({ width = 0, height = 0, displayId = 0 } = {}) {
    super();
    this.width = width;
    this.height = height;
    this.displayId = displayId;
    this.buffer = Buffer.alloc(0);
    this.sps = null;
    this.pps = null;
    this.configDirty = false;
  }

  setMetadata({ width, height, displayId } = {}) {
    if (typeof width === "number") this.width = width;
    if (typeof height === "number") this.height = height;
    if (typeof displayId === "number") this.displayId = displayId;
  }

  reset() {
    this.buffer = Buffer.alloc(0);
    this.sps = null;
    this.pps = null;
    this.configDirty = false;
  }

  push(chunk) {
    if (!chunk || chunk.length === 0) return [];
    const bufChunk = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    this.buffer = this.buffer.length === 0 ? bufChunk : Buffer.concat([this.buffer, bufChunk]);

    const emitted = [];
    const first = findStartCode(this.buffer, 0);
    if (!first) {
      // Retain at most 3 trailing zero bytes that could begin a split start code.
      if (this.buffer.length > 3) {
        this.buffer = this.buffer.subarray(this.buffer.length - 3);
      }
      return emitted;
    }

    let cur = first;
    while (true) {
      const next = findStartCode(this.buffer, cur.index + cur.length);
      if (!next) {
        if (cur.index > 0) {
          this.buffer = this.buffer.subarray(cur.index);
        }
        break;
      }
      const naluBody = this.buffer.subarray(cur.index + cur.length, next.index);
      if (naluBody.length > 0) {
        this.handleNaluBody(naluBody, emitted);
      }
      cur = next;
    }
    return emitted;
  }

  flush() {
    const emitted = [];
    const first = findStartCode(this.buffer, 0);
    if (first) {
      const body = this.buffer.subarray(first.index + first.length);
      if (body.length > 0) {
        this.handleNaluBody(body, emitted);
      }
    }
    this.buffer = Buffer.alloc(0);
    return emitted;
  }

  handleNaluBody(body, emitted) {
    const nalType = body[0] & 0x1f;
    const nal4 = Buffer.concat([START_CODE_4, body]);

    if (nalType === 7) {
      this.sps = nal4;
      this.configDirty = true;
      return;
    }

    if (nalType === 8) {
      this.pps = nal4;
      this.configDirty = true;
      if (this.sps && this.pps) {
        this.emitConfig(emitted);
      }
      return;
    }

    if (nalType === 5) {
      if (this.configDirty && this.sps && this.pps) {
        this.emitConfig(emitted);
      }
      this.emitPacket(
        {
          kind: "scrcpy-frame",
          codec: "h264",
          keyframe: true,
          displayId: this.displayId,
          data: nal4,
        },
        emitted
      );
      return;
    }

    if (nalType === 1) {
      this.emitPacket(
        {
          kind: "scrcpy-frame",
          codec: "h264",
          keyframe: false,
          displayId: this.displayId,
          data: nal4,
        },
        emitted
      );
    }
  }

  emitConfig(emitted) {
    this.configDirty = false;
    this.emitPacket(
      {
        kind: "scrcpy-config",
        codec: "h264",
        width: this.width,
        height: this.height,
        displayId: this.displayId,
        data: Buffer.concat([this.sps, this.pps]),
      },
      emitted
    );
  }

  emitPacket(pkt, emitted) {
    emitted.push(pkt);
    this.emit("packet", pkt);
    this.emit("frame", pkt);
  }
}

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function normalizePreset(preset) {
  if (preset === "auto" || !preset) return "balanced";
  return Object.prototype.hasOwnProperty.call(QUALITY_PRESETS, preset) ? preset : "balanced";
}

function shellSingleQuote(str) {
  return `'${String(str).replace(/'/g, `'\\''`)}'`;
}

function formatAndroidInputText(text) {
  // Android `input text` treats %s as space and requires shell escaping for special chars.
  const replaced = String(text).replace(/ /g, "%s");
  return shellSingleQuote(replaced);
}

function isPngBuffer(buf) {
  return (
    Buffer.isBuffer(buf) &&
    buf.length >= 24 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  );
}

function isJpegBuffer(buf) {
  return Buffer.isBuffer(buf) && buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8;
}

function isWebpBuffer(buf) {
  return (
    Buffer.isBuffer(buf) &&
    buf.length >= 12 &&
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  );
}

function readJpegSize(buf) {
  if (!isJpegBuffer(buf)) return null;
  let offset = 2;
  while (offset + 4 <= buf.length) {
    if (buf[offset] !== 0xff) {
      offset++;
      continue;
    }
    while (offset < buf.length && buf[offset] === 0xff) offset++;
    if (offset >= buf.length) break;
    const marker = buf[offset++];
    if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      continue;
    }
    if (offset + 2 > buf.length) break;
    const segLen = buf.readUInt16BE(offset);
    if (segLen < 2 || offset + segLen > buf.length) break;
    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);
    if (isSof && segLen >= 7) {
      const height = buf.readUInt16BE(offset + 3);
      const width = buf.readUInt16BE(offset + 5);
      if (width > 0 && height > 0) return { width, height };
    }
    offset += segLen;
  }
  return null;
}

export function detectImageInfo(buf) {
  if (isPngBuffer(buf)) {
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    return {
      mimeType: "image/png",
      width: width > 0 ? width : null,
      height: height > 0 ? height : null,
    };
  }
  if (isJpegBuffer(buf)) {
    const sz = readJpegSize(buf);
    return {
      mimeType: "image/jpeg",
      width: sz?.width ?? null,
      height: sz?.height ?? null,
    };
  }
  if (isWebpBuffer(buf)) {
    return { mimeType: "image/webp", width: null, height: null };
  }
  return null;
}

function decodeBase64Image(rawStr, fallbackMime = null) {
  if (typeof rawStr !== "string" || rawStr.length < 16) return null;
  const dataUrlMatch = /^data:(image\/[a-z0-9.+-]+);base64,/i.exec(rawStr);
  const raw = dataUrlMatch ? rawStr.slice(dataUrlMatch[0].length) : rawStr.trim();
  const buf = Buffer.from(raw, "base64");
  const info = detectImageInfo(buf);
  if (!info) return null;
  return {
    buffer: buf,
    mimeType: info.mimeType || dataUrlMatch?.[1]?.toLowerCase() || fallbackMime || "image/png",
    width: info.width,
    height: info.height,
  };
}

function parseDimensionsFromText(text) {
  if (typeof text !== "string" || !text) return null;
  const m = /(\d{2,4})\s*[×xX]\s*(\d{2,4})/.exec(text);
  if (!m) return null;
  const width = Number(m[1]);
  const height = Number(m[2]);
  if (width >= 100 && height >= 100) return { width, height };
  return null;
}

export function extractImageFromToolResult(res) {
  if (!res || res.ok === false) return null;

  let textHintSize = null;
  const scanArray = (arr) => {
    if (!Array.isArray(arr)) return null;
    for (const b of arr) {
      if (!b || typeof b !== "object") continue;
      if (b.type === "text" && typeof b.text === "string" && !textHintSize) {
        textHintSize = parseDimensionsFromText(b.text);
      }
      if (b.type === "image") {
        const direct = decodeBase64Image(b.data, b.mimeType || b.mediaType);
        if (direct) return direct;
        if (b.source && typeof b.source === "object") {
          const sourced = decodeBase64Image(b.source.data, b.source.media_type || b.source.mimeType);
          if (sourced) return sourced;
        }
      }
    }
    return null;
  };

  let found = scanArray(res.blocks);
  if (!found && res.value && typeof res.value === "object") {
    found = scanArray(res.value.content) || scanArray(res.value.blocks);
  }
  if (!found && typeof res.value === "string") {
    found = decodeBase64Image(res.value);
  }
  if (!found && res.value && typeof res.value === "object") {
    found =
      decodeBase64Image(res.value.data, res.value.mimeType || res.value.mediaType) ||
      decodeBase64Image(res.value.image, res.value.mimeType || res.value.mediaType);
  }
  if (!found) return null;

  if ((!found.width || !found.height) && textHintSize) {
    found.width = textHintSize.width;
    found.height = textHintSize.height;
  }
  return found;
}

/**
 * Zero-PC-ADB Shizuku screen streamer (`rish` + `/system/bin/screenrecord` H.264)
 * with automatic snapshot fallback and L2/L3 control execution.
 */
export class ShizukuScreenStreamer extends EventEmitter {
  constructor(options = {}) {
    super();
    this.toolProxy = options.toolProxy || null;
    this.logger = options.logger || null;
    this.findRish = options.findRish || (() => options.rishPath || findRishBinary());
    this.spawnFn = options.spawnFn || spawn;
    this.execFileFn = options.execFileFn || execFileAsync;
    this.respawnMs = Number.isFinite(options.respawnMs) ? options.respawnMs : DEFAULT_RESPAWN_MS;
    this.rishSnapshotIntervalMs = Number.isFinite(options.snapshotIntervalMs)
      ? options.snapshotIntervalMs
      : DEFAULT_RISH_SNAPSHOT_INTERVAL_MS;
    this.toolSnapshotIntervalMs = Number.isFinite(options.toolSnapshotIntervalMs)
      ? options.toolSnapshotIntervalMs
      : Number.isFinite(options.snapshotIntervalMs)
        ? options.snapshotIntervalMs
        : DEFAULT_TOOL_SNAPSHOT_INTERVAL_MS;

    this.quality = normalizePreset(options.quality);
    this.displayId = Number.isInteger(options.displayId) ? options.displayId : 0;
    this.physWidth = options.physWidth || DEFAULT_WIDTH;
    this.physHeight = options.physHeight || DEFAULT_HEIGHT;
    this.streamWidth = this.physWidth;
    this.streamHeight = this.physHeight;
    this.transport = this.findRish() ? "shizuku-snapshot" : "phone-tool-snapshot";
    this.running = false;
    this.lastConfigFrame = null;
    this.lastSnapshot = null; // { displayId, capturedAt, buffer, mimeType, width, height, transport, binaryFrame }
    this.inFlightCaptures = new Map(); // displayId -> Promise<shot>
    this.postControlRefreshTimer = null;

    this.videoProc = null;
    this.respawnTimer = null;
    this.snapshotTimer = null;
    this.snapshotBusy = false;
    this.controlShell = null;
    this.activePointers = new Map();
    this.splitter = new AnnexBNalSplitter({ displayId: this.displayId });
    this.generation = 0;

    this.splitter.on("packet", (pkt) => {
      const bin = encodeBinaryVideoFrame(pkt);
      if (pkt.kind === "scrcpy-config") {
        this.lastConfigFrame = bin;
      }
      this.emit("frame", bin, pkt);
    });
  }

  getStatus() {
    return {
      running: this.running,
      transport: this.transport,
      quality: this.quality,
      width: this.streamWidth,
      height: this.streamHeight,
      physWidth: this.physWidth,
      physHeight: this.physHeight,
      displayId: this.displayId,
    };
  }

  async detectPhysicalSize(rishBin) {
    if (!rishBin) return { width: this.physWidth, height: this.physHeight };
    try {
      const { stdout } = await this.execFileFn(rishBin, ["-c", "wm size"], {
        encoding: "utf8",
        timeout: 3000,
      });
      const text = String(stdout || "");
      const overrideMatch = /Override size:\s*(\d+)x(\d+)/i.exec(text);
      const physMatch = /Physical size:\s*(\d+)x(\d+)/i.exec(text);
      const anyMatch = overrideMatch || physMatch || /(\d+)x(\d+)/.exec(text);
      if (anyMatch) {
        const w = Number(anyMatch[1]);
        const h = Number(anyMatch[2]);
        if (w > 0 && h > 0) {
          this.physWidth = w;
          this.physHeight = h;
        }
      }
    } catch {
      // Keep fallback dimensions.
    }
    return { width: this.physWidth, height: this.physHeight };
  }

  async start() {
    if (this.running) return this.getStatus();
    this.running = true;
    await this.restartStream();
    return this.getStatus();
  }

  async stop() {
    this.running = false;
    this.generation++;
    this.stopVideoPipeline();
    this.stopControlShell();
    this.activePointers.clear();
    this.lastConfigFrame = null;
  }

  async setQuality(preset) {
    const next = normalizePreset(preset);
    if (next === this.quality && this.running) return this.getStatus();
    this.quality = next;
    if (this.running) {
      await this.restartStream();
    }
    return this.getStatus();
  }

  async setDisplay(displayId) {
    const next = Number.isInteger(displayId) && displayId >= 0 ? displayId : 0;
    if (next === this.displayId && this.running) return this.getStatus();
    this.displayId = next;
    this.activePointers.clear();
    if (this.running) {
      await this.restartStream();
    }
    return this.getStatus();
  }

  stopVideoPipeline() {
    if (this.respawnTimer) {
      clearTimeout(this.respawnTimer);
      this.respawnTimer = null;
    }
    if (this.snapshotTimer) {
      clearTimeout(this.snapshotTimer);
      this.snapshotTimer = null;
    }
    if (this.postControlRefreshTimer) {
      clearTimeout(this.postControlRefreshTimer);
      this.postControlRefreshTimer = null;
    }
    if (this.videoProc) {
      const proc = this.videoProc;
      this.videoProc = null;
      try {
        proc.removeAllListeners?.("exit");
        proc.removeAllListeners?.("close");
        proc.kill?.("SIGTERM");
      } catch {
        // Ignore.
      }
    }
  }

  stopControlShell() {
    if (this.controlShell) {
      const proc = this.controlShell;
      this.controlShell = null;
      try {
        proc.stdin?.end?.();
        proc.kill?.("SIGTERM");
      } catch {
        // Ignore.
      }
    }
  }

  async restartStream() {
    const gen = ++this.generation;
    this.stopVideoPipeline();
    this.lastConfigFrame = null;
    if (!this.running) return;

    const rishBin = this.findRish();
    if (rishBin) {
      await this.detectPhysicalSize(rishBin);
    }
    if (!this.running || gen !== this.generation) return;

    const profile = QUALITY_PRESETS[this.quality] || QUALITY_PRESETS.balanced;
    if (rishBin && !profile.snapshot) {
      this.startH264Stream(rishBin, profile, gen);
    } else {
      this.startSnapshotPolling(gen);
    }
  }

  startH264Stream(rishBin, profile, gen) {
    const { width, height } = computeAlignedSize(this.physWidth, this.physHeight, profile.maxLongEdge);
    this.streamWidth = width;
    this.streamHeight = height;
    this.transport = "shizuku-h264";
    this.splitter.reset();
    this.splitter.setMetadata({ width, height, displayId: this.displayId });

    const displayFlag = this.displayId > 0 ? ` --display-id=${this.displayId}` : "";
    const cmd = `/system/bin/screenrecord --output-format=h264 --size=${width}x${height} --bit-rate=${profile.bitRate}${displayFlag} -`;

    let proc;
    try {
      proc = this.spawnFn(rishBin, ["-c", cmd], { stdio: ["ignore", "pipe", "pipe"] });
    } catch {
      this.startSnapshotPolling(gen);
      return;
    }

    this.videoProc = proc;
    const startedAt = Date.now();
    let gotBytes = false;

    this.emitStatus();

    proc.stdout?.on("data", (chunk) => {
      if (!this.running || gen !== this.generation || this.videoProc !== proc) return;
      if (chunk && chunk.length > 0) gotBytes = true;
      this.splitter.push(chunk);
    });

    const handleExit = (code) => {
      if (!this.running || gen !== this.generation || this.videoProc !== proc) return;
      this.videoProc = null;
      if (this.respawnTimer) {
        clearTimeout(this.respawnTimer);
        this.respawnTimer = null;
      }
      this.splitter.flush();

      const elapsed = Date.now() - startedAt;
      if (!gotBytes || elapsed < FAST_FAIL_THRESHOLD_MS || (code !== 0 && code !== null)) {
        this.logger?.warn?.(
          `[shizuku-screen-streamer] screenrecord exited quickly (code=${code}, elapsed=${elapsed}ms), falling back to snapshot polling`
        );
        this.startSnapshotPolling(gen);
        return;
      }
      // Unexpected mid-stream exit after healthy run: respawn H.264 stream.
      this.startH264Stream(rishBin, profile, gen);
    };

    proc.once?.("exit", handleExit);
    proc.once?.("error", () => handleExit(1));

    // Auto-respawn seamlessly before Android's 180s screenrecord limit.
    this.respawnTimer = setTimeout(() => {
      if (!this.running || gen !== this.generation || this.videoProc !== proc) return;
      const oldProc = proc;
      this.videoProc = null;
      try {
        oldProc.removeAllListeners?.("exit");
        oldProc.kill?.("SIGTERM");
      } catch {
        // Ignore.
      }
      this.splitter.flush();
      this.startH264Stream(rishBin, profile, gen);
    }, this.respawnMs);
    this.respawnTimer.unref?.();
  }

  startSnapshotPolling(gen) {
    if (!this.running || gen !== this.generation) return;
    this.stopVideoPipeline();
    const hasRish = Boolean(this.findRish());
    this.transport = hasRish ? "shizuku-snapshot" : "phone-tool-snapshot";
    this.streamWidth = this.physWidth;
    this.streamHeight = this.physHeight;
    this.emit("status", {
      ...this.getStatus(),
      detail: hasRish
        ? "Shizuku rish 静帧模式"
        : "未检测到 Shizuku rish，当前经 dsh-Go 手机通道静帧回传（配置 rish 或插 USB 可升级流畅 H.264 视频流）",
    });

    void this.pollSnapshotLoop(gen);
  }

  scheduleNextSnapshot(gen, delayMs) {
    if (!this.running || gen !== this.generation) return;
    if (this.snapshotTimer) {
      clearTimeout(this.snapshotTimer);
      this.snapshotTimer = null;
    }
    this.snapshotTimer = setTimeout(() => {
      this.snapshotTimer = null;
      if (this.running && gen === this.generation) {
        void this.pollSnapshotLoop(gen);
      }
    }, delayMs);
    this.snapshotTimer.unref?.();
  }

  async pollSnapshotLoop(gen) {
    if (this.snapshotBusy || !this.running || gen !== this.generation) return;
    this.snapshotBusy = true;
    let nextDelay = this.findRish() ? this.rishSnapshotIntervalMs : this.toolSnapshotIntervalMs;
    try {
      const shot = await this.captureSnapshot(this.displayId, { fresh: true });
      if (!this.running || gen !== this.generation) return;
      if (shot.transport && shot.transport !== this.transport) {
        this.transport = shot.transport;
        this.emitStatus();
      }
      if (shot.width > 0 && shot.height > 0) {
        this.streamWidth = shot.width;
        this.streamHeight = shot.height;
      }
      this.emit("frame", shot.binaryFrame, shot.packet);
      nextDelay = shot.transport === "shizuku-snapshot" ? this.rishSnapshotIntervalMs : this.toolSnapshotIntervalMs;
    } catch (err) {
      this.emit("status", {
        ...this.getStatus(),
        level: "warn",
        detail: err instanceof Error ? err.message : String(err),
      });
      nextDelay = Math.max(nextDelay, 2500);
    } finally {
      this.snapshotBusy = false;
    }
    this.scheduleNextSnapshot(gen, nextDelay);
  }

  triggerPostControlRefresh() {
    if (!this.running || this.transport === "shizuku-h264") return;
    const gen = this.generation;
    if (this.postControlRefreshTimer) clearTimeout(this.postControlRefreshTimer);
    this.postControlRefreshTimer = setTimeout(() => {
      this.postControlRefreshTimer = null;
      if (this.running && gen === this.generation) {
        void this.pollSnapshotLoop(gen);
      }
    }, 260);
    this.postControlRefreshTimer.unref?.();
  }

  emitStatus() {
    this.emit("status", this.getStatus());
  }

  buildScreenToolArgs(targetDisplay) {
    const defs = this.toolProxy?.listDefinitions?.() ?? [];
    const def = defs.find((d) => d.name === "mcp__phone__screen");
    const props = def?.parameters?.properties;
    if (props && typeof props === "object" && Object.prototype.hasOwnProperty.call(props, "displayId")) {
      return { displayId: targetDisplay };
    }
    return {};
  }

  async captureSnapshot(displayId = this.displayId, options = {}) {
    const targetDisplay = Number.isInteger(displayId) && displayId >= 0 ? displayId : 0;
    const fresh = Boolean(options.fresh);
    const timeoutMs = Number.isFinite(options.timeoutMs)
      ? clamp(Math.round(options.timeoutMs), 2000, 30_000)
      : DEFAULT_SNAPSHOT_TIMEOUT_MS;

    // Return cached frame immediately if fresh enough and caller didn't force a new capture
    if (
      !fresh &&
      this.lastSnapshot &&
      this.lastSnapshot.displayId === targetDisplay &&
      Date.now() - this.lastSnapshot.capturedAt <= SNAPSHOT_CACHE_TTL_MS
    ) {
      return this.lastSnapshot;
    }

    // Single-flight deduplication: share an in-flight capture for the same displayId
    let pending = this.inFlightCaptures.get(targetDisplay);
    if (!pending) {
      pending = this.captureSnapshotInternal(targetDisplay, timeoutMs).finally(() => {
        if (this.inFlightCaptures.get(targetDisplay) === pending) {
          this.inFlightCaptures.delete(targetDisplay);
        }
      });
      this.inFlightCaptures.set(targetDisplay, pending);
    }

    let timer = null;
    try {
      return await Promise.race([
        pending,
        new Promise((_, reject) => {
          timer = setTimeout(() => {
            reject(
              Object.assign(new Error(`手机截屏超时 (${timeoutMs}ms, displayId=${targetDisplay})`), {
                status: 504,
                code: "snapshot_timeout",
              })
            );
          }, timeoutMs);
          timer.unref?.();
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async captureSnapshotInternal(targetDisplay, timeoutMs) {
    const rishBin = this.findRish();
    if (rishBin) {
      try {
        const cmd = targetDisplay > 0 ? `screencap -d ${targetDisplay} -p` : "screencap -p";
        const { stdout } = await this.execFileFn(rishBin, ["-c", cmd], {
          encoding: "buffer",
          maxBuffer: 25 * 1024 * 1024,
          timeout: Math.min(timeoutMs, 10_000),
        });
        const buf = Buffer.isBuffer(stdout) ? stdout : Buffer.from(stdout || "");
        const info = detectImageInfo(buf);
        if (info) {
          return this.recordSnapshot({
            buffer: buf,
            mimeType: info.mimeType,
            width: info.width ?? this.streamWidth,
            height: info.height ?? this.streamHeight,
            displayId: targetDisplay,
            transport: "shizuku-snapshot",
          });
        }
      } catch {
        // Fall through to mcp__phone__screen.
      }
    }

    if (this.toolProxy && typeof this.toolProxy.executeTool === "function") {
      const abortCtrl = new AbortController();
      const t = setTimeout(() => abortCtrl.abort(new Error("snapshot_timeout")), timeoutMs);
      t.unref?.();
      try {
        const toolArgs = this.buildScreenToolArgs(targetDisplay);
        const res = await this.toolProxy.executeTool("mcp__phone__screen", toolArgs, {
          signal: abortCtrl.signal,
        });
        const img = extractImageFromToolResult(res);
        if (img) {
          return this.recordSnapshot({
            buffer: img.buffer,
            mimeType: img.mimeType,
            width: img.width ?? this.streamWidth,
            height: img.height ?? this.streamHeight,
            displayId: targetDisplay,
            transport: "phone-tool-snapshot",
          });
        }
        throw Object.assign(
          new Error(res?.error?.message || "mcp__phone__screen returned no valid PNG/JPEG/WebP image"),
          { status: 502, code: "snapshot_empty" }
        );
      } finally {
        clearTimeout(t);
      }
    }

    throw Object.assign(
      new Error("No snapshot transport available (neither rish nor mcp__phone__screen)"),
      { status: 503, code: "snapshot_unavailable" }
    );
  }

  recordSnapshot({ buffer, mimeType, width, height, displayId, transport }) {
    const w = width > 0 ? width : this.streamWidth;
    const h = height > 0 ? height : this.streamHeight;
    if (w > 0 && h > 0) {
      this.streamWidth = w;
      this.streamHeight = h;
    }
    const packet = {
      kind: "snapshot",
      mimeType,
      width: w,
      height: h,
      displayId,
      data: buffer,
    };
    const shot = {
      buffer,
      mimeType,
      width: w,
      height: h,
      displayId,
      transport,
      capturedAt: Date.now(),
      packet,
      binaryFrame: encodeBinaryVideoFrame(packet),
    };
    this.lastSnapshot = shot;
    return shot;
  }

  async captureSnapshotPng(displayId = this.displayId) {
    const shot = await this.captureSnapshot(displayId);
    return shot.buffer;
  }

  mapCoords(cmd) {
    const rawX = Number(cmd.x) || 0;
    const rawY = Number(cmd.y) || 0;
    const w = Number(cmd.width);
    const h = Number(cmd.height);
    if (w > 0 && h > 0 && this.physWidth > 0 && this.physHeight > 0 && (w !== this.physWidth || h !== this.physHeight)) {
      return {
        x: clamp(Math.round((rawX / w) * this.physWidth), 0, this.physWidth - 1),
        y: clamp(Math.round((rawY / h) * this.physHeight), 0, this.physHeight - 1),
      };
    }
    return {
      x: Math.max(0, Math.round(rawX)),
      y: Math.max(0, Math.round(rawY)),
    };
  }

  ensureControlShell(rishBin) {
    if (this.controlShell && this.controlShell.stdin && !this.controlShell.stdin.destroyed) {
      return this.controlShell;
    }
    const proc = this.spawnFn(rishBin, [], { stdio: ["pipe", "ignore", "pipe"] });
    const cleanup = () => {
      if (this.controlShell === proc) {
        this.controlShell = null;
      }
    };
    proc.once?.("exit", cleanup);
    proc.once?.("error", cleanup);
    proc.stdin?.once?.("error", cleanup);
    this.controlShell = proc;
    return proc;
  }

  writeRishCommand(rishBin, shellLine) {
    const proc = this.ensureControlShell(rishBin);
    if (!proc?.stdin || proc.stdin.destroyed) {
      throw new Error("rish control pipe unavailable");
    }
    proc.stdin.write(`${shellLine}\n`);
  }

  hasTool(name) {
    if (!this.toolProxy || typeof this.toolProxy.listDefinitions !== "function") return false;
    return this.toolProxy.listDefinitions().some((d) => d.name === name);
  }

  async sendControl(cmd) {
    if (!cmd || typeof cmd !== "object") {
      return { ok: false, code: "invalid_command", message: "Control command must be an object" };
    }
    const targetDisplay = Number.isInteger(cmd.displayId) && cmd.displayId >= 0 ? cmd.displayId : this.displayId;
    const inputPrefix = targetDisplay > 0 ? `input -d ${targetDisplay}` : "input";
    const rishBin = this.findRish();

    // Pointer state tracking shared between L2 and L3
    if (cmd.type === "touch-down") {
      const pointerId = cmd.pointerId ?? 0;
      const mapped = this.mapCoords(cmd);
      this.activePointers.set(pointerId, {
        rawX: Number(cmd.x) || 0,
        rawY: Number(cmd.y) || 0,
        physX: mapped.x,
        physY: mapped.y,
        at: Date.now(),
      });
      return { ok: true, transport: rishBin ? "l2-rish" : "l3-tool", buffered: true };
    }

    if (cmd.type === "touch-move") {
      return { ok: true, transport: rishBin ? "l2-rish" : "l3-tool", buffered: true };
    }

    if (cmd.type === "touch-up") {
      const pointerId = cmd.pointerId ?? 0;
      const down = this.activePointers.get(pointerId);
      this.activePointers.delete(pointerId);
      const mapped = this.mapCoords(cmd);
      const rawX = Number(cmd.x) || 0;
      const rawY = Number(cmd.y) || 0;
      const dist = down ? Math.hypot(rawX - down.rawX, rawY - down.rawY) : 0;
      const dur = down ? Math.max(0, Date.now() - down.at) : 0;

      if (rishBin) {
        if (!down || (dist < 12 && dur < 450)) {
          this.writeRishCommand(rishBin, `${inputPrefix} tap ${mapped.x} ${mapped.y}`);
        } else if (dist < 12) {
          this.writeRishCommand(
            rishBin,
            `${inputPrefix} swipe ${down.physX} ${down.physY} ${mapped.x} ${mapped.y} 600`
          );
        } else {
          const swipeDur = clamp(Math.round(dur), 80, 1200);
          this.writeRishCommand(
            rishBin,
            `${inputPrefix} swipe ${down.physX} ${down.physY} ${mapped.x} ${mapped.y} ${swipeDur}`
          );
        }
        return { ok: true, transport: "l2-rish" };
      }

      // L3 fallback
      if (down && dist >= 12) {
        const swipeDur = clamp(Math.round(dur), 80, 1200);
        return this.execL3Tool("mcp__phone__swipe", {
          x1: down.physX,
          y1: down.physY,
          x2: mapped.x,
          y2: mapped.y,
          duration: swipeDur,
          displayId: targetDisplay,
        });
      }
      return this.execL3Tap(mapped.x, mapped.y, targetDisplay);
    }

    if (cmd.type === "scroll") {
      const mapped = this.mapCoords(cmd);
      const dx = Math.round((Number(cmd.deltaX) || 0) * 240);
      const dy = Math.round((Number(cmd.deltaY) || 0) * 240);
      const x2 = Math.max(0, mapped.x + dx);
      const y2 = Math.max(0, mapped.y + dy);
      if (rishBin) {
        this.writeRishCommand(rishBin, `${inputPrefix} swipe ${mapped.x} ${mapped.y} ${x2} ${y2} 180`);
        return { ok: true, transport: "l2-rish" };
      }
      return this.execL3Tool("mcp__phone__swipe", {
        x1: mapped.x,
        y1: mapped.y,
        x2,
        y2,
        duration: 180,
        displayId: targetDisplay,
      });
    }

    if (cmd.type === "key") {
      if (cmd.action === "up") return { ok: true, skipped: true };
      const keyArg = String(cmd.keyCode ?? "");
      if (!/^[a-zA-Z0-9_]+$/.test(keyArg)) {
        return { ok: false, code: "invalid_key", message: "Invalid keyCode" };
      }
      if (rishBin) {
        this.writeRishCommand(rishBin, `${inputPrefix} keyevent ${keyArg}`);
        return { ok: true, transport: "l2-rish" };
      }
      return this.execL3Tool("mcp__phone__key", {
        key: cmd.keyCode,
        keyCode: cmd.keyCode,
        displayId: targetDisplay,
      });
    }

    if (cmd.type === "text" || cmd.type === "clipboard-set") {
      const text = typeof cmd.text === "string" ? cmd.text : "";
      if (!text) return { ok: true, skipped: true };
      const hasNonAscii = /[^\x20-\x7e]/.test(text);
      if (hasNonAscii || !rishBin) {
        if (this.hasTool("mcp__phone__type") || !rishBin) {
          return this.execL3Tool("mcp__phone__type", { text, displayId: targetDisplay });
        }
      }
      this.writeRishCommand(rishBin, `${inputPrefix} text ${formatAndroidInputText(text)}`);
      return { ok: true, transport: "l2-rish" };
    }

    if (cmd.type === "screen-power") {
      if (rishBin) {
        this.writeRishCommand(rishBin, `${inputPrefix} keyevent KEYCODE_POWER`);
        return { ok: true, transport: "l2-rish" };
      }
      return this.execL3Tool("mcp__phone__key", {
        key: "KEYCODE_POWER",
        keyCode: 26,
        displayId: targetDisplay,
      });
    }

    if (cmd.type === "adb-action") {
      const params = cmd.params && typeof cmd.params === "object" ? cmd.params : {};
      if (cmd.action === "tap") {
        const x = Math.max(0, Math.round(Number(params.x) || 0));
        const y = Math.max(0, Math.round(Number(params.y) || 0));
        if (rishBin) {
          this.writeRishCommand(rishBin, `${inputPrefix} tap ${x} ${y}`);
          return { ok: true, transport: "l2-rish" };
        }
        return this.execL3Tap(x, y, targetDisplay);
      }
      if (cmd.action === "swipe") {
        const x1 = Math.max(0, Math.round(Number(params.x1) || 0));
        const y1 = Math.max(0, Math.round(Number(params.y1) || 0));
        const x2 = Math.max(0, Math.round(Number(params.x2) || 0));
        const y2 = Math.max(0, Math.round(Number(params.y2) || 0));
        const dur = clamp(Math.round(Number(params.durationMs) || 300), 50, 5000);
        if (rishBin) {
          this.writeRishCommand(rishBin, `${inputPrefix} swipe ${x1} ${y1} ${x2} ${y2} ${dur}`);
          return { ok: true, transport: "l2-rish" };
        }
        return this.execL3Tool("mcp__phone__swipe", {
          x1,
          y1,
          x2,
          y2,
          duration: dur,
          displayId: targetDisplay,
        });
      }
      if (cmd.action === "keyevent") {
        const keyArg = String(params.keyCode ?? "");
        if (!/^[a-zA-Z0-9_]+$/.test(keyArg)) {
          return { ok: false, code: "invalid_key", message: "Invalid keyCode" };
        }
        if (rishBin) {
          this.writeRishCommand(rishBin, `${inputPrefix} keyevent ${keyArg}`);
          return { ok: true, transport: "l2-rish" };
        }
        return this.execL3Tool("mcp__phone__key", {
          key: params.keyCode,
          keyCode: params.keyCode,
          displayId: targetDisplay,
        });
      }
      if (cmd.action === "text") {
        const text = typeof params.text === "string" ? params.text : "";
        if (/[^\x20-\x7e]/.test(text) || !rishBin) {
          return this.execL3Tool("mcp__phone__type", { text, displayId: targetDisplay });
        }
        this.writeRishCommand(rishBin, `${inputPrefix} text ${formatAndroidInputText(text)}`);
        return { ok: true, transport: "l2-rish" };
      }
      if (cmd.action === "launch") {
        const pkg = String(params.packageName || "");
        if (!/^[a-zA-Z0-9._]+$/.test(pkg)) {
          return { ok: false, code: "invalid_package", message: "Invalid packageName" };
        }
        if (rishBin) {
          this.writeRishCommand(rishBin, `monkey -p ${pkg} -c android.intent.category.LAUNCHER 1`);
          return { ok: true, transport: "l2-rish" };
        }
        return { ok: false, code: "rish_unavailable", message: "Launch requires rish" };
      }
    }

    return { ok: false, code: "unsupported_command", message: `Unsupported control type: ${cmd.type}` };
  }

  async execL3Tap(x, y, displayId) {
    if (!this.toolProxy || typeof this.toolProxy.executeTool !== "function") {
      return { ok: false, code: "control_unavailable", message: "No rish or phone toolProxy available" };
    }
    if (this.hasTool("mcp__phone__tap_xy")) {
      const res = await this.toolProxy.executeTool("mcp__phone__tap_xy", { x, y, displayId });
      return { ok: Boolean(res?.ok), transport: "l3-tool", ...(res?.error ? { error: res.error } : {}) };
    }
    const res = await this.toolProxy.executeTool("mcp__phone__tap", { x, y, displayId });
    return { ok: Boolean(res?.ok), transport: "l3-tool", ...(res?.error ? { error: res.error } : {}) };
  }

  async execL3Tool(toolName, args) {
    if (!this.toolProxy || typeof this.toolProxy.executeTool !== "function") {
      return { ok: false, code: "control_unavailable", message: "No rish or phone toolProxy available" };
    }
    const res = await this.toolProxy.executeTool(toolName, args);
    return {
      ok: Boolean(res?.ok),
      transport: "l3-tool",
      ...(res?.error ? { code: res.error.code, message: res.error.message, error: res.error } : {}),
    };
  }
}
