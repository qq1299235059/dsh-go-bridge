import React, { useEffect, useRef, useState } from "react";
import { ScrcpyVideoCodecId, type ScrcpyMediaStreamPacket } from "@yume-chan/scrcpy";
import {
  BitmapVideoFrameRenderer,
  WebCodecsVideoDecoder,
  WebGLVideoFrameRenderer,
} from "@yume-chan/scrcpy-decoder-webcodecs";
import type { ControlMode, ScreenControlCommand } from "@dsh-go-bridge/core";

export interface ScreenCanvasProps {
  registerFrameHandler: (fn: (buf: ArrayBuffer) => void) => () => void;
  controlMode: ControlMode;
  onSendControl: (cmd: ScreenControlCommand) => void;
  onRequestTakeover?: () => void;
  activeDisplayId: number;
  qualityLabel: string;
  rttMs: number | null;
  hasDevice: boolean;
  phase: string;
}

interface DecoderHandle {
  decoder: WebCodecsVideoDecoder;
  writer: WritableStreamDefaultWriter<ScrcpyMediaStreamPacket>;
  configured: boolean;
  disposeSizeListener?: () => void;
}

export function ScreenCanvas(props: ScreenCanvasProps) {
  const {
    registerFrameHandler,
    controlMode,
    onSendControl,
    onRequestTakeover,
    activeDisplayId,
    qualityLabel,
    rttMs,
    hasDevice,
    phase,
  } = props;

  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const decoderRef = useRef<DecoderHandle | null>(null);
  const videoSizeRef = useRef<{ width: number; height: number }>({ width: 1080, height: 2400 });
  const activePointerRef = useRef<number | null>(null);
  const lastMoveAtRef = useRef<number>(0);
  const snapshotUrlRef = useRef<string | null>(null);
  const fpsCounterRef = useRef<{ count: number; lastMark: number }>({ count: 0, lastMark: performance.now() });

  const [rendererKind, setRendererKind] = useState<"none" | "h264" | "snapshot">("none");
  const [snapshotUrl, setSnapshotUrl] = useState<string | null>(null);
  const [resolution, setResolution] = useState<{ width: number; height: number } | null>(null);
  const [fps, setFps] = useState<number>(0);
  const [viewOnlyHint, setViewOnlyHint] = useState<boolean>(false);
  const hintTimerRef = useRef<number | null>(null);

  const destroyDecoder = () => {
    const cur = decoderRef.current;
    decoderRef.current = null;
    if (!cur) return;
    try {
      cur.disposeSizeListener?.();
    } catch {
      // Ignore.
    }
    try {
      cur.writer.releaseLock();
    } catch {
      // Ignore.
    }
    try {
      cur.decoder.dispose();
    } catch {
      // Ignore.
    }
  };

  const ensureDecoder = (): DecoderHandle | null => {
    if (decoderRef.current) return decoderRef.current;
    const canvas = canvasRef.current;
    if (!canvas || !WebCodecsVideoDecoder.isSupported) return null;
    try {
      const renderer = WebGLVideoFrameRenderer.isSupported
        ? new WebGLVideoFrameRenderer(canvas, false)
        : new BitmapVideoFrameRenderer(canvas);
      const decoder = new WebCodecsVideoDecoder({
        codec: ScrcpyVideoCodecId.H264,
        renderer,
      });
      const disposeSizeListener = decoder.sizeChanged(({ width, height }) => {
        if (width > 0 && height > 0) {
          videoSizeRef.current = { width, height };
          setResolution({ width, height });
        }
      });
      const writer = decoder.writable.getWriter();
      const handle: DecoderHandle = {
        decoder,
        writer,
        configured: false,
        disposeSizeListener: typeof disposeSizeListener === "function" ? disposeSizeListener : undefined,
      };
      decoderRef.current = handle;
      return handle;
    } catch {
      return null;
    }
  };

  useEffect(() => {
    const unsubscribe = registerFrameHandler((buf: ArrayBuffer) => {
      if (buf.byteLength <= 14) return;
      const view = new DataView(buf);
      const kind = view.getUint8(0);
      const width = view.getUint32(1, false);
      const height = view.getUint32(5, false);
      const flags = view.getUint8(13);
      const payload = new Uint8Array(buf, 14);

      if (width > 0 && height > 0) {
        videoSizeRef.current = { width, height };
        setResolution((prev) => (prev && prev.width === width && prev.height === height ? prev : { width, height }));
      }

      // FPS tracker
      const now = performance.now();
      fpsCounterRef.current.count += 1;
      if (now - fpsCounterRef.current.lastMark >= 1000) {
        const measured = Math.round((fpsCounterRef.current.count * 1000) / (now - fpsCounterRef.current.lastMark));
        setFps(measured);
        fpsCounterRef.current = { count: 0, lastMark: now };
      }

      if (kind === 3) {
        // Snapshot PNG frame
        const blob = new Blob([payload], { type: "image/png" });
        const nextUrl = URL.createObjectURL(blob);
        const oldUrl = snapshotUrlRef.current;
        snapshotUrlRef.current = nextUrl;
        setSnapshotUrl(nextUrl);
        setRendererKind("snapshot");
        if (oldUrl) {
          window.setTimeout(() => URL.revokeObjectURL(oldUrl), 250);
        }
        return;
      }

      if (kind === 1 || kind === 2) {
        const handle = ensureDecoder();
        if (!handle) return;
        setRendererKind("h264");
        if (kind === 1) {
          handle.configured = true;
          void handle.writer.write({ type: "configuration", data: payload }).catch(() => {
            destroyDecoder();
          });
        } else if (handle.configured) {
          const keyframe = (flags & 1) !== 0;
          const pts = BigInt(Math.round(now)) * 1000n;
          void handle.writer.write({ type: "data", keyframe, pts, data: payload }).catch(() => {
            destroyDecoder();
          });
        }
      }
    });

    return () => {
      unsubscribe();
      destroyDecoder();
      if (snapshotUrlRef.current) {
        URL.revokeObjectURL(snapshotUrlRef.current);
        snapshotUrlRef.current = null;
      }
      if (hintTimerRef.current !== null) {
        window.clearTimeout(hintTimerRef.current);
      }
    };
  }, [registerFrameHandler]);

  // Clear local active pointer cleanly when switching back to view-only
  useEffect(() => {
    if (controlMode === "view-only") {
      activePointerRef.current = null;
    }
  }, [controlMode]);

  const mapPointer = (clientX: number, clientY: number): { x: number; y: number; width: number; height: number } | null => {
    const el = stageRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const { width: vw, height: vh } = videoSizeRef.current;
    if (rect.width <= 0 || rect.height <= 0 || vw <= 0 || vh <= 0) return null;

    const scale = Math.min(rect.width / vw, rect.height / vh);
    const renderedW = vw * scale;
    const renderedH = vh * scale;
    const offsetX = rect.left + (rect.width - renderedW) / 2;
    const offsetY = rect.top + (rect.height - renderedH) / 2;

    const x = Math.max(0, Math.min(vw - 1, Math.round((clientX - offsetX) / scale)));
    const y = Math.max(0, Math.min(vh - 1, Math.round((clientY - offsetY) / scale)));
    return { x, y, width: vw, height: vh };
  };

  const flashViewOnlyHint = () => {
    setViewOnlyHint(true);
    if (hintTimerRef.current !== null) window.clearTimeout(hintTimerRef.current);
    hintTimerRef.current = window.setTimeout(() => setViewOnlyHint(false), 2200);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if (controlMode !== "takeover") {
      flashViewOnlyHint();
      return;
    }
    const mapped = mapPointer(e.clientX, e.clientY);
    if (!mapped) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointerRef.current = e.pointerId;
    onSendControl({
      type: "touch-down",
      pointerId: e.pointerId,
      ...mapped,
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (controlMode !== "takeover" || activePointerRef.current !== e.pointerId) return;
    const now = performance.now();
    if (now - lastMoveAtRef.current < 14) return;
    lastMoveAtRef.current = now;
    const mapped = mapPointer(e.clientX, e.clientY);
    if (!mapped) return;
    onSendControl({
      type: "touch-move",
      pointerId: e.pointerId,
      ...mapped,
    });
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerRef.current !== e.pointerId) return;
    activePointerRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore.
      }
    }
    if (controlMode !== "takeover") return;
    const mapped = mapPointer(e.clientX, e.clientY);
    if (!mapped) return;
    onSendControl({
      type: "touch-up",
      pointerId: e.pointerId,
      ...mapped,
    });
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (controlMode !== "takeover") return;
    const mapped = mapPointer(e.clientX, e.clientY);
    if (!mapped) return;
    e.preventDefault();
    onSendControl({
      type: "scroll",
      ...mapped,
      deltaX: Math.max(-1, Math.min(1, -e.deltaX / 120)),
      deltaY: Math.max(-1, Math.min(1, -e.deltaY / 120)),
    });
  };

  return (
    <div
      ref={stageRef}
      className={`dshgb-screen-stage ${controlMode === "takeover" ? "takeover" : "view-only"}`}
      style={{
        cursor: controlMode === "takeover" ? "pointer" : "default",
        userSelect: "none",
        touchAction: "none",
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onWheel={handleWheel}
    >
      {/* Hardware WebCodecs H.264 Canvas */}
      <canvas
        ref={canvasRef}
        style={{
          display: rendererKind === "h264" ? "block" : "none",
          width: "100%",
          height: "100%",
          objectFit: "contain",
          pointerEvents: "none",
        }}
      />

      {/* Seamless PNG Snapshot Fallback Image */}
      {rendererKind === "snapshot" && snapshotUrl && (
        <img
          src={snapshotUrl}
          alt="Phone Screen"
          draggable={false}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "contain",
            pointerEvents: "none",
          }}
        />
      )}

      {/* Empty / Connecting Placeholder */}
      {rendererKind === "none" && (
        <div
          style={{
            textAlign: "center",
            padding: "24px 18px",
            color: "rgba(230,233,240,0.72)",
            maxWidth: 280,
          }}
        >
          <div style={{ fontSize: 28, marginBottom: 8, opacity: 0.85 }}>📱</div>
          <div style={{ fontWeight: 600, fontSize: 13.5, marginBottom: 6 }}>
            {hasDevice ? "正在建立手机屏幕流…" : "等待连接 Android 设备"}
          </div>
          <div style={{ fontSize: 12, color: "rgba(182,187,197,0.75)" }}>
            {hasDevice
              ? `阶段：${phase}，若未检测到 scrcpy-server 将自动降级至静帧投屏`
              : "插入 USB 或在上方输入一次性配对码 / 无线 ADB 地址即可开始看屏"}
          </div>
        </div>
      )}

      {/* Top-Left Live Telemetry HUD */}
      <div
        style={{
          position: "absolute",
          top: 10,
          left: 10,
          display: "flex",
          gap: 6,
          alignItems: "center",
          pointerEvents: "none",
        }}
      >
        <span
          style={{
            padding: "2px 8px",
            borderRadius: 999,
            fontSize: 11,
            fontWeight: 600,
            background: "rgba(15, 19, 28, 0.68)",
            color: "#E6E9F0",
            backdropFilter: "blur(10px)",
            border: "1px solid rgba(255,255,255,0.12)",
          }}
        >
          {rendererKind === "h264" ? `H.264 ${fps}fps` : rendererKind === "snapshot" ? "静态帧" : "待机"}
          {resolution ? ` · ${resolution.width}×${resolution.height}` : ""}
          {activeDisplayId !== 0 ? ` · 虚拟屏#${activeDisplayId}` : ""}
        </span>
        {rttMs !== null && (
          <span
            style={{
              padding: "2px 7px",
              borderRadius: 999,
              fontSize: 11,
              background: "rgba(15, 19, 28, 0.68)",
              color: rttMs < 80 ? "#7BD8A8" : rttMs < 180 ? "#F0C36D" : "#E69089",
              backdropFilter: "blur(10px)",
              border: "1px solid rgba(255,255,255,0.12)",
            }}
          >
            {rttMs}ms · {qualityLabel}
          </span>
        )}
      </div>

      {/* Top-Right Mode Badge */}
      <div
        style={{
          position: "absolute",
          top: 10,
          right: 10,
          pointerEvents: "none",
        }}
      >
        <span
          style={{
            padding: "3px 9px",
            borderRadius: 999,
            fontSize: 11,
            fontWeight: 600,
            background:
              controlMode === "takeover" ? "var(--dshgb-primary)" : "rgba(15, 19, 28, 0.68)",
            color: controlMode === "takeover" ? "var(--dshgb-on-primary)" : "#C9D0DE",
            border: "1px solid rgba(255,255,255,0.14)",
            backdropFilter: "blur(10px)",
          }}
        >
          {controlMode === "takeover" ? "接管中" : "仅查看"}
        </span>
      </div>

      {/* Subtle View-Only Click Hint */}
      {viewOnlyHint && controlMode === "view-only" && (
        <div
          style={{
            position: "absolute",
            bottom: 14,
            left: "50%",
            transform: "translateX(-50%)",
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "6px 12px",
            borderRadius: 999,
            background: "rgba(15, 19, 28, 0.82)",
            color: "#F0F3FA",
            fontSize: 12,
            border: "1px solid rgba(255,255,255,0.15)",
            backdropFilter: "blur(12px)",
            whiteSpace: "nowrap",
          }}
        >
          <span>当前为「仅查看」模式，已拦截误触（Ctrl+Shift+T 切接管）</span>
          {onRequestTakeover && (
            <button
              type="button"
              className="dshgb-btn dshgb-btn-primary"
              style={{ padding: "2px 9px", fontSize: 11, borderRadius: 999 }}
              onClick={(ev) => {
                ev.stopPropagation();
                setViewOnlyHint(false);
                onRequestTakeover();
              }}
            >
              立即接管
            </button>
          )}
        </div>
      )}
    </div>
  );
}
