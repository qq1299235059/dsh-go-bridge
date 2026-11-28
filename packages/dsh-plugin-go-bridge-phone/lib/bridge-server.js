import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import http from "node:http";
import { runDeviceSelfCheck } from "./adb-shizuku-check.js";
import { resolveDshCookieSecret, signDshSessionCookie } from "./dsh-cookie.js";

const WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
/** Raised from 2MB to 16MB to handle high-resolution screenshots and multimodal tool payloads cleanly. */
export const MAX_BODY_BYTES = 16 * 1024 * 1024;

function isLoopbackAddr(addr) {
  return addr === "127.0.0.1" || addr === "::1" || addr === "::ffff:127.0.0.1";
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
    bindHost = "127.0.0.1",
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
    /** proxyToken -> { clientId, expiresAt } */
    this.proxyTokens = new Map();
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

  async refreshSelfCheck() {
    if (this.selfCheckPromise) return this.selfCheckPromise;
    this.selfCheckPromise = (async () => {
      this.lastSelfCheck = await runDeviceSelfCheck({
        dshPort: this.getDshPort(),
        bridgePort: this.port ?? this.preferredPort,
      });
      if (this.lastSelfCheck.deviceModel) {
        this.authStore.setDeviceName(this.lastSelfCheck.deviceModel);
      }
      this.broadcastToAuthorized({ type: "selfcheck_updated", selfCheck: this.lastSelfCheck });
      this.onStateChange?.();
      return this.lastSelfCheck;
    })().finally(() => {
      this.selfCheckPromise = null;
    });
    return this.selfCheckPromise;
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
    if (this.clientSockets.size === 0) {
      void this.toolProxy.endPhoneRun?.({ completion: "revoked" });
    }
    this.onStateChange?.();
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
        await this.refreshSelfCheck();
        return this.port;
      } catch (err) {
        lastErr = err;
        if (err?.code !== "EADDRINUSE") throw err;
      }
    }
    throw lastErr || new Error("Unable to bind loopback port for phone bridge");
  }

  async stop() {
    void this.toolProxy.endPhoneRun?.({ completion: "stopped" });
    for (const socks of this.clientSockets.values()) {
      for (const sock of socks) closeWsWithCode(sock, 1001, "Bridge stopping");
    }
    this.clientSockets.clear();
    this.proxyTokens.clear();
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
    if (isLoopbackAddr(this.bindHost) && !isLoopbackAddr(req.socket?.remoteAddress)) {
      return sendError(res, 403, "loopback_only", "Bridge accepts loopback connections only", { retryable: false });
    }

    const url = new URL(req.url || "/", `http://127.0.0.1:${this.port || 3089}`);
    const path = url.pathname;

    try {
      // 1. Unauthenticated discovery health
      if (path === "/bridge/v1/health" && req.method === "GET") {
        const forceRefresh = url.searchParams.get("refresh") === "1";
        await this.ensureFreshSelfCheck(forceRefresh ? 0 : 30_000);
        const secret = await resolveDshCookieSecret(this.ctx);
        const authModes = [];
        if (secret) authModes.push("direct-cookie");
        if (this.allowProxyFallback) authModes.push("proxy");
        return sendJson(res, 200, {
          v: 2,
          ok: true,
          bridgeInstanceId: this.authStore.bridgeInstanceId,
          deviceName: this.authStore.state.deviceName,
          pluginVersion: this.pluginVersion,
          dshOrigin: this.getDshOrigin?.() ?? null,
          dshPort: this.getDshPort(),
          bridgePort: this.port,
          bindHost: this.bindHost,
          authModes,
          pairingActive: Boolean(this.authStore.getActivePairing()),
          pairedClientsCount: this.authStore.state.clients.length,
          exposedToolsCount: this.toolProxy.listDefinitions().length,
          selfCheck: this.lastSelfCheck,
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
        return sendJson(res, 200, outcome.result);
      }

      // 4. Optional loopback proxy fallback route
      if (path.startsWith("/proxy/")) {
        return await this.handleProxyHttp(req, res, url);
      }

      // All remaining routes require a valid persistent Bearer auth token
      const client = this.requireAuth(req, res);
      if (!client) return;

      if (path === "/bridge/v1/selfcheck" && req.method === "POST") {
        const selfCheck = await this.refreshSelfCheck();
        return sendJson(res, 200, { ok: true, selfCheck });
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

      if (path === "/bridge/v1/llm/models" && req.method === "GET") {
        const models = await this.listPhoneLlmModels();
        return sendJson(res, 200, { models });
      }

      if (path === "/bridge/v1/llm/stream" && req.method === "POST") {
        const body = await readJsonBody(req);
        await this.handlePhoneLlmStream(req, res, body);
        return;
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
    if (isLoopbackAddr(this.bindHost) && !isLoopbackAddr(req.socket?.remoteAddress)) {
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
      this.onStateChange?.();

      sendWsText(socket, {
        type: "hello",
        bridgeInstanceId: this.authStore.bridgeInstanceId,
        clientId: client.clientId,
        toolsRev: String(this.toolProxy.rev),
        dshPort: this.getDshPort(),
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

  async listPhoneLlmModels() {
    const models = [];
    const seenIds = new Set();
    let firstMeta = null;
    try {
      const llm = this.ctx?.get?.("llm");
      if (llm && typeof llm.listProviders === "function") {
        const providers = await Promise.resolve(llm.listProviders());
        if (Array.isArray(providers)) {
          for (const p of providers) {
            if (!p || typeof p.id !== "string") continue;
            let list = [];
            try {
              if (typeof llm.listModels === "function") {
                list = (await Promise.resolve(llm.listModels(p.id))) || [];
              }
            } catch {
              list = [];
            }
            for (const m of list) {
              if (!m || typeof m.id !== "string") continue;
              const entryId = seenIds.has(m.id) ? `${p.id}/${m.id}` : m.id;
              seenIds.add(entryId);
              let resolved = null;
              if (typeof llm.resolveModelInfo === "function") {
                try {
                  resolved = await Promise.resolve(llm.resolveModelInfo(p.id, m.id));
                } catch {
                  resolved = null;
                }
              }
              const contextWindow =
                Number.isInteger(resolved?.context?.contextWindow) && resolved.context.contextWindow > 0
                  ? resolved.context.contextWindow
                  : Number.isInteger(m?.context?.contextWindow) && m.context.contextWindow > 0
                    ? m.context.contextWindow
                    : Number.isInteger(m?.contextWindow) && m.contextWindow > 0
                      ? m.contextWindow
                      : 131072;
              const defaultMaxTokens =
                Number.isSafeInteger(resolved?.defaultMaxTokens) && resolved.defaultMaxTokens > 0
                  ? resolved.defaultMaxTokens
                  : Number.isSafeInteger(m?.defaultMaxTokens) && m.defaultMaxTokens > 0
                    ? m.defaultMaxTokens
                    : undefined;
              const inputModalities = Array.isArray(resolved?.inputModalities)
                ? resolved.inputModalities
                : Array.isArray(m.inputModalities)
                  ? m.inputModalities
                  : undefined;
              const reasoning =
                resolved?.reasoning && Array.isArray(resolved.reasoning.efforts) && resolved.reasoning.efforts.length > 0
                  ? resolved.reasoning
                  : undefined;

              const entry = {
                id: entryId,
                name: resolved?.name || m.name || m.id,
                provider: p.id,
                modelId: m.id,
                contextWindow,
                ...(defaultMaxTokens !== undefined ? { defaultMaxTokens } : {}),
                ...(resolved?.description || m.description ? { description: resolved?.description || m.description } : {}),
                ...(inputModalities ? { inputModalities } : {}),
                ...(reasoning ? { reasoning } : {}),
              };
              if (!firstMeta) firstMeta = entry;
              models.push(entry);
            }
          }
        }
      }
    } catch {
      // Fallback below.
    }

    if (!seenIds.has("phone-default")) {
      models.push({
        id: "phone-default",
        name: "手机 dsh-Go 默认",
        contextWindow: firstMeta?.contextWindow ?? 131072,
        ...(firstMeta?.defaultMaxTokens !== undefined ? { defaultMaxTokens: firstMeta.defaultMaxTokens } : {}),
        ...(firstMeta?.inputModalities ? { inputModalities: firstMeta.inputModalities } : {}),
      });
    }
    return models;
  }

  async resolveLlmTarget(llm, requestedModel, requestedProvider) {
    if (requestedProvider && requestedModel && requestedModel !== "phone-default") {
      return { provider: requestedProvider, model: requestedModel };
    }
    const providers = (await Promise.resolve(llm.listProviders?.())) || [];
    let firstAvailable = null;
    for (const p of providers) {
      if (!p || typeof p.id !== "string") continue;
      let list = [];
      try {
        list = (await Promise.resolve(llm.listModels?.(p.id))) || [];
      } catch {
        list = [];
      }
      for (const m of list) {
        if (!m || typeof m.id !== "string") continue;
        if (!firstAvailable) firstAvailable = { provider: p.id, model: m.id };
        if (
          requestedModel &&
          (m.id === requestedModel || `${p.id}/${m.id}` === requestedModel || `${p.id}:${m.id}` === requestedModel)
        ) {
          return { provider: p.id, model: m.id };
        }
      }
    }
    if (requestedProvider && firstAvailable?.provider === requestedProvider) return firstAvailable;
    if (requestedModel === "phone-default" || !requestedModel) return firstAvailable;
    if (firstAvailable) return { provider: firstAvailable.provider, model: requestedModel };
    return null;
  }

  async handlePhoneLlmStream(req, res, body = {}) {
    res.writeHead(200, {
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    });

    let ended = false;
    const writeLine = (obj) => {
      if (ended || res.writableEnded) return;
      res.write(`${JSON.stringify(obj)}\n`);
    };
    const finishRes = () => {
      if (ended || res.writableEnded) return;
      ended = true;
      res.end();
    };

    const abortCtrl = new AbortController();
    const onClose = () => {
      if (!ended && !res.writableEnded) abortCtrl.abort(new Error("client_disconnected"));
    };
    if (typeof res.once === "function") res.once("close", onClose);
    else if (typeof req.once === "function") req.once("close", onClose);

    try {
      const llm = this.ctx?.get?.("llm");
      if (llm && typeof llm.stream === "function") {
        const target = await this.resolveLlmTarget(llm, body.model, body.provider);
        if (target) {
          const messages = normalizeCanonicalMessages(body);
          let sawFinish = false;
          for await (const chunk of llm.stream({
            provider: target.provider,
            model: target.model,
            messages,
            ...(body.maxTokens !== undefined ? { maxTokens: body.maxTokens } : {}),
            ...(body.temperature !== undefined ? { temperature: body.temperature } : {}),
            ...(body.reasoningEffort !== undefined ? { reasoningEffort: body.reasoningEffort } : {}),
            ...(Array.isArray(body.tools) ? { tools: body.tools } : {}),
            signal: abortCtrl.signal,
          })) {
            if (!chunk || typeof chunk !== "object") continue;
            if (chunk.type === "block-start") {
              writeLine({ type: "block-start", index: chunk.index, blockType: chunk.blockType });
            } else if (chunk.type === "text-delta") {
              writeLine({
                type: "text-delta",
                ...(typeof chunk.index === "number" ? { index: chunk.index } : {}),
                text: chunk.text || "",
              });
            } else if (chunk.type === "reasoning-delta") {
              writeLine({
                type: "reasoning-delta",
                ...(typeof chunk.index === "number" ? { index: chunk.index } : {}),
                text: chunk.text || "",
              });
            } else if (chunk.type === "tool-call-delta") {
              writeLine({
                type: "tool-call-delta",
                ...(typeof chunk.index === "number" ? { index: chunk.index } : {}),
                id: chunk.id,
                ...(chunk.name !== undefined ? { name: chunk.name } : {}),
                argumentsDelta: chunk.argumentsDelta || "",
              });
            } else if (chunk.type === "block-end") {
              writeLine({ type: "block-end", index: chunk.index, block: chunk.block });
            } else if (chunk.type === "usage") {
              writeLine({ type: "usage", usage: chunk.usage });
            } else if (chunk.type === "finish") {
              const reasonObj =
                typeof chunk.reason === "object" && chunk.reason !== null
                  ? chunk.reason
                  : { kind: typeof chunk.reason === "string" ? chunk.reason : "stop" };
              if (reasonObj.kind === "error") {
                writeLine({
                  type: "error",
                  code: reasonObj.failure?.code || "PHONE_LLM_ERROR",
                  message: reasonObj.failure?.message || "LLM stream error",
                });
              } else {
                writeLine({ type: "finish", reason: reasonObj });
              }
              sawFinish = true;
            }
          }
          if (!sawFinish) writeLine({ type: "finish", reason: { kind: "stop" } });
          finishRes();
          return;
        }
      }

      const promptText = extractPromptFromBody(body);
      const out = await this.sendPromptToPhoneDsh({
        sessionId: body.sessionId,
        prompt: promptText,
        waitForReply: true,
      });
      const respText = extractReplyText(out?.response);
      if (respText) {
        writeLine({ type: "text-delta", text: respText });
      }
      writeLine({ type: "finish", reason: { kind: "stop" } });
      finishRes();
    } catch (err) {
      writeLine({
        type: "error",
        message: err instanceof Error ? err.message : String(err),
      });
      finishRes();
    }
  }
}

function normalizeMessageContentBlocks(content) {
  if (Array.isArray(content)) {
    return content
      .map((block) => {
        if (typeof block === "string") return { type: "text", text: block };
        if (block && typeof block === "object") return block;
        return null;
      })
      .filter(Boolean);
  }
  if (typeof content === "string") {
    return content.length === 0 ? [] : [{ type: "text", text: content }];
  }
  if (content === undefined || content === null) return [];
  return [{ type: "text", text: String(content) }];
}

function normalizeCanonicalMessages(body) {
  const raw = Array.isArray(body?.messages)
    ? body.messages
    : [{ role: "user", content: [{ type: "text", text: String(body?.prompt || "") }] }];

  const out = [];
  let hasSystem = false;
  for (let i = 0; i < raw.length; i++) {
    const m = raw[i];
    if (!m || typeof m !== "object") continue;
    const role = typeof m.role === "string" ? m.role : "user";
    if (role === "system") hasSystem = true;
    const normalized = {
      ...m,
      id: typeof m.id === "string" && m.id ? m.id : `bridge_msg_${i}`,
      role,
      content: normalizeMessageContentBlocks(m.content),
    };
    if (!normalized.source) {
      normalized.source =
        role === "system"
          ? { kind: "system-prompt" }
          : role === "tool"
            ? { kind: "tool", callId: normalized.toolCallId || `call_${i}` }
            : role === "assistant"
              ? { kind: "model", provider: body.provider || "dsh-go-phone", model: body.model || "phone-default" }
              : { kind: "user" };
    }
    out.push(normalized);
  }

  if (!hasSystem && typeof body?.system === "string" && body.system.trim()) {
    out.unshift({
      id: "bridge_sys_0",
      role: "system",
      content: [{ type: "text", text: body.system }],
      source: { kind: "system-prompt" },
    });
  }
  return out;
}

function extractPromptFromBody(body) {
  if (typeof body?.prompt === "string" && body.prompt.trim()) return body.prompt.trim();
  const msgs = Array.isArray(body?.messages) ? body.messages : [];
  for (let i = msgs.length - 1; i >= 0; i--) {
    const m = msgs[i];
    if (!m || m.role !== "user") continue;
    if (typeof m.content === "string" && m.content.trim()) return m.content.trim();
    if (Array.isArray(m.content)) {
      const joined = m.content
        .filter((b) => b && b.type === "text" && typeof b.text === "string")
        .map((b) => b.text)
        .join("\n")
        .trim();
      if (joined) return joined;
    }
  }
  return "";
}

function extractReplyText(response) {
  if (typeof response === "string") return response;
  if (response && typeof response === "object") {
    if (typeof response.text === "string") return response.text;
    if (typeof response.content === "string") return response.content;
    if (Array.isArray(response.content)) {
      const joined = response.content
        .filter((b) => b && b.type === "text" && typeof b.text === "string")
        .map((b) => b.text)
        .join("");
      if (joined) return joined;
    }
    return JSON.stringify(response);
  }
  return "";
}
