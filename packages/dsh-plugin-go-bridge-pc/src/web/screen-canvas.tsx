import React, { useEffect, useRef, useState } from "react";
import { ScrcpyVideoCodecId, type ScrcpyMediaStreamPacket } from "@yume-chan/scrcpy";
import {
  BitmapVideoFrameRenderer,
  WebCodecsVideoDecoder,
  WebGLVideoFrameRenderer,
} from "@yume-chan/scrcpy-decoder-webcodecs";
import type { ControlMode, ScreenControlCommand } from "@dsh-go-bridge/core";
import type { ConnectionPhase, LanPhoneItem, ScreenTransportKind } from "./useBridgeClient.js";

export interface ScreenCanvasProps {
  registerFrameHandler: (fn: (buf: ArrayBuffer) => void) => () => void;
  controlMode: ControlMode;
  onSendControl: (cmd: ScreenControlCommand) => void;
  onRequestTakeover?: () => void;
  activeDisplayId: number;
  activeTransport: ScreenTransportKind | null;
  rttMs: number | null;
  phase: ConnectionPhase;
  hasConnection: boolean;
  errorMessage: string | null;
  statusDetail?: string | null;
  lanPhones: LanPhoneItem[];
  busy: boolean;
  onQuickConnect: (input: string) => Promise<void>;
  onConnectLanPhone: (phone: LanPhoneItem) => Promise<void>;
}

interface DecoderHandle {
  decoder: WebCodecsVideoDecoder;
  writer: WritableStreamDefaultWriter<ScrcpyMediaStreamPacket>;
  configured: boolean;
  disposeSizeListener?: () => void;
}

function MonochromePhoneIcon({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="6.5" y="2.5" width="11" height="19" rx="2.5" />
      <line x1="10.5" y1="18.2" x2="13.5" y2="18.2" />
    </svg>
  );
}

function formatTransportPill(
  activeTransport: ScreenTransportKind | null,
  rendererKind: "h264" | "snapshot",
  fps: number,
  rttMs: number | null,
  activeDisplayId: number
): string {
  let base: string;
  if (activeTransport === "shizuku-h264") {
    base = `Shizuku H.264 ${fps}fps`;
  } else if (activeTransport === "adb-scrcpy") {
    base = `Scrcpy H.264 ${fps}fps`;
  } else if (activeTransport === "shizuku-snapshot") {
    base = "Shizuku 静帧";
  } else if (activeTransport === "phone-tool-snapshot") {
    base = "dsh-Go 静帧";
  } else if (activeTransport === "adb-snapshot") {
    base = "ADB 静帧";
  } else {
    base = rendererKind === "h264" ? `H.264 ${fps}fps` : "静帧";
  }
  const parts = [base];
  if (rttMs !== null) parts.push(`${rttMs}ms`);
  if (activeDisplayId !== 0) parts.push(`虚拟屏 #${activeDisplayId}`);
  return parts.join(" · ");
}

export function ScreenCanvas(props: ScreenCanvasProps) {
  const {
    registerFrameHandler,
    controlMode,
    onSendControl,
    onRequestTakeover,
    activeDisplayId,
    activeTransport,
    rttMs,
    phase,
    hasConnection,
    errorMessage,
    statusDetail,
    lanPhones,
    busy,
    onQuickConnect,
    onConnectLanPhone,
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
  const [fps, setFps] = useState<number>(0);
  const [viewOnlyHint, setViewOnlyHint] = useState<boolean>(false);
  const [quickInput, setQuickInput] = useState<string>("");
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
      }

      const now = performance.now();
      fpsCounterRef.current.count += 1;
      if (now - fpsCounterRef.current.lastMark >= 1000) {
        const measured = Math.round((fpsCounterRef.current.count * 1000) / (now - fpsCounterRef.current.lastMark));
        setFps(measured);
        fpsCounterRef.current = { count: 0, lastMark: now };
      }

      if (kind === 3) {
        const mime =
          payload.byteLength >= 4 && payload[0] === 0xff && payload[1] === 0xd8
            ? "image/jpeg"
            : payload.byteLength >= 12 &&
                payload[0] === 0x52 &&
                payload[1] === 0x49 &&
                payload[8] === 0x57 &&
                payload[9] === 0x45
              ? "image/webp"
              : flags === 1
                ? "image/jpeg"
                : flags === 2
                  ? "image/webp"
                  : "image/png";
        const blob = new Blob([payload], { type: mime });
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

  useEffect(() => {
    if (phase === "idle" || phase === "revoked") {
      destroyDecoder();
      setRendererKind("none");
      setSnapshotUrl(null);
      setFps(0);
    }
  }, [phase]);

  useEffect(() => {
    if (controlMode === "view-only") {
      activePointerRef.current = null;
    }
  }, [controlMode]);

  const mapPointer = (
    clientX: number,
    clientY: number
  ): { x: number; y: number; width: number; height: number } | null => {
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
    if (rendererKind === "none" || e.button !== 0) return;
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
    if (rendererKind === "none" || controlMode !== "takeover") return;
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

  const isStreamingConnecting = phase === "authorized" || (hasConnection && phase === "connecting");

  const onboardingTitle =
    phase === "needs-pairing"
      ? "输入配对码完成授权"
      : phase === "revoked"
        ? "手机端已撤销授权"
        : phase === "plugin-missing"
          ? "未检测到手机端桥接"
          : phase === "error"
            ? "连接未能建立"
            : "连接手机 dsh-Go";

  const onboardingHint =
    errorMessage ||
    (phase === "needs-pairing"
      ? "输入手机 dsh-Go 中显示的 8 位一次性配对码"
      : "选择局域网设备，或输入配对码 / ip:3089");

  return (
    <div
      ref={stageRef}
      className={`dshgb-screen-stage ${controlMode === "takeover" ? "takeover" : ""}`}
      style={{
        cursor: rendererKind === "none" ? "default" : controlMode === "takeover" ? "pointer" : "default",
        userSelect: rendererKind === "none" ? "auto" : "none",
        touchAction: rendererKind === "none" ? "auto" : "none",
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

      {/* PNG Snapshot Fallback Image */}
      {rendererKind === "snapshot" && snapshotUrl && (
        <img
          src={snapshotUrl}
          alt="手机屏幕"
          draggable={false}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "contain",
            pointerEvents: "none",
          }}
        />
      )}

      {/* Quiet Centered Onboarding / Connecting Block (disappears once streaming) */}
      {rendererKind === "none" && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            textAlign: "center",
            gap: 12,
            padding: "24px 20px",
            width: "100%",
            maxWidth: 300,
            color: "var(--dsw-alias-label-secondary, #4f5562)",
          }}
        >
          <div style={{ color: "var(--dsw-alias-label-tertiary, #61666b)" }}>
            <MonochromePhoneIcon size={28} />
          </div>

          {isStreamingConnecting ? (
            <>
              <div style={{ fontSize: 13.5, fontWeight: 500, color: "var(--dsw-alias-label-primary, #0f1115)" }}>
                {activeTransport === "phone-tool-snapshot" ? "正在获取手机静帧…" : "正在建立手机画面流…"}
              </div>
              <div style={{ fontSize: 12, color: "var(--dsw-alias-label-tertiary, #61666b)" }}>
                {statusDetail || (activeTransport === "phone-tool-snapshot" ? "当前未检测到 rish，经 dsh-Go 通道按帧回传" : "等待视频首帧")}
              </div>
            </>
          ) : (
            <>
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <div style={{ fontSize: 13.5, fontWeight: 500, color: "var(--dsw-alias-label-primary, #0f1115)" }}>
                  {onboardingTitle}
                </div>
                <div
                  style={{
                    fontSize: 12,
                    color:
                      phase === "error" || phase === "revoked"
                        ? "var(--dsw-alias-state-error-primary, #ec1313)"
                        : "var(--dsw-alias-label-tertiary, #61666b)",
                  }}
                >
                  {onboardingHint}
                </div>
              </div>

              {lanPhones.length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 6 }}>
                  {lanPhones.map((phone) => (
                    <button
                      key={phone.bridgeInstanceId}
                      type="button"
                      className="dshgb-chip"
                      disabled={busy}
                      onClick={() => void onConnectLanPhone(phone)}
                    >
                      <span>{phone.name}</span>
                      <span style={{ color: "var(--dsw-alias-label-tertiary, #61666b)", fontSize: 11 }}>
                        {phone.lanIp}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              <form
                style={{ display: "flex", gap: 6, width: "100%" }}
                onSubmit={(e) => {
                  e.preventDefault();
                  const trimmed = quickInput.trim();
                  if (!trimmed || busy) return;
                  void onQuickConnect(trimmed).then(() => setQuickInput(""));
                }}
              >
                <input
                  className="dshgb-input"
                  placeholder="配对码 / dshbridge:// / ip:3089"
                  value={quickInput}
                  onChange={(e) => setQuickInput(e.target.value)}
                />
                <button type="submit" className="dshgb-btn-primary" disabled={busy || !quickInput.trim()}>
                  连接
                </button>
              </form>
            </>
          )}
        </div>
      )}

      {/* Hover-Only Whisper-Quiet Technical Pill */}
      {rendererKind !== "none" && (
        <div className="dshgb-tech-pill">
          {formatTransportPill(activeTransport, rendererKind, fps, rttMs, activeDisplayId)}
        </div>
      )}

      {/* Transient View-Only Click Hint */}
      {viewOnlyHint && controlMode === "view-only" && rendererKind !== "none" && (
        <div
          className="dshgb-stage-overlay"
          style={{
            left: "50%",
            right: "auto",
            transform: "translateX(-50%)",
            width: "max-content",
            maxWidth: "calc(100% - 24px)",
            padding: "5px 10px",
          }}
        >
          <span style={{ color: "var(--dsw-alias-label-secondary, #4f5562)" }}>当前为仅查看模式</span>
          {onRequestTakeover && (
            <button
              type="button"
              className="dshgb-btn-primary"
              style={{ height: 24, padding: "0 9px", fontSize: 11.5 }}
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
