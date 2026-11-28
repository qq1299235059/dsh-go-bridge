import React, { useEffect, useState } from "react";
import { injectDshNativeStyles } from "./dsh-native-styles.js";
import {
  apiPost,
  setSharedBridgeState,
  useBridgeClient,
  type BridgeSnapshotState,
  type ScreenTransportKind,
  type ToolScopeMode,
} from "./useBridgeClient.js";

const TRANSPORT_LABELS: Record<ScreenTransportKind, string> = {
  "shizuku-h264": "Shizuku H.264 硬件流 (免 ADB)",
  "shizuku-snapshot": "Shizuku rish 静帧轮询",
  "phone-tool-snapshot": "dsh-Go 手机通道静帧（未配置 rish，非实时视频流）",
  "adb-scrcpy": "USB / ADB scrcpy 实时流",
  "adb-snapshot": "ADB 静帧兜底",
};

const PHASE_LABELS: Record<string, string> = {
  idle: "未连接",
  connecting: "连接中",
  "plugin-missing": "未检测到手机端插件",
  "needs-pairing": "等待输入一次性配对码",
  authorized: "已授权在线",
  revoked: "授权已撤销",
  error: "连接异常",
};

function formatShizukuStatus(status?: string): string {
  if (status === "rish-ready") return "rish 已就绪（支持硬件 H.264 推流）";
  if (status === "detected-no-rish") return "已检测到 Shizuku（未配 rish，使用原生 Shizuku 工具兜底）";
  if (status === "unavailable") return "未运行";
  return "等待手机端上报";
}

export function BridgeSettingsTab() {
  const {
    state,
    refreshDevices,
    setToolScope,
    connectDirect,
    quickConnect,
    unpair,
  } = useBridgeClient();

  const [quickInput, setQuickInput] = useState("");
  const [showAdvancedAdb, setShowAdvancedAdb] = useState(false);
  const [wirelessPairAddr, setWirelessPairAddr] = useState("");
  const [wirelessPairCode, setWirelessPairCode] = useState("");
  const [wirelessConnAddr, setWirelessConnAddr] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "info" | "error"; text: string } | null>(null);

  useEffect(() => {
    injectDshNativeStyles();
  }, []);

  const runAction = async (fn: () => Promise<void>) => {
    setBusy(true);
    setFeedback(null);
    try {
      await fn();
    } catch (err) {
      setFeedback({ kind: "error", text: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(false);
    }
  };

  const toolScope: ToolScopeMode = state?.toolScope ?? "phone-only";
  const selfCheck = state?.health?.selfCheck;
  const pairedDevices = state?.pairedDevices ?? [];
  const lanPhones = state?.lanPhones ?? [];

  return (
    <div className="dshgb-settings">
      {feedback && (
        <div
          className="dshgb-row-card"
          style={{
            padding: "8px 12px",
            color:
              feedback.kind === "error"
                ? "var(--dsw-alias-state-error-primary, #ec1313)"
                : "var(--dsw-alias-label-primary, #0f1115)",
          }}
        >
          <span>{feedback.text}</span>
        </div>
      )}

      {/* 1. 连接与一次性配对 */}
      <section className="dshgb-settings-section">
        <h3 className="dshgb-settings-title">连接与一次性配对</h3>
        <p className="dshgb-settings-desc">
          支持局域网或跨网直接连接手机 :3089 端口，输入一次性配对码后将自动记住设备并静默重连。
        </p>

        <form
          style={{ display: "flex", gap: 8 }}
          onSubmit={(e) => {
            e.preventDefault();
            const trimmed = quickInput.trim();
            if (!trimmed || busy) return;
            void runAction(async () => {
              const next = await quickConnect(trimmed, state?.activeSerial || undefined);
              setQuickInput("");
              setFeedback({
                kind: "info",
                text: next.phase === "authorized" ? "配对授权成功，已保存持久令牌" : `当前状态：${PHASE_LABELS[next.phase] ?? next.phase}`,
              });
            });
          }}
        >
          <input
            className="dshgb-input"
            placeholder="8 位配对码 / dshbridge:// 口令 / ip:3089 直连"
            value={quickInput}
            onChange={(e) => setQuickInput(e.target.value)}
          />
          <button type="submit" className="dshgb-btn-primary" disabled={busy || !quickInput.trim()}>
            连接 / 配对
          </button>
        </form>

        {lanPhones.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
            <span style={{ fontSize: 12, color: "var(--dsw-alias-label-tertiary, #61666b)" }}>局域网发现：</span>
            {lanPhones.map((phone) => (
              <button
                key={phone.bridgeInstanceId}
                type="button"
                className="dshgb-chip"
                disabled={busy}
                onClick={() =>
                  void runAction(async () => {
                    await connectDirect(phone.lanIp, phone.bridgePort);
                    setFeedback({ kind: "info", text: `已连接 ${phone.name} (${phone.lanIp}:${phone.bridgePort})` });
                  })
                }
              >
                <span>{phone.name}</span>
                <span style={{ color: "var(--dsw-alias-label-tertiary, #61666b)", fontSize: 11 }}>
                  {phone.lanIp}:{phone.bridgePort}
                </span>
              </button>
            ))}
          </div>
        )}

        <div>
          <button
            type="button"
            className="dshgb-ghost-btn"
            style={{ padding: "0 6px", fontSize: 12 }}
            onClick={() => setShowAdvancedAdb((v) => !v)}
          >
            {showAdvancedAdb ? "收起" : "展开"} 高级：首次无线 ADB 配对 / USB 转无线
          </button>

          {showAdvancedAdb && (
            <div
              style={{
                marginTop: 8,
                padding: 12,
                borderRadius: "var(--dsw-radius-md, 12px)",
                background: "var(--dsw-alias-bg-layer-1, #f9fafb)",
                border: "1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.1))",
                display: "flex",
                flexDirection: "column",
                gap: 8,
              }}
            >
              <div style={{ display: "flex", gap: 8 }}>
                <input
                  className="dshgb-input"
                  placeholder="配对 IP:端口 (如 192.168.1.8:37123)"
                  value={wirelessPairAddr}
                  onChange={(e) => setWirelessPairAddr(e.target.value)}
                />
                <input
                  className="dshgb-input"
                  style={{ maxWidth: 120 }}
                  placeholder="6 位配对码"
                  value={wirelessPairCode}
                  onChange={(e) => setWirelessPairCode(e.target.value)}
                />
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <input
                  className="dshgb-input"
                  style={{ flex: "1 1 200px" }}
                  placeholder="可选：连接 IP:端口 (如 192.168.1.8:40123)"
                  value={wirelessConnAddr}
                  onChange={(e) => setWirelessConnAddr(e.target.value)}
                />
                <button
                  type="button"
                  className="dshgb-btn-outline"
                  disabled={busy || !wirelessPairAddr.trim() || !wirelessPairCode.trim()}
                  onClick={() =>
                    void runAction(async () => {
                      const res = await apiPost<{ state?: BridgeSnapshotState }>("/wireless-pair", {
                        pairAddress: wirelessPairAddr.trim(),
                        pairingCode: wirelessPairCode.trim(),
                        connectAddress: wirelessConnAddr.trim() || undefined,
                      });
                      if (res.state) setSharedBridgeState(res.state);
                      setFeedback({ kind: "info", text: "无线 ADB 配对完成" });
                    })
                  }
                >
                  执行无线配对
                </button>
                <button
                  type="button"
                  className="dshgb-btn-outline"
                  disabled={busy || !state?.activeSerial}
                  onClick={() =>
                    void runAction(async () => {
                      const res = await apiPost<{ endpoint?: string; state?: BridgeSnapshotState }>("/usb-to-wireless", {
                        serial: state?.activeSerial || undefined,
                      });
                      if (res.state) setSharedBridgeState(res.state);
                      setFeedback({ kind: "info", text: `已开启无线 ADB: ${res.endpoint || "5555"}` });
                    })
                  }
                >
                  USB 转无线 (5555)
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 2. Shizuku 通道与自检 */}
      <section className="dshgb-settings-section">
        <h3 className="dshgb-settings-title">Shizuku 通道与自检</h3>
        <div className="dshgb-row-card" style={{ alignItems: "flex-start", flexDirection: "column", gap: 6 }}>
          <div style={{ display: "flex", justifyContent: "space-between", width: "100%", gap: 8, flexWrap: "wrap" }}>
            <span style={{ fontWeight: 500 }}>
              当前传输通道：{state?.activeTransport ? TRANSPORT_LABELS[state.activeTransport] : "未推流"}
            </span>
            <span style={{ fontSize: 12, color: "var(--dsw-alias-label-tertiary, #61666b)" }}>
              连接状态：{PHASE_LABELS[state?.phase ?? "idle"] ?? state?.phase}
            </span>
          </div>
          <div style={{ fontSize: 12, color: "var(--dsw-alias-label-secondary, #4f5562)" }}>
            Shizuku：{formatShizukuStatus(selfCheck?.shizukuStatus)}
            {selfCheck?.lanIps?.length ? ` · LAN ${selfCheck.lanIps[0]}` : ""}
            {selfCheck?.vpnIps?.length ? ` · VPN ${selfCheck.vpnIps[0]}` : ""}
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
            <button
              type="button"
              className="dshgb-btn-outline"
              disabled={busy}
              onClick={() =>
                void runAction(async () => {
                  await refreshDevices();
                  setFeedback({ kind: "info", text: "已刷新设备与 Shizuku 自检状态" });
                })
              }
            >
              刷新自检
            </button>
            {state?.phase === "authorized" && !selfCheck?.adbTcpListening && (
              <button
                type="button"
                className="dshgb-btn-outline"
                disabled={busy}
                onClick={() =>
                  void runAction(async () => {
                    const res = await apiPost<{ ok: boolean; message?: string }>("/shizuku-tcpip", { port: 5555 });
                    setFeedback({ kind: "info", text: res.message || "已触发 Shizuku 开启无线 5555" });
                  })
                }
              >
                Shizuku 开启无线 5555
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 3. DSH Go 模式协作范围 */}
      <section className="dshgb-settings-section">
        <h3 className="dshgb-settings-title">DSH Go 模式协作范围</h3>
        <p className="dshgb-settings-desc">
          决定「DSH Go」模式会话中挂载的工具范围；在普通标准模式下不会加载任何手机工具。
        </p>

        <div className="dshgb-segmented" role="radiogroup" aria-label="DSH Go 协作范围">
          <button
            type="button"
            role="radio"
            aria-checked={toolScope === "phone-only"}
            className={`dshgb-segmented-btn ${toolScope === "phone-only" ? "active" : ""}`}
            disabled={busy}
            onClick={() =>
              void runAction(async () => {
                await setToolScope("phone-only");
                setFeedback({ kind: "info", text: "已切换为「仅控制手机」" });
              })
            }
          >
            仅控制手机
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={toolScope === "collaborate"}
            className={`dshgb-segmented-btn ${toolScope === "collaborate" ? "active" : ""}`}
            disabled={busy}
            onClick={() =>
              void runAction(async () => {
                await setToolScope("collaborate");
                setFeedback({ kind: "info", text: "已切换为「跨端协作 (含 PC 工具)」" });
              })
            }
          >
            跨端协作 (含 PC 工具)
          </button>
        </div>

        <div style={{ fontSize: 12, color: "var(--dsw-alias-label-tertiary, #61666b)" }}>
          {toolScope === "phone-only"
            ? `仅挂载手机 dshgo__* 工具与看屏操控能力（当前已同步 ${state?.syncedTools?.length ?? 0} 个手机工具）。`
            : `在手机 dshgo__* 工具基础上，同时挂载 PC 文件、搜索、终端与联网工具（当前已同步 ${state?.syncedTools?.length ?? 0} 个手机工具）。`}
        </div>
      </section>

      {/* 4. 已授权设备管理 */}
      <section className="dshgb-settings-section">
        <h3 className="dshgb-settings-title">已授权设备管理</h3>
        {state?.phase === "authorized" && state.health && (
          <div className="dshgb-row-card">
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 500 }}>
                {state.health.deviceName}（当前已连接）
              </div>
              <div style={{ fontSize: 12, color: "var(--dsw-alias-label-tertiary, #61666b)" }}>
                {state.activeHost
                  ? `直连 ${state.activeHost}:${state.activeBridgePort ?? state.health.bridgePort}`
                  : state.activeSerial || "ADB 隧道"}
              </div>
            </div>
            <button
              type="button"
              className="dshgb-btn-danger"
              disabled={busy}
              onClick={() =>
                void runAction(async () => {
                  await unpair({ revokeOnPhone: true });
                  setFeedback({ kind: "info", text: "已解除当前设备授权并清除本地令牌" });
                })
              }
            >
              解除授权
            </button>
          </div>
        )}

        {pairedDevices.length === 0 && state?.phase !== "authorized" ? (
          <p className="dshgb-settings-desc">暂无已保存的配对设备记录。</p>
        ) : (
          pairedDevices.map((dev) => {
            const isActive = state?.health?.bridgeInstanceId === dev.bridgeInstanceId && state?.phase === "authorized";
            if (isActive) return null;
            return (
              <div key={dev.bridgeInstanceId} className="dshgb-row-card">
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 500 }}>{dev.deviceName}</div>
                  <div style={{ fontSize: 12, color: "var(--dsw-alias-label-tertiary, #61666b)" }}>
                    {dev.lastHost
                      ? `${dev.lastHost}:${dev.lastBridgePort ?? 3089}`
                      : dev.lastSerial || dev.bridgeInstanceId}
                  </div>
                </div>
                <button
                  type="button"
                  className="dshgb-btn-danger"
                  disabled={busy}
                  onClick={() =>
                    void runAction(async () => {
                      await unpair({ revokeOnPhone: true, bridgeInstanceId: dev.bridgeInstanceId });
                      setFeedback({ kind: "info", text: `已移除设备 ${dev.deviceName} 的授权记录` });
                    })
                  }
                >
                  解除授权
                </button>
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}
