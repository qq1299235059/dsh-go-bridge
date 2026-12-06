/**
 * Zero-dependency scrcpy v3.3.3 binary demuxer, control packet serializer, and
 * dsh-go-bridge binary WebSocket frame encoder for phone-hosted direct LAN streaming.
 */

export const SCRCPY_SERVER_VERSION = "3.3.3";
export const HEARTBEAT_BYTE = 0x04;
const HEADER_BYTES = 14;

export const QUALITY_PROFILES = {
  high: { preset: "high", maxFps: 60, maxSize: 1080, bitRate: 6_000_000, shortLabel: "高清 60fps" },
  balanced: { preset: "balanced", maxFps: 30, maxSize: 960, bitRate: 3_500_000, shortLabel: "均衡 30fps" },
  low: { preset: "low", maxFps: 15, maxSize: 720, bitRate: 1_500_000, shortLabel: "省流 15fps" },
};

export function normalizeQualityPreset(raw, fallback = "balanced") {
  const s = String(raw ?? "").trim().toLowerCase();
  if (s === "high" || s === "ultra") return "high";
  if (s === "low" || s === "low-bandwidth") return "low";
  if (s === "balanced") return "balanced";
  return fallback;
}

export function normalizeAudioMode(raw, fallback = "phone-only") {
  const s = String(raw ?? "").trim().toLowerCase();
  if (s === "phone-only" || s === "pc-only" || s === "both" || s === "mute-all") return s;
  return fallback;
}

export function resolveAudioCaptureProfile(mode) {
  switch (normalizeAudioMode(mode)) {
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

export function align16(size) {
  const clamped = Math.max(160, Math.floor(Number(size) || 720));
  return Math.max(160, clamped - (clamped % 16));
}

/**
 * Exact byte-compatible mirror of `@dsh-go-bridge/core` `encodeBinaryVideoFrame`.
 */
export function encodeBinaryVideoFrame(pkt) {
  if (pkt.kind === "heartbeat") {
    return Buffer.from([HEARTBEAT_BYTE]);
  }
  const header = Buffer.alloc(HEADER_BYTES);
  if (pkt.kind === "scrcpy-config") {
    header[0] = 1;
    header.writeUInt32BE((pkt.width || 0) >>> 0, 1);
    header.writeUInt32BE((pkt.height || 0) >>> 0, 5);
    header.writeUInt32BE((pkt.displayId || 0) >>> 0, 9);
    header[13] = 0;
  } else if (pkt.kind === "scrcpy-frame") {
    header[0] = 2;
    header.writeUInt32BE(0, 1);
    header.writeUInt32BE(0, 5);
    header.writeUInt32BE((pkt.displayId || 0) >>> 0, 9);
    header[13] = pkt.keyframe ? 1 : 0;
  } else if (pkt.kind === "scrcpy-audio") {
    header[0] = 5;
    header.writeUInt32BE((pkt.sampleRate || 48000) >>> 0, 1);
    header.writeUInt32BE((pkt.channels || 2) >>> 0, 5);
    header.writeUInt32BE(0, 9);
    header[13] = 0;
  } else {
    header[0] = 3;
    header.writeUInt32BE((pkt.width || 0) >>> 0, 1);
    header.writeUInt32BE((pkt.height || 0) >>> 0, 5);
    header.writeUInt32BE((pkt.displayId || 0) >>> 0, 9);
    header[13] = pkt.mimeType === "image/jpeg" ? 1 : pkt.mimeType === "image/webp" ? 2 : 0;
  }
  const payload = Buffer.isBuffer(pkt.data)
    ? pkt.data
    : Buffer.from(pkt.data.buffer, pkt.data.byteOffset, pkt.data.byteLength);
  return Buffer.concat([header, payload]);
}

/**
 * Stateful incremental parser for scrcpy v3.3.3 H.264 video stream
 * (`send_device_meta=false`, `send_codec_meta=true`, `send_frame_meta=true`).
 */
export class ScrcpyVideoStreamParser {
  constructor({ displayId = 0, onMeta, onPacket } = {}) {
    this.displayId = displayId;
    this.onMeta = onMeta;
    this.onPacket = onPacket;
    this.buf = Buffer.alloc(0);
    this.metaParsed = false;
    this.width = 1080;
    this.height = 2400;
    this.codecId = 0;
  }

  push(chunk) {
    if (!chunk || chunk.length === 0) return;
    this.buf = this.buf.length === 0 ? Buffer.from(chunk) : Buffer.concat([this.buf, chunk]);

    if (!this.metaParsed) {
      if (this.buf.length < 12) return;
      this.codecId = this.buf.readUInt32BE(0);
      this.width = this.buf.readUInt32BE(4) || this.width;
      this.height = this.buf.readUInt32BE(8) || this.height;
      this.buf = this.buf.subarray(12);
      this.metaParsed = true;
      this.onMeta?.({ codecId: this.codecId, width: this.width, height: this.height });
    }

    while (this.buf.length >= 12) {
      const ptsAndFlags = this.buf.readBigUInt64BE(0);
      const packetSize = this.buf.readUInt32BE(8);
      if (packetSize > 32 * 1024 * 1024) {
        throw new Error(`Invalid scrcpy video packet size: ${packetSize}`);
      }
      if (this.buf.length < 12 + packetSize) return;
      const payload = Buffer.from(this.buf.subarray(12, 12 + packetSize));
      this.buf = this.buf.subarray(12 + packetSize);

      const isConfig = (ptsAndFlags & (1n << 63n)) !== 0n;
      const isKeyframe = (ptsAndFlags & (1n << 62n)) !== 0n;
      const pts = ptsAndFlags & ((1n << 62n) - 1n);

      if (isConfig) {
        this.onPacket?.({
          kind: "scrcpy-config",
          codec: "h264",
          width: this.width,
          height: this.height,
          displayId: this.displayId,
          data: payload,
        });
      } else {
        this.onPacket?.({
          kind: "scrcpy-frame",
          codec: "h264",
          keyframe: isKeyframe,
          pts,
          displayId: this.displayId,
          data: payload,
        });
      }
    }
  }
}

/**
 * Stateful incremental parser for scrcpy v3.3.3 raw PCM audio stream
 * (`audio_codec=raw`, `send_codec_meta=true`, `send_frame_meta=true`).
 */
export class ScrcpyAudioStreamParser {
  constructor({ onMeta, onPacket, onDisabled } = {}) {
    this.onMeta = onMeta;
    this.onPacket = onPacket;
    this.onDisabled = onDisabled;
    this.buf = Buffer.alloc(0);
    this.metaParsed = false;
    this.disabled = false;
  }

  push(chunk) {
    if (!chunk || chunk.length === 0 || this.disabled) return;
    this.buf = this.buf.length === 0 ? Buffer.from(chunk) : Buffer.concat([this.buf, chunk]);

    if (!this.metaParsed) {
      if (this.buf.length < 4) return;
      const codecId = this.buf.readUInt32BE(0);
      this.buf = this.buf.subarray(4);
      this.metaParsed = true;
      if (codecId === 0 || codecId === 1) {
        this.disabled = true;
        this.onDisabled?.(codecId === 0 ? "audio_disabled_by_device" : "audio_config_error");
        return;
      }
      this.onMeta?.({ codecId, sampleRate: 48000, channels: 2 });
    }

    while (this.buf.length >= 12) {
      const ptsAndFlags = this.buf.readBigUInt64BE(0);
      const packetSize = this.buf.readUInt32BE(8);
      if (packetSize > 4 * 1024 * 1024) {
        throw new Error(`Invalid scrcpy audio packet size: ${packetSize}`);
      }
      if (this.buf.length < 12 + packetSize) return;
      const payload = Buffer.from(this.buf.subarray(12, 12 + packetSize));
      this.buf = this.buf.subarray(12 + packetSize);

      const isConfig = (ptsAndFlags & (1n << 63n)) !== 0n;
      const pts = ptsAndFlags & ((1n << 62n) - 1n);
      if (isConfig || payload.length === 0) continue;

      this.onPacket?.({
        kind: "scrcpy-audio",
        codec: "raw",
        sampleRate: 48000,
        channels: 2,
        pts,
        data: payload,
      });
    }
  }
}

const KEY_NAME_MAP = {
  KEYCODE_HOME: 3,
  HOME: 3,
  KEYCODE_BACK: 4,
  BACK: 4,
  KEYCODE_VOLUME_UP: 24,
  VOLUME_UP: 24,
  KEYCODE_VOLUME_DOWN: 25,
  VOLUME_DOWN: 25,
  KEYCODE_POWER: 26,
  POWER: 26,
  KEYCODE_ENTER: 66,
  ENTER: 66,
  KEYCODE_DEL: 67,
  BACKSPACE: 67,
  KEYCODE_APP_SWITCH: 187,
  APP_SWITCH: 187,
  RECENTS: 187,
  KEYCODE_WAKEUP: 224,
  WAKEUP: 224,
  KEYCODE_SLEEP: 223,
  SLEEP: 223,
};

function resolveAndroidKeyCode(raw) {
  if (typeof raw === "number" && Number.isInteger(raw) && raw > 0) return raw;
  const s = String(raw ?? "").trim().toUpperCase();
  if (/^\d+$/.test(s)) return Number(s);
  return KEY_NAME_MAP[s] ?? KEY_NAME_MAP[`KEYCODE_${s}`] ?? 0;
}

function encodeScrollFixed16(delta) {
  const clamped = Math.max(-1, Math.min(1, Number(delta || 0) / 16));
  const scaled = Math.round(clamped * 32768);
  return Math.max(-32768, Math.min(32767, scaled));
}

function clampInt(val, min, max) {
  const n = Math.round(Number(val) || 0);
  return Math.max(min, Math.min(max, n));
}

function encodeInjectKeyPacket(action, keyCode, repeat = 0, metaState = 0) {
  const buf = Buffer.alloc(14);
  buf[0] = 0; // INJECT_KEYCODE
  buf[1] = action & 0xff;
  buf.writeUInt32BE(keyCode >>> 0, 2);
  buf.writeUInt32BE(repeat >>> 0, 6);
  buf.writeUInt32BE(metaState >>> 0, 10);
  return buf;
}

/**
 * Serialize a `ScreenControlCommand` into one or more raw scrcpy v3.3.3 binary control packets.
 */
export function encodeScrcpyControlCommand(command, dims = { width: 1080, height: 2400 }) {
  if (!command || typeof command !== "object") return [];
  const defaultW = Math.max(1, Math.round(dims?.width || 1080));
  const defaultH = Math.max(1, Math.round(dims?.height || 2400));

  if (command.type === "touch-down" || command.type === "touch-move" || command.type === "touch-up") {
    const w = Math.max(1, Math.min(65535, Math.round(command.width || defaultW)));
    const h = Math.max(1, Math.min(65535, Math.round(command.height || defaultH)));
    const x = clampInt(command.x, 0, w);
    const y = clampInt(command.y, 0, h);
    const action = command.type === "touch-down" ? 0 : command.type === "touch-move" ? 2 : 1;
    const isUp = command.type === "touch-up";
    const pointerId = BigInt(Math.max(0, Math.round(Number(command.pointerId ?? 1))));
    const pressure = isUp ? 0 : 0xffff;
    const buttons = isUp ? 0 : 1;

    const buf = Buffer.alloc(32);
    buf[0] = 2; // INJECT_TOUCH_EVENT
    buf[1] = action;
    buf.writeBigUInt64BE(pointerId, 2);
    buf.writeInt32BE(x, 10);
    buf.writeInt32BE(y, 14);
    buf.writeUInt16BE(w, 18);
    buf.writeUInt16BE(h, 20);
    buf.writeUInt16BE(pressure, 22);
    buf.writeUInt32BE(1, 24); // primary button
    buf.writeUInt32BE(buttons, 28);
    return [buf];
  }

  if (command.type === "scroll") {
    const w = Math.max(1, Math.min(65535, Math.round(command.width || defaultW)));
    const h = Math.max(1, Math.min(65535, Math.round(command.height || defaultH)));
    const x = clampInt(command.x, 0, w);
    const y = clampInt(command.y, 0, h);
    const buf = Buffer.alloc(21);
    buf[0] = 3; // INJECT_SCROLL_EVENT
    buf.writeInt32BE(x, 1);
    buf.writeInt32BE(y, 5);
    buf.writeUInt16BE(w, 9);
    buf.writeUInt16BE(h, 11);
    buf.writeInt16BE(encodeScrollFixed16(command.deltaX ?? 0), 13);
    buf.writeInt16BE(encodeScrollFixed16(command.deltaY ?? 0), 15);
    buf.writeUInt32BE(0, 17);
    return [buf];
  }

  if (command.type === "key") {
    const keyCode = resolveAndroidKeyCode(command.keyCode);
    if (!keyCode) return [];
    const meta = Number(command.metaState || 0) >>> 0;
    if (command.action === "down") return [encodeInjectKeyPacket(0, keyCode, 0, meta)];
    if (command.action === "up") return [encodeInjectKeyPacket(1, keyCode, 0, meta)];
    return [encodeInjectKeyPacket(0, keyCode, 0, meta), encodeInjectKeyPacket(1, keyCode, 0, meta)];
  }

  if (command.type === "text") {
    const text = String(command.text ?? "");
    if (!text) return [];
    const utf8 = Buffer.from(text, "utf8");
    const buf = Buffer.alloc(5 + utf8.length);
    buf[0] = 1; // INJECT_TEXT
    buf.writeUInt32BE(utf8.length, 1);
    utf8.copy(buf, 5);
    return [buf];
  }

  if (command.type === "clipboard") {
    const text = String(command.text ?? "");
    const utf8 = Buffer.from(text, "utf8");
    const buf = Buffer.alloc(14 + utf8.length);
    buf[0] = 9; // SET_CLIPBOARD
    buf.writeBigUInt64BE(BigInt(Date.now() & 0x7fffffff), 1);
    buf[9] = command.paste === false ? 0 : 1;
    buf.writeUInt32BE(utf8.length, 10);
    utf8.copy(buf, 14);
    return [buf];
  }

  if (command.type === "screen-power") {
    const on = command.mode === "normal" || command.mode === true || command.mode === 2;
    return [Buffer.from([10, on ? 1 : 0])];
  }

  return [];
}
