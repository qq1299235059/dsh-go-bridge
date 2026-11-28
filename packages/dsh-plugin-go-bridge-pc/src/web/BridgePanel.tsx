import React, { useCallback, useEffect, useRef, useState } from "react";
import type { ControlMode, QualityPreset, ToolScopeMode } from "@dsh-go-bridge/core";
import { injectDshNativeStyles } from "./dsh-native-styles.js";
import { OnboardingWizard } from "./OnboardingWizard.js";
import { ScreenCanvas } from "./ScreenCanvas.js";
import { API_BASE, useBridgeClient } from "./useBridgeClient.js";

const QUALITY_OPTIONS: Array<{ id: QualityPreset; label: string }> = [
  { id: "high", label: "60fps" },
  { id: "balanced", label: "30fps" },
  { id: "low", label: "15fps" },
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
 * Minimalist v2 phone screen panel:
 * - Single top row: Device name + single status capsule (`60fps · 18ms` / `自动重连中…`) + Takeover toggle (`Ctrl+Shift+T`) + Quality (`60fps`/`30fps`/`15fps`)
 * - Optional top-right manual display capsule when a dsh-Go virtual background display exists (`主屏` / `AI 后台屏`)
 * - Center: `OnboardingWizard` when `unpaired`/`revoked`, otherwise rock-solid `ScreenCanvas`
 * - Bottom native navigation bar: 返回 / 主页 / 多任务 / 息屏唤醒 / 截图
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
    setActiveDisplay,
  } = useBridgeClient({
    onControlRejected: showNotice,
  });

  const [menuOpen, setMenuOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [liveFps, setLiveFps] = useState(0);
  const [screenAwake, setScreenAwake] = useState(true);

  const popoverRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const lastFallbackAtRef = useRef<number>(0);

  useEffect(() => {
    injectDshNativeStyles();
    return () => {
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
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
  const activeDisplayId = state?.activeDisplayId ?? 0;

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
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [controlMode, switchControlMode, showNotice]);

  // Close popover on outside click
  useEffect(() => {
    if (!menuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (popoverRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      setMenuOpen(false);
    };
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, [menuOpen]);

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

  const deviceTitle = state?.health?.deviceName || state?.pairedDevices?.[0]?.deviceName || "手机屏幕";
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
            onClick={() => setMenuOpen((v) => !v)}
            style={{ minWidth: 0, maxWidth: "58%" }}
          >
            <PhoneIcon size={14} />
            <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{deviceTitle}</span>
          </button>

          <span className={`dshgb-status-pill ${statusTone}`}>{statusCapsuleText}</span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 4, flexShrink: 0 }}>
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

      {/* Compact Popover Menu */}
      {menuOpen && (
        <div ref={popoverRef} className="dshgb-popover" role="menu">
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
          <div
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              textAlign: "center",
              padding: "28px 20px",
              gap: 10,
            }}
          >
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
              onFpsChange={setLiveFps}
              state={supState}
              activeDisplayId={activeDisplayId}
              activeScreenTransport={state?.activeScreenTransport ?? null}
              scrcpyAvailable={state?.scrcpyAvailable ?? true}
              scrcpyServerPath={state?.scrcpyServerPath}
              scrcpyAvailableReason={state?.scrcpyAvailableReason ?? null}
              screenError={state?.screenError ?? null}
              statusDetail={state?.statusDetail ?? null}
            />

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

        {!state?.handoffAlert && notice && (
          <div
            className="dshgb-stage-overlay"
            style={{ justifyContent: "center", color: "var(--dsw-alias-label-secondary, #4f5562)" }}
          >
            <span>{notice}</span>
          </div>
        )}
      </div>

      {/* 3. Native Bottom Navigation Bar */}
      {supState === "ready" && (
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
      )}
    </div>
  );
}
