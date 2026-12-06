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
  const { state, connect, disconnect, switchActiveDevice, reconnect, retryScreen, pairUsb, pairWireless, unpair, setToolScope, setQualityPreset } =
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
  const connectedDevices = state?.connectedDevices ?? [];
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

      {/* 3. Dual Modes & Tool Scope */}
      <section className="dshgb-settings-section">
        <h3 className="dshgb-settings-title">双模式分工 &amp; 专属手机 Subagent</h3>
        <p className="dshgb-settings-desc">
          <strong>DSH Go · PC控手机</strong>：由 PC 端模型作大脑调用手机工具（支持下方切换仅控手机 / 跨端协作）。<br />
          <strong>DSH Go · 手机直连</strong>：将 PC 消息和图片转发到手机端创建 1:1 原生会话，由手机端模型、Skills 与工具执行并流式镜像回 PC。<br />
          <strong>专属 Subagent</strong>：连接就绪的每台手机还会自动注册为独立子智能体 <code>phone_agent_&lt;设备名&gt;</code>，供任意 PC 对话按需委派手机任务（含严格防误调用约束）。
        </p>

        <div className="dshgb-segmented" role="radiogroup" aria-label="DSH Go PC控手机 协作范围">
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

      {/* 4. Multi-Device Management */}
      <section className="dshgb-settings-section">
        <h3 className="dshgb-settings-title">已配对与多设备管理（支持同时连接多台手机）</h3>
        {connectedDevices.length === 0 && pairedDevices.length === 0 ? (
          <p className="dshgb-settings-desc">暂无已配对设备。</p>
        ) : (
          (connectedDevices.length > 0
            ? connectedDevices
            : pairedDevices.map((p) => ({
                deviceId: p.bridgeInstanceId,
                deviceName: p.deviceName,
                deviceSlug: p.deviceName.toLowerCase().replace(/[^a-z0-9]+/g, "_") || "phone",
                state: (state?.state ?? "connecting") as "ready" | "connecting" | "disconnected" | "unpaired" | "revoked",
                serial: p.lastSerial ?? null,
                transport: null,
                localBridgePort: null,
                health: null,
                rttMs: null,
                statusDetail: null,
                errorMessage: null,
                syncedToolsCount: 0,
                syncedSkillsCount: 0,
                isActive: true,
                manualDisconnected: false,
              }))
          ).map((dev) => {
            const devStateLabel = STATE_LABELS[dev.state] ?? dev.state;
            return (
              <div key={dev.deviceId} className="dshgb-row-card">
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 500, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                    <span>{dev.deviceName}</span>
                    {dev.isActive && (
                      <span
                        style={{
                          fontSize: 11,
                          padding: "1px 6px",
                          borderRadius: 999,
                          background: "color-mix(in srgb, var(--dsw-alias-state-business-primary, #4176e6) 14%, transparent)",
                          color: "var(--dsw-alias-state-business-primary, #4176e6)",
                        }}
                      >
                        当前投屏
                      </span>
                    )}
                    <span style={{ fontSize: 11, color: "var(--dsw-alias-label-tertiary, #61666b)" }}>
                      {devStateLabel}
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: "var(--dsw-alias-label-tertiary, #61666b)" }}>
                    {dev.serial || dev.deviceId} · 工具 {dev.syncedToolsCount} · Subagent: <code>phone_agent_{dev.deviceSlug}</code>
                  </div>
                </div>
                <div style={{ display: "flex", gap: 6, flexShrink: 0, flexWrap: "wrap" }}>
                  {!dev.isActive && (
                    <button
                      type="button"
                      className="dshgb-btn-outline"
                      disabled={busy}
                      onClick={() =>
                        void runAction(async () => {
                          await switchActiveDevice(dev.deviceId);
                          setFeedback({ kind: "info", text: `已将「${dev.deviceName}」设为当前投屏与默认控制设备` });
                        })
                      }
                    >
                      设为当前投屏
                    </button>
                  )}
                  {dev.state === "disconnected" ? (
                    <button
                      type="button"
                      className="dshgb-btn-primary"
                      disabled={busy}
                      onClick={() =>
                        void runAction(async () => {
                          await connect(dev.deviceId);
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
                          await disconnect(dev.deviceId);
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
                        await unpair({ revokeOnPhone: true, deviceId: dev.deviceId });
                        setFeedback({ kind: "info", text: `已解除 ${dev.deviceName} 的配对授权` });
                      })
                    }
                  >
                    解除配对
                  </button>
                </div>
              </div>
            );
          })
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
              投屏引擎：
              {state?.activeScreenTransport === "phone-lan-scrcpy"
                ? "手机独立端口直推（零 PC ADB）"
                : state?.activeScreenTransport === "adb-scrcpy"
                  ? "ADB Scrcpy 硬件投屏"
                  : state?.activeScreenTransport === "adb-snapshot"
                    ? "ADB 静帧降级"
                    : "未启动"}
              （scrcpy 组件：{state?.scrcpyAvailable ? "已就绪" : "缺失"}）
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
