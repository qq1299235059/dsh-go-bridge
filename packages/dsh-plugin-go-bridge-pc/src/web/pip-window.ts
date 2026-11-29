import { ScrcpyVideoCodecId, type ScrcpyMediaStreamPacket } from "@yume-chan/scrcpy";
import {
  BitmapVideoFrameRenderer,
  WebCodecsVideoDecoder,
  WebGLVideoFrameRenderer,
} from "@yume-chan/scrcpy-decoder-webcodecs";
import type { AudioOutputMode, ControlMode, QualityPreset, ScreenControlCommand } from "@dsh-go-bridge/core";
import { DSH_NATIVE_STYLES } from "./dsh-native-styles.js";
import { API_BASE } from "./useBridgeClient.js";

const HEARTBEAT_KIND = 4;

interface DocumentPiPApi {
  requestWindow: (options?: { width?: number; height?: number; disallowReturnToOpener?: boolean }) => Promise<Window>;
}

export interface OpenPhonePipOptions {
  deviceTitle: string;
  controlMode: ControlMode;
  qualityPreset: QualityPreset;
  audioMode: AudioOutputMode;
  activeDisplayId: number;
  initialDims: { width: number; height: number };
  registerFrameHandler: (fn: (buf: ArrayBuffer) => void) => () => void;
  onSendControl: (cmd: ScreenControlCommand) => void;
  onSwitchControlMode: (mode: ControlMode) => Promise<void>;
  onChangeQuality: (preset: QualityPreset) => Promise<void>;
  onChangeAudioMode: (mode: AudioOutputMode) => Promise<void>;
  onRequestKeyframe: () => void;
  onClose: () => void;
}

export interface PhonePipController {
  window: Window;
  updateMeta: (patch: {
    deviceTitle?: string;
    controlMode?: ControlMode;
    qualityPreset?: QualityPreset;
    audioMode?: AudioOutputMode;
    activeDisplayId?: number;
    rttMs?: number | null;
  }) => void;
  close: () => void;
}

function computePipWindowSize(videoW: number, videoH: number): { width: number; height: number } {
  const isLandscape = videoW > videoH;
  const chromeH = 78;
  const ratio = videoW > 0 && videoH > 0 ? videoW / videoH : isLandscape ? 20 / 9 : 9 / 20;
  const availW = typeof screen !== "undefined" ? Math.max(480, screen.availWidth - 80) : 1280;
  const availH = typeof screen !== "undefined" ? Math.max(360, screen.availHeight - 80) : 760;

  if (isLandscape) {
    const targetW = Math.min(820, availW);
    const stageH = Math.round(targetW / ratio);
    const totalH = Math.min(availH, Math.max(280, stageH + chromeH));
    const adjustedW = Math.min(availW, Math.round((totalH - chromeH) * ratio));
    return { width: Math.max(460, adjustedW + 16), height: totalH };
  }

  const targetH = Math.min(760, availH);
  const stageH = Math.max(360, targetH - chromeH);
  const targetW = Math.min(availW, Math.max(300, Math.round(stageH * ratio) + 16));
  return { width: targetW, height: targetH };
}

function copyThemeVariables(targetDoc: Document): void {
  try {
    const srcStyle = window.getComputedStyle(document.documentElement);
    const vars: string[] = [];
    for (let i = 0; i < srcStyle.length; i++) {
      const prop = srcStyle[i];
      if (prop.startsWith("--dsw-") || prop.startsWith("--dsh-")) {
        const val = srcStyle.getPropertyValue(prop).trim();
        if (val) vars.push(`${prop}: ${val};`);
      }
    }
    const themeAttr = document.documentElement.getAttribute("data-theme");
    const schemeAttr = document.documentElement.getAttribute("data-color-scheme");
    if (themeAttr) targetDoc.documentElement.setAttribute("data-theme", themeAttr);
    if (schemeAttr) targetDoc.documentElement.setAttribute("data-color-scheme", schemeAttr);
    if (document.documentElement.className) {
      targetDoc.documentElement.className = document.documentElement.className;
    }

    const styleEl = targetDoc.createElement("style");
    styleEl.textContent =
      (vars.length > 0 ? `:root { ${vars.join(" ")} }\n` : "") +
      `html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: var(--dsw-alias-bg-base, #111318); color: var(--dsw-alias-label-primary, #f2f4f8); }\n` +
      DSH_NATIVE_STYLES;
    targetDoc.head.appendChild(styleEl);
  } catch {
    const fallbackStyle = targetDoc.createElement("style");
    fallbackStyle.textContent =
      `html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #111318; color: #f2f4f8; }\n` +
      DSH_NATIVE_STYLES;
    targetDoc.head.appendChild(fallbackStyle);
  }
}

export function isDocumentPiPSupported(): boolean {
  if (typeof window === "undefined") return false;
  const api = (window as unknown as { documentPictureInPicture?: DocumentPiPApi }).documentPictureInPicture;
  return Boolean(api && typeof api.requestWindow === "function");
}

/**
 * Opens an independent always-on-top floating window using the Document Picture-in-Picture API
 * (falling back to a clean popup window when Document PiP is unavailable).
 * Uses native DOM inside the child document so React cross-document event delegation never breaks
 * and zero `react-dom` external dependency is required.
 */
export async function openPhonePipWindow(options: OpenPhonePipOptions): Promise<PhonePipController> {
  const initialSize = computePipWindowSize(options.initialDims.width, options.initialDims.height);
  const pipApi = (window as unknown as { documentPictureInPicture?: DocumentPiPApi }).documentPictureInPicture;

  let childWin: Window | null = null;
  if (pipApi && typeof pipApi.requestWindow === "function") {
    childWin = await pipApi.requestWindow({
      width: initialSize.width,
      height: initialSize.height,
    });
  } else {
    childWin = window.open(
      "",
      "dsh-go-bridge-phone-pip",
      `popup=yes,width=${initialSize.width},height=${initialSize.height},resizable=yes,scrollbars=no`
    );
  }

  if (!childWin || !childWin.document) {
    throw new Error("浏览器拦截了独立悬浮小窗，请允许弹出窗口或使用页内悬浮窗");
  }

  const doc = childWin.document;
  doc.title = `${options.deviceTitle || "手机屏幕"} - DSH Go`;
  doc.body.innerHTML = "";
  copyThemeVariables(doc);

  let currentControlMode: ControlMode = options.controlMode;
  let currentQuality: QualityPreset = options.qualityPreset;
  let currentAudioMode: AudioOutputMode = options.audioMode;
  let currentDisplayId = options.activeDisplayId;
  let currentRttMs: number | null = null;
  let screenAwake = true;
  let videoSize = { ...options.initialDims };
  let lastOrientationLandscape = videoSize.width > videoSize.height;
  let activePointerId: number | null = null;
  let lastMoveAt = 0;
  let closed = false;

  // Build clean native DOM matching DSH Go Bridge styling
  const root = doc.createElement("div");
  root.className = "dshgb-panel dshgb-pip-root";

  const topbar = doc.createElement("div");
  topbar.className = "dshgb-topbar";

  const leftGroup = doc.createElement("div");
  leftGroup.style.cssText = "display:flex;align-items:center;gap:6px;min-width:0;flex:1;";

  const titleSpan = doc.createElement("span");
  titleSpan.style.cssText = "font-weight:600;font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;";
  titleSpan.textContent = options.deviceTitle || "手机屏幕";

  const fpsPill = doc.createElement("span");
  fpsPill.className = "dshgb-status-pill ready";
  fpsPill.textContent = "等待视频…";

  leftGroup.append(titleSpan, fpsPill);

  const rightGroup = doc.createElement("div");
  rightGroup.style.cssText = "display:flex;align-items:center;gap:4px;flex-shrink:0;";

  const qualitySelect = doc.createElement("select");
  qualitySelect.className = "dshgb-quality-select";
  qualitySelect.setAttribute("aria-label", "画面帧率档位");
  for (const [val, label] of [
    ["high", "60fps"],
    ["balanced", "30fps"],
    ["low", "15fps"],
  ] as const) {
    const opt = doc.createElement("option");
    opt.value = val;
    opt.textContent = label;
    if (val === currentQuality) opt.selected = true;
    qualitySelect.appendChild(opt);
  }
  qualitySelect.addEventListener("change", () => {
    const next = qualitySelect.value as QualityPreset;
    currentQuality = next;
    void options.onChangeQuality(next);
  });

  const audioSelect = doc.createElement("select");
  audioSelect.className = "dshgb-quality-select";
  audioSelect.setAttribute("aria-label", "声音输出模式");
  audioSelect.title = "声音输出（仅手机 / 仅电脑 / 两边同时 / 两边静音）";
  for (const [val, label] of [
    ["phone-only", "仅手机声"],
    ["pc-only", "仅电脑声"],
    ["both", "双端同时声"],
    ["mute-all", "两边静音"],
  ] as const) {
    const opt = doc.createElement("option");
    opt.value = val;
    opt.textContent = label;
    if (val === currentAudioMode) opt.selected = true;
    audioSelect.appendChild(opt);
  }
  audioSelect.addEventListener("change", () => {
    const next = audioSelect.value as AudioOutputMode;
    currentAudioMode = next;
    void options.onChangeAudioMode(next);
  });

  const takeoverBtn = doc.createElement("button");
  takeoverBtn.type = "button";
  takeoverBtn.className = `dshgb-ghost-btn ${currentControlMode === "takeover" ? "active" : ""}`;
  takeoverBtn.textContent = currentControlMode === "takeover" ? "接管中" : "接管";
  takeoverBtn.addEventListener("click", () => {
    const next: ControlMode = currentControlMode === "takeover" ? "view-only" : "takeover";
    currentControlMode = next;
    syncControlUi();
    void options.onSwitchControlMode(next);
  });

  const dockBtn = doc.createElement("button");
  dockBtn.type = "button";
  dockBtn.className = "dshgb-ghost-btn";
  dockBtn.title = "关闭置顶小窗并收回侧边栏";
  dockBtn.textContent = "收回";
  dockBtn.addEventListener("click", () => {
    teardown(true);
  });

  rightGroup.append(audioSelect, qualitySelect, takeoverBtn, dockBtn);
  topbar.append(leftGroup, rightGroup);

  const stageWrap = doc.createElement("div");
  stageWrap.className = "dshgb-stage-wrap";
  stageWrap.style.padding = "6px 8px 4px";

  const stage = doc.createElement("div");
  stage.tabIndex = 0;
  stage.className = `dshgb-screen-stage ${currentControlMode === "takeover" ? "takeover" : ""}`;
  stage.style.cssText = "user-select:none;-webkit-user-select:none;touch-action:none;outline:none;";

  const canvas = doc.createElement("canvas");
  canvas.style.cssText = "display:none;width:100%;height:100%;object-fit:contain;pointer-events:none;";

  const snapImg = doc.createElement("img");
  snapImg.draggable = false;
  snapImg.alt = "手机画面";
  snapImg.style.cssText = "display:none;width:100%;height:100%;object-fit:contain;pointer-events:none;";

  const waitLabel = doc.createElement("div");
  waitLabel.style.cssText = "font-size:12.5px;color:var(--dsw-alias-label-secondary, #9ca3af);";
  waitLabel.textContent = "正在同步手机视频流…";

  stage.append(canvas, snapImg, waitLabel);
  stageWrap.appendChild(stage);

  const bottombar = doc.createElement("div");
  bottombar.className = "dshgb-bottombar";

  const makeNavBtn = (label: string, onClick: () => void) => {
    const btn = doc.createElement("button");
    btn.type = "button";
    btn.className = "dshgb-bottom-btn";
    btn.textContent = label;
    btn.addEventListener("click", onClick);
    return btn;
  };

  const sendKeyIfTakeover = (keyCode: number) => {
    if (currentControlMode !== "takeover") {
      currentControlMode = "takeover";
      syncControlUi();
      void options.onSwitchControlMode("takeover");
    }
    options.onSendControl({ type: "key", keyCode });
  };

  const powerBtn = makeNavBtn("息屏", () => {
    screenAwake = !screenAwake;
    powerBtn.textContent = screenAwake ? "息屏" : "唤醒";
    options.onSendControl({ type: "screen-power", on: screenAwake });
  });

  bottombar.append(
    makeNavBtn("返回", () => sendKeyIfTakeover(4)),
    makeNavBtn("主页", () => sendKeyIfTakeover(3)),
    makeNavBtn("多任务", () => sendKeyIfTakeover(187)),
    powerBtn,
    makeNavBtn("截图", () => {
      const url = `${window.location.origin}${API_BASE}/screenshot.png?displayId=${currentDisplayId}&t=${Date.now()}`;
      const a = document.createElement("a");
      a.href = url;
      a.download = `phone-screen-${Date.now()}.png`;
      a.target = "_blank";
      a.click();
    })
  );

  root.append(topbar, stageWrap, bottombar);
  doc.body.appendChild(root);

  function syncControlUi(): void {
    takeoverBtn.textContent = currentControlMode === "takeover" ? "接管中" : "接管";
    takeoverBtn.className = `dshgb-ghost-btn ${currentControlMode === "takeover" ? "active" : ""}`;
    stage.className = `dshgb-screen-stage ${currentControlMode === "takeover" ? "takeover" : ""}`;
    stage.style.cursor = currentControlMode === "takeover" ? "pointer" : "default";
  }
  syncControlUi();

  // Video decoding inside PiP window
  let decoderHandle: {
    decoder: WebCodecsVideoDecoder;
    writer: WritableStreamDefaultWriter<ScrcpyMediaStreamPacket>;
    configured: boolean;
    waitingForKeyframe: boolean;
    disposeSize?: () => void;
  } | null = null;
  let lastConfigBuf: Uint8Array | null = null;
  let snapObjectUrl: string | null = null;
  let fpsCount = 0;
  let fpsMark = performance.now();

  function destroyDecoder(): void {
    const cur = decoderHandle;
    decoderHandle = null;
    if (!cur) return;
    try { cur.disposeSize?.(); } catch {}
    try { cur.writer.releaseLock(); } catch {}
    try { cur.decoder.dispose(); } catch {}
  }

  function clearSnapUrl(): void {
    if (snapObjectUrl) {
      URL.revokeObjectURL(snapObjectUrl);
      snapObjectUrl = null;
    }
    snapImg.style.display = "none";
  }

  function maybeResizeForOrientation(w: number, h: number): void {
    if (w <= 0 || h <= 0) return;
    videoSize = { width: w, height: h };
    const nowLandscape = w > h;
    if (nowLandscape !== lastOrientationLandscape) {
      lastOrientationLandscape = nowLandscape;
      const target = computePipWindowSize(w, h);
      try {
        childWin?.resizeTo(target.width, target.height);
      } catch {
        // Ignore if browser restricts resizeTo.
      }
    }
  }

  function createDecoder() {
    if (!WebCodecsVideoDecoder.isSupported) return null;
    try {
      const renderer = WebGLVideoFrameRenderer.isSupported
        ? new WebGLVideoFrameRenderer(canvas, false)
        : new BitmapVideoFrameRenderer(canvas);
      const decoder = new WebCodecsVideoDecoder({
        codec: ScrcpyVideoCodecId.H264,
        renderer,
      });
      const disposeSize = decoder.sizeChanged(({ width, height }) => {
        maybeResizeForOrientation(width, height);
      });
      const writer = decoder.writable.getWriter();
      decoderHandle = {
        decoder,
        writer,
        configured: false,
        waitingForKeyframe: true,
        disposeSize: typeof disposeSize === "function" ? disposeSize : undefined,
      };
      return decoderHandle;
    } catch {
      return null;
    }
  }

  function recoverDecoder(): void {
    destroyDecoder();
    const next = createDecoder();
    if (next && lastConfigBuf) {
      next.configured = true;
      next.waitingForKeyframe = true;
      void next.writer.write({ type: "configuration", data: lastConfigBuf.slice() }).catch(() => destroyDecoder());
    }
    options.onRequestKeyframe();
  }

  const unsubscribeFrames = options.registerFrameHandler((buf: ArrayBuffer) => {
    if (closed || buf.byteLength === 0) return;
    const view = new DataView(buf);
    const kind = view.getUint8(0);
    if (buf.byteLength === 1 && kind === HEARTBEAT_KIND) return;
    if (buf.byteLength <= 14) return;

    const width = view.getUint32(1, false);
    const height = view.getUint32(5, false);
    const flags = view.getUint8(13);
    const payload = new Uint8Array(buf, 14);
    const now = performance.now();

    if (kind === 1) {
      const sizeChanged = width > 0 && height > 0 && (width !== videoSize.width || height !== videoSize.height);
      maybeResizeForOrientation(width, height);
      const cfgCopy = payload.slice();
      const cfgChanged =
        !lastConfigBuf ||
        lastConfigBuf.byteLength !== cfgCopy.byteLength ||
        lastConfigBuf.some((b, i) => b !== cfgCopy[i]);
      lastConfigBuf = cfgCopy;
      if (sizeChanged || cfgChanged || !decoderHandle) {
        destroyDecoder();
        createDecoder();
      }
      if (!decoderHandle) return;
      decoderHandle.configured = true;
      decoderHandle.waitingForKeyframe = true;
      clearSnapUrl();
      waitLabel.style.display = "none";
      canvas.style.display = "block";
      void decoderHandle.writer.write({ type: "configuration", data: cfgCopy }).catch(() => recoverDecoder());
      return;
    }

    if (kind === 3) {
      maybeResizeForOrientation(width, height);
      const mime = flags === 2 ? "image/jpeg" : flags === 3 ? "image/webp" : "image/png";
      const nextUrl = URL.createObjectURL(new Blob([payload.slice()], { type: mime }));
      if (snapObjectUrl) URL.revokeObjectURL(snapObjectUrl);
      snapObjectUrl = nextUrl;
      snapImg.src = nextUrl;
      canvas.style.display = "none";
      waitLabel.style.display = "none";
      snapImg.style.display = "block";
      fpsPill.textContent = "静帧模式";
      return;
    }

    if (kind === 2) {
      const keyframe = (flags & 1) !== 0;
      let handle = decoderHandle;
      if (!handle) {
        handle = createDecoder();
        if (!handle) return;
        if (lastConfigBuf) {
          handle.configured = true;
          handle.waitingForKeyframe = true;
          void handle.writer.write({ type: "configuration", data: lastConfigBuf.slice() }).catch(() => recoverDecoder());
        } else {
          options.onRequestKeyframe();
          return;
        }
      }
      if (handle.waitingForKeyframe) {
        if (!keyframe) return;
        handle.waitingForKeyframe = false;
      }
      clearSnapUrl();
      waitLabel.style.display = "none";
      canvas.style.display = "block";
      const pts = BigInt(Math.round(now)) * 1000n;
      void handle.writer.write({ type: "data", keyframe, pts, data: payload.slice() }).catch(() => recoverDecoder());

      fpsCount += 1;
      if (now - fpsMark >= 1000) {
        const measured = Math.round((fpsCount * 1000) / (now - fpsMark));
        fpsPill.textContent = `${measured}fps${currentRttMs !== null ? ` · ${currentRttMs}ms` : ""}`;
        fpsCount = 0;
        fpsMark = now;
      }
    }
  });

  // Pointer / wheel / keyboard mapping inside PiP window
  function mapPointer(clientX: number, clientY: number) {
    const rect = stage.getBoundingClientRect();
    const { width: vw, height: vh } = videoSize;
    if (rect.width <= 0 || rect.height <= 0 || vw <= 0 || vh <= 0) return null;
    const scale = Math.min(rect.width / vw, rect.height / vh);
    const renderedW = vw * scale;
    const renderedH = vh * scale;
    const offsetX = rect.left + (rect.width - renderedW) / 2;
    const offsetY = rect.top + (rect.height - renderedH) / 2;
    return {
      x: Math.max(0, Math.min(vw - 1, Math.round((clientX - offsetX) / scale))),
      y: Math.max(0, Math.min(vh - 1, Math.round((clientY - offsetY) / scale))),
      width: vw,
      height: vh,
    };
  }

  stage.addEventListener("contextmenu", (e) => {
    if (currentControlMode === "takeover") e.preventDefault();
  });
  stage.addEventListener("pointerdown", (e) => {
    stage.focus();
    if (e.button === 2) {
      if (currentControlMode === "takeover") {
        e.preventDefault();
        options.onSendControl({ type: "key", keyCode: 4 });
      }
      return;
    }
    if (e.button !== 0 || currentControlMode !== "takeover") return;
    const mapped = mapPointer(e.clientX, e.clientY);
    if (!mapped) return;
    stage.setPointerCapture(e.pointerId);
    activePointerId = e.pointerId;
    options.onSendControl({ type: "touch-down", pointerId: e.pointerId, ...mapped });
  });
  stage.addEventListener("pointermove", (e) => {
    if (currentControlMode !== "takeover" || activePointerId !== e.pointerId) return;
    const now = performance.now();
    if (now - lastMoveAt < 14) return;
    lastMoveAt = now;
    const mapped = mapPointer(e.clientX, e.clientY);
    if (!mapped) return;
    options.onSendControl({ type: "touch-move", pointerId: e.pointerId, ...mapped });
  });
  const endPointer = (e: PointerEvent) => {
    if (activePointerId !== e.pointerId) return;
    activePointerId = null;
    if (stage.hasPointerCapture(e.pointerId)) {
      try { stage.releasePointerCapture(e.pointerId); } catch {}
    }
    if (currentControlMode !== "takeover") return;
    const mapped = mapPointer(e.clientX, e.clientY);
    if (!mapped) return;
    options.onSendControl({ type: "touch-up", pointerId: e.pointerId, ...mapped });
  };
  stage.addEventListener("pointerup", endPointer);
  stage.addEventListener("pointercancel", endPointer);
  stage.addEventListener("wheel", (e) => {
    if (currentControlMode !== "takeover") return;
    const mapped = mapPointer(e.clientX, e.clientY);
    if (!mapped) return;
    e.preventDefault();
    options.onSendControl({
      type: "scroll",
      ...mapped,
      deltaX: Math.max(-1, Math.min(1, -e.deltaX / 120)),
      deltaY: Math.max(-1, Math.min(1, -e.deltaY / 120)),
    });
  }, { passive: false });
  stage.addEventListener("keydown", (e) => {
    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "t") {
      e.preventDefault();
      const next: ControlMode = currentControlMode === "takeover" ? "view-only" : "takeover";
      currentControlMode = next;
      syncControlUi();
      void options.onSwitchControlMode(next);
      return;
    }
    if (currentControlMode !== "takeover" || e.isComposing) return;
    if (e.key === "Backspace") { e.preventDefault(); options.onSendControl({ type: "key", keyCode: 67 }); }
    else if (e.key === "Enter") { e.preventDefault(); options.onSendControl({ type: "key", keyCode: 66 }); }
    else if (e.key === "Escape") { e.preventDefault(); options.onSendControl({ type: "key", keyCode: 4 }); }
    else if (e.key === "ArrowUp") { e.preventDefault(); options.onSendControl({ type: "key", keyCode: 19 }); }
    else if (e.key === "ArrowDown") { e.preventDefault(); options.onSendControl({ type: "key", keyCode: 20 }); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); options.onSendControl({ type: "key", keyCode: 21 }); }
    else if (e.key === "ArrowRight") { e.preventDefault(); options.onSendControl({ type: "key", keyCode: 22 }); }
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      options.onSendControl({ type: "text", text: e.key });
    }
  });
  stage.addEventListener("paste", (e) => {
    if (currentControlMode !== "takeover") return;
    const text = e.clipboardData?.getData("text");
    if (text) {
      e.preventDefault();
      options.onSendControl({ type: "clipboard-set", text, paste: true });
    }
  });

  function teardown(closeWindow: boolean): void {
    if (closed) return;
    closed = true;
    unsubscribeFrames();
    destroyDecoder();
    clearSnapUrl();
    if (closeWindow && childWin && !childWin.closed) {
      try { childWin.close(); } catch {}
    }
    options.onClose();
  }

  childWin.addEventListener("pagehide", () => teardown(false), { once: true });
  childWin.addEventListener("beforeunload", () => teardown(false), { once: true });

  // Request immediate keyframe so PiP renders with zero delay
  options.onRequestKeyframe();

  return {
    window: childWin,
    updateMeta(patch) {
      if (closed) return;
      if (patch.deviceTitle) {
        titleSpan.textContent = patch.deviceTitle;
        doc.title = `${patch.deviceTitle} - DSH Go`;
      }
      if (patch.controlMode && patch.controlMode !== currentControlMode) {
        currentControlMode = patch.controlMode;
        syncControlUi();
      }
      if (patch.qualityPreset && patch.qualityPreset !== currentQuality) {
        currentQuality = patch.qualityPreset;
        qualitySelect.value = patch.qualityPreset;
      }
      if (patch.audioMode && patch.audioMode !== currentAudioMode) {
        currentAudioMode = patch.audioMode;
        audioSelect.value = patch.audioMode;
      }
      if (typeof patch.activeDisplayId === "number") {
        currentDisplayId = patch.activeDisplayId;
      }
      if (patch.rttMs !== undefined) {
        currentRttMs = patch.rttMs;
      }
    },
    close() {
      teardown(true);
    },
  };
}
