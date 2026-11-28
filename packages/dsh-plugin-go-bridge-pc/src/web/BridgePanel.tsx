import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ControlMode, EndpointMode, QualityMode, ScreenControlCommand } from "@dsh-go-bridge/core";
import type { BridgeSnapshotState } from "../host/bridge-controller.js";
import {
  DSH_ACCENTS,
  injectMistGlassStyles,
  themeCssVars,
  type DshAccentId,
  type DshThemeMode,
} from "./mist-glass-theme.js";
import { ScreenCanvas } from "./screen-canvas.js";

const API_BASE = "/dsh-go-bridge/api";
const WS_PATH = "/dsh-go-bridge/ws";

const QUALITY_OPTIONS: Array<{ id: QualityMode; label: string }> = [
  { id: "auto", label: "自动" },
  { id: "ultra", label: "超清" },
  { id: "balanced", label: "均衡" },
  { id: "low-bandwidth", label: "省流" },
  { id: "snapshot", label: "静态帧" },
];

const PHASE_LABELS: Record<string, { text: string; dot: "online" | "warn" | "danger" | "" }> = {
  idle: { text: "未连接", dot: "" },
  connecting: { text: "连接中…", dot: "warn" },
  "plugin-missing": { text: "未装手机插件", dot: "warn" },
  "needs-pairing": { text: "待配对授权", dot: "warn" },
  authorized: { text: "已授权在线", dot: "online" },
  revoked: { text: "授权已撤销", dot: "danger" },
  error: { text: "连接异常", dot: "danger" },
};

async function apiPost<T = Record<string, unknown>>(path: string, body: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } };
  if (!res.ok) {
    throw new Error(data?.error?.message || `请求失败 (${res.status})`);
  }
  return data;
}

async function apiGet<T = Record<string, unknown>>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, { cache: "no-store" });
  const data = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } };
  if (!res.ok) {
    throw new Error(data?.error?.message || `请求失败 (${res.status})`);
  }
  return data;
}

export interface BridgePanelProps {
  layout?: "sidebar" | "studio";
}

export function BridgePanel({ layout = "sidebar" }: BridgePanelProps) {
  const [themeMode, setThemeMode] = useState<DshThemeMode>(() => {
    try {
      const saved = localStorage.getItem("dshgb:themeMode");
      if (saved === "light" || saved === "dark") return saved;
      return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    } catch {
      return "light";
    }
  });

  const [accentId, setAccentId] = useState<DshAccentId>(() => {
    try {
      const saved = localStorage.getItem("dshgb:accent") as DshAccentId | null;
      return saved && saved in DSH_ACCENTS ? saved : "mist";
    } catch {
      return "mist";
    }
  });

  const [state, setState] = useState<BridgeSnapshotState | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [toast, setToast] = useState<{ level: "info" | "warn" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  // Collapsible drawers
  const [showConnectDrawer, setShowConnectDrawer] = useState(false);
  const [showToolsList, setShowToolsList] = useState(false);
  const [showWirelessForm, setShowWirelessForm] = useState(false);

  // Inputs
  const [quickInput, setQuickInput] = useState("");
  const [wirelessPairAddr, setWirelessPairAddr] = useState("");
  const [wirelessPairCode, setWirelessPairCode] = useState("");
  const [wirelessConnAddr, setWirelessConnAddr] = useState("");
  const [imeText, setImeText] = useState("");
  const [screenOn, setScreenOn] = useState(true);
  const [pushInstallCmd, setPushInstallCmd] = useState<string | null>(null);

  // Phone-endpoint chat state
  const [phoneSessions, setPhoneSessions] = useState<Array<{ id?: string; title?: string; name?: string }>>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string>("");
  const [phonePrompt, setPhonePrompt] = useState("");
  const [phoneReply, setPhoneReply] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const frameHandlersRef = useRef<Set<(buf: ArrayBuffer) => void>>(new Set());
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((text: string, level: "info" | "warn" | "error" = "info") => {
    setToast({ text, level });
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3600);
  }, []);

  const registerFrameHandler = useCallback((fn: (buf: ArrayBuffer) => void) => {
    frameHandlersRef.current.add(fn);
    return () => {
      frameHandlersRef.current.delete(fn);
    };
  }, []);

  useEffect(() => {
    injectMistGlassStyles();
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("dshgb:themeMode", themeMode);
      localStorage.setItem("dshgb:accent", accentId);
    } catch {
      // Ignore storage failures.
    }
  }, [themeMode, accentId]);

  // Initial state fetch + persistent WebSocket with binary video & 0ms control channel
  useEffect(() => {
    let closed = false;
    let reconnectTimer: number | null = null;

    void apiGet<BridgeSnapshotState>("/state")
      .then((s) => {
        if (!closed) setState(s);
      })
      .catch(() => {
        // WS will retry shortly.
      });

    const openWs = () => {
      if (closed) return;
      const proto = location.protocol === "https:" ? "wss:" : "ws:";
      const ws = new WebSocket(`${proto}//${location.host}${WS_PATH}`);
      ws.binaryType = "arraybuffer";
      wsRef.current = ws;

      ws.onopen = () => {
        if (!closed) setWsConnected(true);
      };

      ws.onmessage = (ev) => {
        if (ev.data instanceof ArrayBuffer) {
          for (const handler of frameHandlersRef.current) {
            handler(ev.data);
          }
          return;
        }
        if (typeof ev.data === "string") {
          try {
            const msg = JSON.parse(ev.data) as {
              type?: string;
              state?: BridgeSnapshotState;
              message?: string;
            };
            if (msg.type === "state" && msg.state) {
              setState(msg.state);
            } else if (msg.type === "control-rejected" && msg.message) {
              showToast(msg.message, "warn");
            }
          } catch {
            // Ignore malformed WS message.
          }
        }
      };

      ws.onclose = () => {
        if (wsRef.current === ws) wsRef.current = null;
        if (!closed) {
          setWsConnected(false);
          reconnectTimer = window.setTimeout(openWs, 1500);
        }
      };
      ws.onerror = () => {
        ws.close();
      };
    };

    openWs();
    return () => {
      closed = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [showToast]);

  // Auto-open connect drawer when pairing is needed or revoked
  useEffect(() => {
    if (state?.phase === "needs-pairing" || state?.phase === "revoked" || state?.phase === "plugin-missing") {
      setShowConnectDrawer(true);
    }
  }, [state?.phase]);

  // Load phone sessions when switching to phone endpoint mode
  useEffect(() => {
    if (state?.phase === "authorized" && state.endpointMode === "phone") {
      void apiGet<{ sessions?: Array<{ id?: string; title?: string; name?: string }> }>("/phone-sessions")
        .then((res) => setPhoneSessions(Array.isArray(res.sessions) ? res.sessions : []))
        .catch(() => {});
    }
  }, [state?.phase, state?.endpointMode]);

  const sendControl = useCallback((command: ScreenControlCommand) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "control", command }));
    }
  }, []);

  /** Silky 0ms dual ADB mode switch (optimistic UI + WS low-latency packet). */
  const switchControlMode = useCallback(
    (nextMode: ControlMode) => {
      setState((prev) =>
        prev
          ? {
              ...prev,
              controlMode: nextMode,
              handoffAlert: nextMode === "takeover" ? null : prev.handoffAlert,
            }
          : prev
      );
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: "set-control-mode", mode: nextMode }));
      } else {
        void apiPost("/control-mode", { mode: nextMode }).catch((e) => showToast(String(e), "error"));
      }
    },
    [showToast]
  );

  // Keyboard shortcut: Ctrl+Shift+T for instant 0ms mode toggle
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "t") {
        e.preventDefault();
        const cur = state?.controlMode ?? "view-only";
        switchControlMode(cur === "takeover" ? "view-only" : "takeover");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [state?.controlMode, switchControlMode]);

  const runAction = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    try {
      await fn();
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setBusy(null);
    }
  };

  const cssVars = useMemo(() => themeCssVars(themeMode, accentId), [themeMode, accentId]);
  const phaseInfo = PHASE_LABELS[state?.phase ?? "idle"] ?? PHASE_LABELS.idle;
  const controlMode: ControlMode = state?.controlMode ?? "view-only";
  const endpointMode: EndpointMode = state?.endpointMode ?? "pc";
  const qualityMode: QualityMode = state?.streamState?.mode ?? "auto";
  const activePresetLabel = state?.streamState?.profile?.shortLabel ?? "均衡";
  const rttMs = state?.streamState?.lastRttMs ?? null;
  const selfCheck = state?.health?.selfCheck ?? null;

  const isStudio = layout === "studio";

  const renderControlSidebar = () => (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {/* Device selector + LAN discovery */}
      <div className="dshgb-glass dshgb-card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <span style={{ fontWeight: 600, fontSize: 12.5 }}>设备连接与授权</span>
          <div style={{ display: "flex", gap: 6 }}>
            <button
              type="button"
              className="dshgb-btn"
              style={{ padding: "4px 9px", fontSize: 11.5 }}
              disabled={busy !== null}
              onClick={() =>
                runAction("refresh", async () => {
                  const res = await apiPost<{ state?: BridgeSnapshotState }>("/refresh-devices");
                  if (res.state) setState(res.state);
                  showToast("已刷新 ADB 设备与屏幕列表");
                })
              }
            >
              刷新
            </button>
            <button
              type="button"
              className="dshgb-btn"
              style={{ padding: "4px 9px", fontSize: 11.5 }}
              onClick={() => setShowConnectDrawer((v) => !v)}
            >
              {showConnectDrawer ? "收起配对" : "配对 / 无线"}
            </button>
          </div>
        </div>

        <div style={{ display: "flex", gap: 6 }}>
          <select
            className="dshgb-select"
            value={state?.activeSerial ?? ""}
            onChange={(e) => {
              const serial = e.target.value;
              if (!serial) return;
              void runAction("connect", async () => {
                const next = await apiPost<BridgeSnapshotState>("/connect", { serial });
                setState(next);
              });
            }}
          >
            <option value="">
              {(state?.devices?.length ?? 0) > 0 ? "选择 Android 设备…" : "未检测到 USB/无线 ADB 设备"}
            </option>
            {(state?.devices ?? []).map((d) => (
              <option key={d.serial} value={d.serial}>
                {d.model || d.serial} ({d.transport.toUpperCase()} · {d.state})
              </option>
            ))}
          </select>
          {state?.phase === "authorized" && (
            <button
              type="button"
              className="dshgb-btn dshgb-btn-danger"
              style={{ whiteSpace: "nowrap" }}
              disabled={busy !== null}
              onClick={() =>
                runAction("unpair", async () => {
                  const next = await apiPost<BridgeSnapshotState>("/unpair", { revokeOnPhone: true });
                  setState(next);
                  showToast("已撤销本机授权并清除本地令牌", "warn");
                })
              }
            >
              撤权
            </button>
          )}
        </div>

        {/* LAN Auto-Discovered Phones */}
        {(state?.lanPhones?.length ?? 0) > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
            <span style={{ fontSize: 11, color: "var(--dshgb-ink-faint)" }}>局域网发现：</span>
            {state!.lanPhones.map((p) => (
              <button
                key={p.bridgeInstanceId}
                type="button"
                className="dshgb-btn"
                style={{ padding: "3px 9px", fontSize: 11.5, borderRadius: 999 }}
                disabled={busy !== null}
                onClick={() =>
                  runAction("lan-connect", async () => {
                    const endpoint = `${p.lanIp}:${p.adbTcpPort || 5555}`;
                    const next = await apiPost<BridgeSnapshotState>("/quick-connect", { input: endpoint });
                    setState(next);
                    showToast(`已连接局域网设备 ${p.name}`);
                  })
                }
              >
                📶 {p.name} ({p.lanIp})
              </button>
            ))}
          </div>
        )}

        {/* Quick Connect / One-Time Pairing Drawer */}
        {showConnectDrawer && (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 8,
              paddingTop: 8,
              borderTop: "1px solid var(--dshgb-rule)",
            }}
          >
            {state?.errorMessage && (
              <div
                style={{
                  fontSize: 12,
                  padding: "7px 10px",
                  borderRadius: 10,
                  background: "var(--dshgb-danger-bg)",
                  color: "var(--dshgb-danger)",
                }}
              >
                {state.errorMessage}
              </div>
            )}

            <form
              style={{ display: "flex", gap: 6 }}
              onSubmit={(e) => {
                e.preventDefault();
                const text = quickInput.trim();
                if (!text) return;
                void runAction("quick-connect", async () => {
                  const next = await apiPost<BridgeSnapshotState>("/quick-connect", {
                    input: text,
                    serial: state?.activeSerial || undefined,
                  });
                  setState(next);
                  setQuickInput("");
                  showToast(next.phase === "authorized" ? "一次性配对成功，持久令牌已加密保存！" : "连接已更新");
                });
              }}
            >
              <input
                className="dshgb-input"
                placeholder="输入 8 位一次性配对码、dshbridge:// 口令或远端 IP:端口"
                value={quickInput}
                onChange={(e) => setQuickInput(e.target.value)}
              />
              <button type="submit" className="dshgb-btn dshgb-btn-primary" disabled={busy !== null || !quickInput.trim()}>
                {busy === "quick-connect" ? "连接中…" : "连接/配对"}
              </button>
            </form>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              <button
                type="button"
                className="dshgb-btn"
                style={{ fontSize: 11.5, padding: "4px 9px" }}
                disabled={busy !== null || !state?.activeSerial}
                onClick={() =>
                  runAction("usb2wifi", async () => {
                    const res = await apiPost<{ endpoint?: string; state?: BridgeSnapshotState }>("/usb-to-wireless");
                    if (res.state) setState(res.state);
                    showToast(`已切换无线 ADB：${res.endpoint || "5555"}`);
                  })
                }
              >
                USB 转无线 ADB
              </button>

              <button
                type="button"
                className="dshgb-btn"
                style={{ fontSize: 11.5, padding: "4px 9px" }}
                disabled={busy !== null || !state?.activeSerial}
                onClick={() =>
                  runAction("launch", async () => {
                    await apiPost("/launch-dsh-go");
                    showToast("已唤起手机 dsh-Go");
                  })
                }
              >
                唤起手机 dsh-Go
              </button>

              <button
                type="button"
                className="dshgb-btn"
                style={{ fontSize: 11.5, padding: "4px 9px" }}
                disabled={busy !== null || !state?.activeSerial}
                onClick={() =>
                  runAction("push-plugin", async () => {
                    const res = await apiPost<{ remotePath?: string; installCommand?: string }>("/push-phone-plugin");
                    setPushInstallCmd(res.installCommand || null);
                    showToast(`已推送插件包至 ${res.remotePath}`);
                  })
                }
              >
                推送手机端插件
              </button>

              <button
                type="button"
                className="dshgb-btn"
                style={{ fontSize: 11.5, padding: "4px 9px" }}
                onClick={() => setShowWirelessForm((v) => !v)}
              >
                Android 11+ 无线调试配对
              </button>
            </div>

            {pushInstallCmd && (
              <div
                style={{
                  fontSize: 11.5,
                  padding: "7px 10px",
                  borderRadius: 10,
                  background: "var(--dshgb-container)",
                  color: "var(--dshgb-on-container)",
                }}
              >
                在手机 dsh-Go 终端或插件管理中执行：
                <code style={{ display: "block", marginTop: 4, fontWeight: 600, userSelect: "all" }}>{pushInstallCmd}</code>
              </div>
            )}

            {showWirelessForm && (
              <div style={{ display: "flex", flexDirection: "column", gap: 6, paddingTop: 4 }}>
                <div style={{ display: "flex", gap: 6 }}>
                  <input
                    className="dshgb-input"
                    placeholder="配对 IP:端口 (如 192.168.1.8:37123)"
                    value={wirelessPairAddr}
                    onChange={(e) => setWirelessPairAddr(e.target.value)}
                  />
                  <input
                    className="dshgb-input"
                    style={{ maxWidth: 110 }}
                    placeholder="6 位配对码"
                    value={wirelessPairCode}
                    onChange={(e) => setWirelessPairCode(e.target.value)}
                  />
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  <input
                    className="dshgb-input"
                    placeholder="可选：连接 IP:端口 (如 192.168.1.8:40123)"
                    value={wirelessConnAddr}
                    onChange={(e) => setWirelessConnAddr(e.target.value)}
                  />
                  <button
                    type="button"
                    className="dshgb-btn dshgb-btn-primary"
                    disabled={busy !== null || !wirelessPairAddr.trim() || !wirelessPairCode.trim()}
                    onClick={() =>
                      runAction("wireless-pair", async () => {
                        const res = await apiPost<{ state?: BridgeSnapshotState }>("/wireless-pair", {
                          pairAddress: wirelessPairAddr.trim(),
                          pairingCode: wirelessPairCode.trim(),
                          connectAddress: wirelessConnAddr.trim() || undefined,
                        });
                        if (res.state) setState(res.state);
                        showToast("Android 无线调试配对完成");
                      })
                    }
                  >
                    执行配对
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Phone ADB & Shizuku Self-Check Strip */}
        {selfCheck && (
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 6,
              paddingTop: 6,
              borderTop: "1px solid var(--dshgb-rule)",
              fontSize: 11.5,
            }}
          >
            <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
              <span className="dshgb-badge">
                ADB: {selfCheck.adbTcpListening ? `无线:${selfCheck.adbTcpPort}` : selfCheck.usbConnected ? "USB" : "待启"}
              </span>
              <span className="dshgb-badge">
                Shizuku: {selfCheck.shizukuStatus === "rish-ready" ? "已就绪" : selfCheck.shizukuStatus === "detected-no-rish" ? "缺 rish" : "未运行"}
              </span>
              {selfCheck.lanIps?.[0] && <span className="dshgb-badge">LAN {selfCheck.lanIps[0]}</span>}
              {selfCheck.vpnIps?.[0] && <span className="dshgb-badge">VPN {selfCheck.vpnIps[0]}</span>}
            </div>
            {state?.phase === "authorized" && !selfCheck.adbTcpListening && (
              <button
                type="button"
                className="dshgb-btn"
                style={{ padding: "3px 9px", fontSize: 11 }}
                disabled={busy !== null}
                onClick={() =>
                  runAction("shizuku-tcpip", async () => {
                    const res = await apiPost<{ ok: boolean; message: string }>("/shizuku-tcpip", { port: 5555 });
                    showToast(res.message || "已触发 Shizuku 开启无线 ADB");
                  })
                }
              >
                Shizuku 开无线 ADB
              </button>
            )}
          </div>
        )}
      </div>

      {/* Dual API Endpoint Mode Card */}
      <div className="dshgb-glass dshgb-card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
          <span style={{ fontWeight: 600, fontSize: 12.5 }}>模型接入点模式</span>
          <div className="dshgb-pill-group">
            <button
              type="button"
              className={`dshgb-pill-btn ${endpointMode === "pc" ? "active" : ""}`}
              onClick={() =>
                runAction("endpoint-pc", async () => {
                  const res = await apiPost<{ state?: BridgeSnapshotState; syncedToolsCount?: number }>("/endpoint-mode", {
                    mode: "pc",
                  });
                  if (res.state) setState(res.state);
                  showToast(`已切至 PC 接入点模式（同步 ${res.syncedToolsCount ?? 0} 个手机工具）`);
                })
              }
            >
              PC 接入点
            </button>
            <button
              type="button"
              className={`dshgb-pill-btn ${endpointMode === "phone" ? "active" : ""}`}
              onClick={() =>
                runAction("endpoint-phone", async () => {
                  const res = await apiPost<{ state?: BridgeSnapshotState }>("/endpoint-mode", { mode: "phone" });
                  if (res.state) setState(res.state);
                  showToast("已切至手机 dsh-Go 接入点模式");
                })
              }
            >
              手机接入点
            </button>
          </div>
        </div>

        <div style={{ fontSize: 11.5, color: "var(--dshgb-ink-muted)" }}>
          {endpointMode === "pc" ? (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
              <span>
                复用电脑 DSH 已配 API 直接调用手机全部工具（已挂载 <b>{state?.syncedTools?.length ?? 0}</b> 个{" "}
                <code>dshgo__*</code> 工具，手机免配 API）
              </span>
              {(state?.syncedTools?.length ?? 0) > 0 && (
                <button
                  type="button"
                  className="dshgb-btn"
                  style={{ padding: "2px 8px", fontSize: 11, flexShrink: 0 }}
                  onClick={() => setShowToolsList((v) => !v)}
                >
                  {showToolsList ? "收起" : "查看工具"}
                </button>
              )}
            </div>
          ) : (
            <span>将对话委托给手机端 dsh-Go 自身的模型接入点与历史会话（也可在 PC 对话中通过 dshgo_phone_chat 调用）。</span>
          )}
        </div>

        {/* Synced Phone Tools Drawer (PC Endpoint Mode) */}
        {endpointMode === "pc" && showToolsList && (state?.syncedTools?.length ?? 0) > 0 && (
          <div
            className="dshgb-scroll"
            style={{
              maxHeight: 130,
              display: "flex",
              flexWrap: "wrap",
              gap: 5,
              padding: 8,
              borderRadius: 12,
              background: "var(--dshgb-surface-pill)",
            }}
          >
            {state!.syncedTools.map((t) => (
              <span key={t.proxyName} className="dshgb-badge" title={t.description}>
                {t.proxyName}
              </span>
            ))}
          </div>
        )}

        {/* Phone Endpoint Direct Chat Box */}
        {endpointMode === "phone" && state?.phase === "authorized" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 6, paddingTop: 4 }}>
            <select
              className="dshgb-select"
              value={selectedSessionId}
              onChange={(e) => setSelectedSessionId(e.target.value)}
            >
              <option value="">新建手机 dsh-Go 会话</option>
              {phoneSessions.map((s, idx) => (
                <option key={s.id || idx} value={s.id || ""}>
                  {s.title || s.name || s.id || `会话 ${idx + 1}`}
                </option>
              ))}
            </select>
            <form
              style={{ display: "flex", gap: 6 }}
              onSubmit={(e) => {
                e.preventDefault();
                if (!phonePrompt.trim()) return;
                void runAction("phone-prompt", async () => {
                  const res = await apiPost<Record<string, unknown>>("/phone-prompt", {
                    sessionId: selectedSessionId || undefined,
                    prompt: phonePrompt.trim(),
                  });
                  setPhonePrompt("");
                  setPhoneReply(typeof res.reply === "string" ? res.reply : JSON.stringify(res, null, 2));
                });
              }}
            >
              <input
                className="dshgb-input"
                placeholder="直接向手机 dsh-Go 发送指令…"
                value={phonePrompt}
                onChange={(e) => setPhonePrompt(e.target.value)}
              />
              <button type="submit" className="dshgb-btn dshgb-btn-primary" disabled={busy !== null || !phonePrompt.trim()}>
                发送
              </button>
            </form>
            {phoneReply && (
              <pre
                className="dshgb-scroll"
                style={{
                  margin: 0,
                  padding: 8,
                  maxHeight: 110,
                  borderRadius: 10,
                  fontSize: 11.5,
                  whiteSpace: "pre-wrap",
                  background: "var(--dshgb-surface-pill)",
                }}
              >
                {phoneReply}
              </pre>
            )}
          </div>
        )}

        {/* Optional Reverse PC API Relay */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
            paddingTop: 6,
            borderTop: "1px solid var(--dshgb-rule)",
            fontSize: 11.5,
          }}
        >
          <div style={{ color: "var(--dshgb-ink-muted)" }}>
            反向共享 PC 模型给手机 (<code>adb reverse :3091</code>)
            {state?.reverseRelay?.active && (
              <div style={{ fontSize: 11, color: "var(--dshgb-primary)", marginTop: 2 }}>
                已开启 · Base URL: <code>http://127.0.0.1:{state.reverseRelay.remotePort}/v1</code> · 密钥永不下发手机
              </div>
            )}
          </div>
          <button
            type="button"
            className={`dshgb-btn ${state?.reverseRelay?.active ? "dshgb-btn-primary" : ""}`}
            style={{ padding: "4px 10px", fontSize: 11.5, flexShrink: 0 }}
            disabled={busy !== null || state?.phase !== "authorized"}
            onClick={() =>
              runAction("reverse-relay", async () => {
                const nextEnabled = !state?.reverseRelay?.active;
                const res = await apiPost<{ state?: BridgeSnapshotState }>("/reverse-relay", { enabled: nextEnabled });
                if (res.state) setState(res.state);
                showToast(nextEnabled ? "已开启反向 PC 模型中继 (3091)" : "已关闭反向 PC 模型中继");
              })
            }
          >
            {state?.reverseRelay?.active ? "已开启" : "开启共享"}
          </button>
        </div>
      </div>
    </div>
  );

  const renderScreenArea = () => (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, flex: "1 1 auto", minHeight: 0 }}>
      {/* Silky Dual ADB Mode + Quality + Display Controls */}
      <div
        className="dshgb-glass dshgb-card"
        style={{
          padding: "8px 10px",
          display: "flex",
          flexDirection: "column",
          gap: 7,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, flexWrap: "wrap" }}>
          <div className="dshgb-pill-group" title="快捷键 Ctrl+Shift+T 零延迟切换">
            <button
              type="button"
              className={`dshgb-pill-btn ${controlMode === "view-only" ? "active" : ""}`}
              onClick={() => switchControlMode("view-only")}
            >
              👁 仅查看
            </button>
            <button
              type="button"
              className={`dshgb-pill-btn ${controlMode === "takeover" ? "active" : ""}`}
              onClick={() => switchControlMode("takeover")}
            >
              ✋ 接管操作
            </button>
          </div>

          {/* Display Switcher (Display 0 vs dsh-background) */}
          {(state?.displays?.length ?? 0) > 1 && (
            <select
              className="dshgb-select"
              style={{ width: "auto", padding: "4px 8px", fontSize: 11.5 }}
              value={state?.activeDisplayId ?? 0}
              onChange={(e) => {
                const displayId = Number(e.target.value);
                void runAction("display", async () => {
                  await apiPost("/display", { displayId });
                  setState((prev) => (prev ? { ...prev, activeDisplayId: displayId } : prev));
                });
              }}
            >
              {state!.displays.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.isDshBackground ? `虚拟屏 dsh-bg (#${d.id})` : d.id === 0 ? "主屏 (Display 0)" : `${d.name} (#${d.id})`}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Cross-network 4-Tier Adaptive / Manual Quality Switcher */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, flexWrap: "wrap" }}>
          <div className="dshgb-pill-group" style={{ flexWrap: "wrap" }}>
            {QUALITY_OPTIONS.map((q) => (
              <button
                key={q.id}
                type="button"
                className={`dshgb-pill-btn ${qualityMode === q.id ? "active" : ""}`}
                style={{ padding: "3px 8px", fontSize: 11 }}
                onClick={() =>
                  void runAction("quality", async () => {
                    const res = await apiPost<{ streamState?: BridgeSnapshotState["streamState"] }>("/quality-mode", {
                      mode: q.id,
                    });
                    if (res.streamState) {
                      setState((prev) => (prev ? { ...prev, streamState: res.streamState! } : prev));
                    }
                  })
                }
              >
                {q.id === "auto" ? `自动(${activePresetLabel})` : q.label}
              </button>
            ))}
          </div>
          {state?.streamState?.reason && (
            <span style={{ fontSize: 11, color: "var(--dshgb-ink-faint)" }}>{state.streamState.reason}</span>
          )}
        </div>
      </div>

      {/* Handoff Alert Banner (when phone AI requests human takeover) */}
      {state?.handoffAlert && (
        <div
          className="dshgb-glass"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
            padding: "8px 12px",
            borderRadius: 14,
            borderColor: "var(--dshgb-primary)",
            background: "var(--dshgb-container)",
            color: "var(--dshgb-on-container)",
          }}
        >
          <span style={{ fontSize: 12, fontWeight: 600 }}>⚡ 手机 AI 请求人工接管：{state.handoffAlert.reason}</span>
          <button
            type="button"
            className="dshgb-btn dshgb-btn-primary"
            style={{ padding: "4px 10px", fontSize: 11.5 }}
            onClick={() => switchControlMode("takeover")}
          >
            立即接管
          </button>
        </div>
      )}

      {/* Live Video / Snapshot Stage */}
      <ScreenCanvas
        registerFrameHandler={registerFrameHandler}
        controlMode={controlMode}
        onSendControl={sendControl}
        onRequestTakeover={() => switchControlMode("takeover")}
        activeDisplayId={state?.activeDisplayId ?? 0}
        qualityLabel={activePresetLabel}
        rttMs={rttMs}
        hasDevice={Boolean(state?.activeSerial)}
        phase={phaseInfo.text}
      />

      {/* Smooth Takeover Hardware + IME Bottom Dock */}
      <div className={`dshgb-glass dshgb-dock ${controlMode === "takeover" ? "" : "collapsed"}`}>
        <button type="button" className="dshgb-btn" style={{ padding: "5px 9px" }} onClick={() => sendControl({ type: "key", keyCode: 4 })}>
          ◁ 返回
        </button>
        <button type="button" className="dshgb-btn" style={{ padding: "5px 9px" }} onClick={() => sendControl({ type: "key", keyCode: 3 })}>
          ○ 主页
        </button>
        <button type="button" className="dshgb-btn" style={{ padding: "5px 9px" }} onClick={() => sendControl({ type: "key", keyCode: 187 })}>
          ▢ 多任务
        </button>
        <button
          type="button"
          className="dshgb-btn"
          style={{ padding: "5px 9px" }}
          onClick={() => {
            const next = !screenOn;
            setScreenOn(next);
            sendControl({ type: "screen-power", on: next });
          }}
        >
          {screenOn ? "🌙 息屏控" : "☀️ 亮屏"}
        </button>
        <button type="button" className="dshgb-btn" style={{ padding: "5px 8px" }} onClick={() => sendControl({ type: "key", keyCode: 25 })}>
          🔉
        </button>
        <button type="button" className="dshgb-btn" style={{ padding: "5px 8px" }} onClick={() => sendControl({ type: "key", keyCode: 24 })}>
          🔊
        </button>
        <a
          className="dshgb-btn"
          style={{ padding: "5px 9px", textDecoration: "none" }}
          href={`${API_BASE}/screenshot.png?displayId=${state?.activeDisplayId ?? 0}&t=${Date.now()}`}
          download={`dsh-phone-${Date.now()}.png`}
        >
          📷 截图
        </a>

        <form
          style={{ display: "flex", gap: 5, width: "100%", marginTop: 2 }}
          onSubmit={(e) => {
            e.preventDefault();
            if (!imeText) return;
            sendControl({ type: "clipboard-set", text: imeText, paste: true });
            setImeText("");
            showToast("已通过剪贴板粘贴发送至手机");
          }}
        >
          <input
            className="dshgb-input"
            style={{ padding: "5px 10px", fontSize: 12 }}
            placeholder="输入中文/文字并粘贴到手机当前焦点…"
            value={imeText}
            onChange={(e) => setImeText(e.target.value)}
          />
          <button type="submit" className="dshgb-btn dshgb-btn-primary" style={{ padding: "5px 10px" }}>
            发送
          </button>
        </form>
      </div>
    </div>
  );

  return (
    <div className="dshgb-root" style={cssVars as React.CSSProperties}>
      {/* Mist Glass Header */}
      <div
        className="dshgb-glass"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          padding: "9px 12px",
          borderLeft: 0,
          borderRight: 0,
          borderTop: 0,
          flexShrink: 0,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
          <span className={`dshgb-dot ${phaseInfo.dot}`} />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: 13.5, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              DSH Go Bridge{state?.health?.deviceName ? ` · ${state.health.deviceName}` : ""}
            </div>
            <div style={{ fontSize: 11, color: "var(--dshgb-ink-faint)" }}>
              {phaseInfo.text}
              {!wsConnected ? " (重连流中…)" : ""}
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
          {/* 6 Official dsh-Go Accent Swatches */}
          <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
            {(Object.keys(DSH_ACCENTS) as DshAccentId[]).map((id) => {
              const preset = DSH_ACCENTS[id];
              const color = themeMode === "dark" ? preset.seedDark : preset.seed;
              return (
                <button
                  key={id}
                  type="button"
                  title={preset.label}
                  onClick={() => setAccentId(id)}
                  style={{
                    width: 13,
                    height: 13,
                    borderRadius: 999,
                    border: accentId === id ? "2px solid var(--dshgb-ink)" : "1px solid rgba(128,128,128,0.35)",
                    background: color,
                    padding: 0,
                    cursor: "pointer",
                  }}
                />
              );
            })}
          </div>

          <button
            type="button"
            className="dshgb-btn"
            style={{ padding: "4px 8px", fontSize: 11.5 }}
            title="切换浅色晨雾 / 深色夜幕"
            onClick={() => setThemeMode((m) => (m === "light" ? "dark" : "light"))}
          >
            {themeMode === "light" ? "🌙" : "☀️"}
          </button>

          {!isStudio && (
            <button
              type="button"
              className="dshgb-btn"
              style={{ padding: "4px 8px", fontSize: 11.5 }}
              title="在新标签页打开全屏 Mist Glass 工作台"
              onClick={() => window.open("/dsh-go-bridge/studio", "_blank", "noopener")}
            >
              工作台 ↗
            </button>
          )}
        </div>
      </div>

      {/* Transient Toast / Host Status Banner */}
      {(toast || state?.statusBanner) && (
        <div
          style={{
            margin: "8px 10px 0",
            padding: "6px 11px",
            borderRadius: 11,
            fontSize: 12,
            background:
              (toast?.level ?? state?.statusBanner?.level) === "error"
                ? "var(--dshgb-danger-bg)"
                : "var(--dshgb-container)",
            color:
              (toast?.level ?? state?.statusBanner?.level) === "error"
                ? "var(--dshgb-danger)"
                : "var(--dshgb-on-container)",
            flexShrink: 0,
          }}
        >
          {toast?.text ?? state?.statusBanner?.message}
        </div>
      )}

      {/* Main Content Layout: Wide Studio (2-column) vs Compact Sidebar (1-column) */}
      {isStudio ? (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(340px, 1.15fr) minmax(320px, 0.85fr)",
            gap: 14,
            padding: 14,
            flex: "1 1 auto",
            minHeight: 0,
          }}
        >
          {renderScreenArea()}
          <div className="dshgb-scroll" style={{ paddingRight: 2 }}>
            {renderControlSidebar()}
          </div>
        </div>
      ) : (
        <div
          className="dshgb-scroll"
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 10,
            padding: 10,
            flex: "1 1 auto",
            minHeight: 0,
          }}
        >
          {renderScreenArea()}
          {renderControlSidebar()}
        </div>
      )}
    </div>
  );
}
