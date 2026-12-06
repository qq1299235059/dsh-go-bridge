import React, { useCallback, useEffect, useRef, useState } from "react";
import { ScrcpyVideoCodecId, type ScrcpyMediaStreamPacket } from "@yume-chan/scrcpy";
import {
  BitmapVideoFrameRenderer,
  WebCodecsVideoDecoder,
  WebGLVideoFrameRenderer,
} from "@yume-chan/scrcpy-decoder-webcodecs";
import type { ControlMode, ScreenControlCommand, ScreenTransportKind, SupervisorState } from "@dsh-go-bridge/core";

export interface ScreenCanvasProps {
  registerFrameHandler: (fn: (buf: ArrayBuffer) => void) => () => void;
  controlMode: ControlMode;
  onSendControl: (cmd: ScreenControlCommand) => void;
  onRequestTakeover?: () => void;
  onRequestKeyframe: () => void;
  onSoftReconnect?: () => void;
  onRetryScreen?: () => void;
  onFpsChange?: (fps: number) => void;
  onDimensionsChange?: (dims: { width: number; height: number }) => void;
  state: SupervisorState;
  activeDisplayId: number;
  activeScreenTransport?: ScreenTransportKind | null;
  scrcpyAvailable?: boolean;
  scrcpyServerPath?: string;
  scrcpyAvailableReason?: string | null;
  screenError?: string | null;
  statusDetail?: string | null;
}

interface DecoderHandle {
  decoder: WebCodecsVideoDecoder;
  writer: WritableStreamDefaultWriter<ScrcpyMediaStreamPacket>;
  configured: boolean;
  waitingForKeyframe: boolean;
  disposeSizeListener?: () => void;
}

const HEARTBEAT_KIND = 4;
const WATCHDOG_INTERVAL_MS = 1000;
const WATCHDOG_STALL_MS = 4000;
const INITIAL_WAIT_TIMEOUT_MS = 8000;

function mimeFromSnapshotFlags(flags: number): string {
  if (flags === 2) return "image/jpeg";
  if (flags === 3) return "image/webp";
  return "image/png";
}

/**
 * Pure WebCodecs H.264 screen renderer with zero-black-screen resilience:
 * - Caches `lastConfigBufRef` (SPS/PPS) independently.
 * - Proactively rebuilds `WebCodecsVideoDecoder` when resolution/orientation changes.
 * - Guards post-rebuild decoding with `waitingForKeyframe` so delta frames never trigger `Key frame required`.
 * - Rebuilds & re-feeds config + emits `request-keyframe` on any decode error.
 * - Distinguishes static screen (1-byte heartbeat kind=4) from stalled stream via 4s watchdog.
 * - Supports direct focus typing (ASCII + IME), smooth wheel scrolling, and right-click Back.
 */
export function ScreenCanvas(props: ScreenCanvasProps) {
  const {
    registerFrameHandler,
    controlMode,
    onSendControl,
    onRequestTakeover,
    onRequestKeyframe,
    onSoftReconnect,
    onRetryScreen,
    onFpsChange,
    onDimensionsChange,
    state,
    activeDisplayId,
    activeScreenTransport,
    scrcpyAvailable = true,
    scrcpyServerPath,
    scrcpyAvailableReason,
    screenError,
    statusDetail,
  } = props;

  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const decoderRef = useRef<DecoderHandle | null>(null);
  const lastConfigBufRef = useRef<Uint8Array | null>(null);
  const snapshotUrlRef = useRef<string | null>(null);
  const videoSizeRef = useRef<{ width: number; height: number }>({ width: 1080, height: 2400 });
  const activePointerRef = useRef<number | null>(null);
  const lastMoveAtRef = useRef<number>(0);
  const lastPacketAtRef = useRef<number>(0);
  const fpsCounterRef = useRef<{ count: number; lastMark: number }>({ count: 0, lastMark: performance.now() });
  const hintTimerRef = useRef<number | null>(null);
  const recoveringRef = useRef<boolean>(false);

  const [hasVideo, setHasVideo] = useState<boolean>(false);
  const [snapshotUrl, setSnapshotUrl] = useState<string | null>(null);
  const [waitTimedOut, setWaitTimedOut] = useState<boolean>(false);
  const [viewOnlyHint, setViewOnlyHint] = useState<boolean>(false);
  const [showSecureHelp, setShowSecureHelp] = useState<boolean>(false);
  const [videoDims, setVideoDims] = useState<{ width: number; height: number }>({ width: 1080, height: 2400 });

  useEffect(() => {
    onDimensionsChange?.(videoDims);
  }, [onDimensionsChange, videoDims]);

  const hasVisualFrame = hasVideo || snapshotUrl !== null;

  const clearSnapshotUrl = useCallback(() => {
    if (snapshotUrlRef.current) {
      URL.revokeObjectURL(snapshotUrlRef.current);
      snapshotUrlRef.current = null;
    }
    setSnapshotUrl(null);
  }, []);

  const destroyDecoder = useCallback(() => {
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
  }, []);

  const createDecoder = useCallback((): DecoderHandle | null => {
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
          setVideoDims((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
        }
      });
      const writer = decoder.writable.getWriter();
      const handle: DecoderHandle = {
        decoder,
        writer,
        configured: false,
        waitingForKeyframe: true,
        disposeSizeListener: typeof disposeSizeListener === "function" ? disposeSizeListener : undefined,
      };
      decoderRef.current = handle;
      return handle;
    } catch {
      return null;
    }
  }, []);

  const recoverDecoder = useCallback(() => {
    if (recoveringRef.current) return;
    recoveringRef.current = true;
    try {
      destroyDecoder();
      const next = createDecoder();
      const cachedConfig = lastConfigBufRef.current;
      if (next && cachedConfig && cachedConfig.byteLength > 0) {
        next.configured = true;
        next.waitingForKeyframe = true;
        void next.writer.write({ type: "configuration", data: cachedConfig.slice() }).catch(() => {
          destroyDecoder();
        });
      }
      onRequestKeyframe();
    } finally {
      recoveringRef.current = false;
    }
  }, [createDecoder, destroyDecoder, onRequestKeyframe]);

  useEffect(() => {
    const unsubscribe = registerFrameHandler((buf: ArrayBuffer) => {
      if (buf.byteLength === 0) return;
      const now = performance.now();
      const view = new DataView(buf);
      const kind = view.getUint8(0);

      // 1-byte heartbeat packet distinguishes static screen vs stalled stream
      if (buf.byteLength === 1 && kind === HEARTBEAT_KIND) {
        lastPacketAtRef.current = now;
        return;
      }

      if (buf.byteLength <= 14) return;
      // Kind 5 is raw PCM audio (handled by PcmAudioPlayer); do not treat as video packet for stall watchdog
      if (kind === 5) return;
      lastPacketAtRef.current = now;

      const width = view.getUint32(1, false);
      const height = view.getUint32(5, false);
      const flags = view.getUint8(13);
      const payload = new Uint8Array(buf, 14);

      if (kind === 1) {
        const prev = videoSizeRef.current;
        const sizeChanged = width > 0 && height > 0 && (width !== prev.width || height !== prev.height);
        if (width > 0 && height > 0) {
          videoSizeRef.current = { width, height };
          setVideoDims({ width, height });
        }

        // Cache independent copy of SPS/PPS configuration
        const prevCfg = lastConfigBufRef.current;
        const configCopy = payload.slice();
        const configChanged =
          !prevCfg ||
          prevCfg.byteLength !== configCopy.byteLength ||
          prevCfg.some((b, i) => b !== configCopy[i]);
        lastConfigBufRef.current = configCopy;

        // Proactively rebuild WebCodecs decoder on orientation/resolution OR FPS/encoder config change
        if (sizeChanged || configChanged || !decoderRef.current) {
          destroyDecoder();
          createDecoder();
        }

        const handle = decoderRef.current;
        if (!handle) return;
        handle.configured = true;
        handle.waitingForKeyframe = true;
        clearSnapshotUrl();
        setWaitTimedOut(false);
        setHasVideo(true);
        void handle.writer.write({ type: "configuration", data: configCopy }).catch(() => {
          recoverDecoder();
        });
        return;
      }

      if (kind === 3) {
        if (width > 0 && height > 0) {
          videoSizeRef.current = { width, height };
          setVideoDims({ width, height });
        }
        const mime = mimeFromSnapshotFlags(flags);
        const blob = new Blob([payload.slice()], { type: mime });
        const nextUrl = URL.createObjectURL(blob);
        if (snapshotUrlRef.current) {
          URL.revokeObjectURL(snapshotUrlRef.current);
        }
        snapshotUrlRef.current = nextUrl;
        setSnapshotUrl(nextUrl);
        setWaitTimedOut(false);
        setHasVideo(false);
        fpsCounterRef.current.count += 1;
        if (now - fpsCounterRef.current.lastMark >= 1000) {
          const measured = Math.max(1, Math.round((fpsCounterRef.current.count * 1000) / (now - fpsCounterRef.current.lastMark)));
          onFpsChange?.(measured);
          fpsCounterRef.current = { count: 0, lastMark: now };
        }
        return;
      }

      if (kind === 2) {
        const keyframe = (flags & 1) !== 0;

        let handle = decoderRef.current;
        if (!handle) {
          handle = createDecoder();
          if (!handle) return;
          if (lastConfigBufRef.current) {
            handle.configured = true;
            handle.waitingForKeyframe = true;
            void handle.writer.write({ type: "configuration", data: lastConfigBufRef.current.slice() }).catch(() => {
              recoverDecoder();
            });
          } else {
            onRequestKeyframe();
            return;
          }
        }

        if (!handle.configured) {
          if (lastConfigBufRef.current) {
            handle.configured = true;
            handle.waitingForKeyframe = true;
            void handle.writer.write({ type: "configuration", data: lastConfigBufRef.current.slice() }).catch(() => {
              recoverDecoder();
            });
          } else {
            onRequestKeyframe();
            return;
          }
        }

        // Prevent `Key frame required` WebCodecs crash right after decoder rebuild
        if (handle.waitingForKeyframe) {
          if (!keyframe) return;
          handle.waitingForKeyframe = false;
        }

        setHasVideo(true);
        setWaitTimedOut(false);
        if (snapshotUrlRef.current) {
          clearSnapshotUrl();
        }
        const pts = BigInt(Math.round(now)) * 1000n;
        void handle.writer.write({ type: "data", keyframe, pts, data: payload.slice() }).catch(() => {
          recoverDecoder();
        });

        fpsCounterRef.current.count += 1;
        if (now - fpsCounterRef.current.lastMark >= 1000) {
          const measured = Math.round((fpsCounterRef.current.count * 1000) / (now - fpsCounterRef.current.lastMark));
          onFpsChange?.(measured);
          fpsCounterRef.current = { count: 0, lastMark: now };
        }
      }
    });

    return () => {
      unsubscribe();
      destroyDecoder();
      clearSnapshotUrl();
      if (hintTimerRef.current !== null) window.clearTimeout(hintTimerRef.current);
    };
  }, [clearSnapshotUrl, createDecoder, destroyDecoder, onFpsChange, onRequestKeyframe, recoverDecoder, registerFrameHandler]);

  // Initial wait timeout (8s): never hang silently on "正在等待硬件视频流…" forever
  useEffect(() => {
    if (state !== "ready" || hasVisualFrame) {
      setWaitTimedOut(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setWaitTimedOut(true);
    }, INITIAL_WAIT_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [hasVisualFrame, state]);

  // 4-second frontend watchdog: while ready, detect stalled stream (no frames & no 1-byte heartbeats)
  useEffect(() => {
    if (state !== "ready") {
      onFpsChange?.(0);
      if (state === "unpaired" || state === "revoked" || state === "disconnected") {
        destroyDecoder();
        clearSnapshotUrl();
        lastConfigBufRef.current = null;
        setHasVideo(false);
      }
      return;
    }

    lastPacketAtRef.current = performance.now();
    const timer = window.setInterval(() => {
      const elapsed = performance.now() - lastPacketAtRef.current;
      if (elapsed >= WATCHDOG_STALL_MS) {
        lastPacketAtRef.current = performance.now();
        onFpsChange?.(0);
        onRequestKeyframe();
        onSoftReconnect?.();
      }
    }, WATCHDOG_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [clearSnapshotUrl, destroyDecoder, onFpsChange, onRequestKeyframe, onSoftReconnect, state]);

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
    if (!hasVisualFrame) return;
    stageRef.current?.focus();
    if (e.button === 2) {
      // Right-click = Android Back when in takeover mode
      if (controlMode === "takeover") {
        e.preventDefault();
        onSendControl({ type: "key", keyCode: 4 });
      }
      return;
    }
    if (e.button !== 0) return;
    if (controlMode !== "takeover") {
      flashViewOnlyHint();
      return;
    }
    const mapped = mapPointer(e.clientX, e.clientY);
    if (!mapped) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointerRef.current = e.pointerId;
    onSendControl({ type: "touch-down", pointerId: e.pointerId, ...mapped });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (controlMode !== "takeover" || activePointerRef.current !== e.pointerId) return;
    const now = performance.now();
    if (now - lastMoveAtRef.current < 14) return;
    lastMoveAtRef.current = now;
    const mapped = mapPointer(e.clientX, e.clientY);
    if (!mapped) return;
    onSendControl({ type: "touch-move", pointerId: e.pointerId, ...mapped });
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
    onSendControl({ type: "touch-up", pointerId: e.pointerId, ...mapped });
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!hasVisualFrame || controlMode !== "takeover") return;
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

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!hasVisualFrame || controlMode !== "takeover") return;
    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "t") return;
    if (e.nativeEvent.isComposing) return;

    if (e.key === "Backspace") {
      e.preventDefault();
      onSendControl({ type: "key", keyCode: 67 });
    } else if (e.key === "Enter") {
      e.preventDefault();
      onSendControl({ type: "key", keyCode: 66 });
    } else if (e.key === "Escape") {
      e.preventDefault();
      onSendControl({ type: "key", keyCode: 4 });
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      onSendControl({ type: "key", keyCode: 19 });
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      onSendControl({ type: "key", keyCode: 20 });
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      onSendControl({ type: "key", keyCode: 21 });
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      onSendControl({ type: "key", keyCode: 22 });
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      onSendControl({ type: "text", text: e.key });
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    if (!hasVisualFrame || controlMode !== "takeover") return;
    const text = e.clipboardData.getData("text");
    if (text) {
      e.preventDefault();
      onSendControl({ type: "clipboard-set", text, paste: true });
    }
  };

  return (
    <div
      ref={stageRef}
      tabIndex={0}
      className={`dshgb-screen-stage ${controlMode === "takeover" ? "takeover" : ""}`}
      data-testid="dshgb-screen-stage"
      data-video-width={videoDims.width}
      data-video-height={videoDims.height}
      style={{
        cursor: !hasVisualFrame ? "default" : controlMode === "takeover" ? "pointer" : "default",
        userSelect: "none",
        touchAction: "none",
        outline: "none",
      }}
      onContextMenu={(e) => {
        if (controlMode === "takeover") e.preventDefault();
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onWheel={handleWheel}
      onKeyDown={handleKeyDown}
      onPaste={handlePaste}
    >
      <canvas
        ref={canvasRef}
        data-testid="dshgb-screen-canvas"
        style={{
          display: hasVideo ? "block" : "none",
          width: "100%",
          height: "100%",
          objectFit: "contain",
          pointerEvents: "none",
        }}
      />

      {snapshotUrl && !hasVideo && (
        <img
          src={snapshotUrl}
          alt="手机画面（降级静帧）"
          draggable={false}
          data-testid="dshgb-screen-snapshot"
          style={{
            display: "block",
            width: "100%",
            height: "100%",
            objectFit: "contain",
            pointerEvents: "none",
          }}
        />
      )}

      {snapshotUrl && !hasVideo && (
        <div
          className="dshgb-stage-overlay"
          style={{
            top: 10,
            bottom: "auto",
            left: 10,
            right: 40,
            padding: "6px 10px",
            gap: 8,
            justifyContent: "space-between",
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <span style={{ fontSize: 11.5, color: "var(--dsw-alias-label-secondary, #4f5562)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            降级静帧模式{screenError ? ` · ${screenError}` : ""}
          </span>
          {onRetryScreen && (
            <button
              type="button"
              className="dshgb-btn-outline"
              style={{ height: 22, padding: "0 8px", fontSize: 11, flexShrink: 0 }}
              onClick={() => onRetryScreen()}
            >
              重试硬件投屏
            </button>
          )}
        </div>
      )}

      {!hasVisualFrame && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            textAlign: "center",
            gap: 8,
            padding: "24px 20px",
            maxWidth: 300,
            color: "var(--dsw-alias-label-secondary, #4f5562)",
          }}
        >
          {state === "ready" && (!scrcpyAvailable || Boolean(screenError) || waitTimedOut) ? (
            <>
              <div style={{ fontSize: 13.5, fontWeight: 500, color: "var(--dsw-alias-state-error-primary, #ec1313)" }}>
                {!scrcpyAvailable ? "缺少硬件投屏组件 (scrcpy-server.jar)" : "投屏视频流启动异常"}
              </div>
              <div style={{ fontSize: 12, color: "var(--dsw-alias-label-secondary, #4f5562)", wordBreak: "break-word" }}>
                {screenError || scrcpyAvailableReason || "8 秒内未收到手机 H.264 视频帧，请检查 ADB 连接或重试。"}
              </div>
              {!scrcpyAvailable && scrcpyServerPath && (
                <div style={{ fontSize: 11, color: "var(--dsw-alias-label-tertiary, #61666b)", wordBreak: "break-all" }}>
                  预期路径：{scrcpyServerPath}
                </div>
              )}
              {onRetryScreen && (
                <button
                  type="button"
                  className="dshgb-btn-primary"
                  style={{ marginTop: 4, height: 28, padding: "0 12px", fontSize: 12 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    setWaitTimedOut(false);
                    onRetryScreen();
                  }}
                >
                  重试投屏
                </button>
              )}
            </>
          ) : (
            <>
              <div style={{ fontSize: 13.5, fontWeight: 500, color: "var(--dsw-alias-label-primary, #0f1115)" }}>
                {state === "connecting" ? "正在自动重连手机…" : "正在等待硬件视频流…"}
              </div>
              <div style={{ fontSize: 12, color: "var(--dsw-alias-label-tertiary, #61666b)" }}>
                {statusDetail ||
                  (activeScreenTransport === "adb-snapshot"
                    ? "正在获取 ADB 降级静帧"
                    : activeScreenTransport === "phone-lan-scrcpy"
                      ? "连接手机独立端口 60fps 局域网直推"
                      : activeDisplayId === 0
                        ? "连接主屏硬件编码器"
                        : `连接虚拟屏 #${activeDisplayId}`)}
              </div>
            </>
          )}
        </div>
      )}

      {hasVisualFrame && (
        <button
          type="button"
          className="dshgb-help-dot"
          title="为什么银行/支付页面会黑屏？"
          onClick={(e) => {
            e.stopPropagation();
            setShowSecureHelp((v) => !v);
          }}
        >
          ?
        </button>
      )}

      {showSecureHelp && (
        <div
          className="dshgb-stage-overlay"
          style={{ top: 10, bottom: "auto", flexDirection: "column", alignItems: "flex-start", gap: 4 }}
          onClick={(e) => e.stopPropagation()}
        >
          <div style={{ display: "flex", justifyContent: "space-between", width: "100%", fontWeight: 500 }}>
            <span>黑屏安全页面说明 (FLAG_SECURE)</span>
            <button
              type="button"
              className="dshgb-ghost-btn"
              style={{ height: 20, padding: "0 4px", fontSize: 11 }}
              onClick={() => setShowSecureHelp(false)}
            >
              关闭
            </button>
          </div>
          <div style={{ fontSize: 11.5, color: "var(--dsw-alias-label-secondary, #4f5562)" }}>
            部分银行、支付、密码输入页开启了 Android 系统级 <code>FLAG_SECURE</code> 防录屏保护，系统会输出纯黑帧；切离该页面后画面会自动恢复。
          </div>
        </div>
      )}

      {viewOnlyHint && controlMode === "view-only" && hasVisualFrame && (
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
              接管操作
            </button>
          )}
        </div>
      )}
    </div>
  );
}
