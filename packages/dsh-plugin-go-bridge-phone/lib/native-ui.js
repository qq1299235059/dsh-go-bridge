import { buildConnectUri, enableWirelessAdbViaShizuku } from "./adb-shizuku-check.js";

function formatRelativeTime(ts, zh) {
  if (!ts) return zh ? "从未" : "Never";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return zh ? "刚刚" : "Just now";
  if (diffSec < 3600) return zh ? `${Math.floor(diffSec / 60)} 分钟前` : `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return zh ? `${Math.floor(diffSec / 3600)} 小时前` : `${Math.floor(diffSec / 3600)}h ago`;
  return zh ? `${Math.floor(diffSec / 86400)} 天前` : `${Math.floor(diffSec / 86400)}d ago`;
}

function buildPanelView(caps) {
  const zh = !String(caps?.locale || "zh").startsWith("en");
  return {
    type: "stack",
    children: [
      {
        type: "row",
        children: [
          { type: "metric", label: zh ? "已授权电脑" : "Authorized PCs", value: { $: "data.authorizedCount" } },
          { type: "metric", label: zh ? "在线连接" : "Online", value: { $: "data.onlineCount" } },
          { type: "metric", label: zh ? "共享工具" : "Tools", value: { $: "data.toolsCount" } },
        ],
      },
      {
        type: "text",
        text: zh ? "一次性配对授权" : "One-Time Pairing",
        tone: "muted",
      },
      {
        type: "keyValue",
        items: [
          [zh ? "一次性配对码" : "Pairing Code", { $: "data.pairingCodeDisplay" }],
          [zh ? "剩余有效" : "Code TTL", { $: "data.pairingTtl" }],
          [zh ? "桥接端口" : "Bridge Port", { $: "data.bridgePort" }],
        ],
      },
      {
        type: "actions",
        items: [
          { label: zh ? "生成配对码" : "New Code", icon: "qr", action: "generate-code" },
          { label: zh ? "复制口令" : "Copy URI", icon: "copy", action: "copy-uri" },
        ],
      },
      {
        type: "text",
        text: zh ? "ADB 与 Shizuku 自检" : "ADB & Shizuku Self-Check",
        tone: "muted",
      },
      {
        type: "keyValue",
        items: [
          [zh ? "Wi-Fi IP" : "LAN IP", { $: "data.lanIp" }],
          [zh ? "跨网 IP" : "VPN IP", { $: "data.vpnIp" }],
          [zh ? "ADB 状态" : "ADB Status", { $: "data.adbSummary" }],
          [zh ? "Shizuku" : "Shizuku", { $: "data.shizukuSummary" }],
        ],
      },
      {
        type: "actions",
        items: [
          { label: zh ? "刷新自检" : "Recheck", icon: "refresh", action: "refresh-check" },
          { label: zh ? "Shizuku 开无线 ADB" : "Enable Wi-Fi ADB", icon: "bolt", action: "shizuku-tcpip" },
        ],
      },
      {
        type: "text",
        text: zh ? "已授权设备（点击单行撤销授权）" : "Authorized Devices (tap to revoke)",
        tone: "muted",
      },
      {
        type: "list",
        items: { $: "data.clients" },
      },
      {
        type: "actions",
        items: [{ label: zh ? "撤销全部授权" : "Revoke All", icon: "delete", action: "revoke-all" }],
      },
    ],
  };
}

function buildPanelData({ authStore, bridgeServer, toolProxy, locale }) {
  const zh = !String(locale || "zh").startsWith("en");
  const onlineSet = bridgeServer.getOnlineClientIds();
  const clients = authStore.listClients(onlineSet);
  const pairing = authStore.getActivePairing();
  const sc = bridgeServer.lastSelfCheck;

  let pairingTtl = zh ? "未生成" : "Inactive";
  if (pairing) {
    const leftMin = Math.max(1, Math.ceil((pairing.expiresAt - Date.now()) / 60000));
    pairingTtl = zh ? `约 ${leftMin} 分钟` : `~${leftMin}m`;
  }

  let adbSummary = zh ? "检测中" : "Checking";
  if (sc) {
    if (sc.adbTcpListening) adbSummary = zh ? `无线 TCP 就绪 (:${sc.adbTcpPort || 5555})` : `TCP ready (:${sc.adbTcpPort || 5555})`;
    else if (sc.usbConnected) adbSummary = zh ? "USB 调试已连接" : "USB ADB connected";
    else if (sc.adbdRunning) adbSummary = zh ? "adbd 运行中" : "adbd running";
    else adbSummary = zh ? "未开启调试" : "ADB inactive";
  }

  const shizukuSummary = !sc
    ? zh
      ? "检测中"
      : "Checking"
    : sc.shizukuStreamReady
      ? zh
        ? "Shizuku H.264 投屏就绪 (rish)"
        : "Shizuku H.264 stream ready (rish)"
      : sc.phoneNativeControlReady
        ? zh
          ? "手机操控已挂载 (静帧投屏兜底)"
          : "Phone bridge active (snapshot fallback)"
        : zh
          ? "未检测到 rish"
          : "rish not detected";

  return {
    authorizedCount: String(clients.length),
    onlineCount: String(onlineSet.size),
    toolsCount: String(toolProxy.listDefinitions().length),
    pairingCodeDisplay: pairing ? pairing.code : zh ? "点击下方生成" : "Tap New Code",
    pairingTtl,
    bridgePort: `${bridgeServer.bindHost || "0.0.0.0"}:${bridgeServer.port ?? bridgeServer.preferredPort}`,
    lanIp: sc?.lanIps?.length ? sc.lanIps.join(", ") : zh ? "无 Wi-Fi" : "No Wi-Fi",
    vpnIp: sc?.vpnIps?.length ? sc.vpnIps.join(", ") : zh ? "未检测到" : "None",
    adbSummary,
    shizukuSummary,
    clients: clients.map((c) => ({
      title: `${c.clientName} (${c.platform})`,
      subtitle: `${c.online ? (zh ? "在线" : "Online") : zh ? "离线" : "Offline"} · ${formatRelativeTime(c.lastUsedAt, zh)}`,
      trailing: zh ? "撤销" : "Revoke",
      icon: "computer",
      action: { id: "revoke-client", args: { clientId: c.clientId } },
    })),
  };
}

/**
 * Mounts native `dshGo` v1 panel & composer status strip on phones running `dsh-Go`.
 * Safely stays dormant on hosts without the `dshGo` service.
 */
export function registerDshGoNativeUi(ctx, { authStore, bridgeServer, toolProxy }) {
  const subscribers = new Set();
  const notifyAll = () => {
    for (const fn of subscribers) {
      try {
        fn();
      } catch {
        // Ignore stale subscriber.
      }
    }
  };

  ctx.inject(["dshGo"], (scopedCtx) => {
    const watch = (push) => {
      push();
      subscribers.add(push);
      return () => subscribers.delete(push);
    };

    scopedCtx.dshGo.panel("pc-bridge", {
      view: (_scope, caps) => buildPanelView(caps),
      data: (_scope, emit, caps) =>
        watch(() => emit(buildPanelData({ authStore, bridgeServer, toolProxy, locale: caps?.locale }))),
      actions: {
        "generate-code": (_scope, event) => {
          const zh = !String(event?.locale || "zh").startsWith("en");
          const created = authStore.generatePairingCode();
          notifyAll();
          return [
            { type: "copy", text: created.code },
            { type: "toast", text: zh ? `一次性配对码已生成并复制：${created.code}` : `Code generated & copied: ${created.code}` },
          ];
        },
        "copy-uri": (_scope, event) => {
          const zh = !String(event?.locale || "zh").startsWith("en");
          const pairing = authStore.getActivePairing() || authStore.generatePairingCode();
          const uri = buildConnectUri({
            code: pairing.code,
            selfCheck: bridgeServer.lastSelfCheck,
            bridgeInstanceId: authStore.bridgeInstanceId,
            deviceName: authStore.state.deviceName,
            bridgePort: bridgeServer.port ?? bridgeServer.preferredPort,
          });
          notifyAll();
          return [
            { type: "copy", text: uri },
            { type: "toast", text: zh ? "已复制一键连接口令（含地址与一次性配对码）" : "Connect URI copied" },
          ];
        },
        "refresh-check": async (_scope, event) => {
          const zh = !String(event?.locale || "zh").startsWith("en");
          await bridgeServer.refreshSelfCheck();
          notifyAll();
          return { type: "toast", text: zh ? "ADB 与 Shizuku 自检已刷新" : "Self-check refreshed" };
        },
        "shizuku-tcpip": async (_scope, event) => {
          const res = await enableWirelessAdbViaShizuku(5555);
          await bridgeServer.refreshSelfCheck();
          notifyAll();
          return { type: "toast", text: res.message };
        },
        "revoke-client": (_scope, event) => {
          const zh = !String(event?.locale || "zh").startsWith("en");
          const clientId = event?.args?.clientId;
          if (typeof clientId !== "string" || !clientId) {
            return { type: "toast", text: zh ? "未指定设备 ID" : "Missing clientId" };
          }
          const ok = authStore.revokeClient(clientId);
          notifyAll();
          return {
            type: "toast",
            text: ok ? (zh ? "已撤销该电脑授权并立即断开连接" : "Device revoked") : zh ? "该设备不存在" : "Device not found",
          };
        },
        "revoke-all": (_scope, event) => {
          const zh = !String(event?.locale || "zh").startsWith("en");
          const count = authStore.revokeAll();
          notifyAll();
          return {
            type: "toast",
            text: count > 0 ? (zh ? `已撤销全部 ${count} 台已授权设备` : `Revoked ${count} devices`) : zh ? "当前没有已授权设备" : "No authorized devices",
          };
        },
      },
    });

    scopedCtx.dshGo.strip("bridge-status", (_scope, emit, caps) =>
      watch(() => {
        const zh = !String(caps?.locale || "zh").startsWith("en");
        const online = bridgeServer.getOnlineClientIds().size;
        const total = authStore.state.clients.length;
        const text =
          online > 0
            ? zh
              ? `PC 桥接 · ${online} 台在线`
              : `PC Bridge · ${online} online`
            : total > 0
              ? zh
                ? `PC 桥接 · ${total} 台已授权`
                : `PC Bridge · ${total} paired`
              : zh
                ? "PC 桥接 · 待配对"
                : "PC Bridge · Ready";
        emit({ text, icon: "link" });
      })
    );
  });

  return { notifyAll };
}
