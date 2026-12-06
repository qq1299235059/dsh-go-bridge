import React, { useCallback, useEffect, useRef, useState } from "react";
import type { AudioOutputMode, ControlMode, QualityPreset, ToolScopeMode } from "@dsh-go-bridge/core";
import {
  computeDefaultFloatRect,
  requestOpenPipMode,
  requestUnlockAudio,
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
import { OnboardingWizard } from "./OnboardingWizard.js";
import { isDocumentPiPSupported } from "./pip-window.js";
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
 * Right-sidebar phone screen panel.
 * Floating window, Document PiP, and persistent PCM audio live in `BridgeOverlayHost`
 * mounted in DSH's permanent `"shell.overlay"` slot so switching tabs or closing the
 * right sidebar never interrupts the floating window or PiP.
 */
export function BridgePanel(_props: BridgePanelProps) {
  const {
    state,
    registerFrameHandler,
    connect,
    connectEndpoint,
    disconnect,
    switchActiveDevice,
    reconnect,
    retryScreen,
    startScreen,
    stopScreen,
    pairUsb,
    pairWireless,
    pairLan,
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
    onControlRejected: showSharedNotice,
  });

  const shared = useSharedDisplayState();
  const { displayMode, videoDims, liveFps, screenAwake, audioNeedsUnlock, notice } = shared;

  const [menuOpen, setMenuOpen] = useState(false);
  const [addPhoneOpen, setAddPhoneOpen] = useState(false);
  const [addLanAddr, setAddLanAddr] = useState("");
  const [addLanCode, setAddLanCode] = useState("");
  const [addPairAddr, setAddPairAddr] = useState("");
  const [addPairCode, setAddPairCode] = useState("");
  const [manualEndpoint, setManualEndpoint] = useState("");
  const [audioMenuOpen, setAudioMenuOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [landscapeHintDismissed, setLandscapeHintDismissed] = useState(false);

  const popoverRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const audioPopoverRef = useRef<HTMLDivElement | null>(null);
  const audioTriggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    injectDshNativeStyles();
  }, []);

  const supState = state?.state ?? "unpaired";
  const screenState = state?.screenState ?? (state?.screenStarted ? "ready" : "off");
  const isScreenActive = supState === "ready" && (screenState === "ready" || Boolean(state?.screenStarted));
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

  useEffect(() => {
    if (!isLandscape) {
      setLandscapeHintDismissed(false);
    }
  }, [isLandscape]);

  // Close menus on Escape or outside click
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
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        setAudioMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onMouseDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [audioMenuOpen, menuOpen]);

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

  const openInPageFloat = useCallback(() => {
    setSharedFloatCollapsed(false);
    setSharedFloatRect(computeDefaultFloatRect(videoDims));
    setSharedDisplayMode("floating");
  }, [videoDims]);

  const dockToSidebar = useCallback(() => {
    setSharedFloatCollapsed(false);
    setSharedDisplayMode("sidebar");
  }, []);

  const handleSelectAudioMode = useCallback(
    async (nextMode: AudioOutputMode) => {
      if (nextMode === "pc-only" || nextMode === "both") {
        void requestUnlockAudio();
      }
      await runAction(async () => {
        await setAudioMode(nextMode);
        const opt = AUDIO_MODE_OPTIONS.find((o) => o.id === nextMode);
        if (opt) showSharedNotice(`声音输出已切换：${opt.title}（${opt.desc}）`);
      });
    },
    [runAction, setAudioMode]
  );

  const displays = state?.displays ?? [];
  const bgDisplay = displays.find((d) => d.id !== 0 && d.isDshBackground);

  const statusCapsuleText =
    supState === "ready"
      ? isScreenActive
        ? `${liveFps > 0 ? liveFps : state?.qualityProfile?.maxFps ?? 30}fps${state?.rttMs !== null && state?.rttMs !== undefined ? ` · ${state.rttMs}ms` : ""}`
        : screenState === "connecting"
          ? "正在开启投屏…"
          : "AI 已连 · 未投屏"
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
    showSharedNotice("已触发手机截屏下载");
  }, [activeDisplayId]);

  const renderBottomNavBar = () => (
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
  );

  return (
    <div className="dshgb-panel">
      {/* 1. Single-row Minimalist Top Bar */}
      <div className="dshgb-topbar">
        <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0, flex: 1 }}>
          <button
            ref={triggerRef}
            type="button"
            className="dshgb-ghost-btn"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => {
              setAudioMenuOpen(false);
              setMenuOpen((v) => !v);
            }}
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
          {supState === "ready" && !isScreenActive && (
            <button
              type="button"
              className="dshgb-ghost-btn active"
              disabled={busy || screenState === "connecting"}
              title="按需开启无线调试并启动投屏（自动固化 5555 端口）"
              onClick={() =>
                void runAction(async () => {
                  const out = await startScreen(activeDeviceId ?? undefined);
                  if (out.adbResult?.message) showSharedNotice(out.adbResult.message);
                })
              }
            >
              <FloatWindowIcon size={13} />
              <span>{screenState === "connecting" ? "开启中…" : "开启投屏"}</span>
            </button>
          )}

          {isScreenActive && (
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

          {isScreenActive && (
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

          {isScreenActive && (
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

          {isScreenActive && (
            <button
              type="button"
              className={`dshgb-ghost-btn ${controlMode === "takeover" ? "active" : ""}`}
              title="接管操作 (Ctrl+Shift+T)"
              onClick={() => {
                const next: ControlMode = controlMode === "takeover" ? "view-only" : "takeover";
                void switchControlMode(next).catch((err) => {
                  showSharedNotice(err instanceof Error ? err.message : String(err));
                });
              }}
            >
              <HandCursorIcon size={13} />
              <span>{controlMode === "takeover" ? "接管中" : "接管"}</span>
            </button>
          )}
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

      {/* Simplified Device & Connection Popover Menu (no duplicate audio/window controls) */}
      {menuOpen && (
        <div ref={popoverRef} className="dshgb-popover" role="menu">
          {connectedDevices.length > 0 && (
            <>
              <div className="dshgb-menu-section">
                已配对手机{connectedDevices.length > 1 ? "（点击切换）" : ""}
              </div>
              {connectedDevices.map((dev) => {
                const toneColor =
                  dev.state === "ready" ? "#16a34a" : dev.state === "connecting" ? "#d97706" : "#9ca3af";
                const transportText =
                  dev.state === "ready"
                    ? `${dev.transport === "lan" ? "局域网直连" : dev.transport === "usb" ? "USB" : "无线"} · ${dev.syncedToolsCount} 工具`
                    : dev.state === "connecting"
                      ? "连接中…"
                      : "已断开";
                return (
                  <button
                    key={dev.deviceId}
                    type="button"
                    className="dshgb-menu-item"
                    onClick={() => {
                      if (dev.deviceId !== activeDeviceId) {
                        void runAction(async () => {
                          await switchActiveDevice(dev.deviceId);
                          showSharedNotice(`已切换投屏至「${dev.deviceName}」`);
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
                        {transportText} · phone_agent_{dev.deviceSlug}
                      </span>
                    </span>
                    {dev.deviceId === activeDeviceId && <CheckIcon />}
                  </button>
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

          {/* Compact 1-row Segmented Control for Tool Scope */}
          <div className="dshgb-menu-section">协作范围</div>
          <div style={{ display: "flex", gap: 4, padding: "2px 6px 4px" }}>
            <button
              type="button"
              className={`dshgb-ghost-btn ${toolScope === "phone-only" ? "active" : ""}`}
              style={{ flex: 1, justifyContent: "center", height: 28, fontSize: 12 }}
              disabled={busy}
              onClick={() => {
                void runAction(() => setToolScope("phone-only"));
                setMenuOpen(false);
              }}
            >
              仅控手机
            </button>
            <button
              type="button"
              className={`dshgb-ghost-btn ${toolScope === "collaborate" ? "active" : ""}`}
              style={{ flex: 1, justifyContent: "center", height: 28, fontSize: 12 }}
              disabled={busy}
              onClick={() => {
                void runAction(() => setToolScope("collaborate"));
                setMenuOpen(false);
              }}
            >
              跨端协作
            </button>
          </div>

          <div className="dshgb-menu-divider" />

          {supState === "ready" && (
            <button
              type="button"
              className="dshgb-menu-item"
              disabled={busy}
              onClick={() => {
                setMenuOpen(false);
                if (isScreenActive) {
                  void runAction(async () => {
                    await stopScreen(activeDeviceId ?? undefined);
                    showSharedNotice("已关闭投屏（AI 控制通道保持在线）");
                  });
                } else {
                  void runAction(async () => {
                    const out = await startScreen(activeDeviceId ?? undefined);
                    showSharedNotice(out.adbResult?.message || "正在开启投屏…");
                  });
                }
              }}
            >
              <span>{isScreenActive ? "关闭投屏（保持 AI 连接）" : "开启投屏（自动固化 5555）"}</span>
            </button>
          )}

          {supState === "ready" && isScreenActive && displayMode !== "pip" && (
            <button
              type="button"
              className="dshgb-menu-item"
              onClick={() => {
                setMenuOpen(false);
                void requestOpenPipMode();
              }}
            >
              <span>{isDocumentPiPSupported() ? "桌面置顶小窗 (PiP)" : "独立弹出小窗"}</span>
            </button>
          )}

          {supState === "disconnected" && (
            <button
              type="button"
              className="dshgb-menu-item"
              disabled={busy}
              onClick={() => {
                void runAction(async () => {
                  await connect();
                  showSharedNotice("正在连接已配对手机…");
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
                    await reconnect();
                    showSharedNotice("已重新连接并刷新投屏流");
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
                    showSharedNotice("已断开手机连接（配对授权已保留）");
                  });
                  setMenuOpen(false);
                }}
              >
                <span>断开连接</span>
              </button>
            </>
          )}

          {(supState === "disconnected" || supState === "connecting") && (
            <form
              style={{ display: "flex", gap: 4, padding: "4px 6px" }}
              onSubmit={(e) => {
                e.preventDefault();
                if (!manualEndpoint.trim() || busy) return;
                void runAction(async () => {
                  await connectEndpoint(manualEndpoint, activeDeviceId ?? undefined);
                  setManualEndpoint("");
                  setMenuOpen(false);
                  showSharedNotice("已按指定端口触发连接");
                });
              }}
            >
              <input
                className="dshgb-input"
                style={{ flex: 1, height: 26, fontSize: 11.5 }}
                placeholder="新端口或 IP:端口"
                value={manualEndpoint}
                onChange={(e) => setManualEndpoint(e.target.value)}
              />
              <button
                type="submit"
                className="dshgb-btn-outline"
                style={{ height: 26, padding: "0 8px", fontSize: 11.5 }}
                disabled={busy || !manualEndpoint.trim()}
              >
                直连
              </button>
            </form>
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
                  showSharedNotice("已解除配对");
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
          <form
            style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 8 }}
            onSubmit={(e) => {
              e.preventDefault();
              if (!addLanAddr.trim() || !addLanCode.trim() || busy) return;
              void runAction(async () => {
                await pairLan(addLanAddr, addLanCode);
                setAddLanAddr("");
                setAddLanCode("");
                setAddPhoneOpen(false);
                showSharedNotice("新手机已通过局域网免 ADB 配对并上线");
              });
            }}
          >
            <input
              className="dshgb-input"
              placeholder="局域网直连 IP（如 192.168.1.100）"
              value={addLanAddr}
              onChange={(e) => setAddLanAddr(e.target.value)}
            />
            <div style={{ display: "flex", gap: 6 }}>
              <input
                className="dshgb-input"
                style={{ flex: 1 }}
                placeholder="8 位局域网配对码"
                value={addLanCode}
                onChange={(e) => setAddLanCode(e.target.value)}
              />
              <button
                type="submit"
                className="dshgb-btn-primary"
                disabled={busy || !addLanAddr.trim() || !addLanCode.trim()}
              >
                免ADB配对
              </button>
            </div>
          </form>
          <button
            type="button"
            className="dshgb-btn-outline"
            style={{ width: "100%", marginBottom: 8 }}
            disabled={busy}
            onClick={() => {
              void runAction(async () => {
                await pairUsb(undefined, true);
                setAddPhoneOpen(false);
                showSharedNotice("新 USB 手机已配对并设为当前投屏");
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
                showSharedNotice("新无线手机已配对并设为当前投屏");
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
            onPairLan={async (lanAddress, pairingCode) => {
              await runAction(async () => {
                await pairLan(lanAddress, pairingCode);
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
                    showSharedNotice("正在连接手机…");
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
                    showSharedNotice("已解除配对");
                  })
                }
              >
                解除配对
              </button>
            </div>
            <form
              style={{ display: "flex", gap: 6, marginTop: 10, width: "100%", maxWidth: 250 }}
              onSubmit={(e) => {
                e.preventDefault();
                if (!manualEndpoint.trim() || busy) return;
                void runAction(async () => {
                  await connectEndpoint(manualEndpoint, activeDeviceId ?? undefined);
                  setManualEndpoint("");
                  showSharedNotice("已按指定端口发起连接…");
                });
              }}
            >
              <input
                className="dshgb-input"
                style={{ flex: 1, height: 28, fontSize: 12 }}
                placeholder="端口变动？填新端口如 37891"
                value={manualEndpoint}
                onChange={(e) => setManualEndpoint(e.target.value)}
              />
              <button
                type="submit"
                className="dshgb-btn-outline"
                style={{ height: 28, padding: "0 10px", fontSize: 12 }}
                disabled={busy || !manualEndpoint.trim()}
              >
                直连
              </button>
            </form>
          </div>
        ) : supState === "ready" && !isScreenActive ? (
          <div className="dshgb-docked-placeholder">
            <div style={{ fontSize: 14, fontWeight: 600, color: "var(--dsw-alias-label-primary, #0f1115)" }}>
              手机 AI 控制已就绪（{state?.activeLinkTransport === "lan" ? "局域网直连" : "已连接"}）
            </div>
            <div style={{ fontSize: 12, color: "var(--dsw-alias-label-tertiary, #61666b)", maxWidth: 270 }}>
              「手机直连」「PC控手机」工具、Skills 与 Subagent 均已在线可用；实时投屏按需开启，不受无线调试定时关闭影响。
            </div>
            {state?.statusDetail && (
              <div
                style={{
                  fontSize: 11.5,
                  color: screenState === "adb-required" || screenState === "error"
                    ? "var(--dsw-alias-state-warning-primary, #d97706)"
                    : "var(--dsw-alias-label-secondary, #4f5562)",
                  maxWidth: 270,
                }}
              >
                {state.statusDetail}
              </div>
            )}
            <div style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap", justifyContent: "center" }}>
              <button
                type="button"
                className="dshgb-btn-primary"
                disabled={busy || screenState === "connecting"}
                onClick={() =>
                  void runAction(async () => {
                    const out = await startScreen(activeDeviceId ?? undefined);
                    if (out.adbResult?.message) showSharedNotice(out.adbResult.message);
                  })
                }
              >
                {screenState === "connecting" ? "正在拉起无线调试并投屏…" : "自动开启无线调试并投屏（固化 5555）"}
              </button>
            </div>
          </div>
        ) : displayMode !== "sidebar" ? (
          <div className="dshgb-docked-placeholder">
            <div style={{ fontSize: 14, fontWeight: 600, color: "var(--dsw-alias-label-primary, #0f1115)" }}>
              {displayMode === "pip" ? "手机屏幕正在桌面置顶小窗中显示" : "手机屏幕正在页内悬浮窗中显示"}
            </div>
            <div style={{ fontSize: 12, color: "var(--dsw-alias-label-tertiary, #61666b)", maxWidth: 260 }}>
              切换标签页或关闭右侧边栏时悬浮窗与小窗仍会保持显示，点击下方按钮可随时切换或收回。
            </div>
            <div style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap", justifyContent: "center" }}>
              <button type="button" className="dshgb-btn-primary" onClick={dockToSidebar}>
                收回侧边栏
              </button>
              {displayMode === "floating" ? (
                <button type="button" className="dshgb-btn-outline" onClick={() => void requestOpenPipMode()}>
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

            {supState === "ready" && isLandscape && !landscapeHintDismissed && (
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
              onClick={() => void requestUnlockAudio()}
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

      {/* 3. Native Bottom Navigation Bar (only when docked in sidebar & screen active) */}
      {isScreenActive && displayMode === "sidebar" && renderBottomNavBar()}
    </div>
  );
}
