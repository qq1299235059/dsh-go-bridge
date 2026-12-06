import { readFileSync } from "node:fs";
import { PhoneAuthStore } from "./auth-store.js";
import { PhoneBridgeServer } from "./bridge-server.js";
import { installLoopbackProxyGuardHook } from "./dsh-cookie.js";
import { PhoneLocalScrcpyStreamer } from "./local-scrcpy-streamer.js";
import { PhoneMirrorSessionManager } from "./mirror-session.js";
import { registerDshGoNativeUi } from "./native-ui.js";
import { PhoneSkillProxy } from "./skill-proxy.js";
import { PhoneToolProxy } from "./tool-proxy.js";

export const name = "dsh-plugin-go-bridge-phone";

const PKG_VERSION = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

/**
 * Streamlined v2 phone bridge entry:
 * - Strictly listens on `127.0.0.1:3089` (accessed over `adb forward`).
 * - Zero `rish`, Shizuku screen-streamer, or UDP LAN broadcast background tasks.
 */
export function apply(ctx, config = {}) {
  const opts = typeof config === "object" && config !== null ? config : {};
  if (opts.enabled === false) return;

  let uiNotifier = { notifyAll: () => {} };
  let bridgeServer = null;

  const authStore = new PhoneAuthStore({
    filePath: opts.authStorePath,
    tokenTtlDays: opts.tokenTtlDays ?? 0,
    deviceName: opts.deviceName,
    onChange: () => uiNotifier.notifyAll(),
    onRevoke: (clientIds) => {
      bridgeServer?.kickClients(clientIds);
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

  const skillProxy = new PhoneSkillProxy(ctx, {
    extraSkillRoots: opts.extraSkillRoots,
    onSkillsChanged: (rev) => {
      bridgeServer?.broadcastToAuthorized({ type: "skills_changed", rev });
    },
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

  // Default to 0.0.0.0 so the control plane works directly over RFC1918 private LAN without ADB,
  // while strictly rejecting public IPs and locking passwordless /local-pair to 127.0.0.1.
  const bindHost = typeof opts.bindHost === "string" && opts.bindHost.trim() ? opts.bindHost.trim() : "0.0.0.0";

  let mirrorManager = null;

  bridgeServer = new PhoneBridgeServer({
    ctx,
    authStore,
    toolProxy,
    skillProxy,
    proxyHook,
    bindHost,
    pluginVersion: PKG_VERSION,
    preferredPort: Number.isInteger(opts.port) ? opts.port : 3089,
    allowProxyFallback: opts.allowProxyFallback !== false,
    allowLocalPair: opts.allowLocalPair !== false,
    getDshOrigin,
    onStateChange: () => uiNotifier.notifyAll(),
  });

  mirrorManager = new PhoneMirrorSessionManager({
    ctx,
    authStore,
    sendPromptFallback: (payload) => bridgeServer.sendPromptToPhoneDsh(payload),
  });
  bridgeServer.mirrorManager = mirrorManager;

  const preferredScreenPort = Number.isInteger(opts.screenPort)
    ? opts.screenPort
    : opts.port === 0
      ? 0
      : 3092;
  let screenStreamer = null;
  if (opts.enableLocalScreenStream !== false) {
    try {
      screenStreamer = new PhoneLocalScrcpyStreamer({
        authStore,
        toolProxy,
        bindHost,
        preferredPort: preferredScreenPort,
        getAdbStatus: () => bridgeServer?.lastSelfCheck?.adbStatus ?? null,
        scrcpyJarPath: opts.scrcpyJarPath,
        bridgeJarPath: opts.bridgeJarPath,
        shellRunner: opts.screenShellRunner,
        launchBridgeOverride: opts.screenLaunchBridgeOverride,
      });
    } catch (err) {
      ctx.logger?.warn?.(`[dsh-plugin-go-bridge-phone] screen streamer init skipped: ${err?.message || err}`);
    }
  }
  bridgeServer.screenStreamer = screenStreamer;

  uiNotifier = registerDshGoNativeUi(ctx, { authStore, bridgeServer, toolProxy });

  ctx.on?.("internal/plugin", () => {
    toolProxy.bumpRevision();
    skillProxy.bumpRevision();
  });
  ctx.on?.("internal/status", () => toolProxy.bumpRevision());
  ctx.on?.("skills/change", () => skillProxy.bumpRevision());

  const startPromise = bridgeServer
    .start()
    .then(() => {
      uiNotifier.notifyAll();
    })
    .catch((err) => {
      ctx.logger?.warn?.(`[dsh-plugin-go-bridge-phone] failed to start bridge server: ${err?.message || err}`);
    });

  ctx.effect?.(() => () => {
    void mirrorManager?.dispose();
    proxyHook?.dispose();
    toolProxy.dispose();
    void bridgeServer.stop();
  }, "dsh-plugin-go-bridge-phone: lifecycle");

  return { authStore, toolProxy, mirrorManager, screenStreamer, bridgeServer, proxyHook, ready: startPromise };
}
