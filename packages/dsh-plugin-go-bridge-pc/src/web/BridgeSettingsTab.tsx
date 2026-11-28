import React, { useEffect, useState } from "react";
import type { QualityPreset, ToolScopeMode } from "@dsh-go-bridge/core";
import { injectDshNativeStyles } from "./dsh-native-styles.js";
import { useBridgeClient } from "./useBridgeClient.js";

const STATE_LABELS: Record<string, string> = {
  unpaired: "未配对",
  disconnected: "已手动断开",
  connecting: "自动重连中…",
  ready: "已连接就绪",
  revoked: "授权已撤销",
};

export function BridgeSettingsTab() {
  const { state, connect, disconnect, reconnect, retryScreen, pairUsb, pairWireless, unpair, setToolScope, setQualityPreset } =
    useBridgeClient();

  const [pairAddress, setPairAddress] = useState("");
  const [pairingCode, setPairingCode] = useState("");
  const [showDiag, setShowDiag] = useState(false);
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
  const qualityPreset: QualityPreset = state?.qualityPreset ?? "balanced";
  const pairedDevices = state?.pairedDevices ?? [];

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

      {/* 1. Connection & Single-Step Pairing */}
      <section className="dshgb-settings-section">
        <h3 className="dshgb-settings-title">手机连接与一次性配对</h3>
        <p className="dshgb-settings-desc">
          配对一次后，拔插数据线或切换 Wi-Fi 时将通过 mDNS 自动找回手机并静默重连。
        </p>

        <div className="dshgb-row-card">
          <div>
            <div style={{ fontWeight: 500 }}>
              当前状态：{STATE_LABELS[state?.state ?? "unpaired"] ?? state?.state}
            </div>
            <div style={{ fontSize: 12, color: "var(--dsw-alias-label-tertiary, #61666b)" }}>
              {state?.health?.deviceName
                ? `${state.health.deviceName} · ${state.activeLinkTransport === "usb" ? "USB" : "无线"} · ${state.syncedTools.length} 个手机工具`
                : state?.statusDetail || "在右侧手机屏幕面板或下方完成首次配对"}
            </div>
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {state?.state === "disconnected" && (
              <button
                type="button"
                className="dshgb-btn-primary"
                disabled={busy}
                onClick={() =>
                  void runAction(async () => {
                    await connect();
                    setFeedback({ kind: "info", text: "正在连接已配对手机…" });
                  })
                }
              >
                连接手机
              </button>
            )}
            {(state?.state === "ready" || state?.state === "connecting") && (
              <button
                type="button"
                className="dshgb-btn-outline"
                disabled={busy}
                onClick={() =>
                  void runAction(async () => {
                    await disconnect();
                    setFeedback({ kind: "info", text: "已手动断开连接（配对授权已保留）" });
                  })
                }
              >
                断开连接
              </button>
            )}
            <button
              type="button"
              className={state?.state === "disconnected" ? "dshgb-btn-outline" : "dshgb-btn-primary"}
              disabled={busy}
              onClick={() =>
                void runAction(async () => {
                  await pairUsb(undefined, true);
                  setFeedback({ kind: "info", text: "USB 一键配对完成，已自动开启无线续连" });
                })
              }
            >
              插 USB 一键配对
            </button>
            <button
              type="button"
              className="dshgb-btn-outline"
              disabled={busy}
              onClick={() =>
                void runAction(async () => {
                  await reconnect();
                  setFeedback({ kind: "info", text: "已刷新设备状态并触发重连" });
                })
              }
            >
              刷新重连
            </button>
          </div>
        </div>

        <form
          style={{ display: "flex", gap: 8, flexWrap: "wrap" }}
          onSubmit={(e) => {
            e.preventDefault();
            if (!pairAddress.trim() || !pairingCode.trim() || busy) return;
            void runAction(async () => {
              await pairWireless(pairAddress, pairingCode);
              setPairAddress("");
              setPairingCode("");
              setFeedback({ kind: "info", text: "无线一键配对成功" });
            });
          }}
        >
          <input
            className="dshgb-input"
            style={{ flex: "1 1 200px" }}
            placeholder="无线调试配对 IP:端口 (如 192.168.1.8:37123)"
            value={pairAddress}
            onChange={(e) => setPairAddress(e.target.value)}
          />
          <input
            className="dshgb-input"
            style={{ width: 120, flex: "0 0 auto" }}
            placeholder="6 位配对码"
            value={pairingCode}
            onChange={(e) => setPairingCode(e.target.value)}
          />
          <button
            type="submit"
            className="dshgb-btn-outline"
            disabled={busy || !pairAddress.trim() || !pairingCode.trim()}
          >
            无线一键配对
          </button>
        </form>
      </section>

      {/* 2. Screen Quality */}
      <section className="dshgb-settings-section">
        <h3 className="dshgb-settings-title">投屏画质档位</h3>
        <div className="dshgb-segmented" role="radiogroup" aria-label="投屏画质">
          {(
            [
              { id: "high", label: "高清 60fps" },
              { id: "balanced", label: "流畅 30fps" },
              { id: "low", label: "省流 15fps" },
            ] as Array<{ id: QualityPreset; label: string }>
          ).map((q) => (
            <button
              key={q.id}
              type="button"
              role="radio"
              aria-checked={qualityPreset === q.id}
              className={`dshgb-segmented-btn ${qualityPreset === q.id ? "active" : ""}`}
              disabled={busy}
              onClick={() =>
                void runAction(async () => {
                  await setQualityPreset(q.id);
                  setFeedback({ kind: "info", text: `已切换画质为「${q.label}」` });
                })
              }
            >
              {q.label}
            </button>
          ))}
        </div>
      </section>

      {/* 3. Tool Scope */}
      <section className="dshgb-settings-section">
        <h3 className="dshgb-settings-title">DSH Go 模式协作范围</h3>
        <p className="dshgb-settings-desc">
          决定「DSH Go」模式会话中挂载的工具范围；普通标准模式不会挂载手机工具。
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
      </section>

      {/* 4. Paired Devices */}
      <section className="dshgb-settings-section">
        <h3 className="dshgb-settings-title">已配对设备</h3>
        {pairedDevices.length === 0 ? (
          <p className="dshgb-settings-desc">暂无已配对设备。</p>
        ) : (
          pairedDevices.map((dev) => (
            <div key={dev.bridgeInstanceId} className="dshgb-row-card">
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 500 }}>{dev.deviceName}</div>
                <div style={{ fontSize: 12, color: "var(--dsw-alias-label-tertiary, #61666b)" }}>
                  {dev.lastWirelessEndpoint || dev.lastWlanIp || dev.lastSerial || dev.bridgeInstanceId}
                </div>
              </div>
              <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
                {state?.state === "disconnected" ? (
                  <button
                    type="button"
                    className="dshgb-btn-primary"
                    disabled={busy}
                    onClick={() =>
                      void runAction(async () => {
                        await connect();
                        setFeedback({ kind: "info", text: `正在连接 ${dev.deviceName}…` });
                      })
                    }
                  >
                    连接
                  </button>
                ) : (
                  <button
                    type="button"
                    className="dshgb-btn-outline"
                    disabled={busy}
                    onClick={() =>
                      void runAction(async () => {
                        await disconnect();
                        setFeedback({ kind: "info", text: `已断开 ${dev.deviceName} 连接` });
                      })
                    }
                  >
                    断开
                  </button>
                )}
                <button
                  type="button"
                  className="dshgb-btn-danger"
                  disabled={busy}
                  onClick={() =>
                    void runAction(async () => {
                      await unpair({ revokeOnPhone: true, bridgeInstanceId: dev.bridgeInstanceId });
                      setFeedback({ kind: "info", text: `已解除 ${dev.deviceName} 的配对授权` });
                    })
                  }
                >
                  解除配对
                </button>
              </div>
            </div>
          ))
        )}
      </section>

      {/* 5. Collapsible Advanced Diagnostics */}
      <section className="dshgb-settings-section">
        <button
          type="button"
          className="dshgb-ghost-btn"
          style={{ alignSelf: "flex-start", padding: "0 4px", fontSize: 12 }}
          onClick={() => setShowDiag((v) => !v)}
        >
          {showDiag ? "收起高级诊断信息" : "展开高级诊断信息"}
        </button>
        {showDiag && (
          <div className="dshgb-diag-box">
            <div>活动设备序列号：{state?.activeSerial || "无"}</div>
            <div>本地转发端口：{state?.localBridgePort ?? "未建立"}</div>
            <div>
              投屏引擎：{state?.activeScreenTransport || "未启动"}（scrcpy 组件：{state?.scrcpyAvailable ? "已就绪" : "缺失"}）
            </div>
            {state?.scrcpyServerPath && <div>scrcpy 路径：{state.scrcpyServerPath}</div>}
            {state?.screenError && <div style={{ color: "var(--dsw-alias-state-error-primary, #ec1313)" }}>投屏状态：{state.screenError}</div>}
            <div>延迟 RTT：{state?.rttMs !== null && state?.rttMs !== undefined ? `${state.rttMs}ms` : "-"}</div>
            <div>已同步手机工具：{state?.syncedTools?.length ?? 0}</div>
            <div style={{ marginTop: 6 }}>
              <button
                type="button"
                className="dshgb-btn-outline"
                disabled={busy}
                onClick={() =>
                  void runAction(async () => {
                    await retryScreen();
                    setFeedback({ kind: "info", text: "已重新拉起投屏引擎" });
                  })
                }
              >
                重试投屏
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
