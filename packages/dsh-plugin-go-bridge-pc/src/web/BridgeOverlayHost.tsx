import React, { useCallback, useEffect, useRef, useState } from "react";
import type { AudioOutputMode, ControlMode } from "@dsh-go-bridge/core";
import {
  clampFloatRect,
  computeDefaultFloatRect,
  getActivePipController,
  registerAudioUnlockHandler,
  registerPipOpener,
  setActivePipController,
  setSharedAudioNeedsUnlock,
  setSharedDisplayMode,
  setSharedFloatCollapsed,
  setSharedFloatRect,
  setSharedLiveFps,
  setSharedScreenAwake,
  setSharedVideoDims,
  showSharedNotice,
  useSharedDisplayState,
} from "./display-mode-store.js";
import { injectDshNativeStyles } from "./dsh-native-styles.js";
import { PcmAudioPlayer } from "./pcm-audio-player.js";
import { openPhonePipWindow } from "./pip-window.js";
import { ScreenCanvas } from "./ScreenCanvas.js";
import { API_BASE, useBridgeClient } from "./useBridgeClient.js";

const AUDIO_MODE_OPTIONS: Array<{
  id: AudioOutputMode;
  shortLabel: string;
  title: string;
  desc: string;
}> = [
  { id: "phone-only", shortLabel: "仅手机声", title: "仅手机出声", desc: "手机开 · 电脑关" },
  { id: "pc-only", shortLabel: "仅电脑声", title: "仅电脑出声", desc: "手机关 · 电脑开" },
  { id: "both", shortLabel: "双端同时声", title: "两边同时出声", desc: "手机开 · 电脑开（需 Android 13+）" },
  { id: "mute-all", shortLabel: "两边静音", title: "两边静音", desc: "手机关 · 电脑关" },
];

function GripDotsIcon({ size = 13 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <circle cx="5.5" cy="4.5" r="1.15" />
      <circle cx="10.5" cy="4.5" r="1.15" />
      <circle cx="5.5" cy="8" r="1.15" />
      <circle cx="10.5" cy="8" r="1.15" />
      <circle cx="5.5" cy="11.5" r="1.15" />
      <circle cx="10.5" cy="11.5" r="1.15" />
    </svg>
  );
}

/**
 * Permanently mounted in DSH Web's root `"shell.overlay"` slot so that:
 * 1. The in-page floating phone window survives right-sidebar tab switches AND closing the right sidebar.
 * 2. The Document Picture-in-Picture (PiP) always-on-top window survives closing the right sidebar.
 * 3. The singleton WebSocket and PCM audio player remain continuously alive without teardown/re-handshake.
 */
export function BridgeOverlayHost() {
  const {
    state,
    registerFrameHandler,
    switchActiveDevice,
    retryScreen,
    sendControl,
    requestKeyframe,
    softReconnectWs,
    switchControlMode,
    setQualityPreset,
    setAudioMode,
    setActiveDisplay,
  } = useBridgeClient({
    onControlRejected: showSharedNotice,
  });

  const shared = useSharedDisplayState();
  const { displayMode, floatRect, floatCollapsed, videoDims, liveFps, screenAwake, audioNeedsUnlock } = shared;

  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [showFloatHelp, setShowFloatHelp] = useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");

  const audioPlayerRef = useRef<PcmAudioPlayer | null>(null);
  const lastAudioErrRef = useRef<string | null>(null);
  const lastFallbackAtRef = useRef<number>(0);
  const lastOrientationRef = useRef<boolean>(videoDims.width > videoDims.height);
  const floatWinRef = useRef<HTMLDivElement | null>(null);
  const announceTimerRef = useRef<number | null>(null);
  const dragSessionRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    offsetX: number;
    offsetY: number;
    moved: boolean;
  } | null>(null);
  const resizeSessionRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startW: number;
    startH: number;
  } | null>(null);

  const supState = state?.state ?? "unpaired";
  const controlMode: ControlMode = state?.controlMode ?? "view-only";
  const qualityPreset = state?.qualityPreset ?? "balanced";
  const audioMode: AudioOutputMode = state?.audioMode ?? "phone-only";
  const audioError = state?.audioError ?? null;
  const pcAudioActive = audioMode === "pc-only" || audioMode === "both";
  const activeDeviceId = state?.activeDeviceId ?? null;
  const connectedDevices = state?.connectedDevices ?? [];
  const activeDevice = connectedDevices.find((d) => d.isActive) ?? connectedDevices[0] ?? null;
  const activeDisplayId = state?.activeDisplayId ?? 0;
  const deviceTitle = activeDevice?.deviceName || state?.health?.deviceName || state?.pairedDevices?.[0]?.deviceName || "手机屏幕";
  const isLandscape = videoDims.width > videoDims.height;

  const announce = useCallback((msg: string) => {
    setLiveAnnouncement(msg);
    if (typeof window !== "undefined") {
      if (announceTimerRef.current !== null) window.clearTimeout(announceTimerRef.current);
      announceTimerRef.current = window.setTimeout(() => setLiveAnnouncement(""), 1100);
    }
  }, []);

  const runAction = useCallback(async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      showSharedNotice(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    injectDshNativeStyles();
    return () => {
      if (typeof window !== "undefined" && announceTimerRef.current !== null) {
        window.clearTimeout(announceTimerRef.current);
      }
      const pip = getActivePipController();
      if (pip) {
        try {
          pip.close();
        } catch {
          // Ignore.
        }
        setActivePipController(null);
      }
    };
  }, []);

  // Single persistent PCM audio player shared seamlessly across sidebar / floating / PiP modes
  useEffect(() => {
    const player = new PcmAudioPlayer({
      onNeedsUnlockChange: setSharedAudioNeedsUnlock,
    });
    audioPlayerRef.current = player;
    registerAudioUnlockHandler(async () => {
      await player.unlock();
    });
    const unsub = registerFrameHandler((buf) => {
      player.feedFrame(buf);
    });
    return () => {
      unsub();
      registerAudioUnlockHandler(null);
      player.dispose();
      if (audioPlayerRef.current === player) {
        audioPlayerRef.current = null;
      }
    };
  }, [registerFrameHandler]);

  useEffect(() => {
    audioPlayerRef.current?.setEnabled(supState === "ready" && pcAudioActive);
  }, [pcAudioActive, supState]);

  useEffect(() => {
    if (audioError && audioError !== lastAudioErrRef.current) {
      lastAudioErrRef.current = audioError;
      showSharedNotice(audioError);
    } else if (!audioError) {
      lastAudioErrRef.current = null;
    }
  }, [audioError]);

  // Surface virtual display auto-fallback notification as toast
  useEffect(() => {
    const alert = state?.displayFallbackAlert;
    if (alert && alert.at > lastFallbackAtRef.current) {
      lastFallbackAtRef.current = alert.at;
      showSharedNotice(alert.reason);
    }
  }, [state?.displayFallbackAlert]);

  const handleSelectAudioMode = useCallback(
    async (nextMode: AudioOutputMode) => {
      if (nextMode === "pc-only" || nextMode === "both") {
        void audioPlayerRef.current?.unlock();
      }
      await runAction(async () => {
        await setAudioMode(nextMode);
        const opt = AUDIO_MODE_OPTIONS.find((o) => o.id === nextMode);
        if (opt) showSharedNotice(`声音输出已切换：${opt.title}（${opt.desc}）`);
      });
    },
    [runAction, setAudioMode]
  );

  // Register persistent PiP opener callable from either BridgePanel or the floating window header
  const openPipMode = useCallback(async () => {
    if (pcAudioActive) {
      void audioPlayerRef.current?.unlock();
    }
    const existing = getActivePipController();
    if (existing) {
      try {
        existing.window.focus();
      } catch {
        // Ignore.
      }
      return;
    }
    try {
      const ctrl = await openPhonePipWindow({
        deviceTitle,
        controlMode,
        qualityPreset,
        audioMode,
        activeDisplayId,
        initialDims: videoDims,
        registerFrameHandler,
        onSendControl: sendControl,
        onSwitchControlMode: switchControlMode,
        onChangeQuality: setQualityPreset,
        onChangeAudioMode: handleSelectAudioMode,
        onRequestKeyframe: requestKeyframe,
        onClose: () => {
          setActivePipController(null);
          setSharedDisplayMode("sidebar");
        },
      });
      setActivePipController(ctrl);
      setSharedDisplayMode("pip");
      announce("已打开独立置顶小窗");
    } catch (err) {
      showSharedNotice(err instanceof Error ? err.message : String(err));
    }
  }, [
    activeDisplayId,
    announce,
    audioMode,
    controlMode,
    deviceTitle,
    handleSelectAudioMode,
    pcAudioActive,
    qualityPreset,
    registerFrameHandler,
    requestKeyframe,
    sendControl,
    setQualityPreset,
    switchControlMode,
    videoDims,
  ]);

  useEffect(() => {
    registerPipOpener(openPipMode);
    return () => registerPipOpener(null);
  }, [openPipMode]);

  // Sync metadata into active PiP window
  useEffect(() => {
    getActivePipController()?.updateMeta({
      deviceTitle,
      controlMode,
      qualityPreset,
      audioMode,
      activeDisplayId,
      rttMs: state?.rttMs ?? null,
    });
  }, [activeDisplayId, audioMode, controlMode, deviceTitle, qualityPreset, state?.rttMs]);

  // Return to sidebar if disconnected/unpaired/revoked while floating or PiP
  useEffect(() => {
    if (supState === "unpaired" || supState === "revoked" || supState === "disconnected") {
      if (displayMode !== "sidebar") {
        setSharedDisplayMode("sidebar");
      }
    }
  }, [displayMode, supState]);

  // Auto-adapt floating window aspect ratio when phone switches portrait <-> landscape
  useEffect(() => {
    const prevLandscape = lastOrientationRef.current;
    if (prevLandscape === isLandscape) return;
    lastOrientationRef.current = isLandscape;
    if (displayMode === "floating" && !floatCollapsed) {
      setSharedFloatRect((prev) => {
        const nextIdeal = computeDefaultFloatRect(videoDims);
        const centerX = prev.left + prev.width / 2;
        const centerY = prev.top + prev.height / 2;
        return clampFloatRect(
          {
            left: Math.round(centerX - nextIdeal.width / 2),
            top: Math.round(centerY - nextIdeal.height / 2),
            width: nextIdeal.width,
            height: nextIdeal.height,
          },
          false
        );
      });
      announce(isLandscape ? "手机悬浮窗已自动适配横屏尺寸" : "手机悬浮窗已自动适配竖屏尺寸");
    }
  }, [announce, displayMode, floatCollapsed, isLandscape, videoDims]);

  // Promote in-page floating window into browser Top Layer via native popover="manual" when supported
  useEffect(() => {
    const el = floatWinRef.current as (HTMLDivElement & { showPopover?: () => void; hidePopover?: () => void }) | null;
    if (!el) return;
    if (displayMode === "floating") {
      try {
        if (typeof el.showPopover === "function" && !el.matches(":popover-open")) {
          el.showPopover();
        }
      } catch {
        // Fallback to standard fixed z-index positioning.
      }
    } else {
      try {
        if (typeof el.hidePopover === "function" && el.matches(":popover-open")) {
          el.hidePopover();
        }
      } catch {
        // Ignore.
      }
    }
  }, [displayMode, supState]);

  // Keep floating window clamped inside viewport when browser window resizes
  useEffect(() => {
    if (displayMode !== "floating") return;
    const onWinResize = () => {
      setSharedFloatRect((prev) => clampFloatRect(prev, floatCollapsed));
    };
    window.addEventListener("resize", onWinResize);
    return () => window.removeEventListener("resize", onWinResize);
  }, [displayMode, floatCollapsed]);

  // Global 0ms Ctrl+Shift+T takeover toggle
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "t") {
        if (supState !== "ready") return;
        e.preventDefault();
        const next: ControlMode = controlMode === "takeover" ? "view-only" : "takeover";
        void switchControlMode(next).catch((err) => {
          showSharedNotice(err instanceof Error ? err.message : String(err));
        });
      } else if (e.key === "Escape") {
        setShowFloatHelp(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [controlMode, supState, switchControlMode]);

  const dockToSidebar = useCallback(() => {
    setSharedFloatCollapsed(false);
    setSharedDisplayMode("sidebar");
    announce("手机屏幕已收回侧边栏");
  }, [announce]);

  const handleDragPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    const target = e.target as HTMLElement | null;
    const interactive = target?.closest("button, input, select, textarea, a");
    const isHandle = Boolean(target?.closest(".dshgb-drag-handle"));
    if (e.button !== 0 || (interactive && !isHandle)) return;

    const winEl = floatWinRef.current;
    if (!winEl) return;
    const rect = winEl.getBoundingClientRect();
    dragSessionRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      offsetX: e.clientX - rect.left,
      offsetY: e.clientY - rect.top,
      moved: false,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore.
    }
  };

  const handleDragPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const sess = dragSessionRef.current;
    if (!sess || sess.pointerId !== e.pointerId) return;
    if (!sess.moved && Math.hypot(e.clientX - sess.startX, e.clientY - sess.startY) < 4) return;
    if (!sess.moved) {
      sess.moved = true;
      setDragging(true);
    }
    setSharedFloatRect((prev) =>
      clampFloatRect(
        {
          ...prev,
          left: Math.round(e.clientX - sess.offsetX),
          top: Math.round(e.clientY - sess.offsetY),
        },
        floatCollapsed
      )
    );
  };

  const handleDragPointerEnd = (e: React.PointerEvent<HTMLElement>) => {
    if (dragSessionRef.current?.pointerId === e.pointerId) {
      dragSessionRef.current = null;
      setDragging(false);
    }
  };

  const handleHandleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    const step = e.shiftKey ? 48 : 16;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      setSharedFloatRect((prev) => clampFloatRect({ ...prev, left: prev.left - step }, floatCollapsed));
      announce("悬浮窗已向左移动");
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      setSharedFloatRect((prev) => clampFloatRect({ ...prev, left: prev.left + step }, floatCollapsed));
      announce("悬浮窗已向右移动");
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSharedFloatRect((prev) => clampFloatRect({ ...prev, top: prev.top - step }, floatCollapsed));
      announce("悬浮窗已向上移动");
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setSharedFloatRect((prev) => clampFloatRect({ ...prev, top: prev.top + step }, floatCollapsed));
      announce("悬浮窗已向下移动");
    }
  };

  const handleResizePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || floatCollapsed) return;
    e.stopPropagation();
    resizeSessionRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startW: floatRect.width,
      startH: floatRect.height,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore.
    }
  };

  const handleResizePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const sess = resizeSessionRef.current;
    if (!sess || sess.pointerId !== e.pointerId) return;
    const nextW = sess.startW + (e.clientX - sess.startX);
    const nextH = sess.startH + (e.clientY - sess.startY);
    setSharedFloatRect((prev) =>
      clampFloatRect(
        {
          ...prev,
          width: Math.round(nextW),
          height: Math.round(nextH),
        },
        false
      )
    );
  };

  const handleResizePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (resizeSessionRef.current?.pointerId === e.pointerId) {
      resizeSessionRef.current = null;
    }
  };

  const snapFloatCorner = (corner: "center" | "top-right" | "bottom-right") => {
    const vw = typeof window !== "undefined" ? window.innerWidth : 1440;
    const vh = typeof window !== "undefined" ? window.innerHeight : 900;
    setSharedFloatRect((prev) => {
      const effW = floatCollapsed ? 240 : prev.width;
      const effH = floatCollapsed ? 40 : prev.height;
      const nextPos =
        corner === "center"
          ? { left: Math.round((vw - effW) / 2), top: Math.round((vh - effH) / 2) }
          : corner === "top-right"
            ? { left: vw - effW - 20, top: 20 }
            : { left: vw - effW - 20, top: vh - effH - 20 };
      return clampFloatRect({ ...prev, ...nextPos }, floatCollapsed);
    });
    announce(corner === "center" ? "悬浮窗已居中" : corner === "top-right" ? "悬浮窗已停靠右上角" : "悬浮窗已停靠右下角");
  };

  const handleDownloadScreenshot = useCallback(() => {
    const url = `${API_BASE}/screenshot.png?displayId=${activeDisplayId}&t=${Date.now()}`;
    const link = document.createElement("a");
    link.href = url;
    link.download = `phone-screen-${Date.now()}.png`;
    link.target = "_blank";
    link.click();
    showSharedNotice("已触发手机截屏下载");
  }, [activeDisplayId]);

  const showFloating =
    displayMode === "floating" &&
    supState !== "unpaired" &&
    supState !== "revoked" &&
    supState !== "disconnected";

  if (!showFloating) {
    return liveAnnouncement ? (
      <div className="dshgb-sr-only" aria-live="polite">
        {liveAnnouncement}
      </div>
    ) : null;
  }

  const displays = state?.displays ?? [];
  const bgDisplay = displays.find((d) => d.id !== 0 && d.isDshBackground);
  const statusCapsuleText =
    supState === "ready"
      ? `${liveFps > 0 ? liveFps : state?.qualityProfile?.maxFps ?? 30}fps${state?.rttMs !== null && state?.rttMs !== undefined ? ` · ${state.rttMs}ms` : ""}`
      : "自动重连中…";
  const statusTone = supState === "ready" ? "ready" : "connecting";

  return (
    <>
      <div className="dshgb-sr-only" aria-live="polite">
        {liveAnnouncement}
      </div>
      <div
        ref={floatWinRef}
        {...({ popover: "manual" } as Record<string, unknown>)}
        className="dshgb-floating-window"
        data-testid="dshgb-floating-window"
        style={{
          left: `${floatRect.left}px`,
          top: `${floatRect.top}px`,
          width: floatCollapsed ? "260px" : `${floatRect.width}px`,
          height: floatCollapsed ? "40px" : `${floatRect.height}px`,
        }}
      >
        <div
          className={`dshgb-floating-header ${dragging ? "dragging" : ""}`}
          onPointerDown={handleDragPointerDown}
          onPointerMove={handleDragPointerMove}
          onPointerUp={handleDragPointerEnd}
          onPointerCancel={handleDragPointerEnd}
          onLostPointerCapture={handleDragPointerEnd}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 4, minWidth: 0, flex: 1 }}>
            <button
              type="button"
              className={`dshgb-drag-handle ${dragging ? "dragging" : ""}`}
              aria-label="拖动手机悬浮窗，可使用方向键移动，Shift 加方向键大步移动"
              title="拖动移动窗口（聚焦后可用方向键微调）"
              onKeyDown={handleHandleKeyDown}
            >
              <GripDotsIcon size={13} />
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", maxWidth: 110 }}>{deviceTitle}</span>
            </button>
            <span className={`dshgb-status-pill ${statusTone}`}>{statusCapsuleText}</span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 2, flexShrink: 0 }}>
            {!floatCollapsed && (
              <>
                {connectedDevices.length > 1 && (
                  <select
                    aria-label="切换悬浮窗手机"
                    className="dshgb-quality-select"
                    style={{ height: 24, fontSize: 11, maxWidth: 96 }}
                    value={activeDeviceId || ""}
                    disabled={busy}
                    onChange={(e) => {
                      const id = e.target.value;
                      if (id) void runAction(() => switchActiveDevice(id).then(() => {}));
                    }}
                  >
                    {connectedDevices.map((d) => (
                      <option key={d.deviceId} value={d.deviceId}>
                        {d.deviceName}
                      </option>
                    ))}
                  </select>
                )}
                <select
                  aria-label="声音输出模式"
                  className="dshgb-quality-select"
                  style={{ height: 24, fontSize: 11 }}
                  value={audioMode}
                  disabled={busy}
                  onChange={(e) => {
                    const next = e.target.value as AudioOutputMode;
                    void handleSelectAudioMode(next);
                  }}
                >
                  {AUDIO_MODE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.shortLabel}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className={`dshgb-ghost-btn ${controlMode === "takeover" ? "active" : ""}`}
                  style={{ height: 24, padding: "0 6px", fontSize: 11.5 }}
                  title="接管操作 (Ctrl+Shift+T)"
                  onClick={() => {
                    const next: ControlMode = controlMode === "takeover" ? "view-only" : "takeover";
                    void switchControlMode(next).catch((err) => {
                      showSharedNotice(err instanceof Error ? err.message : String(err));
                    });
                  }}
                >
                  {controlMode === "takeover" ? "接管中" : "接管"}
                </button>
                <button
                  type="button"
                  className="dshgb-ghost-btn"
                  style={{ height: 24, padding: "0 6px", fontSize: 11.5 }}
                  title="弹出系统级桌面置顶小窗 (Document Picture-in-Picture)"
                  onClick={() => void openPipMode()}
                >
                  置顶小窗
                </button>
                <button
                  type="button"
                  className="dshgb-ghost-btn"
                  style={{ height: 24, padding: "0 5px", fontSize: 11.5 }}
                  title="悬浮窗位置与快捷键帮助"
                  onClick={() => setShowFloatHelp((v) => !v)}
                >
                  ?
                </button>
              </>
            )}
            <button
              type="button"
              className="dshgb-ghost-btn"
              style={{ height: 24, padding: "0 6px", fontSize: 11.5 }}
              title={floatCollapsed ? "展开悬浮窗" : "折叠成迷你条"}
              onClick={() => {
                const nextCollapsed = !floatCollapsed;
                setSharedFloatCollapsed(nextCollapsed);
                setSharedFloatRect((prev) => clampFloatRect(prev, nextCollapsed));
              }}
            >
              {floatCollapsed ? "展开" : "折叠"}
            </button>
            <button
              type="button"
              className="dshgb-ghost-btn"
              style={{ height: 24, padding: "0 6px", fontSize: 11.5 }}
              title="收回右侧边栏"
              onClick={dockToSidebar}
            >
              收回
            </button>
          </div>
        </div>

        {!floatCollapsed && showFloatHelp && (
          <div
            style={{
              padding: "6px 10px",
              fontSize: 11.5,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              flexWrap: "wrap",
              borderBottom: "1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.08))",
              background: "var(--dsw-alias-bg-layer-2, #ffffff)",
            }}
          >
            <span style={{ color: "var(--dsw-alias-label-secondary, #4f5562)" }}>
              聚焦拖动手柄后可用方向键微调（Shift+方向键大步移动），右下角可拉伸缩放。
            </span>
            <div style={{ display: "flex", gap: 4 }}>
              <button type="button" className="dshgb-ghost-btn" style={{ height: 22, fontSize: 11 }} onClick={() => snapFloatCorner("center")}>
                居中
              </button>
              <button type="button" className="dshgb-ghost-btn" style={{ height: 22, fontSize: 11 }} onClick={() => snapFloatCorner("top-right")}>
                右上
              </button>
              <button type="button" className="dshgb-ghost-btn" style={{ height: 22, fontSize: 11 }} onClick={() => snapFloatCorner("bottom-right")}>
                右下
              </button>
            </div>
          </div>
        )}

        {!floatCollapsed && (
          <>
            <div className="dshgb-stage-wrap" style={{ padding: "6px 8px 4px" }}>
              <div style={{ position: "relative", flex: 1, minHeight: 0, display: "flex" }}>
                <ScreenCanvas
                  registerFrameHandler={registerFrameHandler}
                  controlMode={controlMode}
                  onSendControl={sendControl}
                  onRequestTakeover={() => void switchControlMode("takeover")}
                  onRequestKeyframe={requestKeyframe}
                  onSoftReconnect={softReconnectWs}
                  onRetryScreen={() => {
                    void runAction(async () => {
                      await retryScreen();
                    });
                  }}
                  onFpsChange={setSharedLiveFps}
                  onDimensionsChange={setSharedVideoDims}
                  state={supState}
                  activeDisplayId={activeDisplayId}
                  activeScreenTransport={state?.activeScreenTransport ?? null}
                  scrcpyAvailable={state?.scrcpyAvailable ?? true}
                  scrcpyServerPath={state?.scrcpyServerPath}
                  scrcpyAvailableReason={state?.scrcpyAvailableReason ?? null}
                  screenError={state?.screenError ?? null}
                  statusDetail={state?.statusDetail ?? null}
                />

                {bgDisplay && (
                  <div className="dshgb-display-capsule">
                    <button
                      type="button"
                      className={`dshgb-capsule-btn ${activeDisplayId === 0 ? "active" : ""}`}
                      onClick={() => void runAction(() => setActiveDisplay(0))}
                    >
                      主屏
                    </button>
                    <button
                      type="button"
                      className={`dshgb-capsule-btn ${activeDisplayId === bgDisplay.id ? "active" : ""}`}
                      onClick={() => void runAction(() => setActiveDisplay(bgDisplay.id))}
                    >
                      AI 后台屏
                    </button>
                  </div>
                )}

                {audioNeedsUnlock && pcAudioActive && supState === "ready" && (
                  <div className="dshgb-stage-overlay">
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      点击即可开启电脑声音
                    </span>
                    <button
                      type="button"
                      className="dshgb-btn-primary"
                      style={{ height: 26, padding: "0 10px", fontSize: 12 }}
                      onClick={() => void audioPlayerRef.current?.unlock()}
                    >
                      开启声音
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="dshgb-bottombar">
              <button
                type="button"
                className="dshgb-bottom-btn"
                onClick={() => {
                  if (controlMode !== "takeover") {
                    showSharedNotice("请先开启「接管」(Ctrl+Shift+T)");
                    return;
                  }
                  sendControl({ type: "key", keyCode: 4 });
                }}
              >
                返回
              </button>
              <button
                type="button"
                className="dshgb-bottom-btn"
                onClick={() => {
                  if (controlMode !== "takeover") {
                    showSharedNotice("请先开启「接管」(Ctrl+Shift+T)");
                    return;
                  }
                  sendControl({ type: "key", keyCode: 3 });
                }}
              >
                主页
              </button>
              <button
                type="button"
                className="dshgb-bottom-btn"
                onClick={() => {
                  if (controlMode !== "takeover") {
                    showSharedNotice("请先开启「接管」(Ctrl+Shift+T)");
                    return;
                  }
                  sendControl({ type: "key", keyCode: 187 });
                }}
              >
                多任务
              </button>
              <button
                type="button"
                className="dshgb-bottom-btn"
                onClick={() => {
                  if (controlMode !== "takeover") {
                    showSharedNotice("请先开启「接管」(Ctrl+Shift+T)");
                    return;
                  }
                  const next = !screenAwake;
                  setSharedScreenAwake(next);
                  sendControl({ type: "screen-power", on: next });
                }}
              >
                {screenAwake ? "息屏" : "唤醒"}
              </button>
              <button type="button" className="dshgb-bottom-btn" onClick={handleDownloadScreenshot}>
                截图
              </button>
            </div>

            <div
              className="dshgb-resize-grip"
              title="拖拽调整悬浮窗大小"
              onPointerDown={handleResizePointerDown}
              onPointerMove={handleResizePointerMove}
              onPointerUp={handleResizePointerEnd}
              onPointerCancel={handleResizePointerEnd}
              onLostPointerCapture={handleResizePointerEnd}
            />
          </>
        )}
      </div>
    </>
  );
}
