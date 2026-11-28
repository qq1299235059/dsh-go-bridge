import type { VideoFramePacket } from "../types.js";

const HEADER_BYTES = 14;

export interface DetectedImageInfo {
  mimeType: "image/png" | "image/jpeg" | "image/webp";
  width: number;
  height: number;
}

/**
 * Inspect magic bytes + header dimensions for PNG, JPEG (SOF0..SOF15), or WebP buffers.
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
    buf.byteLength >= 12 &&
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return { mimeType: "image/webp", width: 0, height: 0 };
  }

  return { mimeType: "image/png", width: 0, height: 0 };
}

/**
 * Compact binary video packet envelope (14-byte header + raw H.264/PNG/JPEG/WebP bytes):
 *   byte 0: kind (1 = scrcpy-config, 2 = scrcpy-frame, 3 = snapshot image)
 *   bytes 1..4: width (uint32 BE)
 *   bytes 5..8: height (uint32 BE)
 *   bytes 9..12: displayId (uint32 BE)
 *   byte 13: flags (for kind 2: bit 0 = keyframe; for kind 3: 0=png, 1=jpeg, 2=webp)
 *   bytes 14..: payload
 */
export function encodeBinaryVideoFrame(pkt: VideoFramePacket): Buffer {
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

/** Exact inverse of `encodeBinaryVideoFrame`. Returns null on malformed headers or unknown kinds. */
export function decodeBinaryVideoFrame(buf: Buffer | Uint8Array): VideoFramePacket | null {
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
  if (kindByte === 3) {
    const detected = detectImageMimeAndSize(data);
    const mimeType =
      data.byteLength >= 4 && (data[0] === 0xff || data[0] === 0x89 || data[0] === 0x52)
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
