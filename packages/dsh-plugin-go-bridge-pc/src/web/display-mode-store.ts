import { useEffect, useState } from "react";
import type { PhonePipController } from "./pip-window.js";

export type DisplayMode = "sidebar" | "floating" | "pip";

export interface FloatRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export const FLOAT_CHROME_HEIGHT = 76;
export const FLOAT_MIN_WIDTH = 280;
export const FLOAT_MIN_HEIGHT = 240;

export function computeDefaultFloatRect(dims: { width: number; height: number }): FloatRect {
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

export function clampFloatRect(rect: FloatRect, collapsed: boolean): FloatRect {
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

export interface SharedDisplayState {
  displayMode: DisplayMode;
  floatRect: FloatRect;
  floatCollapsed: boolean;
  videoDims: { width: number; height: number };
  liveFps: number;
  screenAwake: boolean;
  audioNeedsUnlock: boolean;
  notice: string | null;
}

let state: SharedDisplayState = {
  displayMode: "sidebar",
  floatRect: computeDefaultFloatRect({ width: 1080, height: 2400 }),
  floatCollapsed: false,
  videoDims: { width: 1080, height: 2400 },
  liveFps: 0,
  screenAwake: true,
  audioNeedsUnlock: false,
  notice: null,
};

let activePipController: PhonePipController | null = null;
let pipOpenRequestHandler: (() => Promise<void>) | null = null;
let audioUnlockHandler: (() => Promise<void>) | null = null;
let noticeTimer: number | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const fn of listeners) fn();
}

export function getSharedDisplayState(): SharedDisplayState {
  return state;
}

export function subscribeSharedDisplayState(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSharedDisplayState(): SharedDisplayState {
  const [snap, setSnap] = useState<SharedDisplayState>(state);
  useEffect(() => {
    setSnap(state);
    return subscribeSharedDisplayState(() => {
      setSnap(state);
    });
  }, []);
  return snap;
}

export function setSharedDisplayMode(mode: DisplayMode): void {
  if (state.displayMode === mode) return;
  if (mode !== "pip" && activePipController) {
    try {
      activePipController.close();
    } catch {
      // Ignore.
    }
    activePipController = null;
  }
  state = { ...state, displayMode: mode };
  emit();
}

export function setSharedFloatRect(updater: FloatRect | ((prev: FloatRect) => FloatRect)): void {
  const next = typeof updater === "function" ? updater(state.floatRect) : updater;
  state = { ...state, floatRect: next };
  emit();
}

export function setSharedFloatCollapsed(next: boolean | ((prev: boolean) => boolean)): void {
  const val = typeof next === "function" ? next(state.floatCollapsed) : next;
  if (val === state.floatCollapsed) return;
  state = { ...state, floatCollapsed: val };
  emit();
}

export function setSharedVideoDims(dims: { width: number; height: number }): void {
  if (state.videoDims.width === dims.width && state.videoDims.height === dims.height) return;
  state = { ...state, videoDims: dims };
  emit();
}

export function setSharedLiveFps(fps: number): void {
  if (state.liveFps === fps) return;
  state = { ...state, liveFps: fps };
  emit();
}

export function setSharedScreenAwake(awake: boolean): void {
  if (state.screenAwake === awake) return;
  state = { ...state, screenAwake: awake };
  emit();
}

export function setSharedAudioNeedsUnlock(needs: boolean): void {
  if (state.audioNeedsUnlock === needs) return;
  state = { ...state, audioNeedsUnlock: needs };
  emit();
}

export function showSharedNotice(text: string): void {
  if (typeof window !== "undefined" && noticeTimer !== null) {
    window.clearTimeout(noticeTimer);
  }
  state = { ...state, notice: text };
  emit();
  if (typeof window !== "undefined") {
    noticeTimer = window.setTimeout(() => {
      noticeTimer = null;
      state = { ...state, notice: null };
      emit();
    }, 3200);
  }
}

export function getActivePipController(): PhonePipController | null {
  return activePipController;
}

export function setActivePipController(ctrl: PhonePipController | null): void {
  activePipController = ctrl;
}

export function registerPipOpener(handler: (() => Promise<void>) | null): void {
  pipOpenRequestHandler = handler;
}

export async function requestOpenPipMode(): Promise<void> {
  if (pipOpenRequestHandler) {
    await pipOpenRequestHandler();
  }
}

export function registerAudioUnlockHandler(handler: (() => Promise<void>) | null): void {
  audioUnlockHandler = handler;
}

export async function requestUnlockAudio(): Promise<void> {
  if (audioUnlockHandler) {
    await audioUnlockHandler();
  }
}
