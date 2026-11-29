import React, { useCallback, useEffect, useRef, useState } from "react";
import type { AudioOutputMode, ControlMode, QualityPreset, ToolScopeMode } from "@dsh-go-bridge/core";
import { injectDshNativeStyles } from "./dsh-native-styles.js";
import { OnboardingWizard } from "./OnboardingWizard.js";
import { PcmAudioPlayer } from "./pcm-audio-player.js";
import { isDocumentPiPSupported, openPhonePipWindow, type PhonePipController } from "./pip-window.js";
import { ScreenCanvas } from "./ScreenCanvas.js";
import { API_BASE, useBridgeClient } from "./useBridgeClient.js";

const QUALITY_OPTIONS: Array<{ id: QualityPreset; label: string }> = [
  { id: "high", label: "60fps" },
  { id: "balanced", label: "30fps" },
  { id: "low", label: "15fps" },
];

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

type DisplayMode = "sidebar" | "floating" | "pip";

interface FloatRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

const FLOAT_CHROME_HEIGHT = 76;
const FLOAT_MIN_WIDTH = 280;
const FLOAT_MIN_HEIGHT = 240;

function computeDefaultFloatRect(dims: { width: number; height: number }): FloatRect {
  const vw = typeof window !== "undefined" ? window.innerWidth : 1440;
  const vh = typeof window !== "undefined" ? window.innerHeight : 900;
  const isLandscape = dims.width > dims.height;
  const aspect = dims.width > 0 && dims.height > 0 ? dims.width / dims.height : isLandscape ? 20 / 9 : 9 / 20;

  if (isLandscape) {
    const maxW = Math.max(420, vw - 48);
    const maxH = Math.max(280, vh - 48);
    let width = Math.min(800, maxW);
    let height = Math.round((width - 20) / aspect) + FLOAT_CHROME_HEIGHT;
    if (height > maxH) {
      height = maxH;
      width = Math.min(maxW, Math.round((height - FLOAT_CHROME_HEIGHT) * aspect) + 20);
    }
    return {
      left: Math.max(16, Math.round((vw - width) / 2)),
      top: Math.max(16, Math.round((vh - height) / 2)),
      width: Math.max(420, width),
      height: Math.max(FLOAT_MIN_HEIGHT, height),
    };
  }

  const maxH = Math.max(360, vh - 48);
  const height = Math.min(740, maxH);
  const width = Math.min(vw - 32, Math.max(320, Math.round((height - FLOAT_CHROME_HEIGHT) * aspect) + 20));
  return {
    left: Math.max(16, vw - width - 24),
    top: Math.max(16, Math.round((vh - height) / 2)),
    width,
    height,
  };
}

function clampFloatRect(rect: FloatRect, collapsed: boolean): FloatRect {
  const vw = typeof window !== "undefined" ? window.innerWidth : 1440;
  const vh = typeof window !== "undefined" ? window.innerHeight : 900;
  const effW = collapsed ? Math.min(260, vw - 16) : Math.max(FLOAT_MIN_WIDTH, Math.min(rect.width, vw - 16));
  const effH = collapsed ? 40 : Math.max(FLOAT_MIN_HEIGHT, Math.min(rect.height, vh - 16));
  const maxLeft = Math.max(0, vw - effW);
  const maxTop = Math.max(0, vh - effH);
  return {
    left: Math.max(0, Math.min(rect.left, maxLeft)),
    top: Math.max(0, Math.min(rect.top, maxTop)),
    width: collapsed ? rect.width : effW,
    height: collapsed ? rect.height : effH,
  };
}

function PhoneIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="4.25" y="1.75" width="7.5" height="12.5" rx="1.75" />
      <line x1="7" y1="12" x2="9" y2="12" />
    </svg>
  );
}

function HandCursorIcon({ size = 13 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5.5 2.5L12.5 8.2L9.1 9.1L10.9 12.9L9.4 13.6L7.6 9.8L5.5 12V2.5Z" />
    </svg>
  );
}

function FloatWindowIcon({ size = 13 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="2" y="3" width="12" height="10" rx="1.75" />
      <rect x="7.5" y="7" width="5" height="4.25" rx="0.9" fill="currentColor" fillOpacity="0.18" />
    </svg>
  );
}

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

function SpeakerIcon({ muted = false, size = 13 }: { muted?: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2.5 6.2H5.2L8.6 3.3V12.7L5.2 9.8H2.5V6.2Z" />
      {muted ? (
        <>
          <line x1="11.2" y1="6.2" x2="14.2" y2="9.8" />
          <line x1="14.2" y1="6.2" x2="11.2" y2="9.8" />
        </>
      ) : (
        <>
          <path d="M11.1 5.7C11.9 6.5 11.9 9.5 11.1 10.3" />
          <path d="M12.9 4C14.5 5.6 14.5 10.4 12.9 12" />
        </>
      )}
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3.5 8.2L6.6 11.3L12.5 5" />
    </svg>
  );
}

export interface BridgePanelProps {
  layout?: "sidebar";
}

/**
 * Minimalist v2 phone screen panel with Option C hybrid floating window support:
 * - Default: docked cleanly in the right sidebar, with automatic landscape-detection capsule hint.
 * - Mode 2 ("floating"): in-page Top-Layer (`popover="manual"` + fixed fallback) draggable & resizable
 *   floating window that automatically adapts aspect ratio between portrait and landscape.
 * - Mode 3 ("pip"): independent OS-level always-on-top window via Document Picture-in-Picture (or popup fallback).
 */
export function BridgePanel(_props: BridgePanelProps) {
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const showNotice = useCallback((text: string) => {
    setNotice(text);
    if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => setNotice(null), 3200);
  }, []);

  const {
    state,
    registerFrameHandler,
    connect,
    disconnect,
    switchActiveDevice,
    reconnect,
    retryScreen,
    endPhoneRun,
    pairUsb,
    pairWireless,
    unpair,
    sendControl,
    requestKeyframe,
    softReconnectWs,
    switchControlMode,
    setToolScope,
    setQualityPreset,
    setAudioMode,
    setActiveDisplay,
  } = useBridgeClient({
    onControlRejected: showNotice,
  });

  const [menuOpen, setMenuOpen] = useState(false);
  const [addPhoneOpen, setAddPhoneOpen] = useState(false);
  const [addPairAddr, setAddPairAddr] = useState("");
  const [addPairCode, setAddPairCode] = useState("");
  const [audioMenuOpen, setAudioMenuOpen] = useState(false);
  const [audioNeedsUnlock, setAudioNeedsUnlock] = useState(false);
  const [busy, setBusy] = useState(false);
  const [liveFps, setLiveFps] = useState(0);
  const [screenAwake, setScreenAwake] = useState(true);
  const [displayMode, setDisplayMode] = useState<DisplayMode>("sidebar");
  const [videoDims, setVideoDims] = useState<{ width: number; height: number }>({ width: 1080, height: 2400 });
  const [landscapeHintDismissed, setLandscapeHintDismissed] = useState(false);

  // Floating window state
  const [floatCollapsed, setFloatCollapsed] = useState(false);
  const [floatRect, setFloatRect] = useState<FloatRect>(() => computeDefaultFloatRect({ width: 1080, height: 2400 }));
  const [dragging, setDragging] = useState(false);
  const [showFloatHelp, setShowFloatHelp] = useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");

  const popoverRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const audioPopoverRef = useRef<HTMLDivElement | null>(null);
  const audioTriggerRef = useRef<HTMLButtonElement | null>(null);
  const audioPlayerRef = useRef<PcmAudioPlayer | null>(null);
  const lastAudioErrRef = useRef<string | null>(null);
  const floatWinRef = useRef<HTMLDivElement | null>(null);
  const pipControllerRef = useRef<PhonePipController | null>(null);
  const lastFallbackAtRef = useRef<number>(0);
  const lastOrientationRef = useRef<boolean>(false);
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

  const announce = useCallback((msg: string) => {
    setLiveAnnouncement(msg);
    if (announceTimerRef.current !== null) window.clearTimeout(announceTimerRef.current);
    announceTimerRef.current = window.setTimeout(() => setLiveAnnouncement(""), 1100);
  }, []);

  useEffect(() => {
    injectDshNativeStyles();
    return () => {
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
      if (announceTimerRef.current !== null) window.clearTimeout(announceTimerRef.current);
      pipControllerRef.current?.close();
      pipControllerRef.current = null;
    };
  }, []);

  // Surface virtual display auto-fallback notification as toast
  useEffect(() => {
    const alert = state?.displayFallbackAlert;
    if (alert && alert.at > lastFallbackAtRef.current) {
      lastFallbackAtRef.current = alert.at;
      showNotice(alert.reason);
    }
  }, [state?.displayFallbackAlert, showNotice]);

  const supState = state?.state ?? "unpaired";
  const controlMode: ControlMode = state?.controlMode ?? "view-only";
  const toolScope: ToolScopeMode = state?.toolScope ?? "phone-only";
  const qualityPreset: QualityPreset = state?.qualityPreset ?? "balanced";
  const audioMode: AudioOutputMode = state?.audioMode ?? "phone-only";
  const audioError = state?.audioError ?? null;
  const pcAudioActive = audioMode === "pc-only" || audioMode === "both";
  const activeDeviceId = state?.activeDeviceId ?? null;
  const connectedDevices = state?.connectedDevices ?? [];
  const activeDevice = connectedDevices.find((d) => d.isActive) ?? connectedDevices[0] ?? null;
  const activeDisplayId = state?.activeDisplayId ?? 0;
  const deviceTitle = activeDevice?.deviceName || state?.health?.deviceName || state?.pairedDevices?.[0]?.deviceName || "手机屏幕";
  const readyCount = connectedDevices.filter((d) => d.state === "ready").length;
  const isLandscape = videoDims.width > videoDims.height;

  // Single persistent PCM audio player shared seamlessly across sidebar / floating / PiP modes
  useEffect(() => {
    const player = new PcmAudioPlayer({
      onNeedsUnlockChange: setAudioNeedsUnlock,
    });
    audioPlayerRef.current = player;
    const unsub = registerFrameHandler((buf) => {
      player.feedFrame(buf);
    });
    return () => {
      unsub();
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
      showNotice(audioError);
    } else if (!audioError) {
      lastAudioErrRef.current = null;
    }
  }, [audioError, showNotice]);

  // Auto-adapt floating window aspect ratio when phone switches portrait <-> landscape
  useEffect(() => {
    const prevLandscape = lastOrientationRef.current;
    if (prevLandscape === isLandscape) return;
    lastOrientationRef.current = isLandscape;
    if (!isLandscape) {
      setLandscapeHintDismissed(false);
    }
    if (displayMode === "floating" && !floatCollapsed) {
      setFloatRect((prev) => {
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
      requestKeyframe();
    } else {
      try {
        if (typeof el.hidePopover === "function" && el.matches(":popover-open")) {
          el.hidePopover();
        }
      } catch {
        // Ignore.
      }
    }
  }, [displayMode, requestKeyframe]);

  // Keep floating window clamped inside viewport when browser window resizes
  useEffect(() => {
    if (displayMode !== "floating") return;
    const onWinResize = () => {
      setFloatRect((prev) => clampFloatRect(prev, floatCollapsed));
    };
    window.addEventListener("resize", onWinResize);
    return () => window.removeEventListener("resize", onWinResize);
  }, [displayMode, floatCollapsed]);

  // Sync metadata into active PiP window
  useEffect(() => {
    pipControllerRef.current?.updateMeta({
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
      if (pipControllerRef.current) {
        pipControllerRef.current.close();
        pipControllerRef.current = null;
      }
      if (displayMode !== "sidebar") {
        setDisplayMode("sidebar");
      }
    }
  }, [displayMode, supState]);

  // Global 0ms Ctrl+Shift+T toggle
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "t") {
        e.preventDefault();
        const next: ControlMode = controlMode === "takeover" ? "view-only" : "takeover";
        void switchControlMode(next).catch((err) => {
          showNotice(err instanceof Error ? err.message : String(err));
        });
      } else if (e.key === "Escape") {
        setMenuOpen(false);
        setAudioMenuOpen(false);
        setShowFloatHelp(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [controlMode, switchControlMode, showNotice]);

  // Close popovers on outside click
  useEffect(() => {
    if (!menuOpen && !audioMenuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (menuOpen && !popoverRef.current?.contains(target) && !triggerRef.current?.contains(target)) {
        setMenuOpen(false);
      }
      if (audioMenuOpen && !audioPopoverRef.current?.contains(target) && !audioTriggerRef.current?.contains(target)) {
        setAudioMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, [audioMenuOpen, menuOpen]);

  const runAction = useCallback(
    async (fn: () => Promise<void>) => {
      setBusy(true);
      try {
        await fn();
      } catch (err) {
        showNotice(err instanceof Error ? err.message : String(err));
      } finally {
        setBusy(false);
      }
    },
    [showNotice]
  );

  const openInPageFloat = useCallback(() => {
    if (pipControllerRef.current) {
      pipControllerRef.current.close();
      pipControllerRef.current = null;
    }
    setFloatCollapsed(false);
    setFloatRect(computeDefaultFloatRect(videoDims));
    setDisplayMode("floating");
    announce("已弹出页内手机悬浮窗");
  }, [announce, videoDims]);

  const dockToSidebar = useCallback(() => {
    if (pipControllerRef.current) {
      pipControllerRef.current.close();
      pipControllerRef.current = null;
    }
    setFloatCollapsed(false);
    setDisplayMode("sidebar");
    window.setTimeout(() => requestKeyframe(), 40);
    announce("手机屏幕已收回侧边栏");
  }, [announce, requestKeyframe]);

  const handleSelectAudioMode = useCallback(
    async (nextMode: AudioOutputMode) => {
      if (nextMode === "pc-only" || nextMode === "both") {
        void audioPlayerRef.current?.unlock();
      }
      await runAction(async () => {
        await setAudioMode(nextMode);
        const opt = AUDIO_MODE_OPTIONS.find((o) => o.id === nextMode);
        if (opt) showNotice(`声音输出已切换：${opt.title}（${opt.desc}）`);
      });
    },
    [runAction, setAudioMode, showNotice]
  );

  const openPipMode = useCallback(async () => {
    if (pcAudioActive) {
      void audioPlayerRef.current?.unlock();
    }
    if (pipControllerRef.current) {
      try {
        pipControllerRef.current.window.focus();
      } catch {}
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
          pipControllerRef.current = null;
          setDisplayMode((cur) => (cur === "pip" ? "sidebar" : cur));
          window.setTimeout(() => requestKeyframe(), 50);
        },
      });
      pipControllerRef.current = ctrl;
      setDisplayMode("pip");
      announce("已打开独立置顶小窗");
    } catch (err) {
      showNotice(err instanceof Error ? err.message : String(err));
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
    showNotice,
    switchControlMode,
    videoDims,
  ]);

  // Drag handlers (pointer capture + 4px threshold + clamped coordinates)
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
    } catch {}
  };

  const handleDragPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const sess = dragSessionRef.current;
    if (!sess || sess.pointerId !== e.pointerId) return;
    if (!sess.moved && Math.hypot(e.clientX - sess.startX, e.clientY - sess.startY) < 4) return;
    if (!sess.moved) {
      sess.moved = true;
      setDragging(true);
    }
    setFloatRect((prev) =>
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
      setFloatRect((prev) => clampFloatRect({ ...prev, left: prev.left - step }, floatCollapsed));
      announce("悬浮窗已向左移动");
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      setFloatRect((prev) => clampFloatRect({ ...prev, left: prev.left + step }, floatCollapsed));
      announce("悬浮窗已向右移动");
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setFloatRect((prev) => clampFloatRect({ ...prev, top: prev.top - step }, floatCollapsed));
      announce("悬浮窗已向上移动");
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setFloatRect((prev) => clampFloatRect({ ...prev, top: prev.top + step }, floatCollapsed));
      announce("悬浮窗已向下移动");
    }
  };

  // Bottom-right resize grip handlers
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
    } catch {}
  };

  const handleResizePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const sess = resizeSessionRef.current;
    if (!sess || sess.pointerId !== e.pointerId) return;
    const nextW = sess.startW + (e.clientX - sess.startX);
    const nextH = sess.startH + (e.clientY - sess.startY);
    setFloatRect((prev) =>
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
    setFloatRect((prev) => {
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

  const displays = state?.displays ?? [];
  const bgDisplay = displays.find((d) => d.id !== 0 && d.isDshBackground);

  const statusCapsuleText =
    supState === "ready"
      ? `${liveFps > 0 ? liveFps : state?.qualityProfile?.maxFps ?? 30}fps${state?.rttMs !== null && state?.rttMs !== undefined ? ` · ${state.rttMs}ms` : ""}`
      : supState === "connecting"
        ? "自动重连中…"
        : supState === "disconnected"
          ? "已断开"
          : supState === "revoked"
            ? "需重新配对"
            : "未配对";

  const statusTone = supState === "ready" ? "ready" : supState === "connecting" ? "connecting" : "idle";

  const handleDownloadScreenshot = useCallback(() => {
    const url = `${API_BASE}/screenshot.png?displayId=${activeDisplayId}&t=${Date.now()}`;
    const link = document.createElement("a");
    link.href = url;
    link.download = `phone-screen-${Date.now()}.png`;
    link.target = "_blank";
    link.click();
    showNotice("已触发手机截屏下载");
  }, [activeDisplayId, showNotice]);

  const renderBottomNavBar = () => (
    <div className="dshgb-bottombar">
      <button
        type="button"
        className="dshgb-bottom-btn"
        onClick={() => {
          if (controlMode !== "takeover") {
            showNotice("请先开启「接管」(Ctrl+Shift+T)");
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
            showNotice("请先开启「接管」(Ctrl+Shift+T)");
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
            showNotice("请先开启「接管」(Ctrl+Shift+T)");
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
            showNotice("请先开启「接管」(Ctrl+Shift+T)");
            return;
          }
          const next = !screenAwake;
          setScreenAwake(next);
          sendControl({ type: "screen-power", on: next });
        }}
      >
        {screenAwake ? "息屏" : "唤醒"}
      </button>
      <button type="button" className="dshgb-bottom-btn" onClick={handleDownloadScreenshot}>
        截图
      </button>
    </div>
  );

  const renderActiveCanvasStage = (inFloating: boolean) => (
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
        onFpsChange={setLiveFps}
        onDimensionsChange={setVideoDims}
        state={supState}
        activeDisplayId={activeDisplayId}
        activeScreenTransport={state?.activeScreenTransport ?? null}
        scrcpyAvailable={state?.scrcpyAvailable ?? true}
        scrcpyServerPath={state?.scrcpyServerPath}
        scrcpyAvailableReason={state?.scrcpyAvailableReason ?? null}
        screenError={state?.screenError ?? null}
        statusDetail={state?.statusDetail ?? null}
      />

      {/* Smart landscape hint capsule ONLY in narrow sidebar mode */}
      {!inFloating && supState === "ready" && isLandscape && !landscapeHintDismissed && (
        <div className="dshgb-landscape-hint" onClick={(e) => e.stopPropagation()}>
          <span>横屏画面</span>
          <button
            type="button"
            className="dshgb-landscape-hint-action"
            onClick={() => openInPageFloat()}
          >
            弹出悬浮窗
          </button>
          <button
            type="button"
            className="dshgb-landscape-hint-close"
            aria-label="关闭横屏提示"
            onClick={() => setLandscapeHintDismissed(true)}
          >
            ×
          </button>
        </div>
      )}

      {/* Optional manual display switch capsule (ONLY shown when dsh-Go virtual background display exists) */}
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
    </div>
  );

  return (
    <div className="dshgb-panel">
      {/* Screen-reader live region for draggable floating window announcements */}
      <div className="dshgb-sr-only" aria-live="polite">
        {liveAnnouncement}
      </div>

      {/* 1. Single-row Minimalist Top Bar */}
      <div className="dshgb-topbar">
        <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0, flex: 1 }}>
          <button
            ref={triggerRef}
            type="button"
            className="dshgb-ghost-btn"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
            style={{ minWidth: 0, maxWidth: "56%" }}
          >
            <PhoneIcon size={14} />
            <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{deviceTitle}</span>
            {connectedDevices.length > 1 && (
              <span
                style={{
                  fontSize: 10.5,
                  padding: "0 5px",
                  borderRadius: 999,
                  background: "var(--dsw-alias-interactive-bg-hover, rgba(38, 49, 72, 0.1))",
                  flexShrink: 0,
                }}
                title={`已配置 ${connectedDevices.length} 台手机，其中 ${readyCount} 台在线`}
              >
                {readyCount}/{connectedDevices.length}
              </span>
            )}
          </button>

          <span className={`dshgb-status-pill ${statusTone}`}>{statusCapsuleText}</span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 3, flexShrink: 0 }}>
          {supState === "ready" && (
            <button
              ref={audioTriggerRef}
              type="button"
              className={`dshgb-ghost-btn ${pcAudioActive ? "active" : ""}`}
              aria-haspopup="menu"
              aria-expanded={audioMenuOpen}
              aria-label="声音输出菜单"
              title={`声音输出：${AUDIO_MODE_OPTIONS.find((o) => o.id === audioMode)?.title ?? "仅手机出声"}`}
              style={{ padding: "0 6px" }}
              onClick={() => {
                setMenuOpen(false);
                setAudioMenuOpen((v) => !v);
              }}
            >
              <SpeakerIcon muted={!pcAudioActive} size={13} />
            </button>
          )}

          {supState === "ready" && (
            <select
              aria-label="画面帧率档位"
              className="dshgb-quality-select"
              value={qualityPreset}
              disabled={busy}
              onChange={(e) => {
                const next = e.target.value as QualityPreset;
                void runAction(() => setQualityPreset(next));
              }}
            >
              {QUALITY_OPTIONS.map((q) => (
                <option key={q.id} value={q.id}>
                  {q.label}
                </option>
              ))}
            </select>
          )}

          {supState === "ready" && (
            <button
              type="button"
              className={`dshgb-ghost-btn ${displayMode !== "sidebar" ? "active" : ""}`}
              title={displayMode === "sidebar" ? "弹出页内悬浮窗（横屏更清晰）" : "收回右侧边栏"}
              onClick={() => {
                if (displayMode === "sidebar") openInPageFloat();
                else dockToSidebar();
              }}
            >
              <FloatWindowIcon size={13} />
              <span>{displayMode === "sidebar" ? "悬浮" : "收回"}</span>
            </button>
          )}

          <button
            type="button"
            className={`dshgb-ghost-btn ${controlMode === "takeover" ? "active" : ""}`}
            title="接管操作 (Ctrl+Shift+T)"
            disabled={supState !== "ready"}
            onClick={() => {
              const next: ControlMode = controlMode === "takeover" ? "view-only" : "takeover";
              void switchControlMode(next).catch((err) => {
                showNotice(err instanceof Error ? err.message : String(err));
              });
            }}
          >
            <HandCursorIcon size={13} />
            <span>{controlMode === "takeover" ? "接管中" : "接管"}</span>
          </button>
        </div>
      </div>

      {/* Dedicated 4-Mode Audio Output Menu */}
      {audioMenuOpen && supState === "ready" && (
        <div ref={audioPopoverRef} className="dshgb-popover right" role="menu" aria-label="声音输出菜单">
          <div className="dshgb-menu-section">声音输出（手机 / 电脑）</div>
          {AUDIO_MODE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className="dshgb-menu-item"
              disabled={busy}
              onClick={() => {
                setAudioMenuOpen(false);
                void handleSelectAudioMode(opt.id);
              }}
            >
              <span className="dshgb-menu-item-col">
                <span>{opt.title}</span>
                <span className="dshgb-menu-item-sub">{opt.desc}</span>
              </span>
              {audioMode === opt.id && <CheckIcon />}
            </button>
          ))}
          {audioError && <div className="dshgb-audio-error">{audioError}</div>}
        </div>
      )}

      {/* Compact Popover Menu */}
      {menuOpen && (
        <div ref={popoverRef} className="dshgb-popover" role="menu">
          {connectedDevices.length > 0 && (
            <>
              <div className="dshgb-menu-section">
                已配对手机{connectedDevices.length > 1 ? "（点击切换投屏）" : ""}
              </div>
              {connectedDevices.map((dev) => {
                const toneColor =
                  dev.state === "ready" ? "#16a34a" : dev.state === "connecting" ? "#d97706" : "#9ca3af";
                const transportText =
                  dev.state === "ready"
                    ? `${dev.transport === "usb" ? "USB" : "无线"} · ${dev.syncedToolsCount} 工具`
                    : dev.state === "connecting"
                      ? "连接中…"
                      : "已断开";
                return (
                  <div
                    key={dev.deviceId}
                    style={{ display: "flex", alignItems: "center", gap: 4 }}
                  >
                    <button
                      type="button"
                      className="dshgb-menu-item"
                      style={{ flex: 1, minWidth: 0 }}
                      onClick={() => {
                        if (dev.deviceId !== activeDeviceId) {
                          void runAction(async () => {
                            await switchActiveDevice(dev.deviceId);
                            showNotice(`已切换投屏至「${dev.deviceName}」`);
                          });
                        }
                        setMenuOpen(false);
                      }}
                    >
                      <span className="dshgb-menu-item-col" style={{ flex: 1 }}>
                        <span style={{ display: "flex", alignItems: "center", gap: 5 }}>
                          <span style={{ width: 6, height: 6, borderRadius: 999, background: toneColor, flexShrink: 0 }} />
                          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {dev.deviceName}
                          </span>
                        </span>
                        <span className="dshgb-menu-item-sub">
                          {transportText} · Subagent: phone_agent_{dev.deviceSlug}
                        </span>
                      </span>
                      {dev.deviceId === activeDeviceId && <CheckIcon />}
                    </button>
                  </div>
                );
              })}
              <button
                type="button"
                className="dshgb-menu-item"
                style={{ color: "var(--dsw-alias-state-business-primary, #4176e6)" }}
                onClick={() => {
                  setMenuOpen(false);
                  setAddPhoneOpen(true);
                }}
              >
                <span>+ 添加另一台手机…</span>
              </button>
              <div className="dshgb-menu-divider" />
            </>
          )}

          <div className="dshgb-menu-section">协作范围</div>
          <button
            type="button"
            className="dshgb-menu-item"
            onClick={() => {
              void runAction(() => setToolScope("phone-only"));
              setMenuOpen(false);
            }}
          >
            <span>仅控制手机</span>
            {toolScope === "phone-only" && <CheckIcon />}
          </button>
          <button
            type="button"
            className="dshgb-menu-item"
            onClick={() => {
              void runAction(() => setToolScope("collaborate"));
              setMenuOpen(false);
            }}
          >
            <span>跨端协作（含 PC 工具）</span>
            {toolScope === "collaborate" && <CheckIcon />}
          </button>

          {supState === "ready" && (
            <>
              <div className="dshgb-menu-divider" />
              <div className="dshgb-menu-section">窗口模式</div>
              <button
                type="button"
                className="dshgb-menu-item"
                onClick={() => {
                  dockToSidebar();
                  setMenuOpen(false);
                }}
              >
                <span>右侧边栏停靠</span>
                {displayMode === "sidebar" && <CheckIcon />}
              </button>
              <button
                type="button"
                className="dshgb-menu-item"
                onClick={() => {
                  openInPageFloat();
                  setMenuOpen(false);
                }}
              >
                <span>页内自由悬浮窗</span>
                {displayMode === "floating" && <CheckIcon />}
              </button>
              <button
                type="button"
                className="dshgb-menu-item"
                onClick={() => {
                  void openPipMode();
                  setMenuOpen(false);
                }}
              >
                <span>{isDocumentPiPSupported() ? "桌面置顶小窗 (PiP)" : "独立弹出小窗"}</span>
                {displayMode === "pip" && <CheckIcon />}
              </button>

              <div className="dshgb-menu-divider" />
              <div className="dshgb-menu-section">声音输出</div>
              {AUDIO_MODE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className="dshgb-menu-item"
                  disabled={busy}
                  onClick={() => {
                    setMenuOpen(false);
                    void handleSelectAudioMode(opt.id);
                  }}
                >
                  <span className="dshgb-menu-item-col">
                    <span>{opt.title}</span>
                    <span className="dshgb-menu-item-sub">{opt.desc}</span>
                  </span>
                  {audioMode === opt.id && <CheckIcon />}
                </button>
              ))}
              {audioError && <div className="dshgb-audio-error">{audioError}</div>}
            </>
          )}

          <div className="dshgb-menu-divider" />
          {supState === "disconnected" && (
            <button
              type="button"
              className="dshgb-menu-item"
              disabled={busy}
              onClick={() => {
                void runAction(async () => {
                  await connect();
                  showNotice("正在连接已配对手机…");
                });
                setMenuOpen(false);
              }}
            >
              <span>连接手机</span>
            </button>
          )}
          {(supState === "ready" || supState === "connecting") && (
            <>
              <button
                type="button"
                className="dshgb-menu-item"
                disabled={busy}
                onClick={() => {
                  void runAction(async () => {
                    await retryScreen();
                    showNotice("已触发重新拉起投屏");
                  });
                  setMenuOpen(false);
                }}
              >
                <span>重试投屏流</span>
              </button>
              {supState === "ready" && (
                <button
                  type="button"
                  className="dshgb-menu-item"
                  disabled={busy}
                  onClick={() => {
                    void runAction(async () => {
                      await endPhoneRun("other");
                      showNotice("已通知手机端关闭控制悬浮条");
                    });
                    setMenuOpen(false);
                  }}
                >
                  <span>关闭手机控制悬浮条</span>
                </button>
              )}
              <button
                type="button"
                className="dshgb-menu-item"
                disabled={busy}
                onClick={() => {
                  void runAction(async () => {
                    await reconnect();
                    showNotice("已触发重新连接");
                  });
                  setMenuOpen(false);
                }}
              >
                <span>重新连接</span>
              </button>
              <button
                type="button"
                className="dshgb-menu-item"
                disabled={busy}
                onClick={() => {
                  void runAction(async () => {
                    await disconnect();
                    showNotice("已断开手机连接（配对授权已保留）");
                  });
                  setMenuOpen(false);
                }}
              >
                <span>断开连接</span>
              </button>
            </>
          )}

          {supState !== "unpaired" && (
            <button
              type="button"
              className="dshgb-menu-item"
              style={{ color: "var(--dsw-alias-state-error-primary, #ec1313)" }}
              disabled={busy}
              onClick={() => {
                void runAction(async () => {
                  await unpair({ revokeOnPhone: true });
                  showNotice("已解除配对");
                });
                setMenuOpen(false);
              }}
            >
              <span>解除当前设备配对</span>
            </button>
          )}
        </div>
      )}

      {/* Inline Compact Multi-Device Pairing Modal */}
      {addPhoneOpen && (
        <div className="dshgb-popover" style={{ width: 290, padding: 10 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
            <span style={{ fontWeight: 600, fontSize: 13 }}>添加新手机（多手机并发）</span>
            <button
              type="button"
              className="dshgb-ghost-btn"
              style={{ height: 22, padding: "0 6px" }}
              onClick={() => setAddPhoneOpen(false)}
            >
              ×
            </button>
          </div>
          <p style={{ fontSize: 11.5, color: "var(--dsw-alias-label-tertiary, #61666b)", margin: "0 0 8px" }}>
            新手机会与已连接设备并行工作，工具与专属 Subagent 按设备名严格隔离。
          </p>
          <button
            type="button"
            className="dshgb-btn-primary"
            style={{ width: "100%", marginBottom: 8 }}
            disabled={busy}
            onClick={() => {
              void runAction(async () => {
                await pairUsb(undefined, true);
                setAddPhoneOpen(false);
                showNotice("新 USB 手机已配对并设为当前投屏");
              });
            }}
          >
            检测并配对新 USB 手机
          </button>
          <form
            style={{ display: "flex", flexDirection: "column", gap: 6 }}
            onSubmit={(e) => {
              e.preventDefault();
              if (!addPairAddr.trim() || !addPairCode.trim() || busy) return;
              void runAction(async () => {
                await pairWireless(addPairAddr, addPairCode);
                setAddPairAddr("");
                setAddPairCode("");
                setAddPhoneOpen(false);
                showNotice("新无线手机已配对并设为当前投屏");
              });
            }}
          >
            <input
              className="dshgb-input"
              placeholder="无线配对 IP:端口 (如 192.168.1.9:37123)"
              value={addPairAddr}
              onChange={(e) => setAddPairAddr(e.target.value)}
            />
            <div style={{ display: "flex", gap: 6 }}>
              <input
                className="dshgb-input"
                style={{ flex: 1 }}
                placeholder="6 位配对码"
                value={addPairCode}
                onChange={(e) => setAddPairCode(e.target.value)}
              />
              <button
                type="submit"
                className="dshgb-btn-outline"
                disabled={busy || !addPairAddr.trim() || !addPairCode.trim()}
              >
                无线配对
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 2. Main Stage */}
      <div className="dshgb-stage-wrap">
        {supState === "unpaired" || supState === "revoked" ? (
          <OnboardingWizard
            state={supState}
            devices={state?.devices ?? []}
            errorMessage={state?.errorMessage ?? null}
            statusDetail={state?.statusDetail ?? null}
            scrcpyAvailable={state?.scrcpyAvailable ?? true}
            busy={busy}
            onPairUsb={async (serial, enableWireless) => {
              await runAction(async () => {
                await pairUsb(serial, enableWireless);
              });
            }}
            onPairWireless={async (pairAddress, pairingCode) => {
              await runAction(async () => {
                await pairWireless(pairAddress, pairingCode);
              });
            }}
            onRefresh={async () => {
              await runAction(async () => {
                await reconnect();
              });
            }}
          />
        ) : supState === "disconnected" ? (
          <div className="dshgb-docked-placeholder">
            <div style={{ fontSize: 14, fontWeight: 600, color: "var(--dsw-alias-label-primary, #0f1115)" }}>
              已断开与 {deviceTitle} 的连接
            </div>
            <div style={{ fontSize: 12, color: "var(--dsw-alias-label-tertiary, #61666b)", maxWidth: 260 }}>
              配对授权已保留，后台自动重连已暂停。点击下方按钮可随时恢复投屏与手机工具。
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
              <button
                type="button"
                className="dshgb-btn-primary"
                disabled={busy}
                onClick={() =>
                  void runAction(async () => {
                    await connect();
                    showNotice("正在连接手机…");
                  })
                }
              >
                连接手机
              </button>
              <button
                type="button"
                className="dshgb-btn-outline"
                disabled={busy}
                onClick={() =>
                  void runAction(async () => {
                    await unpair({ revokeOnPhone: true });
                    showNotice("已解除配对");
                  })
                }
              >
                解除配对
              </button>
            </div>
          </div>
        ) : displayMode !== "sidebar" ? (
          <div className="dshgb-docked-placeholder">
            <div style={{ fontSize: 14, fontWeight: 600, color: "var(--dsw-alias-label-primary, #0f1115)" }}>
              {displayMode === "pip" ? "手机屏幕正在桌面置顶小窗中显示" : "手机屏幕正在页内悬浮窗中显示"}
            </div>
            <div style={{ fontSize: 12, color: "var(--dsw-alias-label-tertiary, #61666b)", maxWidth: 260 }}>
              悬浮窗支持自由拖拽、缩放并自动适配横竖屏比例，点击下方按钮可随时切换或收回侧边栏。
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap", justifyContent: "center" }}>
              <button type="button" className="dshgb-btn-primary" onClick={dockToSidebar}>
                收回侧边栏
              </button>
              {displayMode === "floating" ? (
                <button type="button" className="dshgb-btn-outline" onClick={() => void openPipMode()}>
                  {isDocumentPiPSupported() ? "切到置顶小窗 (PiP)" : "独立弹出小窗"}
                </button>
              ) : (
                <button type="button" className="dshgb-btn-outline" onClick={openInPageFloat}>
                  切回页内悬浮窗
                </button>
              )}
            </div>
          </div>
        ) : (
          renderActiveCanvasStage(false)
        )}

        {state?.handoffAlert && (
          <div className="dshgb-stage-overlay">
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              手机 AI 请求人工接管{state.handoffAlert.reason ? ` · ${state.handoffAlert.reason}` : ""}
            </span>
            <button
              type="button"
              className="dshgb-btn-primary"
              style={{ height: 26, padding: "0 10px", fontSize: 12 }}
              onClick={() => void switchControlMode("takeover")}
            >
              立即接管
            </button>
          </div>
        )}

        {!state?.handoffAlert && audioNeedsUnlock && pcAudioActive && supState === "ready" && (
          <div className="dshgb-stage-overlay">
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              浏览器已暂停自动播放，点击即可开启电脑声音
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

        {!state?.handoffAlert && !(audioNeedsUnlock && pcAudioActive && supState === "ready") && notice && (
          <div
            className="dshgb-stage-overlay"
            style={{ justifyContent: "center", color: "var(--dsw-alias-label-secondary, #4f5562)" }}
          >
            <span>{notice}</span>
          </div>
        )}
      </div>

      {/* 3. Native Bottom Navigation Bar (only when docked in sidebar) */}
      {supState === "ready" && displayMode === "sidebar" && renderBottomNavBar()}

      {/* 4. In-Page Top-Layer Floating Window (popover="manual" + fixed fallback) */}
      {displayMode === "floating" && supState !== "unpaired" && supState !== "revoked" && supState !== "disconnected" && (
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
                        showNotice(err instanceof Error ? err.message : String(err));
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
                  setFloatCollapsed(nextCollapsed);
                  setFloatRect((prev) => clampFloatRect(prev, nextCollapsed));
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
                {renderActiveCanvasStage(true)}
              </div>
              {renderBottomNavBar()}
              <div
                className="dshgb-resize-grip"
                title="拖拽调整悬浮窗大小"
                onPointerDown={handleResizePointerDown}
                onPointerMove={handleResizePointerMove}
                onPointerUp={handleResizePointerEnd}
                onPointerCancel={handleResizePointerEnd}
              >
                <svg width="10" height="10" viewBox="0 0 10 10" stroke="currentColor" strokeWidth="1.2" aria-hidden="true">
                  <line x1="9" y1="3" x2="3" y2="9" />
                  <line x1="9" y1="6.5" x2="6.5" y2="9" />
                </svg>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
