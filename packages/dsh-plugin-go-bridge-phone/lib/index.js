import { readFileSync } from "node:fs";
import { ensureWirelessAdbOnStartup, LanBeaconBroadcaster } from "./adb-shizuku-check.js";
import { PhoneAuthStore } from "./auth-store.js";
import { PhoneBridgeServer } from "./bridge-server.js";
import { installLoopbackProxyGuardHook } from "./dsh-cookie.js";
import { registerDshGoNativeUi } from "./native-ui.js";
import { ShizukuScreenStreamer } from "./shizuku-screen-streamer.js";
import { PhoneToolProxy } from "./tool-proxy.js";

export const name = "dsh-plugin-go-bridge-phone";

const PKG_VERSION = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

export function apply(ctx, config = {}) {
  const opts = typeof config === "object" && config !== null ? config : {};
  if (opts.enabled === false) return;

  let uiNotifier = { notifyAll: () => {} };
  let bridgeServer = null;
  let screenStreamer = null;

  const authStore = new PhoneAuthStore({
    filePath: opts.authStorePath,
    tokenTtlDays: opts.tokenTtlDays ?? 0,
    deviceName: opts.deviceName,
    onChange: () => uiNotifier.notifyAll(),
    onRevoke: (clientIds) => {
      bridgeServer?.kickClients(clientIds);
      if (authStore.state.clients.length === 0) {
        void screenStreamer?.stop();
      }
    },
  });

  const toolProxy = new PhoneToolProxy(ctx, {
    exposeAllTools: opts.exposeAllTools !== false,
    toolInclude: opts.toolInclude,
    toolExclude: opts.toolExclude,
    onToolsChanged: (rev) => {
      bridgeServer?.broadcastToAuthorized({ type: "tools_changed", rev });
      uiNotifier.notifyAll();
    },
    onHandoff: (payload) => {
      bridgeServer?.broadcastToAuthorized({ type: "handoff_requested", ...payload });
    },
  });

  screenStreamer = new ShizukuScreenStreamer({
    toolProxy,
    logger: ctx.logger,
    rishPath: opts.rishPath,
  });

  const proxyHook = opts.allowProxyFallback !== false ? installLoopbackProxyGuardHook(ctx) : null;
  if (proxyHook) {
    ctx.inject?.(["connection"], (connCtx) => {
      proxyHook.attach(connCtx.connection);
    });
  }

  const getDshOrigin = () => {
    try {
      const ws = ctx.get?.("webServer");
      if (ws && typeof ws.getOrigin === "function") return ws.getOrigin();
    } catch {
      // Ignore.
    }
    return opts.dshOrigin || null;
  };

  const bindHost = typeof opts.bindHost === "string" && opts.bindHost.trim() ? opts.bindHost.trim() : "0.0.0.0";

  bridgeServer = new PhoneBridgeServer({
    ctx,
    authStore,
    toolProxy,
    proxyHook,
    screenStreamer,
    bindHost,
    pluginVersion: PKG_VERSION,
    preferredPort: Number.isInteger(opts.port) ? opts.port : 3089,
    allowProxyFallback: opts.allowProxyFallback !== false,
    getDshOrigin,
    onStateChange: () => uiNotifier.notifyAll(),
  });

  uiNotifier = registerDshGoNativeUi(ctx, { authStore, bridgeServer, toolProxy });

  const beacon =
    opts.lanDiscovery !== false
      ? new LanBeaconBroadcaster(() => {
          const sc = bridgeServer.lastSelfCheck;
          if (!sc?.lanIps?.length || !bridgeServer.port) return null;
          return {
            bridgeInstanceId: authStore.bridgeInstanceId,
            name: authStore.state.deviceName,
            lanIp: sc.lanIps[0],
            vpnIps: sc.vpnIps,
            adbTcpPort: sc.adbTcpPort,
            bridgePort: bridgeServer.port,
            dshPort: bridgeServer.getDshPort() ?? 3080,
            shizukuStreamReady: Boolean(sc.shizukuStreamReady),
            phoneNativeControlReady: Boolean(sc.phoneNativeControlReady),
          };
        })
      : null;

  ctx.on?.("internal/plugin", () => toolProxy.bumpRevision());
  ctx.on?.("internal/status", () => toolProxy.bumpRevision());

  const startPromise = bridgeServer
    .start()
    .then(() => {
      beacon?.start();
      uiNotifier.notifyAll();
      if (opts.autoEnableWirelessAdb !== false) {
        void ensureWirelessAdbOnStartup(5555)
          .then((res) => {
            if (res?.ok && !res?.alreadyListening) {
              return bridgeServer.refreshSelfCheck();
            }
          })
          .catch(() => {
            // Non-fatal startup helper.
          });
      }
    })
    .catch((err) => {
      ctx.logger?.warn?.(`[dsh-plugin-go-bridge-phone] failed to start bridge server: ${err?.message || err}`);
    });

  ctx.effect?.(() => () => {
    beacon?.stop();
    proxyHook?.dispose();
    void screenStreamer.stop();
    void bridgeServer.stop();
  }, "dsh-plugin-go-bridge-phone: lifecycle");

  // Expose handle for unit tests
  return { authStore, toolProxy, bridgeServer, screenStreamer, proxyHook, ready: startPromise };
}
