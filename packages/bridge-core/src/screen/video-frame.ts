import type { VideoFramePacket } from "../types.js";

const HEADER_BYTES = 14;

/**
 * Compact binary video packet envelope (14-byte header + raw H.264/PNG bytes):
 *   byte 0: kind (1 = scrcpy-config, 2 = scrcpy-frame, 3 = snapshot PNG)
 *   bytes 1..4: width (uint32 BE)
 *   bytes 5..8: height (uint32 BE)
 *   bytes 9..12: displayId (uint32 BE)
 *   byte 13: flags (bit 0 = keyframe)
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
    header[13] = 0;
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
    return {
      kind: "snapshot",
      mimeType: "image/png",
      width,
      height,
      displayId,
      data,
    };
  }
  return null;
}
