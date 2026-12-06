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
        text: zh ? "本机桥接状态（通过 ADB 隧道自动安全接入）" : "Local Bridge Status (secured via ADB tunnel)",
        tone: "muted",
      },
      {
        type: "keyValue",
        items: [
          [zh ? "连接状态" : "Status", { $: "data.bridgeStatusText" }],
          [zh ? "ADB 状态" : "ADB Status", { $: "data.adbStatusText" }],
          [zh ? "ADB 端口" : "ADB Port", { $: "data.adbPortDisplay" }],
          [zh ? "监听地址" : "Listen", { $: "data.bridgePort" }],
          [zh ? "Wi-Fi IP" : "LAN IP", { $: "data.lanIp" }],
          [zh ? "备用配对码" : "Fallback Code", { $: "data.pairingCodeDisplay" }],
        ],
      },
      {
        type: "actions",
        items: [
          { label: zh ? "断开连接" : "Disconnect", icon: "link_off", action: "disconnect-all" },
          { label: zh ? "恢复连接" : "Resume", icon: "link", action: "resume-bridge" },
          { label: zh ? "刷新状态" : "Refresh", icon: "refresh", action: "refresh-check" },
          { label: zh ? "复制 ADB 地址" : "Copy ADB", icon: "copy", action: "copy-adb-endpoint" },
          { label: zh ? "生成备用配对码" : "New Code", icon: "qr", action: "generate-code" },
        ],
      },
      {
        type: "text",
        text: zh ? "已授权电脑（在线设备点击断开，离线设备点击撤销）" : "Authorized PCs (tap online to disconnect, offline to revoke)",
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

  const paused = Boolean(bridgeServer.pausedByPhone);
  const adb = sc?.adbStatus;
  const adbStatusText = !adb
    ? zh
      ? "检测中…"
      : "Detecting…"
    : adb.wirelessEnabled
      ? adb.kind === "tls"
        ? zh
          ? "已开启（无线调试 TLS）"
          : "Enabled (Wireless TLS)"
        : zh
          ? "已开启（网络调试 TCP/IP）"
          : "Enabled (TCP/IP)"
      : adb.usbEnabled
        ? zh
          ? "已开启（仅 USB 调试）"
          : "Enabled (USB only)"
        : zh
          ? "未开启（请在开发者选项打开无线调试）"
          : "Disabled (Turn on Wireless Debugging)";

  const adbPortDisplay = !adb
    ? zh
      ? "检测中…"
      : "Detecting…"
    : adb.endpoint
      ? adb.endpoint
      : adb.port
        ? String(adb.port)
        : adb.usbEnabled
          ? zh
            ? "USB 模式（无网络端口）"
            : "USB (no TCP port)"
          : zh
            ? "未监听"
            : "Not listening";

  return {
    authorizedCount: String(clients.length),
    onlineCount: String(onlineSet.size),
    toolsCount: String(toolProxy.listDefinitions().length),
    bridgeStatusText: paused
      ? zh
        ? "已主动断开（暂停接收连接）"
        : "Disconnected (Paused)"
      : onlineSet.size > 0
        ? zh
          ? `已连接 ${onlineSet.size} 台电脑`
          : `${onlineSet.size} PC(s) connected`
        : zh
          ? "就绪（等待电脑连接）"
          : "Ready",
    adbStatusText,
    adbPortDisplay,
    pairingCodeDisplay: pairing ? pairing.code : zh ? "ADB 直连免填" : "Auto via ADB",
    bridgePort: `${bridgeServer.bindHost || "127.0.0.1"}:${bridgeServer.port ?? bridgeServer.preferredPort}`,
    lanIp: sc?.lanIps?.length ? sc.lanIps.join(", ") : zh ? "无 Wi-Fi" : "No Wi-Fi",
    clients: clients.map((c) => ({
      title: `${c.clientName} (${c.platform})`,
      subtitle: `${c.online ? (zh ? "在线" : "Online") : paused ? (zh ? "已断开（暂停）" : "Disconnected") : zh ? "离线" : "Offline"} · ${formatRelativeTime(c.lastUsedAt, zh)}`,
      trailing: c.online ? (zh ? "断开" : "Disconnect") : zh ? "撤销" : "Revoke",
      icon: "computer",
      action: c.online
        ? { id: "disconnect-client", args: { clientId: c.clientId } }
        : { id: "revoke-client", args: { clientId: c.clientId } },
    })),
  };
}

/**
 * Mounts clean native `dshGo` v1 panel & composer status strip on phones running `dsh-Go`.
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
        "disconnect-all": (_scope, event) => {
          const zh = !String(event?.locale || "zh").startsWith("en");
          bridgeServer.disconnectAll({ pause: true });
          notifyAll();
          return {
            type: "toast",
            text: zh ? "已主动断开连接并暂停自动重连（保留配对）" : "Disconnected and paused auto-reconnect",
          };
        },
        "resume-bridge": (_scope, event) => {
          const zh = !String(event?.locale || "zh").startsWith("en");
          bridgeServer.resumeConnections();
          notifyAll();
          return {
            type: "toast",
            text: zh ? "已恢复允许电脑连接" : "Bridge resumed for PC connections",
          };
        },
        "disconnect-client": (_scope, event) => {
          const zh = !String(event?.locale || "zh").startsWith("en");
          const clientId = event?.args?.clientId;
          if (typeof clientId !== "string" || !clientId) {
            return { type: "toast", text: zh ? "未指定设备 ID" : "Missing clientId" };
          }
          bridgeServer.disconnectClients([clientId], { pause: true });
          notifyAll();
          return {
            type: "toast",
            text: zh ? "已断开该电脑连接（配对已保留）" : "PC disconnected (pairing kept)",
          };
        },
        "generate-code": (_scope, event) => {
          const zh = !String(event?.locale || "zh").startsWith("en");
          const created = authStore.generatePairingCode();
          notifyAll();
          return [
            { type: "copy", text: created.code },
            { type: "toast", text: zh ? `备用配对码已生成并复制：${created.code}` : `Code generated & copied: ${created.code}` },
          ];
        },
        "refresh-check": async (_scope, event) => {
          const zh = !String(event?.locale || "zh").startsWith("en");
          const sc = await bridgeServer.refreshSelfCheck({ allowLoopbackScan: true });
          bridgeServer.sendBeaconToRegisteredPcs({ force: true });
          notifyAll();
          const adbEp = sc?.adbStatus?.endpoint || (sc?.adbStatus?.port ? String(sc.adbStatus.port) : null);
          return {
            type: "toast",
            text: adbEp
              ? zh
                ? `状态已刷新 · ADB ${adbEp}`
                : `Refreshed · ADB ${adbEp}`
              : zh
                ? "状态已刷新 · 未检测到无线 ADB 端口"
                : "Refreshed · No wireless ADB port detected",
          };
        },
        "copy-adb-endpoint": async (_scope, event) => {
          const zh = !String(event?.locale || "zh").startsWith("en");
          const sc = bridgeServer.lastSelfCheck || (await bridgeServer.refreshSelfCheck({ allowLoopbackScan: true }));
          const adbEp = sc?.adbStatus?.endpoint || (sc?.adbStatus?.port ? String(sc.adbStatus.port) : "");
          if (!adbEp) {
            return {
              type: "toast",
              text: zh ? "当前未开启无线 ADB 端口，请先打开无线调试并点击刷新" : "Wireless ADB is not active",
            };
          }
          return [
            { type: "copy", text: adbEp },
            { type: "toast", text: zh ? `已复制 ADB 地址：${adbEp}` : `Copied ADB address: ${adbEp}` },
          ];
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
            text: ok ? (zh ? "已撤销该电脑授权并立即断开" : "Device revoked") : zh ? "该设备不存在" : "Device not found",
          };
        },
        "revoke-all": (_scope, event) => {
          const zh = !String(event?.locale || "zh").startsWith("en");
          const count = authStore.revokeAll();
          notifyAll();
          return {
            type: "toast",
            text: count > 0 ? (zh ? `已撤销全部 ${count} 台电脑` : `Revoked ${count} devices`) : zh ? "当前没有已授权电脑" : "No authorized PCs",
          };
        },
      },
    });

    scopedCtx.dshGo.strip("bridge-status", (_scope, emit, caps) =>
      watch(() => {
        const zh = !String(caps?.locale || "zh").startsWith("en");
        const online = bridgeServer.getOnlineClientIds().size;
        const total = authStore.state.clients.length;
        const paused = Boolean(bridgeServer.pausedByPhone);
        const text = paused
          ? zh
            ? "PC 桥接 · 已断开"
            : "PC Bridge · Paused"
          : online > 0
            ? zh
              ? `PC 桥接 · ${online} 台在线`
              : `PC Bridge · ${online} online`
            : total > 0
              ? zh
                ? `PC 桥接 · ${total} 台已授权`
                : `PC Bridge · ${total} paired`
              : zh
                ? "PC 桥接 · 就绪"
                : "PC Bridge · Ready";
        emit({ text, icon: "link" });
      })
    );
  });

  return { notifyAll };
}
