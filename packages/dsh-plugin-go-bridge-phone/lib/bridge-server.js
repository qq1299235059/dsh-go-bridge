import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import dgram from "node:dgram";
import http from "node:http";
import {
  ensureWirelessAdbEnabled,
  isAllowedLanOrLoopbackAddress,
  isLoopbackAddress,
  runDeviceSelfCheck,
} from "./adb-shizuku-check.js";
import { resolveDshCookieSecret, signDshSessionCookie } from "./dsh-cookie.js";

function signPhoneBeacon(tokenHash, payload) {
  const adb = payload.adbStatus ?? { enabled: false, wirelessEnabled: false, usbEnabled: false, port: null, kind: "none", endpoint: null, checkedAt: 0 };
  const canonical = [
    String(payload.v ?? 1),
    String(payload.bridgeInstanceId ?? ""),
    String(payload.clientId ?? ""),
    String(payload.ts ?? 0),
    Array.isArray(payload.lanIps) ? payload.lanIps.join(",") : "",
    adb.enabled ? "1" : "0",
    adb.wirelessEnabled ? "1" : "0",
    adb.port !== null && adb.port !== undefined ? String(adb.port) : "",
    String(adb.kind ?? "none"),
    String(adb.endpoint ?? ""),
    payload.pausedByPhone ? "1" : "0",
  ].join("|");
  return createHmac("sha256", tokenHash).update(canonical, "utf8").digest("hex");
}

const WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
/** Raised from 2MB to 16MB to handle high-resolution screenshots and multimodal tool payloads cleanly. */
export const MAX_BODY_BYTES = 16 * 1024 * 1024;

function isLoopbackAddr(addr) {
  return isLoopbackAddress(addr);
}

function isClientAddrAllowed(bindHost, remoteAddress) {
  if (isLoopbackAddr(bindHost)) {
    return isLoopbackAddr(remoteAddress);
  }
  return isAllowedLanOrLoopbackAddress(remoteAddress);
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "content-length": Buffer.byteLength(body),
  });
  res.end(body);
}

function sendError(res, status, code, message, { retryable = false, hint } = {}) {
  return sendJson(res, status, {
    ok: false,
    error: {
      code,
      message,
      retryable,
      ...(hint ? { hint } : {}),
    },
  });
}

function readJsonBody(req, limit = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (c) => {
      size += c.length;
      if (size > limit) {
        req.destroy();
        reject(Object.assign(new Error("Request body too large"), { status: 413, code: "too_large", retryable: false }));
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8").trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(Object.assign(new Error("Invalid JSON body"), { status: 400, code: "bad_json", retryable: false }));
      }
    });
    req.on("error", reject);
  });
}

function extractBearer(req) {
  const auth = req.headers.authorization;
  if (typeof auth === "string" && auth.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  return null;
}

function encodeWsFrame(opcode, payloadBuf) {
  const len = payloadBuf.byteLength;
  let header;
  if (len < 126) {
    header = Buffer.from([0x80 | opcode, len]);
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payloadBuf]);
}

export function sendWsText(socket, obj) {
  if (socket.destroyed || !socket.writable) return;
  try {
    socket.write(encodeWsFrame(0x1, Buffer.from(JSON.stringify(obj), "utf8")));
  } catch {
    // Ignore write failure on closing socket.
  }
}

function closeWsWithCode(socket, code = 1000, reason = "") {
  if (socket.destroyed || !socket.writable) return;
  try {
    const reasonBuf = Buffer.from(reason, "utf8").subarray(0, 120);
    const payload = Buffer.alloc(2 + reasonBuf.byteLength);
    payload.writeUInt16BE(code, 0);
    reasonBuf.copy(payload, 2);
    socket.end(encodeWsFrame(0x8, payload));
  } catch {
    socket.destroy();
  }
}

function attachWsReader(socket, onMessage, onClose) {
  let buf = Buffer.alloc(0);
  socket.on("data", (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    while (buf.length >= 2) {
      const b0 = buf[0];
      const b1 = buf[1];
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f;
      let offset = 2;
      if (len === 126) {
        if (buf.length < 4) return;
        len = buf.readUInt16BE(2);
        offset = 4;
      } else if (len === 127) {
        if (buf.length < 10) return;
        len = Number(buf.readBigUInt64BE(2));
        offset = 10;
      }
      const maskLen = masked ? 4 : 0;
      if (buf.length < offset + maskLen + len) return;
      const payload = Buffer.alloc(len);
      if (masked) {
        const mask = buf.subarray(offset, offset + 4);
        const raw = buf.subarray(offset + 4, offset + 4 + len);
        for (let i = 0; i < len; i++) payload[i] = raw[i] ^ mask[i & 3];
      } else {
        buf.subarray(offset, offset + len).copy(payload);
      }
      buf = buf.subarray(offset + maskLen + len);

      if (opcode === 0x8) {
        closeWsWithCode(socket, 1000);
        return;
      }
      if (opcode === 0x9) {
        socket.write(encodeWsFrame(0xa, payload));
        continue;
      }
      if (opcode === 0x1) {
        onMessage(payload.toString("utf8"));
      }
    }
  });
  socket.on("close", onClose);
  socket.on("error", onClose);
}

/**
 * v2 Phone Bridge Server inside `dsh-Go`:
 * - Strictly listens on `127.0.0.1:3089` by default (accessed by PC exclusively through `adb forward`).
 * - 16MB request body limit to prevent `413` on large screenshots/tool payloads.
 * - Supports loopback-only `/bridge/v1/local-pair` for trusted one-click ADB pairing.
 * - Zero `rish` / Shizuku screen-streaming endpoints.
 */
export class PhoneBridgeServer {
  constructor({
    ctx,
    authStore,
    toolProxy,
    skillProxy,
    proxyHook,
    bindHost = "0.0.0.0",
    pluginVersion = "0.2.0",
    preferredPort = 3089,
    allowProxyFallback = true,
    allowLocalPair = true,
    getDshOrigin,
    onStateChange,
  }) {
    this.ctx = ctx;
    this.authStore = authStore;
    this.toolProxy = toolProxy;
    this.skillProxy = skillProxy || null;
    this.mirrorManager = null;
    this.screenStreamer = null;
    this.proxyHook = proxyHook;
    this.bindHost = typeof bindHost === "string" && bindHost.trim() ? bindHost.trim() : "127.0.0.1";
    this.pluginVersion = pluginVersion;
    this.preferredPort = preferredPort;
    this.allowProxyFallback = allowProxyFallback;
    this.allowLocalPair = allowLocalPair;
    this.getDshOrigin = getDshOrigin;
    this.onStateChange = onStateChange;

    this.server = null;
    this.port = null;
    this.lastSelfCheck = null;
    this.selfCheckPromise = null;
    /** clientId -> Set<net.Socket> */
    this.clientSockets = new Map();
    /** clientId -> "lan" | "adb-tunnel" */
    this.clientTransports = new Map();
    /** proxyToken -> { clientId, expiresAt } */
    this.proxyTokens = new Map();
    /** When true, the phone user actively disconnected and paused background PC auto-reconnects. */
    this.pausedByPhone = false;
    this.adbMonitorTimer = null;
    this.lastBeaconSignatureKey = "";
    this.lastAdbPushKey = "";
  }

  getOnlineClientIds() {
    const online = new Set();
    for (const [cid, socks] of this.clientSockets.entries()) {
      if (socks.size > 0) online.add(cid);
    }
    return online;
  }

  getDshPort() {
    const origin = this.getDshOrigin?.();
    if (!origin) return null;
    try {
      const u = new URL(origin);
      return Number(u.port) || (u.protocol === "https:" ? 443 : 80);
    } catch {
      return null;
    }
  }

  async refreshSelfCheck({ allowLoopbackScan = true } = {}) {
    if (this.selfCheckPromise) return this.selfCheckPromise;
    this.selfCheckPromise = (async () => {
      const prevAdbPort = this.lastSelfCheck?.adbStatus?.port ?? null;
      this.lastSelfCheck = await runDeviceSelfCheck({
        dshPort: this.getDshPort(),
        bridgePort: this.port ?? this.preferredPort,
        lastKnownAdbPort: prevAdbPort,
        allowLoopbackScan,
      });
      if (this.lastSelfCheck.deviceModel) {
        this.authStore.setDeviceName(this.lastSelfCheck.deviceModel);
      }
      this.broadcastToAuthorized({ type: "selfcheck_updated", selfCheck: this.lastSelfCheck });
      const adb = this.lastSelfCheck.adbStatus;
      const nextAdbKey = adb
        ? `${adb.enabled}|${adb.wirelessEnabled}|${adb.port ?? ""}|${adb.kind}|${adb.endpoint ?? ""}|${(this.lastSelfCheck.lanIps || []).join(",")}`
        : "";
      if (adb && nextAdbKey !== this.lastAdbPushKey) {
        this.lastAdbPushKey = nextAdbKey;
        this.broadcastToAuthorized({
          type: "adb_status_changed",
          adbStatus: adb,
          lanIps: this.lastSelfCheck.lanIps || [],
        });
      }
      this.sendBeaconToRegisteredPcs({ force: false });
      this.onStateChange?.();
      return this.lastSelfCheck;
    })().finally(() => {
      this.selfCheckPromise = null;
    });
    return this.selfCheckPromise;
  }

  /**
   * Actively push an HMAC-signed UDP unicast status & ADB port report to every paired PC
   * that registered a beacon target. Works across Wi-Fi IP changes and mDNS-blocked routers.
   */
  sendBeaconToRegisteredPcs({ force = false } = {}) {
    const targets = this.authStore.listBeaconTargets?.() ?? [];
    if (targets.length === 0) return 0;

    const sc = this.lastSelfCheck;
    const lanIps = Array.isArray(sc?.lanIps) ? sc.lanIps : [];
    const adbStatus = sc?.adbStatus ?? {
      enabled: false,
      wirelessEnabled: false,
      usbEnabled: false,
      port: null,
      kind: "none",
      endpoint: null,
      checkedAt: Date.now(),
    };
    const stateKey = `${lanIps.join(",")}|${adbStatus.enabled}|${adbStatus.port}|${adbStatus.kind}|${this.pausedByPhone}`;
    if (!force && stateKey === this.lastBeaconSignatureKey && this.getOnlineClientIds().size > 0) {
      return 0;
    }
    this.lastBeaconSignatureKey = stateKey;

    const ts = Date.now();
    let sent = 0;
    let sock;
    try {
      sock = dgram.createSocket("udp4");
      sock.unref?.();
    } catch {
      return 0;
    }

    const pending = [];
    for (const target of targets) {
      const unsigned = {
        v: 1,
        bridgeInstanceId: this.authStore.bridgeInstanceId,
        clientId: target.clientId,
        deviceName: this.authStore.state.deviceName,
        ts,
        lanIps,
        adbStatus,
        pausedByPhone: Boolean(this.pausedByPhone),
      };
      const sig = signPhoneBeacon(target.tokenHash, unsigned);
      const buf = Buffer.from(JSON.stringify({ ...unsigned, sig }), "utf8");
      for (const host of target.hosts) {
        sent += 1;
        pending.push(
          new Promise((resolve) => {
            try {
              sock.send(buf, target.port, host, () => resolve());
            } catch {
              resolve();
            }
          })
        );
      }
    }

    void Promise.allSettled(pending).finally(() => {
      try {
        sock.close();
      } catch {
        // Ignore.
      }
    });
    return sent;
  }

  async ensureWirelessAdb({ allowUiFallback = true, waitMs = 5000 } = {}) {
    await this.ensureFreshSelfCheck(15_000);
    const lanIps = this.lastSelfCheck?.lanIps ?? [];
    const lastKnownPort = this.lastSelfCheck?.adbStatus?.port ?? null;
    const result = await ensureWirelessAdbEnabled(lanIps, {
      lastKnownPort,
      allowUiFallback,
      waitMs,
    });
    if (result.adbStatus) {
      if (this.lastSelfCheck) {
        this.lastSelfCheck = {
          ...this.lastSelfCheck,
          checkedAt: Date.now(),
          adbStatus: result.adbStatus,
        };
      }
      const adb = result.adbStatus;
      this.lastAdbPushKey = `${adb.enabled}|${adb.wirelessEnabled}|${adb.port ?? ""}|${adb.kind}|${adb.endpoint ?? ""}|${lanIps.join(",")}`;
      this.broadcastToAuthorized({
        type: "adb_status_changed",
        adbStatus: adb,
        lanIps,
      });
      this.sendBeaconToRegisteredPcs({ force: true });
      this.onStateChange?.();
    }
    return result;
  }

  scheduleAdbMonitor() {
    if (this.adbMonitorTimer) clearTimeout(this.adbMonitorTimer);
    if (!this.server) return;
    const hasOnlinePc = this.getOnlineClientIds().size > 0;
    const hasBeaconTargets = (this.authStore.listBeaconTargets?.().length ?? 0) > 0;
    // Poll faster (10s) when waiting for PC reconnect; gentler (30s) when already connected or idle
    const intervalMs = !hasOnlinePc && hasBeaconTargets ? 10_000 : 30_000;
    this.adbMonitorTimer = setTimeout(async () => {
      this.adbMonitorTimer = null;
      if (!this.server) return;
      try {
        // Avoid sweeping 20,000 loopback sockets while a PC is already connected via LAN;
        // fast priority-port & /proc checks still run in <50ms, and full scan runs when
        // PC is offline or when /bridge/v1/adb/ensure / ?refresh=1 is explicitly requested.
        const allowScan = !this.getOnlineClientIds().size && (this.authStore.listBeaconTargets?.().length ?? 0) > 0;
        await this.refreshSelfCheck({ allowLoopbackScan: allowScan });
        if (!this.getOnlineClientIds().size && (this.authStore.listBeaconTargets?.().length ?? 0) > 0) {
          this.sendBeaconToRegisteredPcs({ force: true });
        }
      } catch {
        // Ignore transient monitor errors.
      }
      this.scheduleAdbMonitor();
    }, intervalMs);
    this.adbMonitorTimer.unref?.();
  }

  async ensureFreshSelfCheck(maxAgeMs = 30_000) {
    const checkedAt = this.lastSelfCheck?.checkedAt ?? 0;
    if (!this.lastSelfCheck || Date.now() - checkedAt >= maxAgeMs) {
      try {
        await this.refreshSelfCheck();
      } catch {
        // Keep lastSelfCheck if probe fails transiently.
      }
    }
    return this.lastSelfCheck;
  }

  broadcastToAuthorized(eventObj) {
    for (const socks of this.clientSockets.values()) {
      for (const sock of socks) sendWsText(sock, eventObj);
    }
  }

  kickClients(clientIds) {
    const idSet = new Set(clientIds);
    for (const [token, grant] of this.proxyTokens.entries()) {
      if (idSet.has(grant.clientId)) this.proxyTokens.delete(token);
    }
    for (const cid of idSet) {
      const socks = this.clientSockets.get(cid);
      if (!socks) continue;
      for (const sock of [...socks]) {
        sendWsText(sock, { type: "token_revoked", reason: "revoked_by_phone" });
        closeWsWithCode(sock, 4401, "Authorization revoked");
      }
      this.clientSockets.delete(cid);
    }
    this.screenStreamer?.kickClientIds?.(clientIds);
    if (this.clientSockets.size === 0) {
      void this.toolProxy.endPhoneRun?.({ completion: "revoked" });
    }
    this.onStateChange?.();
  }

  /**
   * Actively end active PC connection(s) from the phone WITHOUT revoking pairing credentials.
   * Sends `phone_disconnected` + WS close 4408 so PC stops scrcpy & pauses auto-reconnect immediately.
   */
  disconnectClients(clientIds, { pause = true } = {}) {
    const targetIds = Array.isArray(clientIds) && clientIds.length > 0
      ? [...new Set(clientIds)]
      : [...this.clientSockets.keys()];
    let closedSockets = 0;

    for (const cid of targetIds) {
      for (const [token, grant] of this.proxyTokens.entries()) {
        if (grant.clientId === cid) this.proxyTokens.delete(token);
      }
      const socks = this.clientSockets.get(cid);
      if (!socks) continue;
      for (const sock of [...socks]) {
        sendWsText(sock, {
          type: "phone_disconnected",
          reason: "disconnected_by_phone",
          paused: Boolean(pause),
        });
        closeWsWithCode(sock, 4408, "Disconnected by phone");
        closedSockets += 1;
      }
      this.clientSockets.delete(cid);
    }
    this.screenStreamer?.kickClientIds?.(targetIds);

    if (pause) {
      this.pausedByPhone = true;
    }
    if (this.clientSockets.size === 0) {
      void this.toolProxy.endPhoneRun?.({ completion: "disconnected" });
    }
    this.sendBeaconToRegisteredPcs({ force: true });
    this.onStateChange?.();
    return { ok: true, disconnectedClients: targetIds.length, closedSockets, pausedByPhone: this.pausedByPhone };
  }

  disconnectAll({ pause = true } = {}) {
    return this.disconnectClients(null, { pause });
  }

  resumeConnections() {
    this.pausedByPhone = false;
    this.sendBeaconToRegisteredPcs({ force: true });
    this.onStateChange?.();
    return { ok: true, pausedByPhone: false };
  }

  async start() {
    if (this.server) return this.port;
    const srv = http.createServer((req, res) => {
      void this.handleHttp(req, res);
    });
    srv.on("upgrade", (req, socket, head) => {
      this.handleUpgrade(req, socket, head);
    });

    const candidates =
      this.preferredPort === 0
        ? [0]
        : Array.from({ length: 11 }, (_, i) => this.preferredPort + i);

    let lastErr = null;
    for (const candidate of candidates) {
      try {
        await new Promise((resolve, reject) => {
          const onErr = (err) => {
            srv.off("listening", onListen);
            reject(err);
          };
          const onListen = () => {
            srv.off("error", onErr);
            resolve();
          };
          srv.once("error", onErr);
          srv.once("listening", onListen);
          srv.listen(candidate, this.bindHost);
        });
        const addr = srv.address();
        this.server = srv;
        this.port = typeof addr === "object" && addr ? addr.port : candidate;
        if (this.screenStreamer) {
          try {
            await this.screenStreamer.startServer();
          } catch {
            // Non-fatal: /bridge/v1/screen/ws on bridgePort remains available.
          }
        }
        await this.refreshSelfCheck();
        this.scheduleAdbMonitor();
        return this.port;
      } catch (err) {
        lastErr = err;
        if (err?.code !== "EADDRINUSE") throw err;
      }
    }
    throw lastErr || new Error("Unable to bind loopback port for phone bridge");
  }

  async stop() {
    if (this.adbMonitorTimer) {
      clearTimeout(this.adbMonitorTimer);
      this.adbMonitorTimer = null;
    }
    void this.toolProxy.endPhoneRun?.({ completion: "stopped" });
    for (const socks of this.clientSockets.values()) {
      for (const sock of socks) closeWsWithCode(sock, 1001, "Bridge stopping");
    }
    this.clientSockets.clear();
    this.proxyTokens.clear();
    if (this.screenStreamer) {
      await this.screenStreamer.stop().catch(() => {});
    }
    if (!this.server) return;
    const srv = this.server;
    this.server = null;
    this.port = null;
    await new Promise((resolve) => srv.close(() => resolve()));
  }

  requireAuth(req, res) {
    const token = extractBearer(req);
    const client = this.authStore.verifyToken(token);
    if (!client) {
      sendError(res, 401, "token_invalid_or_revoked", "授权令牌无效、已过期或已在手机端撤销，请重新配对", {
        retryable: false,
      });
      return null;
    }
    return client;
  }

  async handleHttp(req, res) {
    const remoteAddr = req.socket?.remoteAddress;
    if (!isClientAddrAllowed(this.bindHost, remoteAddr)) {
      return sendError(
        res,
        403,
        isLoopbackAddr(this.bindHost) ? "loopback_only" : "lan_only",
        isLoopbackAddr(this.bindHost)
          ? "Bridge accepts loopback connections only"
          : "Bridge accepts loopback and RFC1918 private LAN connections only",
        { retryable: false }
      );
    }

    const url = new URL(req.url || "/", `http://127.0.0.1:${this.port || 3089}`);
    const path = url.pathname;

    try {
      // 1. Discovery health (minimal sanitized payload for unauthenticated LAN callers)
      if (path === "/bridge/v1/health" && req.method === "GET") {
        const forceRefresh = url.searchParams.get("refresh") === "1";
        await this.ensureFreshSelfCheck(forceRefresh ? 0 : 30_000);
        const isLoopback = isLoopbackAddr(remoteAddr);
        const bearerToken = extractBearer(req);
        const isAuthed = Boolean(bearerToken && this.authStore.verifyToken(bearerToken));
        const secret = isLoopback || isAuthed ? await resolveDshCookieSecret(this.ctx) : null;
        const authModes = [];
        if (secret) authModes.push("direct-cookie");
        if (this.allowProxyFallback) authModes.push("proxy");
        const selfCheckOut =
          isLoopback || isAuthed
            ? this.lastSelfCheck
            : this.lastSelfCheck
              ? {
                  checkedAt: this.lastSelfCheck.checkedAt,
                  deviceModel: this.lastSelfCheck.deviceModel,
                  androidVersion: this.lastSelfCheck.androidVersion,
                  lanIps: this.lastSelfCheck.lanIps,
                  vpnIps: [],
                  dshPort: null,
                  bridgePort: this.port,
                  adbStatus: this.lastSelfCheck.adbStatus,
                }
              : null;
        return sendJson(res, 200, {
          v: 2,
          ok: true,
          bridgeInstanceId: this.authStore.bridgeInstanceId,
          deviceName: this.authStore.state.deviceName,
          pluginVersion: this.pluginVersion,
          dshOrigin: isLoopback || isAuthed ? (this.getDshOrigin?.() ?? null) : null,
          dshPort: isLoopback || isAuthed ? this.getDshPort() : null,
          bridgePort: this.port,
          bindHost: this.bindHost,
          lanDirectEnabled: !isLoopbackAddr(this.bindHost),
          screenStreamPort: this.screenStreamer?.port ?? null,
          screenStreamSupported: Boolean(this.screenStreamer),
          authModes,
          pairingActive: Boolean(this.authStore.getActivePairing()),
          pairedClientsCount: this.authStore.state.clients.length,
          exposedToolsCount: this.toolProxy.listDefinitions().length,
          pausedByPhone: this.pausedByPhone,
          selfCheck: selfCheckOut,
        });
      }

      // 2. Trusted loopback ADB one-click pairing (requires loopback origin + explicit trustConfirmed)
      if (path === "/bridge/v1/local-pair" && req.method === "POST") {
        if (!isLoopbackAddr(req.socket?.remoteAddress)) {
          return sendError(res, 403, "loopback_only", "local-pair 仅允许通过本机 ADB 隧道调用", { retryable: false });
        }
        if (!this.allowLocalPair) {
          return sendError(res, 403, "local_pair_disabled", "手机端已禁用一键配对，请使用 8 位配对码", { retryable: false });
        }
        const body = await readJsonBody(req);
        if (body.trustConfirmed !== true) {
          return sendError(res, 400, "trust_confirmation_required", "需要用户确认信任此设备 (trustConfirmed: true)", {
            retryable: false,
          });
        }
        this.pausedByPhone = false;
        const result = this.authStore.issueClientToken({
          clientName: body.clientName || "PC DSH",
          platform: body.platform || "unknown",
          transport: body.transport || "adb-usb",
        });
        return sendJson(res, 200, result);
      }

      // 3. Legacy/fallback 8-char one-time pairing code exchange
      if (path === "/bridge/v1/pair" && req.method === "POST") {
        const body = await readJsonBody(req);
        const outcome = this.authStore.consumePairingCode(body.code, {
          clientName: body.clientName,
          platform: body.platform,
          transport: body.transport || "adb",
        });
        if (!outcome.ok) {
          return sendError(res, outcome.status, outcome.code, outcome.message, { retryable: false });
        }
        this.pausedByPhone = false;
        return sendJson(res, 200, outcome.result);
      }

      // 4. Optional loopback proxy fallback route
      if (path.startsWith("/proxy/")) {
        return await this.handleProxyHttp(req, res, url);
      }

      // All remaining routes require a valid persistent Bearer auth token
      const client = this.requireAuth(req, res);
      if (!client) return;

      if (path === "/bridge/v1/disconnect" && req.method === "POST") {
        const body = await readJsonBody(req);
        const out = this.disconnectClients(
          body.all === true ? null : [client.clientId],
          { pause: body.pause !== false }
        );
        return sendJson(res, 200, out);
      }

      if (path === "/bridge/v1/resume" && req.method === "POST") {
        return sendJson(res, 200, this.resumeConnections());
      }

      if (path === "/bridge/v1/pc-beacon-target" && req.method === "POST") {
        const body = await readJsonBody(req);
        const ok = this.authStore.updateClientBeaconTarget(client.clientId, {
          hosts: body.hosts,
          port: Number(body.port),
        });
        if (!ok) {
          return sendError(res, 400, "invalid_beacon_target", "需要提供有效的 PC 局域网 hosts 与 UDP port", { retryable: false });
        }
        this.sendBeaconToRegisteredPcs({ force: true });
        this.scheduleAdbMonitor();
        return sendJson(res, 200, { ok: true, adbStatus: this.lastSelfCheck?.adbStatus ?? null });
      }

      if (
        this.pausedByPhone &&
        path !== "/bridge/v1/clients" &&
        !path.startsWith("/bridge/v1/clients/") &&
        path !== "/bridge/v1/phone-run-end"
      ) {
        return sendError(
          res,
          503,
          "paused_by_phone",
          "手机端已主动断开并暂停连接，请在手机端点击「恢复连接」或在电脑端点击「连接」恢复",
          { retryable: false }
        );
      }

      if (path === "/bridge/v1/selfcheck" && req.method === "POST") {
        const selfCheck = await this.refreshSelfCheck();
        return sendJson(res, 200, { ok: true, selfCheck });
      }

      if (path === "/bridge/v1/adb/status" && req.method === "GET") {
        const forceRefresh = url.searchParams.get("refresh") === "1";
        const sc = forceRefresh
          ? await this.refreshSelfCheck({ allowLoopbackScan: true })
          : await this.ensureFreshSelfCheck(15_000);
        return sendJson(res, 200, {
          ok: true,
          adbStatus: sc?.adbStatus ?? null,
          lanIps: sc?.lanIps ?? [],
        });
      }

      if (path === "/bridge/v1/adb/ensure" && req.method === "POST") {
        const body = await readJsonBody(req);
        const out = await this.ensureWirelessAdb({
          allowUiFallback: body.allowUiFallback !== false,
          waitMs: typeof body.waitMs === "number" ? body.waitMs : 5000,
        });
        return sendJson(res, 200, out);
      }

      if (path === "/bridge/v1/session" && req.method === "POST") {
        const body = await readJsonBody(req);
        const dshPort = this.getDshPort();
        const authority =
          typeof body.authority === "string" && body.authority.trim()
            ? body.authority.trim()
            : `127.0.0.1:${dshPort || 3080}`;

        const secret = await resolveDshCookieSecret(this.ctx);
        if (secret && dshPort) {
          const cookie = signDshSessionCookie(secret, authority);
          return sendJson(res, 200, {
            mode: "direct-cookie",
            dshPort,
            cookie,
            expiresAt: cookie.expiresAt,
          });
        }
        if (this.allowProxyFallback) {
          const proxyToken = randomBytes(24).toString("base64url");
          const expiresAt = Date.now() + 24 * 60 * 60 * 1000;
          this.proxyTokens.set(proxyToken, { clientId: client.clientId, expiresAt });
          return sendJson(res, 200, {
            mode: "proxy",
            dshPort,
            proxyToken,
            expiresAt,
          });
        }
        return sendError(res, 503, "dsh_unavailable", "手机端 dsh web 尚未就绪", { retryable: true });
      }

      if (path === "/bridge/v1/tools" && req.method === "GET") {
        return sendJson(res, 200, this.toolProxy.listToolsPayload());
      }

      if (path === "/bridge/v1/skills" && req.method === "GET") {
        const payload = this.skillProxy
          ? await this.skillProxy.listSkillsPayload()
          : { rev: "0", skills: [] };
        return sendJson(res, 200, payload);
      }

      if (path.startsWith("/bridge/v1/skills/") && req.method === "GET") {
        if (!this.skillProxy) {
          return sendError(res, 404, "skills_unavailable", "手机端未挂载 skills 代理", { retryable: false });
        }
        const rest = path.slice("/bridge/v1/skills/".length);
        if (rest.endsWith("/resource")) {
          const skillName = decodeURIComponent(rest.slice(0, -"/resource".length));
          const relPath = url.searchParams.get("path") || "";
          const doc = await this.skillProxy.readSkillResource(skillName, relPath);
          if (!doc.ok) {
            return sendError(res, doc.status || 400, doc.code || "resource_error", doc.message || "读取附带文档失败", {
              retryable: false,
            });
          }
          return sendJson(res, 200, doc);
        }
        const skillName = decodeURIComponent(rest);
        const skill = await this.skillProxy.getSkillDocument(skillName);
        if (!skill) {
          return sendError(res, 404, "skill_not_found", `手机端未找到 skill：${skillName}`, { retryable: false });
        }
        return sendJson(res, 200, { ok: true, skill });
      }

      if (path === "/bridge/v1/tools/execute" && req.method === "POST") {
        const body = await readJsonBody(req);
        const abortCtrl = new AbortController();
        req.once("close", () => {
          if (!res.writableEnded) abortCtrl.abort(new Error("client_disconnected"));
        });
        const result = await this.toolProxy.executeTool(body.name, body.args, {
          callId: body.callId,
          sessionId: typeof body.sessionId === "string" ? body.sessionId : undefined,
          runId: typeof body.runId === "string" ? body.runId : undefined,
          signal: abortCtrl.signal,
        });
        return sendJson(res, 200, result);
      }

      if (path === "/bridge/v1/phone-run-end" && req.method === "POST") {
        const body = await readJsonBody(req);
        const outcome = await this.toolProxy.endPhoneRun?.({
          sessionId: typeof body.sessionId === "string" ? body.sessionId : undefined,
          runId: typeof body.runId === "string" ? body.runId : undefined,
          completion: typeof body.completion === "string" ? body.completion : "other",
          returnToApp: body.returnToApp === true,
        });
        return sendJson(res, 200, { ok: true, ...(outcome || { ended: false }) });
      }

      if (path === "/bridge/v1/clients" && req.method === "GET") {
        return sendJson(res, 200, { clients: this.authStore.listClients(this.getOnlineClientIds()) });
      }

      if (path.startsWith("/bridge/v1/clients/") && req.method === "DELETE") {
        const targetId = decodeURIComponent(path.slice("/bridge/v1/clients/".length));
        const ok = this.authStore.revokeClient(targetId);
        return sendJson(res, ok ? 200 : 404, { ok });
      }

      if (path === "/bridge/v1/dsh/sessions" && req.method === "GET") {
        const sessions = await this.listPhoneDshSessions();
        return sendJson(res, 200, { sessions });
      }

      if (path.startsWith("/bridge/v1/dsh/sessions/") && req.method === "GET") {
        const sid = decodeURIComponent(path.slice("/bridge/v1/dsh/sessions/".length));
        const detail = await this.readPhoneDshSession(sid);
        return sendJson(res, 200, detail);
      }

      if (path === "/bridge/v1/dsh/prompt" && req.method === "POST") {
        const body = await readJsonBody(req);
        const out = await this.sendPromptToPhoneDsh(body);
        return sendJson(res, 200, out);
      }

      if (path === "/bridge/v1/mirror/sessions" && req.method === "GET") {
        const sessions = this.mirrorManager ? this.mirrorManager.listSessions() : [];
        return sendJson(res, 200, { sessions });
      }

      if (path === "/bridge/v1/mirror/turn" && req.method === "POST") {
        if (!this.mirrorManager) {
          return sendError(res, 503, "mirror_unavailable", "手机端会话镜像管理器未就绪", { retryable: true });
        }
        const body = await readJsonBody(req);
        await this.mirrorManager.runMirrorTurn({ req, res, body });
        return;
      }

      if (path === "/bridge/v1/screen/status" && req.method === "GET") {
        if (!this.screenStreamer) {
          return sendError(res, 404, "screen_stream_unavailable", "手机端未启用本地直推视频服务", { retryable: false });
        }
        return sendJson(res, 200, { ok: true, status: this.screenStreamer.getStatus() });
      }

      if (path === "/bridge/v1/screen/displays" && req.method === "GET") {
        const displays = this.screenStreamer ? await this.screenStreamer.listDisplays() : [];
        return sendJson(res, 200, { ok: true, displays });
      }

      if (path === "/bridge/v1/screen/stage-binaries" && req.method === "POST") {
        if (!this.screenStreamer) {
          return sendError(res, 404, "screen_stream_unavailable", "手机端未启用本地直推视频服务", { retryable: false });
        }
        const body = await readJsonBody(req);
        const saved = this.screenStreamer.stageUploadedBinaries({
          scrcpyJarBase64: body.scrcpyJarBase64,
          bridgeJarBase64: body.bridgeJarBase64,
        });
        return sendJson(res, 200, { ok: true, saved, status: this.screenStreamer.getStatus() });
      }

      if (path === "/bridge/v1/mirror/abort" && req.method === "POST") {
        const body = await readJsonBody(req);
        const out = this.mirrorManager
          ? this.mirrorManager.abortTurn(typeof body.phoneSessionId === "string" ? body.phoneSessionId : "")
          : { ok: true, aborted: false };
        return sendJson(res, 200, out);
      }

      return sendError(res, 404, "not_found", `Unknown route: ${path}`, { retryable: false });
    } catch (err) {
      const status = typeof err?.status === "number" ? err.status : 500;
      const code = typeof err?.code === "string" ? err.code : "internal_error";
      const retryable = typeof err?.retryable === "boolean" ? err.retryable : status >= 500;
      return sendError(res, status, code, err instanceof Error ? err.message : String(err), { retryable });
    }
  }

  handleUpgrade(req, socket, head) {
    const remoteAddr = req.socket?.remoteAddress;
    if (!isClientAddrAllowed(this.bindHost, remoteAddr)) {
      socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
      return;
    }
    const url = new URL(req.url || "/", `http://127.0.0.1:${this.port || 3089}`);
    if (url.pathname === "/bridge/v1/events") {
      const token = extractBearer(req) || url.searchParams.get("token");
      const client = this.authStore.verifyToken(token);
      if (!client) {
        socket.end("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
        return;
      }
      if (this.pausedByPhone) {
        socket.end("HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n");
        return;
      }
      const key = req.headers["sec-websocket-key"];
      if (typeof key !== "string") {
        socket.end("HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n");
        return;
      }
      const accept = createHash("sha1").update(key + WS_GUID).digest("base64");
      socket.write(
        "HTTP/1.1 101 Switching Protocols\r\n" +
          "Upgrade: websocket\r\n" +
          "Connection: Upgrade\r\n" +
          `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
      );

      let set = this.clientSockets.get(client.clientId);
      if (!set) {
        set = new Set();
        this.clientSockets.set(client.clientId, set);
      }
      set.add(socket);
      this.clientTransports.set(client.clientId, isLoopbackAddr(remoteAddr) ? "adb-tunnel" : "lan");
      this.onStateChange?.();

      sendWsText(socket, {
        type: "hello",
        bridgeInstanceId: this.authStore.bridgeInstanceId,
        clientId: client.clientId,
        toolsRev: String(this.toolProxy.rev),
        dshPort: this.getDshPort(),
        transport: isLoopbackAddr(remoteAddr) ? "adb-tunnel" : "lan",
        adbStatus: this.lastSelfCheck?.adbStatus ?? null,
      });

      const cleanup = () => {
        const s = this.clientSockets.get(client.clientId);
        if (s) {
          s.delete(socket);
          if (s.size === 0) this.clientSockets.delete(client.clientId);
        }
        if (this.clientSockets.size === 0) {
          void this.toolProxy.endPhoneRun?.({ completion: "disconnected" });
        }
        this.onStateChange?.();
      };

      attachWsReader(
        socket,
        (text) => {
          try {
            const msg = JSON.parse(text);
            if (msg?.type === "ping") sendWsText(socket, { type: "pong", t: Date.now() });
          } catch {
            // Ignore.
          }
        },
        cleanup
      );
      return;
    }

    if ((url.pathname === "/bridge/v1/screen/ws" || url.pathname === "/screen/ws") && this.screenStreamer) {
      this.screenStreamer.handleUpgrade(req, socket, head);
      return;
    }

    if (url.pathname.startsWith("/proxy/") && this.allowProxyFallback) {
      void this.handleProxyUpgrade(req, socket, head, url);
      return;
    }
    socket.end("HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n");
  }

  verifyProxyToken(req, url) {
    const cookieHeader = String(req.headers.cookie || "");
    const cookieMatch = /dsh_pc_bridge_proxy=([^;]+)/.exec(cookieHeader);
    const candidate = cookieMatch?.[1] || url.searchParams.get("proxyToken") || extractBearer(req);
    if (!candidate) return null;
    for (const [tok, grant] of this.proxyTokens.entries()) {
      const a = Buffer.from(candidate);
      const b = Buffer.from(tok);
      if (a.byteLength === b.byteLength && timingSafeEqual(a, b)) {
        if (Date.now() < grant.expiresAt) return grant;
        this.proxyTokens.delete(tok);
        return null;
      }
    }
    return null;
  }

  async handleProxyHttp(req, res, url) {
    const grant = this.verifyProxyToken(req, url);
    if (!grant) {
      return sendError(res, 401, "proxy_unauthorized", "Invalid or revoked proxy session");
    }
    const origin = this.getDshOrigin?.();
    if (!origin) return sendError(res, 503, "dsh_unavailable", "DSH origin unavailable", { retryable: true });
    const targetUrl = new URL(origin);
    const upstreamPath = url.pathname.slice("/proxy".length) + url.search;
    const headers = { ...req.headers, host: targetUrl.host };
    delete headers.origin;
    if (this.proxyHook) {
      headers[this.proxyHook.headerName] = this.proxyHook.headerValue;
    }
    const upReq = http.request(
      {
        host: targetUrl.hostname,
        port: Number(targetUrl.port) || 80,
        method: req.method,
        path: upstreamPath || "/",
        headers,
      },
      (upRes) => {
        res.writeHead(upRes.statusCode || 502, upRes.headers);
        upRes.pipe(res);
      }
    );
    upReq.on("error", (err) => {
      if (!res.headersSent) sendError(res, 502, "proxy_error", err.message, { retryable: true });
    });
    req.pipe(upReq);
  }

  async handleProxyUpgrade(req, socket, head, url) {
    const grant = this.verifyProxyToken(req, url);
    const origin = this.getDshOrigin?.();
    if (!grant || !origin) {
      socket.end("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
      return;
    }
    const targetUrl = new URL(origin);
    const upstreamPath = url.pathname.slice("/proxy".length) + url.search;
    const headers = { ...req.headers, host: targetUrl.host };
    delete headers.origin;
    if (this.proxyHook) {
      headers[this.proxyHook.headerName] = this.proxyHook.headerValue;
    }
    const upReq = http.request({
      host: targetUrl.hostname,
      port: Number(targetUrl.port) || 80,
      method: "GET",
      path: upstreamPath || "/",
      headers,
    });
    upReq.on("upgrade", (upRes, upSock, upHead) => {
      let resp = `HTTP/1.1 101 Switching Protocols\r\n`;
      for (const [k, v] of Object.entries(upRes.headers)) {
        if (Array.isArray(v)) {
          for (const item of v) resp += `${k}: ${item}\r\n`;
        } else if (v !== undefined) {
          resp += `${k}: ${v}\r\n`;
        }
      }
      resp += "\r\n";
      socket.write(resp);
      if (upHead.length) socket.write(upHead);
      if (head.length) upSock.write(head);
      upSock.pipe(socket);
      socket.pipe(upSock);
      socket.on("error", () => upSock.destroy());
      upSock.on("error", () => socket.destroy());
    });
    upReq.on("error", () => socket.destroy());
    upReq.end();
  }

  async callLocalDshRpc(endpoint, args = []) {
    const origin = this.getDshOrigin?.();
    if (!origin) throw Object.assign(new Error("DSH Web server not ready"), { status: 503, code: "dsh_unavailable", retryable: true });
    const targetUrl = new URL(origin);
    const secret = await resolveDshCookieSecret(this.ctx);
    const headers = {
      host: targetUrl.host,
      "content-type": "application/json; charset=utf-8",
    };
    if (secret) {
      const cookie = signDshSessionCookie(secret, targetUrl.host);
      headers.cookie = `${cookie.name}=${cookie.value}`;
    } else if (this.proxyHook) {
      headers[this.proxyHook.headerName] = this.proxyHook.headerValue;
    }
    const payload = Buffer.from(
      JSON.stringify({
        type: "client-request",
        rpcId: `bridge_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        method: endpoint,
        payload: { args },
      }),
      "utf8"
    );
    headers["content-length"] = String(payload.byteLength);

    return new Promise((resolve, reject) => {
      const req = http.request(
        {
          host: targetUrl.hostname,
          port: Number(targetUrl.port) || 80,
          method: "POST",
          path: `/api/${endpoint}`,
          headers,
        },
        (res) => {
          const chunks = [];
          res.on("data", (c) => chunks.push(c));
          res.on("end", () => {
            const raw = Buffer.concat(chunks).toString("utf8");
            try {
              const parsed = JSON.parse(raw);
              if (parsed?.result?.ok) resolve(parsed.result.value);
              else reject(new Error(parsed?.result?.error?.message || `DSH RPC ${endpoint} failed (HTTP ${res.statusCode})`));
            } catch {
              reject(new Error(`Invalid RPC response from ${endpoint}: HTTP ${res.statusCode}`));
            }
          });
        }
      );
      req.setTimeout(30_000, () => req.destroy(new Error(`DSH RPC ${endpoint} timed out`)));
      req.on("error", reject);
      req.write(payload);
      req.end();
    });
  }

  async listPhoneDshSessions() {
    try {
      const sessionsSvc = this.ctx?.get?.("sessions");
      if (sessionsSvc && typeof sessionsSvc.list === "function") {
        return await sessionsSvc.list();
      }
    } catch {
      // Fall through to RPC.
    }
    try {
      const list = await this.callLocalDshRpc("session/list", []);
      return Array.isArray(list) ? list : list?.sessions ?? [];
    } catch {
      return [];
    }
  }

  async readPhoneDshSession(sessionId) {
    try {
      const sessionsSvc = this.ctx?.get?.("sessions");
      const session = sessionsSvc?.get?.(sessionId);
      if (session && typeof session.snapshotEvents === "function") {
        const events = session.snapshotEvents();
        return { sessionId, events: events.slice(-60) };
      }
    } catch {
      // Fall through.
    }
    const detail = await this.callLocalDshRpc("session/get", [{ sessionId }]);
    return { sessionId, detail };
  }

  async sendPromptToPhoneDsh({ sessionId, prompt, waitForReply = true }) {
    if (typeof prompt !== "string" || !prompt.trim()) {
      throw Object.assign(new Error("prompt is required"), { status: 400, code: "invalid_prompt" });
    }
    let targetSessionId = sessionId;
    if (!targetSessionId) {
      const created = await this.callLocalDshRpc("session/create", [{}]);
      targetSessionId = created?.id || created?.sessionId;
    }
    const response = await this.callLocalDshRpc("session/prompt", [
      { sessionId: targetSessionId, text: prompt.trim() },
    ]);
    return {
      ok: true,
      sessionId: targetSessionId,
      waitForReply,
      response,
    };
  }
}
