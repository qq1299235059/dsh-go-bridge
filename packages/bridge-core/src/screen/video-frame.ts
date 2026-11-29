import type { VideoFramePacket } from "../types.js";

const HEADER_BYTES = 14;
export const HEARTBEAT_BYTE = 0x04;

export type DetectedImageMediaType = "image/png" | "image/jpeg" | "image/webp" | "image/gif";

export interface DetectedImageInfo {
  mimeType: DetectedImageMediaType | null;
  width: number;
  height: number;
}

/**
 * Inspect magic bytes + header dimensions for PNG, JPEG (SOF0..SOF15), WebP (VP8/VP8L/VP8X), or GIF buffers.
 * Returns `mimeType: null` if magic bytes do not match any DSH-supported raster image format.
 */
export function detectImageMimeAndSize(input: Buffer | Uint8Array): DetectedImageInfo {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input.buffer, input.byteOffset, input.byteLength);

  // PNG: 89 50 4E 47 ... IHDR width(16..20), height(20..24)
  if (buf.byteLength >= 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return {
      mimeType: "image/png",
      width: buf.readUInt32BE(16),
      height: buf.readUInt32BE(20),
    };
  }

  // JPEG: FF D8 ... scan SOF markers for width/height
  if (buf.byteLength >= 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let offset = 2;
    let width = 0;
    let height = 0;
    while (offset + 4 <= buf.byteLength) {
      if (buf[offset] !== 0xff) {
        offset++;
        continue;
      }
      while (offset < buf.byteLength && buf[offset] === 0xff) offset++;
      if (offset >= buf.byteLength) break;
      const marker = buf[offset++];
      if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        continue;
      }
      if (offset + 2 > buf.byteLength) break;
      const segLen = buf.readUInt16BE(offset);
      if (segLen < 2 || offset + segLen > buf.byteLength) break;
      const isSof =
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf);
      if (isSof && segLen >= 7) {
        height = buf.readUInt16BE(offset + 3);
        width = buf.readUInt16BE(offset + 5);
        break;
      }
      offset += segLen;
    }
    return { mimeType: "image/jpeg", width, height };
  }

  // WebP: RIFF....WEBP
  if (
    buf.byteLength >= 16 &&
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    const chunkTag = buf.toString("ascii", 12, 16);
    if (chunkTag === "VP8X" && buf.byteLength >= 30) {
      const width = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
      const height = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
      return { mimeType: "image/webp", width, height };
    }
    if (chunkTag === "VP8 " && buf.byteLength >= 30 && buf[23] === 0x9d && buf[24] === 0x01 && buf[25] === 0x2a) {
      const width = buf.readUInt16LE(26) & 0x3fff;
      const height = buf.readUInt16LE(28) & 0x3fff;
      return { mimeType: "image/webp", width, height };
    }
    if (chunkTag === "VP8L" && buf.byteLength >= 25 && buf[20] === 0x2f) {
      const b0 = buf[21];
      const b1 = buf[22];
      const b2 = buf[23];
      const b3 = buf[24];
      const width = 1 + (((b1 & 0x3f) << 8) | b0);
      const height = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6));
      return { mimeType: "image/webp", width, height };
    }
    return { mimeType: "image/webp", width: 0, height: 0 };
  }

  // GIF: GIF87a / GIF89a
  if (buf.byteLength >= 10 && buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38) {
    return {
      mimeType: "image/gif",
      width: buf.readUInt16LE(6),
      height: buf.readUInt16LE(8),
    };
  }

  return { mimeType: null, width: 0, height: 0 };
}

/**
 * Compact binary video packet envelope:
 * - Heartbeat (`kind === "heartbeat"`): 1-byte `[0x04]` distinguishing static screen vs stalled stream.
 * - Video packets (14-byte header + raw H.264 bytes):
 *     byte 0: kind (1 = scrcpy-config, 2 = scrcpy-frame)
 *     bytes 1..4: width (uint32 BE)
 *     bytes 5..8: height (uint32 BE)
 *     bytes 9..12: displayId (uint32 BE)
 *     byte 13: flags (for kind 2: bit 0 = keyframe)
 *     bytes 14..: payload
 */
export function encodeBinaryVideoFrame(pkt: VideoFramePacket): Buffer {
  if (pkt.kind === "heartbeat") {
    return Buffer.from([HEARTBEAT_BYTE]);
  }
  const header = Buffer.alloc(HEADER_BYTES);
  if (pkt.kind === "scrcpy-config") {
    header[0] = 1;
    header.writeUInt32BE(pkt.width >>> 0, 1);
    header.writeUInt32BE(pkt.height >>> 0, 5);
    header.writeUInt32BE(pkt.displayId >>> 0, 9);
    header[13] = 0;
  } else if (pkt.kind === "scrcpy-frame") {
    header[0] = 2;
    header.writeUInt32BE(0, 1);
    header.writeUInt32BE(0, 5);
    header.writeUInt32BE(pkt.displayId >>> 0, 9);
    header[13] = pkt.keyframe ? 1 : 0;
  } else if (pkt.kind === "scrcpy-audio") {
    header[0] = 5;
    header.writeUInt32BE((pkt.sampleRate || 48000) >>> 0, 1);
    header.writeUInt32BE((pkt.channels || 2) >>> 0, 5);
    header.writeUInt32BE(0, 9);
    header[13] = 0; // 0 = raw s16le PCM
  } else {
    header[0] = 3;
    header.writeUInt32BE(pkt.width >>> 0, 1);
    header.writeUInt32BE(pkt.height >>> 0, 5);
    header.writeUInt32BE(pkt.displayId >>> 0, 9);
    header[13] = pkt.mimeType === "image/jpeg" ? 1 : pkt.mimeType === "image/webp" ? 2 : 0;
  }
  const payload = Buffer.from(pkt.data.buffer, pkt.data.byteOffset, pkt.data.byteLength);
  return Buffer.concat([header, payload]);
}

/** Exact inverse of `encodeBinaryVideoFrame`. Returns null on malformed buffers or unknown kinds. */
export function decodeBinaryVideoFrame(buf: Buffer | Uint8Array): VideoFramePacket | null {
  if (buf.byteLength === 1 && buf[0] === HEARTBEAT_BYTE) {
    return { kind: "heartbeat", displayId: 0 };
  }
  if (buf.byteLength < HEADER_BYTES) return null;
  const view = Buffer.isBuffer(buf)
    ? buf
    : Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength);
  const kindByte = view[0];
  const width = view.readUInt32BE(1);
  const height = view.readUInt32BE(5);
  const displayId = view.readUInt32BE(9);
  const flags = view[13];
  const data = new Uint8Array(view.buffer, view.byteOffset + HEADER_BYTES, view.byteLength - HEADER_BYTES);

  if (kindByte === 1) {
    return {
      kind: "scrcpy-config",
      codec: "h264",
      width,
      height,
      displayId,
      data,
    };
  }
  if (kindByte === 2) {
    return {
      kind: "scrcpy-frame",
      codec: "h264",
      keyframe: (flags & 1) !== 0,
      pts: 0n,
      displayId,
      data,
    };
  }
  if (kindByte === 5) {
    return {
      kind: "scrcpy-audio",
      codec: "raw",
      sampleRate: width > 0 ? width : 48000,
      channels: height > 0 ? height : 2,
      pts: 0n,
      data,
    };
  }
  if (kindByte === 3) {
    const detected = detectImageMimeAndSize(data);
    const mimeType =
      detected.mimeType === "image/jpeg" || detected.mimeType === "image/webp" || detected.mimeType === "image/png"
        ? detected.mimeType
        : flags === 1
          ? "image/jpeg"
          : flags === 2
            ? "image/webp"
            : "image/png";
    return {
      kind: "snapshot",
      mimeType,
      width: width > 0 ? width : detected.width,
      height: height > 0 ? height : detected.height,
      displayId,
      data,
    };
  }
  return null;
}
