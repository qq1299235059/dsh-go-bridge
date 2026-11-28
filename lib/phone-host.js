// packages/dsh-plugin-go-bridge-phone/lib/index.js
import { readFileSync as readFileSync3 } from "node:fs";

// packages/dsh-plugin-go-bridge-phone/lib/adb-shizuku-check.js
import { execFile } from "node:child_process";
import dgram from "node:dgram";
import { accessSync, constants, existsSync } from "node:fs";
import net from "node:net";
import { homedir, networkInterfaces } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
var execFileAsync = promisify(execFile);
var LAN_DISCOVERY_PORT = 41389;
function isPrivateLanIp(ip) {
  return ip.startsWith("192.168.") || ip.startsWith("10.") || /^172\.(1[6-9]|2\d|3[01])\./.test(ip);
}
function isVpnInterface(ifaceName, ip) {
  return /^(tun|tap|wg|tailscale|zt|utun)/i.test(ifaceName) || /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(ip);
}
function collectNetworkAddresses() {
  const ifaces = networkInterfaces();
  const lanIps = [];
  const vpnIps = [];
  for (const [name2, addrs] of Object.entries(ifaces)) {
    if (!Array.isArray(addrs)) continue;
    for (const addr of addrs) {
      if (addr.internal || addr.family !== "IPv4") continue;
      if (isVpnInterface(name2, addr.address)) {
        if (!vpnIps.includes(addr.address)) vpnIps.push(addr.address);
      } else if (isPrivateLanIp(addr.address)) {
        if (!lanIps.includes(addr.address)) lanIps.push(addr.address);
      }
    }
  }
  return { lanIps, vpnIps };
}
async function readAndroidProp(key) {
  const bin = existsSync("/system/bin/getprop") ? "/system/bin/getprop" : "getprop";
  try {
    const { stdout } = await execFileAsync(bin, [key], { encoding: "utf8", timeout: 1500 });
    return stdout.trim();
  } catch {
    return "";
  }
}
function probeLocalTcp(port, timeoutMs = 300) {
  return new Promise((resolve) => {
    const sock = net.connect({ host: "127.0.0.1", port });
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      sock.destroy();
      resolve(ok);
    };
    sock.setTimeout(timeoutMs, () => finish(false));
    sock.once("connect", () => finish(true));
    sock.once("error", () => finish(false));
  });
}
function findRishBinary() {
  const candidates = [
    process.env.DSH_BRIDGE_RISH_PATH || "",
    join(homedir(), ".local", "bin", "rish"),
    "/data/local/tmp/rish",
    "/sdcard/Download/rish",
    "/usr/local/bin/rish"
  ].filter(Boolean);
  for (const candidate of candidates) {
    try {
      accessSync(candidate, constants.X_OK);
      return candidate;
    } catch {
    }
  }
  return null;
}
async function runAdbShizukuSelfCheck({ dshPort = null, bridgePort = 3089 } = {}) {
  const { lanIps, vpnIps } = collectNetworkAddresses();
  const [adbdSvc, tcpPortStr, wifiGuid, usbState, model] = await Promise.all([
    readAndroidProp("init.svc.adbd"),
    readAndroidProp("service.adb.tcp.port"),
    readAndroidProp("persist.adb.wifi.guid"),
    readAndroidProp("sys.usb.state"),
    readAndroidProp("ro.product.model")
  ]);
  const parsedTcpPort = Number(tcpPortStr);
  const adbTcpPort = Number.isInteger(parsedTcpPort) && parsedTcpPort > 0 && parsedTcpPort <= 65535 ? parsedTcpPort : null;
  const adbTcpListening = await probeLocalTcp(adbTcpPort ?? 5555);
  const effectiveTcpPort = adbTcpPort ?? (adbTcpListening ? 5555 : null);
  const rishBin = findRishBinary();
  const phoneBridgePresent = existsSync("/var/lib/dsh-app/phone/bridge.json");
  let shizukuStatus = "unavailable";
  let shizukuDetail = "\u672A\u68C0\u6D4B\u5230 rish\uFF1B\u53EF\u4F7F\u7528 USB \u76F4\u8FDE\u6216 Android \u65E0\u7EBF\u8C03\u8BD5\u914D\u5BF9";
  if (rishBin) {
    shizukuStatus = "rish-ready";
    shizukuDetail = `\u5DF2\u68C0\u6D4B\u5230 Shizuku rish (${rishBin})\uFF0C\u652F\u6301\u4E00\u952E\u5F00\u542F\u65E0\u7EBF ADB (5555)`;
  } else if (phoneBridgePresent) {
    shizukuStatus = "detected-no-rish";
    shizukuDetail = "dsh-Go \u624B\u673A\u64CD\u63A7\u901A\u9053\u5DF2\u6302\u8F7D\uFF1B\u5982\u9700\u4E00\u952E\u5F00 5555 \u8BF7\u5C06 Shizuku rish \u653E\u5165 ~/.local/bin/rish\uFF0C\u6216\u76F4\u63A5\u7528\u7CFB\u7EDF\u65E0\u7EBF\u8C03\u8BD5/USB";
  }
  return {
    checkedAt: Date.now(),
    deviceModel: model || void 0,
    adbdRunning: adbdSvc === "running" || adbTcpListening,
    usbConnected: /adb/.test(usbState),
    adbTcpPort: effectiveTcpPort,
    adbTcpListening,
    wirelessDebugConfigured: Boolean(wifiGuid),
    lanIps,
    vpnIps,
    shizukuStatus,
    shizukuDetail,
    dshPort,
    bridgePort
  };
}
async function enableWirelessAdbViaShizuku(port = 5555) {
  const numPort = Number(port);
  if (!Number.isInteger(numPort) || numPort < 1024 || numPort > 65535) {
    return { ok: false, message: "\u7AEF\u53E3\u5FC5\u987B\u5728 1024-65535 \u4E4B\u95F4" };
  }
  const rishBin = findRishBinary();
  if (!rishBin) {
    return {
      ok: false,
      message: "\u5F53\u524D Linux \u73AF\u5883\u4E2D\u672A\u627E\u5230\u53EF\u6267\u884C rish\u3002\u8BF7\u5728 Shizuku App \u5BFC\u51FA rish \u5230 ~/.local/bin/rish\uFF0C\u6216\u5728 PC \u7AEF\u76F4\u63A5\u7528 USB \u4E00\u952E\u5207\u65E0\u7EBF / \u65E0\u7EBF\u8C03\u8BD5\u914D\u5BF9\u3002"
    };
  }
  try {
    const cmd = `setprop service.adb.tcp.port ${numPort} && stop adbd && start adbd`;
    await execFileAsync(rishBin, ["-c", cmd], { encoding: "utf8", timeout: 8e3 });
    await new Promise((r) => setTimeout(r, 900));
    const listening = await probeLocalTcp(numPort, 500);
    return {
      ok: listening,
      adbTcpPort: numPort,
      message: listening ? `\u5DF2\u901A\u8FC7 Shizuku \u6210\u529F\u5F00\u542F\u65E0\u7EBF ADB (\u7AEF\u53E3 ${numPort})` : `Shizuku \u547D\u4EE4\u5DF2\u6267\u884C\uFF0C\u4F46\u672A\u63A2\u6D4B\u5230 127.0.0.1:${numPort}\uFF0C\u8BF7\u68C0\u67E5 Shizuku \u662F\u5426\u5DF2\u6388\u6743`
    };
  } catch (err) {
    return {
      ok: false,
      message: `Shizuku \u6267\u884C\u5931\u8D25\uFF1A${err instanceof Error ? err.message : String(err)}`
    };
  }
}
function buildConnectUri({ code, selfCheck, bridgeInstanceId, deviceName, bridgePort }) {
  const params = new URLSearchParams();
  params.set("code", code);
  const hosts = [...selfCheck?.lanIps ?? [], ...selfCheck?.vpnIps ?? []];
  if (hosts.length > 0) params.set("hosts", hosts.join(","));
  if (selfCheck?.adbTcpPort) params.set("adbPort", String(selfCheck.adbTcpPort));
  if (bridgePort) params.set("bridgePort", String(bridgePort));
  if (bridgeInstanceId) params.set("id", bridgeInstanceId);
  if (deviceName) params.set("name", deviceName);
  return `dshbridge://pair?${params.toString()}`;
}
var LanBeaconBroadcaster = class {
  constructor(getPayload, intervalMs = 5e3) {
    this.getPayload = getPayload;
    this.intervalMs = intervalMs;
    this.socket = null;
    this.timer = null;
  }
  start() {
    if (this.timer) return;
    try {
      const sock = dgram.createSocket("udp4");
      sock.on("error", () => {
      });
      sock.bind(0, () => {
        try {
          sock.setBroadcast(true);
        } catch {
        }
        this.sendOnce();
      });
      this.socket = sock;
      this.timer = setInterval(() => this.sendOnce(), this.intervalMs);
      this.timer.unref?.();
    } catch {
      this.stop();
    }
  }
  sendOnce() {
    if (!this.socket) return;
    const payload = this.getPayload?.();
    if (!payload || !payload.lanIp) return;
    const msg = Buffer.from(
      JSON.stringify({
        type: "dsh-go-bridge-beacon",
        v: 1,
        bridgeInstanceId: payload.bridgeInstanceId,
        name: payload.name,
        lanIp: payload.lanIp,
        vpnIps: payload.vpnIps || [],
        adbTcpPort: payload.adbTcpPort ?? null,
        bridgePort: payload.bridgePort,
        dshPort: payload.dshPort
      }),
      "utf8"
    );
    const parts = payload.lanIp.split(".");
    const targets = ["255.255.255.255"];
    if (parts.length === 4) targets.unshift(`${parts[0]}.${parts[1]}.${parts[2]}.255`);
    for (const target of targets) {
      try {
        this.socket.send(msg, LAN_DISCOVERY_PORT, target);
      } catch {
      }
    }
  }
  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.socket) {
      try {
        this.socket.close();
      } catch {
      }
      this.socket = null;
    }
  }
};

// packages/dsh-plugin-go-bridge-phone/lib/auth-store.js
import { chmodSync, existsSync as existsSync2, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { createHash, randomBytes, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { homedir as homedir2, hostname } from "node:os";
import { dirname, join as join2 } from "node:path";
var CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
var CODE_TTL_MS = 10 * 60 * 1e3;
var MAX_FAILED_ATTEMPTS = 5;
var LOCKOUT_MS = 60 * 1e3;
function sha256Hex(value) {
  return createHash("sha256").update(value, "utf8").digest("hex");
}
function encodeBase64Url(buf) {
  return buf.toString("base64").replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/u, "");
}
function safeEqualText(a, b) {
  const ba = Buffer.from(String(a), "utf8");
  const bb = Buffer.from(String(b), "utf8");
  return ba.byteLength === bb.byteLength && timingSafeEqual(ba, bb);
}
function normalizeCode(raw) {
  const cleaned = String(raw ?? "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (cleaned.length !== 8) return null;
  return `${cleaned.slice(0, 4)}-${cleaned.slice(4)}`;
}
function defaultAuthStorePath() {
  const home = process.env.DSH_HOME?.trim() || join2(homedir2(), ".dsh");
  return join2(home, "dsh-go-pc-bridge", "auth.json");
}
var PhoneAuthStore = class {
  constructor(options = {}) {
    this.filePath = options.filePath ?? defaultAuthStorePath();
    this.tokenTtlDays = Number.isFinite(options.tokenTtlDays) ? Math.max(0, options.tokenTtlDays) : 0;
    this.deviceName = options.deviceName || process.env.DSH_GO_DEVICE_NAME || hostname() || "Android dsh-Go";
    this.onChange = typeof options.onChange === "function" ? options.onChange : null;
    this.onRevoke = typeof options.onRevoke === "function" ? options.onRevoke : null;
    this.state = this.loadOrInit();
    this.activePairing = null;
    this.failedAttempts = 0;
    this.lockedUntil = 0;
  }
  get bridgeInstanceId() {
    return this.state.bridgeInstanceId;
  }
  loadOrInit() {
    if (existsSync2(this.filePath)) {
      try {
        const parsed = JSON.parse(readFileSync(this.filePath, "utf8"));
        if (parsed && parsed.v === 1 && typeof parsed.bridgeInstanceId === "string" && parsed.bridgeInstanceId) {
          return {
            v: 1,
            bridgeInstanceId: parsed.bridgeInstanceId,
            deviceName: typeof parsed.deviceName === "string" && parsed.deviceName ? parsed.deviceName : this.deviceName,
            clients: Array.isArray(parsed.clients) ? parsed.clients : []
          };
        }
      } catch {
      }
    }
    const fresh = {
      v: 1,
      bridgeInstanceId: randomUUID(),
      deviceName: this.deviceName,
      clients: []
    };
    this.persist(fresh);
    return fresh;
  }
  persist(nextState = this.state) {
    const dir = dirname(this.filePath);
    mkdirSync(dir, { recursive: true, mode: 448 });
    const tmp = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
    writeFileSync(tmp, JSON.stringify(nextState, null, 2) + "\n", { encoding: "utf8", mode: 384 });
    try {
      chmodSync(tmp, 384);
    } catch {
    }
    renameSync(tmp, this.filePath);
  }
  setDeviceName(name2) {
    if (typeof name2 === "string" && name2.trim()) {
      this.state.deviceName = name2.trim().slice(0, 64);
      this.persist();
    }
  }
  /** Generate a fresh strict single-use 8-char pairing code. */
  generatePairingCode(now = Date.now(), ttlMs = CODE_TTL_MS) {
    let chars = "";
    for (let i = 0; i < 8; i++) {
      chars += CODE_ALPHABET[randomInt(0, CODE_ALPHABET.length)];
    }
    const code = `${chars.slice(0, 4)}-${chars.slice(4)}`;
    this.activePairing = {
      code,
      createdAt: now,
      expiresAt: now + ttlMs
    };
    this.failedAttempts = 0;
    this.lockedUntil = 0;
    this.onChange?.();
    return { ...this.activePairing };
  }
  getActivePairing(now = Date.now()) {
    if (!this.activePairing) return null;
    if (now >= this.activePairing.expiresAt) {
      this.activePairing = null;
      return null;
    }
    return { ...this.activePairing };
  }
  /**
   * Atomically validate and consume the one-time pairing code.
   * On success, destroys the code immediately and persists a hashed reusable auth token.
   */
  consumePairingCode(rawCode, meta = {}, now = Date.now()) {
    if (now < this.lockedUntil) {
      const waitSec = Math.ceil((this.lockedUntil - now) / 1e3);
      return { ok: false, status: 429, code: "pairing_locked", message: `\u914D\u5BF9\u5931\u8D25\u6B21\u6570\u8FC7\u591A\uFF0C\u8BF7\u5728 ${waitSec} \u79D2\u540E\u91CD\u65B0\u751F\u6210\u914D\u5BF9\u7801` };
    }
    const active = this.getActivePairing(now);
    if (!active) {
      return { ok: false, status: 400, code: "pairing_not_active", message: "\u624B\u673A\u7AEF\u5C1A\u672A\u751F\u6210\u4E00\u6B21\u6027\u914D\u5BF9\u7801\u6216\u5DF2\u8FC7\u671F\uFF0C\u8BF7\u5728 dsh-Go\u300CPC \u6865\u63A5\u300D\u9762\u677F\u70B9\u51FB\u751F\u6210" };
    }
    const normalized = normalizeCode(rawCode);
    if (!normalized || !safeEqualText(normalized, active.code)) {
      this.failedAttempts++;
      if (this.failedAttempts >= MAX_FAILED_ATTEMPTS) {
        this.activePairing = null;
        this.lockedUntil = now + LOCKOUT_MS;
        this.onChange?.();
        return { ok: false, status: 429, code: "pairing_locked", message: "\u8FDE\u7EED\u8F93\u9519 5 \u6B21\uFF0C\u5F53\u524D\u914D\u5BF9\u7801\u5DF2\u4F5C\u5E9F\u5E76\u9501\u5B9A 60 \u79D2" };
      }
      return {
        ok: false,
        status: 401,
        code: "invalid_pairing_code",
        message: `\u4E00\u6B21\u6027\u914D\u5BF9\u7801\u4E0D\u6B63\u786E\uFF08\u5269\u4F59 ${MAX_FAILED_ATTEMPTS - this.failedAttempts} \u6B21\u673A\u4F1A\uFF09`
      };
    }
    this.activePairing = null;
    this.failedAttempts = 0;
    const clientId = `pc_${randomBytes(6).toString("hex")}`;
    const clientToken = `dshgb_v1_${encodeBase64Url(randomBytes(32))}`;
    const tokenHash = sha256Hex(clientToken);
    const expiresAt = this.tokenTtlDays > 0 ? now + this.tokenTtlDays * 24 * 60 * 60 * 1e3 : null;
    const record = {
      clientId,
      clientName: String(meta.clientName || "PC DSH").trim().slice(0, 64) || "PC DSH",
      platform: String(meta.platform || "unknown").trim().slice(0, 32) || "unknown",
      tokenHash,
      createdAt: now,
      expiresAt,
      lastUsedAt: now,
      lastTransport: String(meta.transport || "adb").slice(0, 32)
    };
    this.state.clients.push(record);
    this.persist();
    this.onChange?.();
    return {
      ok: true,
      result: {
        bridgeInstanceId: this.state.bridgeInstanceId,
        deviceName: this.state.deviceName,
        clientId,
        clientToken,
        createdAt: now,
        expiresAt
      }
    };
  }
  /** Verify a persistent Bearer token; updates `lastUsedAt` and rejects expired/revoked tokens. */
  verifyToken(rawToken, now = Date.now()) {
    if (typeof rawToken !== "string" || !rawToken.startsWith("dshgb_v1_")) return null;
    const candidateHash = sha256Hex(rawToken);
    let matched = null;
    for (const rec of this.state.clients) {
      if (typeof rec.tokenHash === "string" && safeEqualText(rec.tokenHash, candidateHash)) {
        matched = rec;
        break;
      }
    }
    if (!matched) return null;
    if (matched.expiresAt !== null && now >= matched.expiresAt) {
      this.revokeClient(matched.clientId);
      return null;
    }
    if (now - (matched.lastUsedAt || 0) >= 3e4) {
      matched.lastUsedAt = now;
      this.persist();
    } else {
      matched.lastUsedAt = now;
    }
    return {
      clientId: matched.clientId,
      clientName: matched.clientName,
      platform: matched.platform,
      createdAt: matched.createdAt,
      expiresAt: matched.expiresAt,
      lastUsedAt: matched.lastUsedAt,
      lastTransport: matched.lastTransport
    };
  }
  revokeClient(clientId) {
    const before = this.state.clients.length;
    this.state.clients = this.state.clients.filter((c) => c.clientId !== clientId);
    if (this.state.clients.length === before) return false;
    this.persist();
    this.onRevoke?.([clientId]);
    this.onChange?.();
    return true;
  }
  revokeAll() {
    const ids = this.state.clients.map((c) => c.clientId);
    if (ids.length === 0) return 0;
    this.state.clients = [];
    this.persist();
    this.onRevoke?.(ids);
    this.onChange?.();
    return ids.length;
  }
  listClients(onlineClientIds = /* @__PURE__ */ new Set()) {
    return this.state.clients.map((c) => ({
      clientId: c.clientId,
      clientName: c.clientName,
      platform: c.platform,
      createdAt: c.createdAt,
      expiresAt: c.expiresAt,
      lastUsedAt: c.lastUsedAt,
      lastTransport: c.lastTransport,
      online: onlineClientIds.has(c.clientId)
    }));
  }
};

// packages/dsh-plugin-go-bridge-phone/lib/bridge-server.js
import { createHash as createHash3, randomBytes as randomBytes3, timingSafeEqual as timingSafeEqual3 } from "node:crypto";
import http from "node:http";

// packages/dsh-plugin-go-bridge-phone/lib/dsh-cookie.js
import { createHash as createHash2, createHmac, randomBytes as randomBytes2, timingSafeEqual as timingSafeEqual2 } from "node:crypto";
import { existsSync as existsSync3, readFileSync as readFileSync2 } from "node:fs";
import { homedir as homedir3 } from "node:os";
import { join as join3 } from "node:path";
var AUTH_RECORD_KEY = "client-connection/browser-session";
var COOKIE_PREFIX = "dsh-auth-";
var DEFAULT_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1e3;
var ORIGINAL = Symbol.for("cordis.original");
var INTERNAL_HEADER = "x-dsh-go-pc-bridge-internal";
function encodeBase64Url2(buf) {
  return Buffer.from(buf).toString("base64").replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/u, "");
}
function decodeBase64Url(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]+$/.test(value)) return null;
  const padding = "=".repeat((4 - value.length % 4) % 4);
  const decoded = Buffer.from(value.replaceAll("-", "+").replaceAll("_", "/") + padding, "base64");
  return encodeBase64Url2(decoded) === value ? decoded : null;
}
function dshCookieName(authority) {
  return COOKIE_PREFIX + encodeBase64Url2(createHash2("sha256").update(authority).digest());
}
function signDshSessionCookie(secretBytes, authority, now = Date.now(), maxAgeMs = DEFAULT_MAX_AGE_MS) {
  const payload = {
    version: 1,
    authority,
    issuedAt: now,
    expiresAt: now + maxAgeMs
  };
  const body = encodeBase64Url2(Buffer.from(JSON.stringify(payload), "utf8"));
  const sig = createHmac("sha256", secretBytes).update(body).digest();
  return {
    name: dshCookieName(authority),
    value: `v1.${body}.${encodeBase64Url2(sig)}`,
    authority,
    expiresAt: payload.expiresAt
  };
}
async function resolveDshCookieSecret(ctx) {
  try {
    const credentials = ctx?.get?.("credentials");
    if (credentials && typeof credentials.readRecord === "function") {
      const record = await credentials.readRecord(AUTH_RECORD_KEY);
      const raw = record?.payload?.secret;
      const decoded = decodeBase64Url(raw);
      if (decoded && decoded.byteLength === 32) return decoded;
    }
  } catch {
  }
  try {
    const home = process.env.DSH_HOME?.trim() || join3(homedir3(), ".dsh");
    const credFile = join3(home, ".credentials.yaml");
    if (existsSync3(credFile)) {
      const text = readFileSync2(credFile, "utf8");
      const sectionIdx = text.indexOf("client-connection/browser-session");
      if (sectionIdx >= 0) {
        const snippet = text.slice(sectionIdx, sectionIdx + 500);
        const match = /secret:\s*['"]?([A-Za-z0-9_-]{40,50})['"]?/.exec(snippet);
        if (match) {
          const decoded = decodeBase64Url(match[1]);
          if (decoded && decoded.byteLength === 32) return decoded;
        }
      }
    }
  } catch {
  }
  return null;
}
function installLoopbackProxyGuardHook(ctx) {
  const internalSecret = encodeBase64Url2(randomBytes2(32));
  const internalBytes = Buffer.from(internalSecret, "utf8");
  let disposeFn = () => {
  };
  const attach = (connection) => {
    const rawConn = connection?.[ORIGINAL] ?? connection;
    if (!rawConn || typeof rawConn.requestRejection !== "function") return;
    const orig = rawConn.requestRejection.bind(rawConn);
    const wrapped = (req) => {
      const remoteAddr = req?.socket?.remoteAddress;
      const isLoopback = remoteAddr === "127.0.0.1" || remoteAddr === "::1" || remoteAddr === "::ffff:127.0.0.1";
      const headerVal = req?.headers?.[INTERNAL_HEADER];
      if (isLoopback && typeof headerVal === "string") {
        const actual = Buffer.from(headerVal, "utf8");
        if (actual.byteLength === internalBytes.byteLength && timingSafeEqual2(actual, internalBytes)) {
          return void 0;
        }
      }
      return orig(req);
    };
    rawConn.requestRejection = wrapped;
    disposeFn = () => {
      if (rawConn.requestRejection === wrapped) {
        rawConn.requestRejection = orig;
      }
    };
  };
  const existing = ctx?.get?.("connection");
  if (existing) attach(existing);
  return {
    headerName: INTERNAL_HEADER,
    headerValue: internalSecret,
    attach,
    dispose: () => disposeFn()
  };
}

// packages/dsh-plugin-go-bridge-phone/lib/bridge-server.js
var WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
var MAX_BODY_BYTES = 2 * 1024 * 1024;
function isLoopbackAddr(addr) {
  return addr === "127.0.0.1" || addr === "::1" || addr === "::ffff:127.0.0.1";
}
function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "content-length": Buffer.byteLength(body)
  });
  res.end(body);
}
function readJsonBody(req, limit = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (c) => {
      size += c.length;
      if (size > limit) {
        req.destroy();
        reject(Object.assign(new Error("Request body too large"), { status: 413, code: "too_large" }));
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
        reject(Object.assign(new Error("Invalid JSON body"), { status: 400, code: "bad_json" }));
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
    header = Buffer.from([128 | opcode, len]);
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 128 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 128 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payloadBuf]);
}
function sendWsText(socket, obj) {
  if (socket.destroyed || !socket.writable) return;
  try {
    socket.write(encodeWsFrame(1, Buffer.from(JSON.stringify(obj), "utf8")));
  } catch {
  }
}
function closeWsWithCode(socket, code = 1e3, reason = "") {
  if (socket.destroyed || !socket.writable) return;
  try {
    const reasonBuf = Buffer.from(reason, "utf8").subarray(0, 120);
    const payload = Buffer.alloc(2 + reasonBuf.byteLength);
    payload.writeUInt16BE(code, 0);
    reasonBuf.copy(payload, 2);
    socket.end(encodeWsFrame(8, payload));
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
      const opcode = b0 & 15;
      const masked = (b1 & 128) !== 0;
      let len = b1 & 127;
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
      if (opcode === 8) {
        closeWsWithCode(socket, 1e3);
        return;
      }
      if (opcode === 9) {
        socket.write(encodeWsFrame(10, payload));
        continue;
      }
      if (opcode === 1) {
        onMessage(payload.toString("utf8"));
      }
    }
  });
  socket.on("close", onClose);
  socket.on("error", onClose);
}
var PhoneBridgeServer = class {
  constructor({
    ctx,
    authStore,
    toolProxy,
    proxyHook,
    pluginVersion = "0.1.0",
    preferredPort = 3089,
    allowProxyFallback = true,
    getDshOrigin,
    onStateChange
  }) {
    this.ctx = ctx;
    this.authStore = authStore;
    this.toolProxy = toolProxy;
    this.proxyHook = proxyHook;
    this.pluginVersion = pluginVersion;
    this.preferredPort = preferredPort;
    this.allowProxyFallback = allowProxyFallback;
    this.getDshOrigin = getDshOrigin;
    this.onStateChange = onStateChange;
    this.server = null;
    this.port = null;
    this.lastSelfCheck = null;
    this.clientSockets = /* @__PURE__ */ new Map();
    this.proxyTokens = /* @__PURE__ */ new Map();
  }
  getOnlineClientIds() {
    const online = /* @__PURE__ */ new Set();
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
    this.lastSelfCheck = await runAdbShizukuSelfCheck({
      dshPort: this.getDshPort(),
      bridgePort: this.port ?? this.preferredPort
    });
    if (this.lastSelfCheck.deviceModel) {
      this.authStore.setDeviceName(this.lastSelfCheck.deviceModel);
    }
    this.broadcastToAuthorized({ type: "selfcheck_updated", selfCheck: this.lastSelfCheck });
    this.onStateChange?.();
    return this.lastSelfCheck;
  }
  broadcastToAuthorized(eventObj) {
    for (const socks of this.clientSockets.values()) {
      for (const sock of socks) sendWsText(sock, eventObj);
    }
  }
  /** Immediately kick every active socket and proxy grant belonging to revoked client(s). */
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
    const candidates = this.preferredPort === 0 ? [0] : Array.from({ length: 11 }, (_, i) => this.preferredPort + i);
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
          srv.listen(candidate, "127.0.0.1");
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
      sendJson(res, 401, {
        error: { code: "token_invalid_or_revoked", message: "\u6388\u6743\u4EE4\u724C\u65E0\u6548\u3001\u5DF2\u8FC7\u671F\u6216\u5DF2\u5728\u624B\u673A\u7AEF\u64A4\u9500\uFF0C\u8BF7\u91CD\u65B0\u914D\u5BF9" }
      });
      return null;
    }
    return client;
  }
  async handleHttp(req, res) {
    if (!isLoopbackAddr(req.socket?.remoteAddress)) {
      return sendJson(res, 403, { error: { code: "loopback_only", message: "Bridge accepts loopback connections only" } });
    }
    const url = new URL(req.url || "/", `http://127.0.0.1:${this.port || 3089}`);
    const path = url.pathname;
    try {
      if (path === "/bridge/v1/health" && req.method === "GET") {
        const secret = await resolveDshCookieSecret(this.ctx);
        const authModes = [];
        if (secret) authModes.push("direct-cookie");
        if (this.allowProxyFallback) authModes.push("proxy");
        return sendJson(res, 200, {
          v: 1,
          ok: true,
          bridgeInstanceId: this.authStore.bridgeInstanceId,
          deviceName: this.authStore.state.deviceName,
          pluginVersion: this.pluginVersion,
          dshOrigin: this.getDshOrigin?.() ?? null,
          dshPort: this.getDshPort(),
          bridgePort: this.port,
          authModes,
          pairingActive: Boolean(this.authStore.getActivePairing()),
          pairedClientsCount: this.authStore.state.clients.length,
          exposedToolsCount: this.toolProxy.listDefinitions().length,
          selfCheck: this.lastSelfCheck
        });
      }
      if (path === "/bridge/v1/pair" && req.method === "POST") {
        const body = await readJsonBody(req);
        const outcome = this.authStore.consumePairingCode(body.code, {
          clientName: body.clientName,
          platform: body.platform,
          transport: body.transport || "adb"
        });
        if (!outcome.ok) {
          return sendJson(res, outcome.status, { error: { code: outcome.code, message: outcome.message } });
        }
        return sendJson(res, 200, outcome.result);
      }
      if (path.startsWith("/proxy/")) {
        return await this.handleProxyHttp(req, res, url);
      }
      const client = this.requireAuth(req, res);
      if (!client) return;
      if (path === "/bridge/v1/selfcheck" && req.method === "POST") {
        const selfCheck = await this.refreshSelfCheck();
        return sendJson(res, 200, { ok: true, selfCheck });
      }
      if (path === "/bridge/v1/shizuku/enable-tcpip" && req.method === "POST") {
        const body = await readJsonBody(req);
        const result = await enableWirelessAdbViaShizuku(body.port ?? 5555);
        await this.refreshSelfCheck();
        return sendJson(res, result.ok ? 200 : 400, result);
      }
      if (path === "/bridge/v1/session" && req.method === "POST") {
        const body = await readJsonBody(req);
        const dshPort = this.getDshPort();
        const authority = typeof body.authority === "string" && body.authority.trim() ? body.authority.trim() : `127.0.0.1:${dshPort || 3080}`;
        const secret = await resolveDshCookieSecret(this.ctx);
        if (secret && dshPort) {
          const cookie = signDshSessionCookie(secret, authority);
          return sendJson(res, 200, {
            mode: "direct-cookie",
            dshPort,
            cookie,
            expiresAt: cookie.expiresAt
          });
        }
        if (this.allowProxyFallback) {
          const proxyToken = randomBytes3(24).toString("base64url");
          const expiresAt = Date.now() + 24 * 60 * 60 * 1e3;
          this.proxyTokens.set(proxyToken, { clientId: client.clientId, expiresAt });
          return sendJson(res, 200, {
            mode: "proxy",
            dshPort,
            proxyToken,
            expiresAt
          });
        }
        return sendJson(res, 503, { error: { code: "dsh_unavailable", message: "\u624B\u673A\u7AEF dsh web \u5C1A\u672A\u5C31\u7EEA" } });
      }
      if (path === "/bridge/v1/tools" && req.method === "GET") {
        return sendJson(res, 200, this.toolProxy.listToolsPayload());
      }
      if (path === "/bridge/v1/tools/execute" && req.method === "POST") {
        const body = await readJsonBody(req);
        const abortCtrl = new AbortController();
        req.once("close", () => {
          if (!res.writableEnded) abortCtrl.abort(new Error("client_disconnected"));
        });
        const result = await this.toolProxy.executeTool(body.name, body.args, {
          callId: body.callId,
          signal: abortCtrl.signal
        });
        return sendJson(res, 200, result);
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
      return sendJson(res, 404, { error: { code: "not_found", message: `Unknown route: ${path}` } });
    } catch (err) {
      const status = typeof err?.status === "number" ? err.status : 500;
      const code = typeof err?.code === "string" ? err.code : "internal_error";
      return sendJson(res, status, { error: { code, message: err instanceof Error ? err.message : String(err) } });
    }
  }
  handleUpgrade(req, socket, head) {
    if (!isLoopbackAddr(req.socket?.remoteAddress)) {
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
      const accept = createHash3("sha1").update(key + WS_GUID).digest("base64");
      socket.write(
        `HTTP/1.1 101 Switching Protocols\r
Upgrade: websocket\r
Connection: Upgrade\r
Sec-WebSocket-Accept: ${accept}\r
\r
`
      );
      let set = this.clientSockets.get(client.clientId);
      if (!set) {
        set = /* @__PURE__ */ new Set();
        this.clientSockets.set(client.clientId, set);
      }
      set.add(socket);
      this.onStateChange?.();
      sendWsText(socket, {
        type: "hello",
        bridgeInstanceId: this.authStore.bridgeInstanceId,
        clientId: client.clientId,
        toolsRev: String(this.toolProxy.rev),
        dshPort: this.getDshPort()
      });
      const cleanup = () => {
        const s = this.clientSockets.get(client.clientId);
        if (s) {
          s.delete(socket);
          if (s.size === 0) this.clientSockets.delete(client.clientId);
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
      if (a.byteLength === b.byteLength && timingSafeEqual3(a, b)) {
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
      return sendJson(res, 401, { error: { code: "proxy_unauthorized", message: "Invalid or revoked proxy session" } });
    }
    const origin = this.getDshOrigin?.();
    if (!origin) return sendJson(res, 503, { error: { code: "dsh_unavailable", message: "DSH origin unavailable" } });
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
        headers
      },
      (upRes) => {
        res.writeHead(upRes.statusCode || 502, upRes.headers);
        upRes.pipe(res);
      }
    );
    upReq.on("error", (err) => {
      if (!res.headersSent) sendJson(res, 502, { error: { code: "proxy_error", message: err.message } });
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
      headers
    });
    upReq.on("upgrade", (upRes, upSock, upHead) => {
      let resp = `HTTP/1.1 101 Switching Protocols\r
`;
      for (const [k, v] of Object.entries(upRes.headers)) {
        if (Array.isArray(v)) {
          for (const item of v) resp += `${k}: ${item}\r
`;
        } else if (v !== void 0) {
          resp += `${k}: ${v}\r
`;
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
    if (!origin) throw Object.assign(new Error("DSH Web server not ready"), { status: 503, code: "dsh_unavailable" });
    const targetUrl = new URL(origin);
    const secret = await resolveDshCookieSecret(this.ctx);
    const headers = {
      host: targetUrl.host,
      "content-type": "application/json; charset=utf-8"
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
        payload: { args }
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
          headers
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
      req.setTimeout(3e4, () => req.destroy(new Error(`DSH RPC ${endpoint} timed out`)));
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
      { sessionId: targetSessionId, text: prompt.trim() }
    ]);
    return {
      ok: true,
      sessionId: targetSessionId,
      waitForReply,
      response
    };
  }
};

// packages/dsh-plugin-go-bridge-phone/lib/native-ui.js
function formatRelativeTime(ts, zh) {
  if (!ts) return zh ? "\u4ECE\u672A" : "Never";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1e3));
  if (diffSec < 60) return zh ? "\u521A\u521A" : "Just now";
  if (diffSec < 3600) return zh ? `${Math.floor(diffSec / 60)} \u5206\u949F\u524D` : `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return zh ? `${Math.floor(diffSec / 3600)} \u5C0F\u65F6\u524D` : `${Math.floor(diffSec / 3600)}h ago`;
  return zh ? `${Math.floor(diffSec / 86400)} \u5929\u524D` : `${Math.floor(diffSec / 86400)}d ago`;
}
function buildPanelView(caps) {
  const zh = !String(caps?.locale || "zh").startsWith("en");
  return {
    type: "stack",
    children: [
      {
        type: "row",
        children: [
          { type: "metric", label: zh ? "\u5DF2\u6388\u6743\u7535\u8111" : "Authorized PCs", value: { $: "data.authorizedCount" } },
          { type: "metric", label: zh ? "\u5728\u7EBF\u8FDE\u63A5" : "Online", value: { $: "data.onlineCount" } },
          { type: "metric", label: zh ? "\u5171\u4EAB\u5DE5\u5177" : "Tools", value: { $: "data.toolsCount" } }
        ]
      },
      {
        type: "text",
        text: zh ? "\u4E00\u6B21\u6027\u914D\u5BF9\u6388\u6743" : "One-Time Pairing",
        tone: "muted"
      },
      {
        type: "keyValue",
        items: [
          [zh ? "\u4E00\u6B21\u6027\u914D\u5BF9\u7801" : "Pairing Code", { $: "data.pairingCodeDisplay" }],
          [zh ? "\u5269\u4F59\u6709\u6548" : "Code TTL", { $: "data.pairingTtl" }],
          [zh ? "\u6865\u63A5\u7AEF\u53E3" : "Bridge Port", { $: "data.bridgePort" }]
        ]
      },
      {
        type: "actions",
        items: [
          { label: zh ? "\u751F\u6210\u914D\u5BF9\u7801" : "New Code", icon: "qr", action: "generate-code" },
          { label: zh ? "\u590D\u5236\u53E3\u4EE4" : "Copy URI", icon: "copy", action: "copy-uri" }
        ]
      },
      {
        type: "text",
        text: zh ? "ADB \u4E0E Shizuku \u81EA\u68C0" : "ADB & Shizuku Self-Check",
        tone: "muted"
      },
      {
        type: "keyValue",
        items: [
          [zh ? "Wi-Fi IP" : "LAN IP", { $: "data.lanIp" }],
          [zh ? "\u8DE8\u7F51 IP" : "VPN IP", { $: "data.vpnIp" }],
          [zh ? "ADB \u72B6\u6001" : "ADB Status", { $: "data.adbSummary" }],
          [zh ? "Shizuku" : "Shizuku", { $: "data.shizukuSummary" }]
        ]
      },
      {
        type: "actions",
        items: [
          { label: zh ? "\u5237\u65B0\u81EA\u68C0" : "Recheck", icon: "refresh", action: "refresh-check" },
          { label: zh ? "Shizuku \u5F00\u65E0\u7EBF ADB" : "Enable Wi-Fi ADB", icon: "bolt", action: "shizuku-tcpip" }
        ]
      },
      {
        type: "text",
        text: zh ? "\u5DF2\u6388\u6743\u8BBE\u5907\uFF08\u70B9\u51FB\u5355\u884C\u64A4\u9500\u6388\u6743\uFF09" : "Authorized Devices (tap to revoke)",
        tone: "muted"
      },
      {
        type: "list",
        items: { $: "data.clients" }
      },
      {
        type: "actions",
        items: [{ label: zh ? "\u64A4\u9500\u5168\u90E8\u6388\u6743" : "Revoke All", icon: "delete", action: "revoke-all" }]
      }
    ]
  };
}
function buildPanelData({ authStore, bridgeServer, toolProxy, locale }) {
  const zh = !String(locale || "zh").startsWith("en");
  const onlineSet = bridgeServer.getOnlineClientIds();
  const clients = authStore.listClients(onlineSet);
  const pairing = authStore.getActivePairing();
  const sc = bridgeServer.lastSelfCheck;
  let pairingTtl = zh ? "\u672A\u751F\u6210" : "Inactive";
  if (pairing) {
    const leftMin = Math.max(1, Math.ceil((pairing.expiresAt - Date.now()) / 6e4));
    pairingTtl = zh ? `\u7EA6 ${leftMin} \u5206\u949F` : `~${leftMin}m`;
  }
  let adbSummary = zh ? "\u68C0\u6D4B\u4E2D" : "Checking";
  if (sc) {
    if (sc.adbTcpListening) adbSummary = zh ? `\u65E0\u7EBF TCP \u5C31\u7EEA (:${sc.adbTcpPort || 5555})` : `TCP ready (:${sc.adbTcpPort || 5555})`;
    else if (sc.usbConnected) adbSummary = zh ? "USB \u8C03\u8BD5\u5DF2\u8FDE\u63A5" : "USB ADB connected";
    else if (sc.adbdRunning) adbSummary = zh ? "adbd \u8FD0\u884C\u4E2D" : "adbd running";
    else adbSummary = zh ? "\u672A\u5F00\u542F\u8C03\u8BD5" : "ADB inactive";
  }
  const shizukuSummary = !sc ? zh ? "\u68C0\u6D4B\u4E2D" : "Checking" : sc.shizukuStatus === "rish-ready" ? zh ? "Shizuku rish \u5C31\u7EEA" : "Shizuku rish ready" : sc.shizukuStatus === "detected-no-rish" ? zh ? "\u624B\u673A\u64CD\u63A7\u5DF2\u6302\u8F7D (\u672A\u914D\u7F6E rish)" : "Phone bridge active (no rish)" : zh ? "\u672A\u68C0\u6D4B\u5230 rish" : "rish not detected";
  return {
    authorizedCount: String(clients.length),
    onlineCount: String(onlineSet.size),
    toolsCount: String(toolProxy.listDefinitions().length),
    pairingCodeDisplay: pairing ? pairing.code : zh ? "\u70B9\u51FB\u4E0B\u65B9\u751F\u6210" : "Tap New Code",
    pairingTtl,
    bridgePort: `127.0.0.1:${bridgeServer.port ?? bridgeServer.preferredPort}`,
    lanIp: sc?.lanIps?.length ? sc.lanIps.join(", ") : zh ? "\u65E0 Wi-Fi" : "No Wi-Fi",
    vpnIp: sc?.vpnIps?.length ? sc.vpnIps.join(", ") : zh ? "\u672A\u68C0\u6D4B\u5230" : "None",
    adbSummary,
    shizukuSummary,
    clients: clients.map((c) => ({
      title: `${c.clientName} (${c.platform})`,
      subtitle: `${c.online ? zh ? "\u5728\u7EBF" : "Online" : zh ? "\u79BB\u7EBF" : "Offline"} \xB7 ${formatRelativeTime(c.lastUsedAt, zh)}`,
      trailing: zh ? "\u64A4\u9500" : "Revoke",
      icon: "computer",
      action: { id: "revoke-client", args: { clientId: c.clientId } }
    }))
  };
}
function registerDshGoNativeUi(ctx, { authStore, bridgeServer, toolProxy }) {
  const subscribers = /* @__PURE__ */ new Set();
  const notifyAll = () => {
    for (const fn of subscribers) {
      try {
        fn();
      } catch {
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
      data: (_scope, emit, caps) => watch(() => emit(buildPanelData({ authStore, bridgeServer, toolProxy, locale: caps?.locale }))),
      actions: {
        "generate-code": (_scope, event) => {
          const zh = !String(event?.locale || "zh").startsWith("en");
          const created = authStore.generatePairingCode();
          notifyAll();
          return [
            { type: "copy", text: created.code },
            { type: "toast", text: zh ? `\u4E00\u6B21\u6027\u914D\u5BF9\u7801\u5DF2\u751F\u6210\u5E76\u590D\u5236\uFF1A${created.code}` : `Code generated & copied: ${created.code}` }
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
            bridgePort: bridgeServer.port ?? bridgeServer.preferredPort
          });
          notifyAll();
          return [
            { type: "copy", text: uri },
            { type: "toast", text: zh ? "\u5DF2\u590D\u5236\u4E00\u952E\u8FDE\u63A5\u53E3\u4EE4\uFF08\u542B\u5730\u5740\u4E0E\u4E00\u6B21\u6027\u914D\u5BF9\u7801\uFF09" : "Connect URI copied" }
          ];
        },
        "refresh-check": async (_scope, event) => {
          const zh = !String(event?.locale || "zh").startsWith("en");
          await bridgeServer.refreshSelfCheck();
          notifyAll();
          return { type: "toast", text: zh ? "ADB \u4E0E Shizuku \u81EA\u68C0\u5DF2\u5237\u65B0" : "Self-check refreshed" };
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
            return { type: "toast", text: zh ? "\u672A\u6307\u5B9A\u8BBE\u5907 ID" : "Missing clientId" };
          }
          const ok = authStore.revokeClient(clientId);
          notifyAll();
          return {
            type: "toast",
            text: ok ? zh ? "\u5DF2\u64A4\u9500\u8BE5\u7535\u8111\u6388\u6743\u5E76\u7ACB\u5373\u65AD\u5F00\u8FDE\u63A5" : "Device revoked" : zh ? "\u8BE5\u8BBE\u5907\u4E0D\u5B58\u5728" : "Device not found"
          };
        },
        "revoke-all": (_scope, event) => {
          const zh = !String(event?.locale || "zh").startsWith("en");
          const count = authStore.revokeAll();
          notifyAll();
          return {
            type: "toast",
            text: count > 0 ? zh ? `\u5DF2\u64A4\u9500\u5168\u90E8 ${count} \u53F0\u5DF2\u6388\u6743\u8BBE\u5907` : `Revoked ${count} devices` : zh ? "\u5F53\u524D\u6CA1\u6709\u5DF2\u6388\u6743\u8BBE\u5907" : "No authorized devices"
          };
        }
      }
    });
    scopedCtx.dshGo.strip(
      "bridge-status",
      (_scope, emit, caps) => watch(() => {
        const zh = !String(caps?.locale || "zh").startsWith("en");
        const online = bridgeServer.getOnlineClientIds().size;
        const total = authStore.state.clients.length;
        const text = online > 0 ? zh ? `PC \u6865\u63A5 \xB7 ${online} \u53F0\u5728\u7EBF` : `PC Bridge \xB7 ${online} online` : total > 0 ? zh ? `PC \u6865\u63A5 \xB7 ${total} \u53F0\u5DF2\u6388\u6743` : `PC Bridge \xB7 ${total} paired` : zh ? "PC \u6865\u63A5 \xB7 \u5F85\u914D\u5BF9" : "PC Bridge \xB7 Ready";
        emit({ text, icon: "link" });
      })
    );
  });
  return { notifyAll };
}

// packages/dsh-plugin-go-bridge-phone/lib/tool-proxy.js
import { randomUUID as randomUUID2 } from "node:crypto";
var SELF_PREFIX = "dshgo_bridge_";
function isPlainObject(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function normalizeSchema(def) {
  if (isPlainObject(def.parameters)) {
    if (def.parameters.type === "object" && isPlainObject(def.parameters.properties)) {
      return def.parameters;
    }
    const properties = {};
    const required = [];
    for (const [k, v] of Object.entries(def.parameters)) {
      if (!isPlainObject(v)) continue;
      const copy = { ...v };
      if (copy.required === true) {
        required.push(k);
        delete copy.required;
      }
      properties[k] = copy;
    }
    return {
      type: "object",
      properties,
      ...required.length > 0 ? { required } : {}
    };
  }
  return { type: "object", properties: {} };
}
function classifyToolSource(name2) {
  if (name2.startsWith("mcp__phone__")) return "phone-control";
  if (name2.startsWith("mcp__")) return "mcp";
  if (/^(bash|pwsh|terminal|read|write|edit|str_replace|fs_|glob|grep)/i.test(name2)) return "runtime";
  return "plugin";
}
var PhoneToolProxy = class {
  constructor(ctx, options = {}) {
    this.ctx = ctx;
    this.exposeAllTools = options.exposeAllTools !== false;
    this.include = Array.isArray(options.toolInclude) ? options.toolInclude : null;
    this.exclude = new Set(Array.isArray(options.toolExclude) ? options.toolExclude : []);
    this.rev = 1;
    this.onToolsChanged = typeof options.onToolsChanged === "function" ? options.onToolsChanged : null;
    this.onHandoff = typeof options.onHandoff === "function" ? options.onHandoff : null;
  }
  bumpRevision() {
    this.rev++;
    this.onToolsChanged?.(String(this.rev));
  }
  getToolsService() {
    try {
      return this.ctx?.get?.("tools");
    } catch {
      return void 0;
    }
  }
  listDefinitions() {
    const toolsSvc = this.getToolsService();
    if (!toolsSvc) return [];
    let rawDefs = [];
    if (typeof toolsSvc.definitions === "function") {
      rawDefs = [...toolsSvc.definitions()];
    } else if (typeof toolsSvc.list === "function") {
      rawDefs = [...toolsSvc.list()];
    }
    return rawDefs.filter((def) => {
      if (!def || typeof def.name !== "string" || !def.name) return false;
      if (def.name.startsWith(SELF_PREFIX) || def.name === "run_code") return false;
      if (this.exclude.has(def.name)) return false;
      if (this.include && this.include.length > 0) {
        return this.include.some((pat) => pat.endsWith("*") ? def.name.startsWith(pat.slice(0, -1)) : def.name === pat);
      }
      if (!this.exposeAllTools) {
        return def.name.startsWith("mcp__phone__");
      }
      return true;
    });
  }
  listToolsPayload() {
    const defs = this.listDefinitions();
    return {
      rev: String(this.rev),
      tools: defs.map((def) => ({
        name: def.name,
        description: typeof def.description === "string" ? def.description : `Phone dsh-Go tool: ${def.name}`,
        parameters: normalizeSchema(def),
        source: classifyToolSource(def.name),
        isConcurrencySafe: typeof def.isConcurrencySafe === "function" ? Boolean(def.isConcurrencySafe()) : false
      }))
    };
  }
  async executeTool(name2, args, options = {}) {
    const toolsSvc = this.getToolsService();
    if (!toolsSvc) {
      return { ok: false, error: { code: "tools_unavailable", message: "\u624B\u673A\u7AEF dsh-Go \u5DE5\u5177\u670D\u52A1\u672A\u5C31\u7EEA" } };
    }
    const defs = this.listDefinitions();
    const def = defs.find((d) => d.name === name2);
    if (!def) {
      return { ok: false, error: { code: "tool_not_found", message: `\u624B\u673A\u7AEF\u672A\u627E\u5230\u5DE5\u5177\uFF1A${name2}` } };
    }
    if (name2 === "mcp__phone__handoff") {
      this.onHandoff?.({
        tool: name2,
        reason: typeof args?.reason === "string" ? args.reason : "\u624B\u673A\u7AEF\u8BF7\u6C42\u4EBA\u5DE5\u63A5\u7BA1",
        at: Date.now()
      });
    }
    const controller = new AbortController();
    if (options.signal) {
      if (options.signal.aborted) controller.abort(options.signal.reason);
      else options.signal.addEventListener("abort", () => controller.abort(options.signal.reason), { once: true });
    }
    const execContext = {
      callId: options.callId || `pc_call_${randomUUID2()}`,
      signal: controller.signal,
      ctx: this.ctx
    };
    try {
      let value;
      if (typeof def.execute === "function") {
        value = await def.execute(isPlainObject(args) ? args : {}, execContext);
      } else {
        return { ok: false, error: { code: "tool_not_executable", message: `\u5DE5\u5177 ${name2} \u7F3A\u5C11 execute \u65B9\u6CD5` } };
      }
      let blocks = [];
      if (def.output && typeof def.output.render === "function") {
        try {
          const rendered = def.output.render(args, value);
          if (Array.isArray(rendered)) {
            blocks = rendered.map((b) => {
              if (!isPlainObject(b)) return null;
              if (b.type === "text" && typeof b.text === "string") return { type: "text", text: b.text };
              if (b.type === "image" && typeof b.data === "string") {
                return { type: "image", mimeType: b.mimeType || "image/png", data: b.data };
              }
              if (b.type === "image" && b.source && typeof b.source.data === "string") {
                return { type: "image", mimeType: b.source.media_type || "image/png", data: b.source.data };
              }
              return { type: "text", text: JSON.stringify(b) };
            }).filter(Boolean);
          }
        } catch {
        }
      }
      if (blocks.length === 0) {
        blocks = [
          {
            type: "text",
            text: typeof value === "string" ? value : JSON.stringify(value ?? null, null, 2)
          }
        ];
      }
      return { ok: true, value, blocks };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return {
        ok: false,
        error: {
          code: controller.signal.aborted ? "aborted" : "execution_failed",
          message: msg
        }
      };
    }
  }
};

// packages/dsh-plugin-go-bridge-phone/lib/index.js
var name = "dsh-plugin-go-bridge-phone";
var PKG_VERSION = JSON.parse(readFileSync3(new URL("../package.json", import.meta.url), "utf8")).version;
function apply(ctx, config = {}) {
  const opts = typeof config === "object" && config !== null ? config : {};
  if (opts.enabled === false) return;
  let uiNotifier = { notifyAll: () => {
  } };
  let bridgeServer = null;
  const authStore = new PhoneAuthStore({
    filePath: opts.authStorePath,
    tokenTtlDays: opts.tokenTtlDays ?? 0,
    deviceName: opts.deviceName,
    onChange: () => uiNotifier.notifyAll(),
    onRevoke: (clientIds) => bridgeServer?.kickClients(clientIds)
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
    }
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
    }
    return opts.dshOrigin || null;
  };
  bridgeServer = new PhoneBridgeServer({
    ctx,
    authStore,
    toolProxy,
    proxyHook,
    pluginVersion: PKG_VERSION,
    preferredPort: Number.isInteger(opts.port) ? opts.port : 3089,
    allowProxyFallback: opts.allowProxyFallback !== false,
    getDshOrigin,
    onStateChange: () => uiNotifier.notifyAll()
  });
  uiNotifier = registerDshGoNativeUi(ctx, { authStore, bridgeServer, toolProxy });
  const beacon = opts.lanDiscovery !== false ? new LanBeaconBroadcaster(() => {
    const sc = bridgeServer.lastSelfCheck;
    if (!sc?.lanIps?.length || !bridgeServer.port) return null;
    return {
      bridgeInstanceId: authStore.bridgeInstanceId,
      name: authStore.state.deviceName,
      lanIp: sc.lanIps[0],
      vpnIps: sc.vpnIps,
      adbTcpPort: sc.adbTcpPort,
      bridgePort: bridgeServer.port,
      dshPort: bridgeServer.getDshPort() ?? 3080
    };
  }) : null;
  ctx.on?.("internal/plugin", () => toolProxy.bumpRevision());
  ctx.on?.("internal/status", () => toolProxy.bumpRevision());
  const startPromise = bridgeServer.start().then(() => {
    beacon?.start();
    uiNotifier.notifyAll();
  }).catch((err) => {
    ctx.logger?.warn?.(`[dsh-plugin-go-bridge-phone] failed to start bridge server: ${err?.message || err}`);
  });
  ctx.effect?.(() => () => {
    beacon?.stop();
    proxyHook?.dispose();
    void bridgeServer.stop();
  }, "dsh-plugin-go-bridge-phone: lifecycle");
  return { authStore, toolProxy, bridgeServer, proxyHook, ready: startPromise };
}
export {
  apply,
  name
};
