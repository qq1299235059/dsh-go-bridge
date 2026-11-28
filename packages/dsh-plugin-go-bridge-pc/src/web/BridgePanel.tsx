import React, { useCallback, useEffect, useRef, useState } from "react";
import type { ControlMode, QualityMode } from "@dsh-go-bridge/core";
import { injectDshNativeStyles } from "./dsh-native-styles.js";
import { ScreenCanvas } from "./screen-canvas.js";
import { useBridgeClient, type ToolScopeMode } from "./useBridgeClient.js";

const QUALITY_OPTIONS: Array<{ id: QualityMode; label: string }> = [
  { id: "auto", label: "自动" },
  { id: "ultra", label: "超清" },
  { id: "balanced", label: "均衡" },
  { id: "low-bandwidth", label: "省流" },
  { id: "snapshot", label: "静态帧" },
];

function PhoneIcon({ size = 15 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="4.25" y="1.75" width="7.5" height="12.5" rx="1.75" />
      <line x1="7" y1="12" x2="9" y2="12" />
    </svg>
  );
}

function ChevronDownIcon({ size = 12 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M4 6L8 10L12 6" />
    </svg>
  );
}

function HandCursorIcon({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5.5 2.5L12.5 8.2L9.1 9.1L10.9 12.9L9.4 13.6L7.6 9.8L5.5 12V2.5Z" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3.5 8.2L6.6 11.3L12.5 5" />
    </svg>
  );
}

export interface BridgePanelProps {
  layout?: "sidebar";
}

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
    refreshDevices,
    sendControl,
    switchControlMode,
    setToolScope,
    setQualityMode,
    setActiveDisplay,
    connectSerial,
    connectDirect,
    quickConnect,
  } = useBridgeClient({
    onControlRejected: showNotice,
  });

  const [menuOpen, setMenuOpen] = useState(false);
  const [showInlinePair, setShowInlinePair] = useState(false);
  const [inlinePairInput, setInlinePairInput] = useState("");
  const [imeOpen, setImeOpen] = useState(false);
  const [imeText, setImeText] = useState("");
  const [busy, setBusy] = useState(false);

  const panelRef = useRef<HTMLDivElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    injectDshNativeStyles();
    return () => {
      if (noticeTimerRef.current !== null) window.clearTimeout(noticeTimerRef.current);
    };
  }, []);

  const controlMode: ControlMode = state?.controlMode ?? "view-only";
  const toolScope: ToolScopeMode = state?.toolScope ?? "phone-only";
  const qualityMode: QualityMode = state?.streamState?.mode ?? "auto";
  const activeDisplayId = state?.activeDisplayId ?? 0;

  // 0ms keyboard toggle Ctrl+Shift+T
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
        setImeOpen(false);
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

  const deviceTitle = state?.health?.deviceName || "手机屏幕";
  const displays = state?.displays ?? [];
  const devices = state?.devices ?? [];
  const lanPhones = state?.lanPhones ?? [];
  const showDeviceSwitch = devices.length > 1 || (devices.length + lanPhones.length > 1);

  return (
    <div ref={panelRef} className="dshgb-panel">
      {/* 1. Minimalist 40px Top Bar */}
      <div className="dshgb-topbar">
        <button
          ref={triggerRef}
          type="button"
          className="dshgb-ghost-btn"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((v) => !v)}
          style={{ minWidth: 0, maxWidth: "70%" }}
        >
          <PhoneIcon size={15} />
          <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{deviceTitle}</span>
          <ChevronDownIcon size={12} />
        </button>

        <button
          type="button"
          className={`dshgb-ghost-btn ${controlMode === "takeover" ? "active" : ""}`}
          title="快捷键 Ctrl+Shift+T"
          onClick={() => {
            const next: ControlMode = controlMode === "takeover" ? "view-only" : "takeover";
            void switchControlMode(next).catch((err) => {
              showNotice(err instanceof Error ? err.message : String(err));
            });
          }}
        >
          <HandCursorIcon size={14} />
          <span>{controlMode === "takeover" ? "接管中" : "接管"}</span>
        </button>
      </div>

      {/* Popover Menu */}
      {menuOpen && (
        <div ref={popoverRef} className="dshgb-popover" role="menu">
          <div className="dshgb-menu-section">控制模式</div>
          <button
            type="button"
            className="dshgb-menu-item"
            onClick={() => {
              void switchControlMode("view-only");
              setMenuOpen(false);
            }}
          >
            <span>仅查看</span>
            {controlMode === "view-only" && <CheckIcon />}
          </button>
          <button
            type="button"
            className="dshgb-menu-item"
            onClick={() => {
              void switchControlMode("takeover");
              setMenuOpen(false);
            }}
          >
            <span>
              接管操作 <span className="dshgb-menu-hint">(Ctrl+Shift+T)</span>
            </span>
            {controlMode === "takeover" && <CheckIcon />}
          </button>

          <div className="dshgb-menu-divider" />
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
            <span>跨端协作 (含 PC 工具)</span>
            {toolScope === "collaborate" && <CheckIcon />}
          </button>

          <div className="dshgb-menu-divider" />
          <div className="dshgb-menu-section">画面质量</div>
          {QUALITY_OPTIONS.map((q) => (
            <button
              key={q.id}
              type="button"
              className="dshgb-menu-item"
              onClick={() => {
                void runAction(() => setQualityMode(q.id));
                setMenuOpen(false);
              }}
            >
              <span>{q.label}</span>
              {qualityMode === q.id && <CheckIcon />}
            </button>
          ))}

          {displays.length > 1 && (
            <>
              <div className="dshgb-menu-divider" />
              <div className="dshgb-menu-section">屏幕切换</div>
              {displays.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  className="dshgb-menu-item"
                  onClick={() => {
                    void runAction(() => setActiveDisplay(d.id));
                    setMenuOpen(false);
                  }}
                >
                  <span>{d.id === 0 ? "主屏" : d.isDshBackground ? "后台虚拟屏" : d.name}</span>
                  {activeDisplayId === d.id && <CheckIcon />}
                </button>
              ))}
            </>
          )}

          {showDeviceSwitch && (
            <>
              <div className="dshgb-menu-divider" />
              <div className="dshgb-menu-section">设备切换</div>
              {devices.map((d) => (
                <button
                  key={d.serial}
                  type="button"
                  className="dshgb-menu-item"
                  disabled={d.state !== "device"}
                  onClick={() => {
                    void runAction(async () => {
                      await connectSerial(d.serial);
                    });
                    setMenuOpen(false);
                  }}
                >
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {d.model || d.serial}
                  </span>
                  {state?.activeSerial === d.serial ? (
                    <CheckIcon />
                  ) : (
                    <span className="dshgb-menu-hint">{d.transport.toUpperCase()}</span>
                  )}
                </button>
              ))}
              {lanPhones.map((p) => (
                <button
                  key={p.bridgeInstanceId}
                  type="button"
                  className="dshgb-menu-item"
                  onClick={() => {
                    void runAction(async () => {
                      await connectDirect(p.lanIp, p.bridgePort);
                    });
                    setMenuOpen(false);
                  }}
                >
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {p.name}
                  </span>
                  {state?.activeHost === p.lanIp ? (
                    <CheckIcon />
                  ) : (
                    <span className="dshgb-menu-hint">{p.lanIp}</span>
                  )}
                </button>
              ))}
            </>
          )}

          <div className="dshgb-menu-divider" />
          <button
            type="button"
            className="dshgb-menu-item"
            onClick={() => setShowInlinePair((v) => !v)}
          >
            <span>配对新设备</span>
            <span className="dshgb-menu-hint">{showInlinePair ? "收起" : "展开"}</span>
          </button>

          {showInlinePair && (
            <form
              style={{ display: "flex", gap: 6, padding: "4px 6px 6px" }}
              onSubmit={(e) => {
                e.preventDefault();
                const trimmed = inlinePairInput.trim();
                if (!trimmed || busy) return;
                void runAction(async () => {
                  await quickConnect(trimmed, state?.activeSerial || undefined);
                  setInlinePairInput("");
                  setShowInlinePair(false);
                  setMenuOpen(false);
                });
              }}
            >
              <input
                className="dshgb-input"
                style={{ height: 28, fontSize: 12 }}
                placeholder="配对码 / dshbridge:// / ip:3089"
                value={inlinePairInput}
                onChange={(e) => setInlinePairInput(e.target.value)}
              />
              <button
                type="submit"
                className="dshgb-btn-primary"
                style={{ height: 28, padding: "0 9px", fontSize: 12 }}
                disabled={busy || !inlinePairInput.trim()}
              >
                连接
              </button>
            </form>
          )}

          <button
            type="button"
            className="dshgb-menu-item"
            disabled={busy}
            onClick={() => {
              void runAction(async () => {
                await refreshDevices();
              });
              setMenuOpen(false);
            }}
          >
            <span>刷新连接</span>
          </button>
        </div>
      )}

      {/* 2. Main Viewport (~90% height) */}
      <div className="dshgb-stage-wrap">
        <ScreenCanvas
          registerFrameHandler={registerFrameHandler}
          controlMode={controlMode}
          onSendControl={sendControl}
          onRequestTakeover={() => {
            void switchControlMode("takeover");
          }}
          activeDisplayId={activeDisplayId}
          activeTransport={state?.activeTransport ?? null}
          rttMs={state?.streamState?.lastRttMs ?? null}
          phase={state?.phase ?? "idle"}
          hasConnection={Boolean(state?.activeSerial || state?.activeHost)}
          errorMessage={state?.errorMessage ?? null}
          statusDetail={state?.statusBanner?.message ?? null}
          lanPhones={lanPhones}
          busy={busy}
          onQuickConnect={(input) =>
            runAction(async () => {
              await quickConnect(input, state?.activeSerial || undefined);
            })
          }
          onConnectLanPhone={(phone) =>
            runAction(async () => {
              await connectDirect(phone.lanIp, phone.bridgePort);
            })
          }
        />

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
            style={{
              justifyContent: "center",
              color: "var(--dsw-alias-label-secondary, #4f5562)",
            }}
          >
            <span>{notice}</span>
          </div>
        )}
      </div>

      {/* 3. Minimalist 34px Bottom Bar */}
      <div className="dshgb-bottombar">
        {imeOpen && controlMode === "takeover" && (
          <form
            className="dshgb-ime-popover"
            onSubmit={(e) => {
              e.preventDefault();
              if (!imeText) return;
              sendControl({ type: "clipboard-set", text: imeText, paste: true });
              setImeText("");
              setImeOpen(false);
              showNotice("已发送文本到手机当前焦点");
            }}
          >
            <input
              autoFocus
              className="dshgb-input"
              style={{ height: 28, fontSize: 12 }}
              placeholder="输入文本并粘贴到手机…"
              value={imeText}
              onChange={(e) => setImeText(e.target.value)}
            />
            <button
              type="submit"
              className="dshgb-btn-primary"
              style={{ height: 28, padding: "0 10px", fontSize: 12 }}
              disabled={!imeText}
            >
              发送
            </button>
          </form>
        )}

        {controlMode === "view-only" ? (
          <span className="dshgb-bottom-hint">
            仅查看模式，按 Ctrl+Shift+T 或点击右上角随时接管操作
          </span>
        ) : (
          <>
            <button
              type="button"
              className="dshgb-bottom-btn"
              onClick={() => sendControl({ type: "key", keyCode: 4 })}
            >
              返回
            </button>
            <button
              type="button"
              className="dshgb-bottom-btn"
              onClick={() => sendControl({ type: "key", keyCode: 3 })}
            >
              主页
            </button>
            <button
              type="button"
              className="dshgb-bottom-btn"
              onClick={() => sendControl({ type: "key", keyCode: 187 })}
            >
              多任务
            </button>
            <button
              type="button"
              className="dshgb-bottom-btn"
              onClick={() => setImeOpen((v) => !v)}
            >
              文本输入
            </button>
            <button
              type="button"
              className="dshgb-bottom-btn"
              onClick={() => {
                setImeOpen(false);
                void switchControlMode("view-only");
              }}
            >
              退出接管
            </button>
          </>
        )}
      </div>
    </div>
  );
}
