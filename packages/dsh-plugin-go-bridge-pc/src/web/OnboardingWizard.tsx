import React, { useState } from "react";
import type { AdbDeviceInfo, SupervisorState } from "@dsh-go-bridge/core";

export interface OnboardingWizardProps {
  state: SupervisorState;
  devices: AdbDeviceInfo[];
  errorMessage: string | null;
  statusDetail: string | null;
  scrcpyAvailable: boolean;
  busy: boolean;
  onPairUsb: (serial?: string, enableWireless?: boolean) => Promise<void>;
  onPairWireless: (pairAddress: string, pairingCode: string) => Promise<void>;
  onPairLan?: (lanAddress: string, pairingCode: string) => Promise<void>;
  onRefresh: () => Promise<void>;
}

/**
 * First-time single-step pairing wizard displayed directly in the right panel
 * when `state === "unpaired"` or `"revoked"`.
 * Hides all low-level jargon (`rish`, `Shizuku`, `3089`, `Token`) inside a collapsible diagnostics accordion.
 */
export function OnboardingWizard(props: OnboardingWizardProps) {
  const { state, devices, errorMessage, statusDetail, scrcpyAvailable, busy, onPairUsb, onPairWireless, onPairLan, onRefresh } =
    props;

  const [enableWirelessAfterUsb, setEnableWirelessAfterUsb] = useState(true);
  const [lanAddress, setLanAddress] = useState("");
  const [lanCode, setLanCode] = useState("");
  const [pairAddress, setPairAddress] = useState("");
  const [pairingCode, setPairingCode] = useState("");
  const [showDiag, setShowDiag] = useState(false);

  const usbDevices = devices.filter((d) => d.state === "device" && d.transport === "usb");
  const primaryUsb = usbDevices[0];

  return (
    <div className="dshgb-onboarding">
      <div className="dshgb-onboarding-header">
        <div className="dshgb-onboarding-title">
          {state === "revoked" ? "授权已撤销，请重新配对" : "首次配对手机"}
        </div>
        <div className="dshgb-onboarding-sub">
          只需配对一次，以后打开电脑即自动静默连屏与同步手机工具。
        </div>
      </div>

      {errorMessage && <div className="dshgb-error-banner">{errorMessage}</div>}

      {/* Card 0: Pure LAN direct pairing (Zero ADB required!) */}
      {onPairLan && (
        <div className="dshgb-card">
          <div className="dshgb-card-head">
            <span className="dshgb-card-title">局域网直连配对（免 ADB）</span>
            <span className="dshgb-badge-rec">最稳定</span>
          </div>
          <p className="dshgb-card-desc">
            无需插线也不需开无线调试。在手机 dsh-Go「PC 桥接」面板点「生成局域网配对码」，填入下方两项即可连接 AI 控制（投屏按需开启）：
          </p>
          <form
            style={{ display: "flex", flexDirection: "column", gap: 8 }}
            onSubmit={(e) => {
              e.preventDefault();
              if (!lanAddress.trim() || !lanCode.trim() || busy) return;
              void onPairLan(lanAddress, lanCode);
            }}
          >
            <div style={{ display: "flex", gap: 6 }}>
              <input
                className="dshgb-input"
                placeholder="手机局域网 IP（如 192.168.0.103）"
                value={lanAddress}
                onChange={(e) => setLanAddress(e.target.value)}
              />
              <input
                className="dshgb-input"
                style={{ maxWidth: 118 }}
                placeholder="8 位配对码"
                value={lanCode}
                onChange={(e) => setLanCode(e.target.value)}
              />
            </div>
            <button
              type="submit"
              className="dshgb-btn-primary"
              disabled={busy || !lanAddress.trim() || !lanCode.trim()}
            >
              局域网直连配对
            </button>
          </form>
        </div>
      )}

      {/* Card 1: USB 1-click pairing -> auto wireless */}
      <div className="dshgb-card">
        <div className="dshgb-card-head">
          <span className="dshgb-card-title">插 USB 线一键配置</span>
          <span className="dshgb-badge-rec">推荐</span>
        </div>
        <p className="dshgb-card-desc">
          用数据线连接手机并允许调试，点一下即可完成配对；勾选无线后拔掉数据线也能自动续连。
        </p>

        <label className="dshgb-checkbox-row">
          <input
            type="checkbox"
            checked={enableWirelessAfterUsb}
            onChange={(e) => setEnableWirelessAfterUsb(e.target.checked)}
          />
          <span>配对后自动开启 Wi-Fi 无线续连（拔线不断）</span>
        </label>

        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <button
            type="button"
            className="dshgb-btn-primary"
            style={{ flex: 1 }}
            disabled={busy}
            onClick={() => void onPairUsb(primaryUsb?.serial, enableWirelessAfterUsb)}
          >
            {primaryUsb ? `一键配对 ${primaryUsb.model || primaryUsb.serial}` : "检测 USB 手机并配对"}
          </button>
          <button type="button" className="dshgb-btn-outline" disabled={busy} onClick={() => void onRefresh()}>
            刷新
          </button>
        </div>
      </div>

      {/* Card 2: Pure wireless Android 11+ one-step */}
      <div className="dshgb-card">
        <div className="dshgb-card-head">
          <span className="dshgb-card-title">纯无线配对（Android 11+）</span>
        </div>
        <p className="dshgb-card-desc">
          在手机「设置 → 开发者选项 → 无线调试 → 使用配对码配对设备」中查看以下两项，填一次即可自动发现端口并完成连接：
        </p>

        <form
          style={{ display: "flex", flexDirection: "column", gap: 8 }}
          onSubmit={(e) => {
            e.preventDefault();
            if (!pairAddress.trim() || !pairingCode.trim() || busy) return;
            void onPairWireless(pairAddress, pairingCode);
          }}
        >
          <div style={{ display: "flex", gap: 6 }}>
            <input
              className="dshgb-input"
              placeholder="IP:配对端口（如 192.168.1.8:37123）"
              value={pairAddress}
              onChange={(e) => setPairAddress(e.target.value)}
            />
            <input
              className="dshgb-input"
              style={{ maxWidth: 108 }}
              placeholder="6 位配对码"
              value={pairingCode}
              onChange={(e) => setPairingCode(e.target.value)}
            />
          </div>
          <button
            type="submit"
            className="dshgb-btn-primary"
            disabled={busy || !pairAddress.trim() || !pairingCode.trim()}
          >
            一键无线配对
          </button>
        </form>
      </div>

      {/* Collapsible Advanced Diagnostics */}
      <div className="dshgb-diag-wrap">
        <button type="button" className="dshgb-ghost-btn" style={{ fontSize: 12, padding: "0 4px" }} onClick={() => setShowDiag((v) => !v)}>
          {showDiag ? "收起高级诊断" : "展开高级诊断"}
        </button>
        {showDiag && (
          <div className="dshgb-diag-box">
            <div>连接状态：{state}</div>
            {statusDetail && <div>详情：{statusDetail}</div>}
            <div>检测到设备数：{devices.length}</div>
            <div>投屏组件就绪：{scrcpyAvailable ? "是" : "否（请运行 pnpm fetch:scrcpy）"}</div>
          </div>
        )}
      </div>
    </div>
  );
}
