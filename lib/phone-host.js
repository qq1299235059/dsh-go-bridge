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
    shizukuStreamReady: Boolean(rishBin),
    phoneNativeControlReady: phoneBridgePresent,
    dshPort,
    bridgePort
  };
}
async function ensureWirelessAdbOnStartup(port = 5555) {
  const numPort = Number(port);
  if (!Number.isInteger(numPort) || numPort < 1024 || numPort > 65535) {
    return { ok: false, skipped: true, message: "\u7AEF\u53E3\u5FC5\u987B\u5728 1024-65535 \u4E4B\u95F4" };
  }
  const rishBin = findRishBinary();
  if (!rishBin) {
    return { ok: false, skipped: true, reason: "no_rish" };
  }
  const alreadyListening = await probeLocalTcp(numPort, 300);
  if (alreadyListening) {
    return { ok: true, alreadyListening: true, adbTcpPort: numPort };
  }
  return enableWirelessAdbViaShizuku(numPort);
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
        dshPort: payload.dshPort,
        shizukuStreamReady: Boolean(payload.shizukuStreamReady),
        phoneNativeControlReady: Boolean(payload.phoneNativeControlReady)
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
function sendWsBinary(socket, buf) {
  if (socket.destroyed || !socket.writable) return;
  try {
    const payload = Buffer.isBuffer(buf) ? buf : Buffer.from(buf);
    socket.write(encodeWsFrame(2, payload));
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
    screenStreamer = null,
    bindHost = "0.0.0.0",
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
    this.screenStreamer = screenStreamer;
    this.bindHost = typeof bindHost === "string" && bindHost.trim() ? bindHost.trim() : "0.0.0.0";
    this.pluginVersion = pluginVersion;
    this.preferredPort = preferredPort;
    this.allowProxyFallback = allowProxyFallback;
    this.getDshOrigin = getDshOrigin;
    this.onStateChange = onStateChange;
    this.server = null;
    this.port = null;
    this.lastSelfCheck = null;
    this.selfCheckPromise = null;
    this.clientSockets = /* @__PURE__ */ new Map();
    this.screenSockets = /* @__PURE__ */ new Set();
    this.screenEventsBound = false;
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
    if (this.selfCheckPromise) return this.selfCheckPromise;
    this.selfCheckPromise = (async () => {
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
    })().finally(() => {
      this.selfCheckPromise = null;
    });
    return this.selfCheckPromise;
  }
  async ensureFreshSelfCheck(maxAgeMs = 3e4) {
    const checkedAt = this.lastSelfCheck?.checkedAt ?? 0;
    if (!this.lastSelfCheck || Date.now() - checkedAt >= maxAgeMs) {
      try {
        await this.refreshSelfCheck();
      } catch {
      }
    }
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
        this.screenSockets.delete(sock);
        sendWsText(sock, { type: "token_revoked", reason: "revoked_by_phone" });
        closeWsWithCode(sock, 4401, "Authorization revoked");
      }
      this.clientSockets.delete(cid);
    }
    if (this.screenSockets.size === 0 && this.screenStreamer) {
      void this.screenStreamer.stop();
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
    for (const socks of this.clientSockets.values()) {
      for (const sock of socks) closeWsWithCode(sock, 1001, "Bridge stopping");
    }
    this.clientSockets.clear();
    this.screenSockets.clear();
    this.proxyTokens.clear();
    if (this.screenStreamer) {
      try {
        await this.screenStreamer.stop();
      } catch {
      }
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
      sendJson(res, 401, {
        error: { code: "token_invalid_or_revoked", message: "\u6388\u6743\u4EE4\u724C\u65E0\u6548\u3001\u5DF2\u8FC7\u671F\u6216\u5DF2\u5728\u624B\u673A\u7AEF\u64A4\u9500\uFF0C\u8BF7\u91CD\u65B0\u914D\u5BF9" }
      });
      return null;
    }
    return client;
  }
  async handleHttp(req, res) {
    if (isLoopbackAddr(this.bindHost) && !isLoopbackAddr(req.socket?.remoteAddress)) {
      return sendJson(res, 403, { error: { code: "loopback_only", message: "Bridge accepts loopback connections only" } });
    }
    const url = new URL(req.url || "/", `http://127.0.0.1:${this.port || 3089}`);
    const path = url.pathname;
    try {
      if (path === "/bridge/v1/health" && req.method === "GET") {
        const forceRefresh = url.searchParams.get("refresh") === "1";
        await this.ensureFreshSelfCheck(forceRefresh ? 0 : 3e4);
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
          bindHost: this.bindHost,
          authModes,
          pairingActive: Boolean(this.authStore.getActivePairing()),
          pairedClientsCount: this.authStore.state.clients.length,
          exposedToolsCount: this.toolProxy.listDefinitions().length,
          shizukuStreamReady: Boolean(this.lastSelfCheck?.shizukuStreamReady),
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
      if (path === "/bridge/v1/screen/snapshot" && req.method === "GET") {
        if (!this.screenStreamer) {
          return sendJson(res, 503, {
            error: {
              code: "screen_unavailable",
              message: "Screen streamer unavailable",
              shizukuStatus: this.lastSelfCheck?.shizukuStatus ?? "unavailable"
            }
          });
        }
        const displayId = Number(url.searchParams.get("displayId") ?? 0) || 0;
        const fresh = url.searchParams.get("fresh") === "1";
        const timeoutRaw = url.searchParams.get("timeoutMs");
        const timeoutMs = timeoutRaw !== null ? Number(timeoutRaw) : void 0;
        const shot = await this.screenStreamer.captureSnapshot(displayId, {
          fresh,
          ...Number.isFinite(timeoutMs) ? { timeoutMs } : {}
        });
        if (!shot || !Buffer.isBuffer(shot.buffer) || shot.buffer.byteLength === 0) {
          return sendJson(res, 502, {
            error: {
              code: "snapshot_empty",
              message: "\u622A\u5C4F\u6E90\u672A\u8FD4\u56DE\u6709\u6548\u56FE\u50CF\u6570\u636E",
              transport: this.screenStreamer.transport,
              shizukuStatus: this.lastSelfCheck?.shizukuStatus ?? "unavailable"
            }
          });
        }
        res.writeHead(200, {
          "content-type": shot.mimeType || "image/png",
          "cache-control": "no-store",
          "x-content-type-options": "nosniff",
          "x-dsh-screen-width": String(shot.width || 0),
          "x-dsh-screen-height": String(shot.height || 0),
          "x-dsh-screen-transport": String(shot.transport || this.screenStreamer.transport),
          "content-length": shot.buffer.byteLength
        });
        res.end(shot.buffer);
        return;
      }
      if (path === "/bridge/v1/screen/control" && req.method === "POST") {
        if (!this.screenStreamer) {
          return sendJson(res, 503, { error: { code: "screen_unavailable", message: "Screen streamer unavailable" } });
        }
        const body = await readJsonBody(req);
        const cmd = body && typeof body.command === "object" && body.command !== null ? body.command : body;
        const result = await this.screenStreamer.sendControl(cmd);
        if (result?.ok !== false && cmd?.type !== "touch-down" && cmd?.type !== "touch-move") {
          this.screenStreamer.triggerPostControlRefresh?.();
        }
        return sendJson(res, 200, { ok: result?.ok !== false, ...result });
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
      return sendJson(res, 404, { error: { code: "not_found", message: `Unknown route: ${path}` } });
    } catch (err) {
      const status = typeof err?.status === "number" ? err.status : 500;
      const code = typeof err?.code === "string" ? err.code : "internal_error";
      return sendJson(res, status, { error: { code, message: err instanceof Error ? err.message : String(err) } });
    }
  }
  bindScreenStreamerEvents() {
    if (this.screenEventsBound || !this.screenStreamer) return;
    this.screenEventsBound = true;
    this.screenStreamer.on("frame", (buf) => {
      for (const sock of this.screenSockets) {
        sendWsBinary(sock, buf);
      }
    });
    this.screenStreamer.on("status", (status) => {
      const msg = { type: "screen_status", ...status };
      for (const sock of this.screenSockets) {
        sendWsText(sock, msg);
      }
    });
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
    if (url.pathname === "/bridge/v1/screen/stream") {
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
      this.screenSockets.add(socket);
      this.onStateChange?.();
      const cleanup = () => {
        this.screenSockets.delete(socket);
        const s = this.clientSockets.get(client.clientId);
        if (s) {
          s.delete(socket);
          if (s.size === 0) this.clientSockets.delete(client.clientId);
        }
        if (this.screenSockets.size === 0 && this.screenStreamer) {
          void this.screenStreamer.stop();
        }
        this.onStateChange?.();
      };
      if (!this.screenStreamer) {
        sendWsText(socket, { type: "error", code: "screen_unavailable", message: "Screen streamer unavailable" });
        attachWsReader(socket, () => {
        }, cleanup);
        return;
      }
      this.bindScreenStreamerEvents();
      const quality = url.searchParams.get("quality");
      const displayIdRaw = url.searchParams.get("displayId");
      const displayId = displayIdRaw !== null ? Number(displayIdRaw) : void 0;
      void (async () => {
        try {
          if (quality) await this.screenStreamer.setQuality(quality);
          if (Number.isInteger(displayId) && displayId >= 0) await this.screenStreamer.setDisplay(displayId);
          if (!this.screenStreamer.running) {
            await this.screenStreamer.start();
          } else {
            if (this.screenStreamer.lastConfigFrame) {
              sendWsBinary(socket, this.screenStreamer.lastConfigFrame);
            } else if (this.screenStreamer.lastSnapshot?.binaryFrame) {
              sendWsBinary(socket, this.screenStreamer.lastSnapshot.binaryFrame);
            }
            sendWsText(socket, { type: "screen_status", ...this.screenStreamer.getStatus() });
          }
        } catch (err) {
          sendWsText(socket, {
            type: "error",
            message: err instanceof Error ? err.message : String(err)
          });
        }
      })();
      attachWsReader(
        socket,
        (text) => {
          try {
            const msg = JSON.parse(text);
            if (!msg || typeof msg !== "object") return;
            if (msg.type === "ping") {
              sendWsText(socket, { type: "pong", t: Date.now() });
            } else if (msg.type === "quality") {
              void this.screenStreamer?.setQuality(msg.preset || msg.quality || "balanced");
            } else if (msg.type === "display") {
              void this.screenStreamer?.setDisplay(Number(msg.displayId ?? 0));
            } else if (msg.type === "control") {
              const cmd = msg.command || msg.cmd || msg;
              void this.screenStreamer?.sendControl(cmd).then((r) => {
                if (r?.ok !== false && cmd?.type !== "touch-down" && cmd?.type !== "touch-move") {
                  this.screenStreamer?.triggerPostControlRefresh?.();
                }
              });
            }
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
  async listPhoneLlmModels() {
    const models = [];
    const seenIds = /* @__PURE__ */ new Set();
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
                list = await Promise.resolve(llm.listModels(p.id)) || [];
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
              const contextWindow = Number.isInteger(resolved?.context?.contextWindow) && resolved.context.contextWindow > 0 ? resolved.context.contextWindow : Number.isInteger(m?.context?.contextWindow) && m.context.contextWindow > 0 ? m.context.contextWindow : Number.isInteger(m?.contextWindow) && m.contextWindow > 0 ? m.contextWindow : 131072;
              const defaultMaxTokens = Number.isSafeInteger(resolved?.defaultMaxTokens) && resolved.defaultMaxTokens > 0 ? resolved.defaultMaxTokens : Number.isSafeInteger(m?.defaultMaxTokens) && m.defaultMaxTokens > 0 ? m.defaultMaxTokens : void 0;
              const inputModalities = Array.isArray(resolved?.inputModalities) ? resolved.inputModalities : Array.isArray(m.inputModalities) ? m.inputModalities : void 0;
              const reasoning = resolved?.reasoning && Array.isArray(resolved.reasoning.efforts) && resolved.reasoning.efforts.length > 0 ? resolved.reasoning : void 0;
              const entry = {
                id: entryId,
                name: resolved?.name || m.name || m.id,
                provider: p.id,
                modelId: m.id,
                contextWindow,
                ...defaultMaxTokens !== void 0 ? { defaultMaxTokens } : {},
                ...resolved?.description || m.description ? { description: resolved?.description || m.description } : {},
                ...inputModalities ? { inputModalities } : {},
                ...reasoning ? { reasoning } : {}
              };
              if (!firstMeta) firstMeta = entry;
              models.push(entry);
            }
          }
        }
      }
    } catch {
    }
    if (!seenIds.has("phone-default")) {
      models.push({
        id: "phone-default",
        name: "\u624B\u673A dsh-Go \u9ED8\u8BA4",
        contextWindow: firstMeta?.contextWindow ?? 131072,
        ...firstMeta?.defaultMaxTokens !== void 0 ? { defaultMaxTokens: firstMeta.defaultMaxTokens } : {},
        ...firstMeta?.inputModalities ? { inputModalities: firstMeta.inputModalities } : {}
      });
    }
    return models;
  }
  async resolveLlmTarget(llm, requestedModel, requestedProvider) {
    if (requestedProvider && requestedModel && requestedModel !== "phone-default") {
      return { provider: requestedProvider, model: requestedModel };
    }
    const providers = await Promise.resolve(llm.listProviders?.()) || [];
    let firstAvailable = null;
    for (const p of providers) {
      if (!p || typeof p.id !== "string") continue;
      let list = [];
      try {
        list = await Promise.resolve(llm.listModels?.(p.id)) || [];
      } catch {
        list = [];
      }
      for (const m of list) {
        if (!m || typeof m.id !== "string") continue;
        if (!firstAvailable) firstAvailable = { provider: p.id, model: m.id };
        if (requestedModel && (m.id === requestedModel || `${p.id}/${m.id}` === requestedModel || `${p.id}:${m.id}` === requestedModel)) {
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
      "x-content-type-options": "nosniff"
    });
    let ended = false;
    const writeLine = (obj) => {
      if (ended || res.writableEnded) return;
      res.write(`${JSON.stringify(obj)}
`);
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
    if (typeof res.once === "function") {
      res.once("close", onClose);
    } else if (typeof req.once === "function") {
      req.once("close", onClose);
    }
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
            ...body.maxTokens !== void 0 ? { maxTokens: body.maxTokens } : {},
            ...body.temperature !== void 0 ? { temperature: body.temperature } : {},
            ...body.reasoningEffort !== void 0 ? { reasoningEffort: body.reasoningEffort } : {},
            ...Array.isArray(body.tools) ? { tools: body.tools } : {},
            signal: abortCtrl.signal
          })) {
            if (!chunk || typeof chunk !== "object") continue;
            if (chunk.type === "block-start") {
              writeLine({ type: "block-start", index: chunk.index, blockType: chunk.blockType });
            } else if (chunk.type === "text-delta") {
              writeLine({
                type: "text-delta",
                ...typeof chunk.index === "number" ? { index: chunk.index } : {},
                text: chunk.text || ""
              });
            } else if (chunk.type === "reasoning-delta") {
              writeLine({
                type: "reasoning-delta",
                ...typeof chunk.index === "number" ? { index: chunk.index } : {},
                text: chunk.text || ""
              });
            } else if (chunk.type === "tool-call-delta") {
              writeLine({
                type: "tool-call-delta",
                ...typeof chunk.index === "number" ? { index: chunk.index } : {},
                id: chunk.id,
                ...chunk.name !== void 0 ? { name: chunk.name } : {},
                argumentsDelta: chunk.argumentsDelta || ""
              });
            } else if (chunk.type === "block-end") {
              writeLine({ type: "block-end", index: chunk.index, block: chunk.block });
            } else if (chunk.type === "usage") {
              writeLine({ type: "usage", usage: chunk.usage });
            } else if (chunk.type === "finish") {
              const reasonObj = typeof chunk.reason === "object" && chunk.reason !== null ? chunk.reason : { kind: typeof chunk.reason === "string" ? chunk.reason : "stop" };
              if (reasonObj.kind === "error") {
                writeLine({
                  type: "error",
                  code: reasonObj.failure?.code || "PHONE_LLM_ERROR",
                  message: reasonObj.failure?.message || "LLM stream error"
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
        waitForReply: true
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
        message: err instanceof Error ? err.message : String(err)
      });
      finishRes();
    }
  }
};
function normalizeMessageContentBlocks(content) {
  if (Array.isArray(content)) {
    return content.map((block) => {
      if (typeof block === "string") return { type: "text", text: block };
      if (block && typeof block === "object") return block;
      return null;
    }).filter(Boolean);
  }
  if (typeof content === "string") {
    return content.length === 0 ? [] : [{ type: "text", text: content }];
  }
  if (content === void 0 || content === null) return [];
  return [{ type: "text", text: String(content) }];
}
function normalizeCanonicalMessages(body) {
  const raw = Array.isArray(body?.messages) ? body.messages : [{ role: "user", content: [{ type: "text", text: String(body?.prompt || "") }] }];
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
      content: normalizeMessageContentBlocks(m.content)
    };
    if (!normalized.source) {
      normalized.source = role === "system" ? { kind: "system-prompt" } : role === "tool" ? { kind: "tool", callId: normalized.toolCallId || `call_${i}` } : role === "assistant" ? { kind: "model", provider: body.provider || "dsh-go-phone", model: body.model || "phone-default" } : { kind: "user" };
    }
    out.push(normalized);
  }
  if (!hasSystem && typeof body?.system === "string" && body.system.trim()) {
    out.unshift({
      id: "bridge_sys_0",
      role: "system",
      content: [{ type: "text", text: body.system }],
      source: { kind: "system-prompt" }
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
      const joined = m.content.filter((b) => b && b.type === "text" && typeof b.text === "string").map((b) => b.text).join("\n").trim();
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
      const joined = response.content.filter((b) => b && b.type === "text" && typeof b.text === "string").map((b) => b.text).join("");
      if (joined) return joined;
    }
    return JSON.stringify(response);
  }
  return "";
}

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
  const shizukuSummary = !sc ? zh ? "\u68C0\u6D4B\u4E2D" : "Checking" : sc.shizukuStreamReady ? zh ? "Shizuku H.264 \u6295\u5C4F\u5C31\u7EEA (rish)" : "Shizuku H.264 stream ready (rish)" : sc.phoneNativeControlReady ? zh ? "\u624B\u673A\u64CD\u63A7\u5DF2\u6302\u8F7D (\u9759\u5E27\u6295\u5C4F\u515C\u5E95)" : "Phone bridge active (snapshot fallback)" : zh ? "\u672A\u68C0\u6D4B\u5230 rish" : "rish not detected";
  return {
    authorizedCount: String(clients.length),
    onlineCount: String(onlineSet.size),
    toolsCount: String(toolProxy.listDefinitions().length),
    pairingCodeDisplay: pairing ? pairing.code : zh ? "\u70B9\u51FB\u4E0B\u65B9\u751F\u6210" : "Tap New Code",
    pairingTtl,
    bridgePort: `${bridgeServer.bindHost || "0.0.0.0"}:${bridgeServer.port ?? bridgeServer.preferredPort}`,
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

// packages/dsh-plugin-go-bridge-phone/lib/shizuku-screen-streamer.js
import { execFile as execFile2, spawn } from "node:child_process";
import { EventEmitter } from "node:events";
import { promisify as promisify2 } from "node:util";
var execFileAsync2 = promisify2(execFile2);
var QUALITY_PRESETS = {
  ultra: { id: "ultra", maxLongEdge: 1280, bitRate: 4e6, snapshot: false },
  balanced: { id: "balanced", maxLongEdge: 960, bitRate: 2e6, snapshot: false },
  "low-bandwidth": { id: "low-bandwidth", maxLongEdge: 640, bitRate: 8e5, snapshot: false },
  snapshot: { id: "snapshot", maxLongEdge: 960, bitRate: 0, snapshot: true }
};
var START_CODE_4 = Buffer.from([0, 0, 0, 1]);
var DEFAULT_WIDTH = 1080;
var DEFAULT_HEIGHT = 2400;
var DEFAULT_RESPAWN_MS = 165e3;
var DEFAULT_RISH_SNAPSHOT_INTERVAL_MS = 800;
var DEFAULT_TOOL_SNAPSHOT_INTERVAL_MS = 2e3;
var SNAPSHOT_CACHE_TTL_MS = 1200;
var DEFAULT_SNAPSHOT_TIMEOUT_MS = 15e3;
var FAST_FAIL_THRESHOLD_MS = 4e3;
function computeAlignedSize(physW, physH, maxLongEdge = 960) {
  const w = Number.isFinite(physW) && physW > 0 ? physW : DEFAULT_WIDTH;
  const h = Number.isFinite(physH) && physH > 0 ? physH : DEFAULT_HEIGHT;
  const longEdge = Math.max(w, h);
  const scale = maxLongEdge > 0 && longEdge > maxLongEdge ? maxLongEdge / longEdge : 1;
  const align16 = (val) => Math.max(160, Math.floor(val / 16) * 16);
  return {
    width: align16(w * scale),
    height: align16(h * scale)
  };
}
function encodeBinaryVideoFrame(pkt) {
  const header = Buffer.alloc(14);
  if (pkt.kind === "scrcpy-config") {
    header[0] = 1;
    header.writeUInt32BE((pkt.width ?? 0) >>> 0, 1);
    header.writeUInt32BE((pkt.height ?? 0) >>> 0, 5);
    header.writeUInt32BE((pkt.displayId ?? 0) >>> 0, 9);
    header[13] = 0;
  } else if (pkt.kind === "scrcpy-frame") {
    header[0] = 2;
    header.writeUInt32BE((pkt.width ?? 0) >>> 0, 1);
    header.writeUInt32BE((pkt.height ?? 0) >>> 0, 5);
    header.writeUInt32BE((pkt.displayId ?? 0) >>> 0, 9);
    header[13] = pkt.keyframe ? 1 : 0;
  } else {
    header[0] = 3;
    header.writeUInt32BE((pkt.width ?? 0) >>> 0, 1);
    header.writeUInt32BE((pkt.height ?? 0) >>> 0, 5);
    header.writeUInt32BE((pkt.displayId ?? 0) >>> 0, 9);
    header[13] = pkt.mimeType === "image/jpeg" ? 1 : pkt.mimeType === "image/webp" ? 2 : 0;
  }
  const payload = Buffer.isBuffer(pkt.data) ? pkt.data : Buffer.from(pkt.data.buffer, pkt.data.byteOffset, pkt.data.byteLength);
  return Buffer.concat([header, payload]);
}
function findStartCode(buf, fromIndex) {
  const len = buf.length;
  for (let i = fromIndex; i <= len - 3; i++) {
    if (buf[i] === 0 && buf[i + 1] === 0) {
      if (buf[i + 2] === 1) {
        return { index: i, length: 3 };
      }
      if (i <= len - 4 && buf[i + 2] === 0 && buf[i + 3] === 1) {
        return { index: i, length: 4 };
      }
    }
  }
  return null;
}
var AnnexBNalSplitter = class extends EventEmitter {
  constructor({ width = 0, height = 0, displayId = 0 } = {}) {
    super();
    this.width = width;
    this.height = height;
    this.displayId = displayId;
    this.buffer = Buffer.alloc(0);
    this.sps = null;
    this.pps = null;
    this.configDirty = false;
  }
  setMetadata({ width, height, displayId } = {}) {
    if (typeof width === "number") this.width = width;
    if (typeof height === "number") this.height = height;
    if (typeof displayId === "number") this.displayId = displayId;
  }
  reset() {
    this.buffer = Buffer.alloc(0);
    this.sps = null;
    this.pps = null;
    this.configDirty = false;
  }
  push(chunk) {
    if (!chunk || chunk.length === 0) return [];
    const bufChunk = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    this.buffer = this.buffer.length === 0 ? bufChunk : Buffer.concat([this.buffer, bufChunk]);
    const emitted = [];
    const first = findStartCode(this.buffer, 0);
    if (!first) {
      if (this.buffer.length > 3) {
        this.buffer = this.buffer.subarray(this.buffer.length - 3);
      }
      return emitted;
    }
    let cur = first;
    while (true) {
      const next = findStartCode(this.buffer, cur.index + cur.length);
      if (!next) {
        if (cur.index > 0) {
          this.buffer = this.buffer.subarray(cur.index);
        }
        break;
      }
      const naluBody = this.buffer.subarray(cur.index + cur.length, next.index);
      if (naluBody.length > 0) {
        this.handleNaluBody(naluBody, emitted);
      }
      cur = next;
    }
    return emitted;
  }
  flush() {
    const emitted = [];
    const first = findStartCode(this.buffer, 0);
    if (first) {
      const body = this.buffer.subarray(first.index + first.length);
      if (body.length > 0) {
        this.handleNaluBody(body, emitted);
      }
    }
    this.buffer = Buffer.alloc(0);
    return emitted;
  }
  handleNaluBody(body, emitted) {
    const nalType = body[0] & 31;
    const nal4 = Buffer.concat([START_CODE_4, body]);
    if (nalType === 7) {
      this.sps = nal4;
      this.configDirty = true;
      return;
    }
    if (nalType === 8) {
      this.pps = nal4;
      this.configDirty = true;
      if (this.sps && this.pps) {
        this.emitConfig(emitted);
      }
      return;
    }
    if (nalType === 5) {
      if (this.configDirty && this.sps && this.pps) {
        this.emitConfig(emitted);
      }
      this.emitPacket(
        {
          kind: "scrcpy-frame",
          codec: "h264",
          keyframe: true,
          displayId: this.displayId,
          data: nal4
        },
        emitted
      );
      return;
    }
    if (nalType === 1) {
      this.emitPacket(
        {
          kind: "scrcpy-frame",
          codec: "h264",
          keyframe: false,
          displayId: this.displayId,
          data: nal4
        },
        emitted
      );
    }
  }
  emitConfig(emitted) {
    this.configDirty = false;
    this.emitPacket(
      {
        kind: "scrcpy-config",
        codec: "h264",
        width: this.width,
        height: this.height,
        displayId: this.displayId,
        data: Buffer.concat([this.sps, this.pps])
      },
      emitted
    );
  }
  emitPacket(pkt, emitted) {
    emitted.push(pkt);
    this.emit("packet", pkt);
    this.emit("frame", pkt);
  }
};
function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}
function normalizePreset(preset) {
  if (preset === "auto" || !preset) return "balanced";
  return Object.prototype.hasOwnProperty.call(QUALITY_PRESETS, preset) ? preset : "balanced";
}
function shellSingleQuote(str) {
  return `'${String(str).replace(/'/g, `'\\''`)}'`;
}
function formatAndroidInputText(text) {
  const replaced = String(text).replace(/ /g, "%s");
  return shellSingleQuote(replaced);
}
function isPngBuffer(buf) {
  return Buffer.isBuffer(buf) && buf.length >= 24 && buf[0] === 137 && buf[1] === 80 && buf[2] === 78 && buf[3] === 71;
}
function isJpegBuffer(buf) {
  return Buffer.isBuffer(buf) && buf.length >= 4 && buf[0] === 255 && buf[1] === 216;
}
function isWebpBuffer(buf) {
  return Buffer.isBuffer(buf) && buf.length >= 12 && buf[0] === 82 && buf[1] === 73 && buf[2] === 70 && buf[3] === 70 && buf[8] === 87 && buf[9] === 69 && buf[10] === 66 && buf[11] === 80;
}
function readJpegSize(buf) {
  if (!isJpegBuffer(buf)) return null;
  let offset = 2;
  while (offset + 4 <= buf.length) {
    if (buf[offset] !== 255) {
      offset++;
      continue;
    }
    while (offset < buf.length && buf[offset] === 255) offset++;
    if (offset >= buf.length) break;
    const marker = buf[offset++];
    if (marker === 216 || marker === 217 || marker === 1 || marker >= 208 && marker <= 215) {
      continue;
    }
    if (offset + 2 > buf.length) break;
    const segLen = buf.readUInt16BE(offset);
    if (segLen < 2 || offset + segLen > buf.length) break;
    const isSof = marker >= 192 && marker <= 195 || marker >= 197 && marker <= 199 || marker >= 201 && marker <= 203 || marker >= 205 && marker <= 207;
    if (isSof && segLen >= 7) {
      const height = buf.readUInt16BE(offset + 3);
      const width = buf.readUInt16BE(offset + 5);
      if (width > 0 && height > 0) return { width, height };
    }
    offset += segLen;
  }
  return null;
}
function detectImageInfo(buf) {
  if (isPngBuffer(buf)) {
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    return {
      mimeType: "image/png",
      width: width > 0 ? width : null,
      height: height > 0 ? height : null
    };
  }
  if (isJpegBuffer(buf)) {
    const sz = readJpegSize(buf);
    return {
      mimeType: "image/jpeg",
      width: sz?.width ?? null,
      height: sz?.height ?? null
    };
  }
  if (isWebpBuffer(buf)) {
    return { mimeType: "image/webp", width: null, height: null };
  }
  return null;
}
function decodeBase64Image(rawStr, fallbackMime = null) {
  if (typeof rawStr !== "string" || rawStr.length < 16) return null;
  const dataUrlMatch = /^data:(image\/[a-z0-9.+-]+);base64,/i.exec(rawStr);
  const raw = dataUrlMatch ? rawStr.slice(dataUrlMatch[0].length) : rawStr.trim();
  const buf = Buffer.from(raw, "base64");
  const info = detectImageInfo(buf);
  if (!info) return null;
  return {
    buffer: buf,
    mimeType: info.mimeType || dataUrlMatch?.[1]?.toLowerCase() || fallbackMime || "image/png",
    width: info.width,
    height: info.height
  };
}
function parseDimensionsFromText(text) {
  if (typeof text !== "string" || !text) return null;
  const m = /(\d{2,4})\s*[×xX]\s*(\d{2,4})/.exec(text);
  if (!m) return null;
  const width = Number(m[1]);
  const height = Number(m[2]);
  if (width >= 100 && height >= 100) return { width, height };
  return null;
}
function extractImageFromToolResult(res) {
  if (!res || res.ok === false) return null;
  let textHintSize = null;
  const scanArray = (arr) => {
    if (!Array.isArray(arr)) return null;
    for (const b of arr) {
      if (!b || typeof b !== "object") continue;
      if (b.type === "text" && typeof b.text === "string" && !textHintSize) {
        textHintSize = parseDimensionsFromText(b.text);
      }
      if (b.type === "image") {
        const direct = decodeBase64Image(b.data, b.mimeType || b.mediaType);
        if (direct) return direct;
        if (b.source && typeof b.source === "object") {
          const sourced = decodeBase64Image(b.source.data, b.source.media_type || b.source.mimeType);
          if (sourced) return sourced;
        }
      }
    }
    return null;
  };
  let found = scanArray(res.blocks);
  if (!found && res.value && typeof res.value === "object") {
    found = scanArray(res.value.content) || scanArray(res.value.blocks);
  }
  if (!found && typeof res.value === "string") {
    found = decodeBase64Image(res.value);
  }
  if (!found && res.value && typeof res.value === "object") {
    found = decodeBase64Image(res.value.data, res.value.mimeType || res.value.mediaType) || decodeBase64Image(res.value.image, res.value.mimeType || res.value.mediaType);
  }
  if (!found) return null;
  if ((!found.width || !found.height) && textHintSize) {
    found.width = textHintSize.width;
    found.height = textHintSize.height;
  }
  return found;
}
var ShizukuScreenStreamer = class extends EventEmitter {
  constructor(options = {}) {
    super();
    this.toolProxy = options.toolProxy || null;
    this.logger = options.logger || null;
    this.findRish = options.findRish || (() => options.rishPath || findRishBinary());
    this.spawnFn = options.spawnFn || spawn;
    this.execFileFn = options.execFileFn || execFileAsync2;
    this.respawnMs = Number.isFinite(options.respawnMs) ? options.respawnMs : DEFAULT_RESPAWN_MS;
    this.rishSnapshotIntervalMs = Number.isFinite(options.snapshotIntervalMs) ? options.snapshotIntervalMs : DEFAULT_RISH_SNAPSHOT_INTERVAL_MS;
    this.toolSnapshotIntervalMs = Number.isFinite(options.toolSnapshotIntervalMs) ? options.toolSnapshotIntervalMs : Number.isFinite(options.snapshotIntervalMs) ? options.snapshotIntervalMs : DEFAULT_TOOL_SNAPSHOT_INTERVAL_MS;
    this.quality = normalizePreset(options.quality);
    this.displayId = Number.isInteger(options.displayId) ? options.displayId : 0;
    this.physWidth = options.physWidth || DEFAULT_WIDTH;
    this.physHeight = options.physHeight || DEFAULT_HEIGHT;
    this.streamWidth = this.physWidth;
    this.streamHeight = this.physHeight;
    this.transport = this.findRish() ? "shizuku-snapshot" : "phone-tool-snapshot";
    this.running = false;
    this.lastConfigFrame = null;
    this.lastSnapshot = null;
    this.inFlightCaptures = /* @__PURE__ */ new Map();
    this.postControlRefreshTimer = null;
    this.videoProc = null;
    this.respawnTimer = null;
    this.snapshotTimer = null;
    this.snapshotBusy = false;
    this.controlShell = null;
    this.activePointers = /* @__PURE__ */ new Map();
    this.splitter = new AnnexBNalSplitter({ displayId: this.displayId });
    this.generation = 0;
    this.splitter.on("packet", (pkt) => {
      const bin = encodeBinaryVideoFrame(pkt);
      if (pkt.kind === "scrcpy-config") {
        this.lastConfigFrame = bin;
      }
      this.emit("frame", bin, pkt);
    });
  }
  getStatus() {
    return {
      running: this.running,
      transport: this.transport,
      quality: this.quality,
      width: this.streamWidth,
      height: this.streamHeight,
      physWidth: this.physWidth,
      physHeight: this.physHeight,
      displayId: this.displayId
    };
  }
  async detectPhysicalSize(rishBin) {
    if (!rishBin) return { width: this.physWidth, height: this.physHeight };
    try {
      const { stdout } = await this.execFileFn(rishBin, ["-c", "wm size"], {
        encoding: "utf8",
        timeout: 3e3
      });
      const text = String(stdout || "");
      const overrideMatch = /Override size:\s*(\d+)x(\d+)/i.exec(text);
      const physMatch = /Physical size:\s*(\d+)x(\d+)/i.exec(text);
      const anyMatch = overrideMatch || physMatch || /(\d+)x(\d+)/.exec(text);
      if (anyMatch) {
        const w = Number(anyMatch[1]);
        const h = Number(anyMatch[2]);
        if (w > 0 && h > 0) {
          this.physWidth = w;
          this.physHeight = h;
        }
      }
    } catch {
    }
    return { width: this.physWidth, height: this.physHeight };
  }
  async start() {
    if (this.running) return this.getStatus();
    this.running = true;
    await this.restartStream();
    return this.getStatus();
  }
  async stop() {
    this.running = false;
    this.generation++;
    this.stopVideoPipeline();
    this.stopControlShell();
    this.activePointers.clear();
    this.lastConfigFrame = null;
  }
  async setQuality(preset) {
    const next = normalizePreset(preset);
    if (next === this.quality && this.running) return this.getStatus();
    this.quality = next;
    if (this.running) {
      await this.restartStream();
    }
    return this.getStatus();
  }
  async setDisplay(displayId) {
    const next = Number.isInteger(displayId) && displayId >= 0 ? displayId : 0;
    if (next === this.displayId && this.running) return this.getStatus();
    this.displayId = next;
    this.activePointers.clear();
    if (this.running) {
      await this.restartStream();
    }
    return this.getStatus();
  }
  stopVideoPipeline() {
    if (this.respawnTimer) {
      clearTimeout(this.respawnTimer);
      this.respawnTimer = null;
    }
    if (this.snapshotTimer) {
      clearTimeout(this.snapshotTimer);
      this.snapshotTimer = null;
    }
    if (this.postControlRefreshTimer) {
      clearTimeout(this.postControlRefreshTimer);
      this.postControlRefreshTimer = null;
    }
    if (this.videoProc) {
      const proc = this.videoProc;
      this.videoProc = null;
      try {
        proc.removeAllListeners?.("exit");
        proc.removeAllListeners?.("close");
        proc.kill?.("SIGTERM");
      } catch {
      }
    }
  }
  stopControlShell() {
    if (this.controlShell) {
      const proc = this.controlShell;
      this.controlShell = null;
      try {
        proc.stdin?.end?.();
        proc.kill?.("SIGTERM");
      } catch {
      }
    }
  }
  async restartStream() {
    const gen = ++this.generation;
    this.stopVideoPipeline();
    this.lastConfigFrame = null;
    if (!this.running) return;
    const rishBin = this.findRish();
    if (rishBin) {
      await this.detectPhysicalSize(rishBin);
    }
    if (!this.running || gen !== this.generation) return;
    const profile = QUALITY_PRESETS[this.quality] || QUALITY_PRESETS.balanced;
    if (rishBin && !profile.snapshot) {
      this.startH264Stream(rishBin, profile, gen);
    } else {
      this.startSnapshotPolling(gen);
    }
  }
  startH264Stream(rishBin, profile, gen) {
    const { width, height } = computeAlignedSize(this.physWidth, this.physHeight, profile.maxLongEdge);
    this.streamWidth = width;
    this.streamHeight = height;
    this.transport = "shizuku-h264";
    this.splitter.reset();
    this.splitter.setMetadata({ width, height, displayId: this.displayId });
    const displayFlag = this.displayId > 0 ? ` --display-id=${this.displayId}` : "";
    const cmd = `/system/bin/screenrecord --output-format=h264 --size=${width}x${height} --bit-rate=${profile.bitRate}${displayFlag} -`;
    let proc;
    try {
      proc = this.spawnFn(rishBin, ["-c", cmd], { stdio: ["ignore", "pipe", "pipe"] });
    } catch {
      this.startSnapshotPolling(gen);
      return;
    }
    this.videoProc = proc;
    const startedAt = Date.now();
    let gotBytes = false;
    this.emitStatus();
    proc.stdout?.on("data", (chunk) => {
      if (!this.running || gen !== this.generation || this.videoProc !== proc) return;
      if (chunk && chunk.length > 0) gotBytes = true;
      this.splitter.push(chunk);
    });
    const handleExit = (code) => {
      if (!this.running || gen !== this.generation || this.videoProc !== proc) return;
      this.videoProc = null;
      if (this.respawnTimer) {
        clearTimeout(this.respawnTimer);
        this.respawnTimer = null;
      }
      this.splitter.flush();
      const elapsed = Date.now() - startedAt;
      if (!gotBytes || elapsed < FAST_FAIL_THRESHOLD_MS || code !== 0 && code !== null) {
        this.logger?.warn?.(
          `[shizuku-screen-streamer] screenrecord exited quickly (code=${code}, elapsed=${elapsed}ms), falling back to snapshot polling`
        );
        this.startSnapshotPolling(gen);
        return;
      }
      this.startH264Stream(rishBin, profile, gen);
    };
    proc.once?.("exit", handleExit);
    proc.once?.("error", () => handleExit(1));
    this.respawnTimer = setTimeout(() => {
      if (!this.running || gen !== this.generation || this.videoProc !== proc) return;
      const oldProc = proc;
      this.videoProc = null;
      try {
        oldProc.removeAllListeners?.("exit");
        oldProc.kill?.("SIGTERM");
      } catch {
      }
      this.splitter.flush();
      this.startH264Stream(rishBin, profile, gen);
    }, this.respawnMs);
    this.respawnTimer.unref?.();
  }
  startSnapshotPolling(gen) {
    if (!this.running || gen !== this.generation) return;
    this.stopVideoPipeline();
    const hasRish = Boolean(this.findRish());
    this.transport = hasRish ? "shizuku-snapshot" : "phone-tool-snapshot";
    this.streamWidth = this.physWidth;
    this.streamHeight = this.physHeight;
    this.emit("status", {
      ...this.getStatus(),
      detail: hasRish ? "Shizuku rish \u9759\u5E27\u6A21\u5F0F" : "\u672A\u68C0\u6D4B\u5230 Shizuku rish\uFF0C\u5F53\u524D\u7ECF dsh-Go \u624B\u673A\u901A\u9053\u9759\u5E27\u56DE\u4F20\uFF08\u914D\u7F6E rish \u6216\u63D2 USB \u53EF\u5347\u7EA7\u6D41\u7545 H.264 \u89C6\u9891\u6D41\uFF09"
    });
    void this.pollSnapshotLoop(gen);
  }
  scheduleNextSnapshot(gen, delayMs) {
    if (!this.running || gen !== this.generation) return;
    if (this.snapshotTimer) {
      clearTimeout(this.snapshotTimer);
      this.snapshotTimer = null;
    }
    this.snapshotTimer = setTimeout(() => {
      this.snapshotTimer = null;
      if (this.running && gen === this.generation) {
        void this.pollSnapshotLoop(gen);
      }
    }, delayMs);
    this.snapshotTimer.unref?.();
  }
  async pollSnapshotLoop(gen) {
    if (this.snapshotBusy || !this.running || gen !== this.generation) return;
    this.snapshotBusy = true;
    let nextDelay = this.findRish() ? this.rishSnapshotIntervalMs : this.toolSnapshotIntervalMs;
    try {
      const shot = await this.captureSnapshot(this.displayId, { fresh: true });
      if (!this.running || gen !== this.generation) return;
      if (shot.transport && shot.transport !== this.transport) {
        this.transport = shot.transport;
        this.emitStatus();
      }
      if (shot.width > 0 && shot.height > 0) {
        this.streamWidth = shot.width;
        this.streamHeight = shot.height;
      }
      this.emit("frame", shot.binaryFrame, shot.packet);
      nextDelay = shot.transport === "shizuku-snapshot" ? this.rishSnapshotIntervalMs : this.toolSnapshotIntervalMs;
    } catch (err) {
      this.emit("status", {
        ...this.getStatus(),
        level: "warn",
        detail: err instanceof Error ? err.message : String(err)
      });
      nextDelay = Math.max(nextDelay, 2500);
    } finally {
      this.snapshotBusy = false;
    }
    this.scheduleNextSnapshot(gen, nextDelay);
  }
  triggerPostControlRefresh() {
    if (!this.running || this.transport === "shizuku-h264") return;
    const gen = this.generation;
    if (this.postControlRefreshTimer) clearTimeout(this.postControlRefreshTimer);
    this.postControlRefreshTimer = setTimeout(() => {
      this.postControlRefreshTimer = null;
      if (this.running && gen === this.generation) {
        void this.pollSnapshotLoop(gen);
      }
    }, 260);
    this.postControlRefreshTimer.unref?.();
  }
  emitStatus() {
    this.emit("status", this.getStatus());
  }
  buildScreenToolArgs(targetDisplay) {
    const defs = this.toolProxy?.listDefinitions?.() ?? [];
    const def = defs.find((d) => d.name === "mcp__phone__screen");
    const props = def?.parameters?.properties;
    if (props && typeof props === "object" && Object.prototype.hasOwnProperty.call(props, "displayId")) {
      return { displayId: targetDisplay };
    }
    return {};
  }
  async captureSnapshot(displayId = this.displayId, options = {}) {
    const targetDisplay = Number.isInteger(displayId) && displayId >= 0 ? displayId : 0;
    const fresh = Boolean(options.fresh);
    const timeoutMs = Number.isFinite(options.timeoutMs) ? clamp(Math.round(options.timeoutMs), 2e3, 3e4) : DEFAULT_SNAPSHOT_TIMEOUT_MS;
    if (!fresh && this.lastSnapshot && this.lastSnapshot.displayId === targetDisplay && Date.now() - this.lastSnapshot.capturedAt <= SNAPSHOT_CACHE_TTL_MS) {
      return this.lastSnapshot;
    }
    let pending = this.inFlightCaptures.get(targetDisplay);
    if (!pending) {
      pending = this.captureSnapshotInternal(targetDisplay, timeoutMs).finally(() => {
        if (this.inFlightCaptures.get(targetDisplay) === pending) {
          this.inFlightCaptures.delete(targetDisplay);
        }
      });
      this.inFlightCaptures.set(targetDisplay, pending);
    }
    let timer = null;
    try {
      return await Promise.race([
        pending,
        new Promise((_, reject) => {
          timer = setTimeout(() => {
            reject(
              Object.assign(new Error(`\u624B\u673A\u622A\u5C4F\u8D85\u65F6 (${timeoutMs}ms, displayId=${targetDisplay})`), {
                status: 504,
                code: "snapshot_timeout"
              })
            );
          }, timeoutMs);
          timer.unref?.();
        })
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  async captureSnapshotInternal(targetDisplay, timeoutMs) {
    const rishBin = this.findRish();
    if (rishBin) {
      try {
        const cmd = targetDisplay > 0 ? `screencap -d ${targetDisplay} -p` : "screencap -p";
        const { stdout } = await this.execFileFn(rishBin, ["-c", cmd], {
          encoding: "buffer",
          maxBuffer: 25 * 1024 * 1024,
          timeout: Math.min(timeoutMs, 1e4)
        });
        const buf = Buffer.isBuffer(stdout) ? stdout : Buffer.from(stdout || "");
        const info = detectImageInfo(buf);
        if (info) {
          return this.recordSnapshot({
            buffer: buf,
            mimeType: info.mimeType,
            width: info.width ?? this.streamWidth,
            height: info.height ?? this.streamHeight,
            displayId: targetDisplay,
            transport: "shizuku-snapshot"
          });
        }
      } catch {
      }
    }
    if (this.toolProxy && typeof this.toolProxy.executeTool === "function") {
      const abortCtrl = new AbortController();
      const t = setTimeout(() => abortCtrl.abort(new Error("snapshot_timeout")), timeoutMs);
      t.unref?.();
      try {
        const toolArgs = this.buildScreenToolArgs(targetDisplay);
        const res = await this.toolProxy.executeTool("mcp__phone__screen", toolArgs, {
          signal: abortCtrl.signal
        });
        const img = extractImageFromToolResult(res);
        if (img) {
          return this.recordSnapshot({
            buffer: img.buffer,
            mimeType: img.mimeType,
            width: img.width ?? this.streamWidth,
            height: img.height ?? this.streamHeight,
            displayId: targetDisplay,
            transport: "phone-tool-snapshot"
          });
        }
        throw Object.assign(
          new Error(res?.error?.message || "mcp__phone__screen returned no valid PNG/JPEG/WebP image"),
          { status: 502, code: "snapshot_empty" }
        );
      } finally {
        clearTimeout(t);
      }
    }
    throw Object.assign(
      new Error("No snapshot transport available (neither rish nor mcp__phone__screen)"),
      { status: 503, code: "snapshot_unavailable" }
    );
  }
  recordSnapshot({ buffer, mimeType, width, height, displayId, transport }) {
    const w = width > 0 ? width : this.streamWidth;
    const h = height > 0 ? height : this.streamHeight;
    if (w > 0 && h > 0) {
      this.streamWidth = w;
      this.streamHeight = h;
    }
    const packet = {
      kind: "snapshot",
      mimeType,
      width: w,
      height: h,
      displayId,
      data: buffer
    };
    const shot = {
      buffer,
      mimeType,
      width: w,
      height: h,
      displayId,
      transport,
      capturedAt: Date.now(),
      packet,
      binaryFrame: encodeBinaryVideoFrame(packet)
    };
    this.lastSnapshot = shot;
    return shot;
  }
  async captureSnapshotPng(displayId = this.displayId) {
    const shot = await this.captureSnapshot(displayId);
    return shot.buffer;
  }
  mapCoords(cmd) {
    const rawX = Number(cmd.x) || 0;
    const rawY = Number(cmd.y) || 0;
    const w = Number(cmd.width);
    const h = Number(cmd.height);
    if (w > 0 && h > 0 && this.physWidth > 0 && this.physHeight > 0 && (w !== this.physWidth || h !== this.physHeight)) {
      return {
        x: clamp(Math.round(rawX / w * this.physWidth), 0, this.physWidth - 1),
        y: clamp(Math.round(rawY / h * this.physHeight), 0, this.physHeight - 1)
      };
    }
    return {
      x: Math.max(0, Math.round(rawX)),
      y: Math.max(0, Math.round(rawY))
    };
  }
  ensureControlShell(rishBin) {
    if (this.controlShell && this.controlShell.stdin && !this.controlShell.stdin.destroyed) {
      return this.controlShell;
    }
    const proc = this.spawnFn(rishBin, [], { stdio: ["pipe", "ignore", "pipe"] });
    const cleanup = () => {
      if (this.controlShell === proc) {
        this.controlShell = null;
      }
    };
    proc.once?.("exit", cleanup);
    proc.once?.("error", cleanup);
    proc.stdin?.once?.("error", cleanup);
    this.controlShell = proc;
    return proc;
  }
  writeRishCommand(rishBin, shellLine) {
    const proc = this.ensureControlShell(rishBin);
    if (!proc?.stdin || proc.stdin.destroyed) {
      throw new Error("rish control pipe unavailable");
    }
    proc.stdin.write(`${shellLine}
`);
  }
  hasTool(name2) {
    if (!this.toolProxy || typeof this.toolProxy.listDefinitions !== "function") return false;
    return this.toolProxy.listDefinitions().some((d) => d.name === name2);
  }
  async sendControl(cmd) {
    if (!cmd || typeof cmd !== "object") {
      return { ok: false, code: "invalid_command", message: "Control command must be an object" };
    }
    const targetDisplay = Number.isInteger(cmd.displayId) && cmd.displayId >= 0 ? cmd.displayId : this.displayId;
    const inputPrefix = targetDisplay > 0 ? `input -d ${targetDisplay}` : "input";
    const rishBin = this.findRish();
    if (cmd.type === "touch-down") {
      const pointerId = cmd.pointerId ?? 0;
      const mapped = this.mapCoords(cmd);
      this.activePointers.set(pointerId, {
        rawX: Number(cmd.x) || 0,
        rawY: Number(cmd.y) || 0,
        physX: mapped.x,
        physY: mapped.y,
        at: Date.now()
      });
      return { ok: true, transport: rishBin ? "l2-rish" : "l3-tool", buffered: true };
    }
    if (cmd.type === "touch-move") {
      return { ok: true, transport: rishBin ? "l2-rish" : "l3-tool", buffered: true };
    }
    if (cmd.type === "touch-up") {
      const pointerId = cmd.pointerId ?? 0;
      const down = this.activePointers.get(pointerId);
      this.activePointers.delete(pointerId);
      const mapped = this.mapCoords(cmd);
      const rawX = Number(cmd.x) || 0;
      const rawY = Number(cmd.y) || 0;
      const dist = down ? Math.hypot(rawX - down.rawX, rawY - down.rawY) : 0;
      const dur = down ? Math.max(0, Date.now() - down.at) : 0;
      if (rishBin) {
        if (!down || dist < 12 && dur < 450) {
          this.writeRishCommand(rishBin, `${inputPrefix} tap ${mapped.x} ${mapped.y}`);
        } else if (dist < 12) {
          this.writeRishCommand(
            rishBin,
            `${inputPrefix} swipe ${down.physX} ${down.physY} ${mapped.x} ${mapped.y} 600`
          );
        } else {
          const swipeDur = clamp(Math.round(dur), 80, 1200);
          this.writeRishCommand(
            rishBin,
            `${inputPrefix} swipe ${down.physX} ${down.physY} ${mapped.x} ${mapped.y} ${swipeDur}`
          );
        }
        return { ok: true, transport: "l2-rish" };
      }
      if (down && dist >= 12) {
        const swipeDur = clamp(Math.round(dur), 80, 1200);
        return this.execL3Tool("mcp__phone__swipe", {
          x1: down.physX,
          y1: down.physY,
          x2: mapped.x,
          y2: mapped.y,
          duration: swipeDur,
          displayId: targetDisplay
        });
      }
      return this.execL3Tap(mapped.x, mapped.y, targetDisplay);
    }
    if (cmd.type === "scroll") {
      const mapped = this.mapCoords(cmd);
      const dx = Math.round((Number(cmd.deltaX) || 0) * 240);
      const dy = Math.round((Number(cmd.deltaY) || 0) * 240);
      const x2 = Math.max(0, mapped.x + dx);
      const y2 = Math.max(0, mapped.y + dy);
      if (rishBin) {
        this.writeRishCommand(rishBin, `${inputPrefix} swipe ${mapped.x} ${mapped.y} ${x2} ${y2} 180`);
        return { ok: true, transport: "l2-rish" };
      }
      return this.execL3Tool("mcp__phone__swipe", {
        x1: mapped.x,
        y1: mapped.y,
        x2,
        y2,
        duration: 180,
        displayId: targetDisplay
      });
    }
    if (cmd.type === "key") {
      if (cmd.action === "up") return { ok: true, skipped: true };
      const keyArg = String(cmd.keyCode ?? "");
      if (!/^[a-zA-Z0-9_]+$/.test(keyArg)) {
        return { ok: false, code: "invalid_key", message: "Invalid keyCode" };
      }
      if (rishBin) {
        this.writeRishCommand(rishBin, `${inputPrefix} keyevent ${keyArg}`);
        return { ok: true, transport: "l2-rish" };
      }
      return this.execL3Tool("mcp__phone__key", {
        key: cmd.keyCode,
        keyCode: cmd.keyCode,
        displayId: targetDisplay
      });
    }
    if (cmd.type === "text" || cmd.type === "clipboard-set") {
      const text = typeof cmd.text === "string" ? cmd.text : "";
      if (!text) return { ok: true, skipped: true };
      const hasNonAscii = /[^\x20-\x7e]/.test(text);
      if (hasNonAscii || !rishBin) {
        if (this.hasTool("mcp__phone__type") || !rishBin) {
          return this.execL3Tool("mcp__phone__type", { text, displayId: targetDisplay });
        }
      }
      this.writeRishCommand(rishBin, `${inputPrefix} text ${formatAndroidInputText(text)}`);
      return { ok: true, transport: "l2-rish" };
    }
    if (cmd.type === "screen-power") {
      if (rishBin) {
        this.writeRishCommand(rishBin, `${inputPrefix} keyevent KEYCODE_POWER`);
        return { ok: true, transport: "l2-rish" };
      }
      return this.execL3Tool("mcp__phone__key", {
        key: "KEYCODE_POWER",
        keyCode: 26,
        displayId: targetDisplay
      });
    }
    if (cmd.type === "adb-action") {
      const params = cmd.params && typeof cmd.params === "object" ? cmd.params : {};
      if (cmd.action === "tap") {
        const x = Math.max(0, Math.round(Number(params.x) || 0));
        const y = Math.max(0, Math.round(Number(params.y) || 0));
        if (rishBin) {
          this.writeRishCommand(rishBin, `${inputPrefix} tap ${x} ${y}`);
          return { ok: true, transport: "l2-rish" };
        }
        return this.execL3Tap(x, y, targetDisplay);
      }
      if (cmd.action === "swipe") {
        const x1 = Math.max(0, Math.round(Number(params.x1) || 0));
        const y1 = Math.max(0, Math.round(Number(params.y1) || 0));
        const x2 = Math.max(0, Math.round(Number(params.x2) || 0));
        const y2 = Math.max(0, Math.round(Number(params.y2) || 0));
        const dur = clamp(Math.round(Number(params.durationMs) || 300), 50, 5e3);
        if (rishBin) {
          this.writeRishCommand(rishBin, `${inputPrefix} swipe ${x1} ${y1} ${x2} ${y2} ${dur}`);
          return { ok: true, transport: "l2-rish" };
        }
        return this.execL3Tool("mcp__phone__swipe", {
          x1,
          y1,
          x2,
          y2,
          duration: dur,
          displayId: targetDisplay
        });
      }
      if (cmd.action === "keyevent") {
        const keyArg = String(params.keyCode ?? "");
        if (!/^[a-zA-Z0-9_]+$/.test(keyArg)) {
          return { ok: false, code: "invalid_key", message: "Invalid keyCode" };
        }
        if (rishBin) {
          this.writeRishCommand(rishBin, `${inputPrefix} keyevent ${keyArg}`);
          return { ok: true, transport: "l2-rish" };
        }
        return this.execL3Tool("mcp__phone__key", {
          key: params.keyCode,
          keyCode: params.keyCode,
          displayId: targetDisplay
        });
      }
      if (cmd.action === "text") {
        const text = typeof params.text === "string" ? params.text : "";
        if (/[^\x20-\x7e]/.test(text) || !rishBin) {
          return this.execL3Tool("mcp__phone__type", { text, displayId: targetDisplay });
        }
        this.writeRishCommand(rishBin, `${inputPrefix} text ${formatAndroidInputText(text)}`);
        return { ok: true, transport: "l2-rish" };
      }
      if (cmd.action === "launch") {
        const pkg = String(params.packageName || "");
        if (!/^[a-zA-Z0-9._]+$/.test(pkg)) {
          return { ok: false, code: "invalid_package", message: "Invalid packageName" };
        }
        if (rishBin) {
          this.writeRishCommand(rishBin, `monkey -p ${pkg} -c android.intent.category.LAUNCHER 1`);
          return { ok: true, transport: "l2-rish" };
        }
        return { ok: false, code: "rish_unavailable", message: "Launch requires rish" };
      }
    }
    return { ok: false, code: "unsupported_command", message: `Unsupported control type: ${cmd.type}` };
  }
  async execL3Tap(x, y, displayId) {
    if (!this.toolProxy || typeof this.toolProxy.executeTool !== "function") {
      return { ok: false, code: "control_unavailable", message: "No rish or phone toolProxy available" };
    }
    if (this.hasTool("mcp__phone__tap_xy")) {
      const res2 = await this.toolProxy.executeTool("mcp__phone__tap_xy", { x, y, displayId });
      return { ok: Boolean(res2?.ok), transport: "l3-tool", ...res2?.error ? { error: res2.error } : {} };
    }
    const res = await this.toolProxy.executeTool("mcp__phone__tap", { x, y, displayId });
    return { ok: Boolean(res?.ok), transport: "l3-tool", ...res?.error ? { error: res.error } : {} };
  }
  async execL3Tool(toolName, args) {
    if (!this.toolProxy || typeof this.toolProxy.executeTool !== "function") {
      return { ok: false, code: "control_unavailable", message: "No rish or phone toolProxy available" };
    }
    const res = await this.toolProxy.executeTool(toolName, args);
    return {
      ok: Boolean(res?.ok),
      transport: "l3-tool",
      ...res?.error ? { code: res.error.code, message: res.error.message, error: res.error } : {}
    };
  }
};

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
      caller: options.caller || "dsh-go-bridge",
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
      const normalizeBlock = (b) => {
        if (!isPlainObject(b)) return null;
        if (b.type === "text" && typeof b.text === "string") return { type: "text", text: b.text };
        if (b.type === "image" && typeof b.data === "string" && b.data.length > 0) {
          return { type: "image", mimeType: b.mimeType || b.mediaType || "image/png", data: b.data };
        }
        if (b.type === "image" && isPlainObject(b.source) && typeof b.source.data === "string" && b.source.data.length > 0) {
          return { type: "image", mimeType: b.source.media_type || b.source.mimeType || "image/png", data: b.source.data };
        }
        return null;
      };
      let blocks = [];
      if (isPlainObject(value) && Array.isArray(value.content)) {
        const extracted = value.content.map(normalizeBlock).filter(Boolean);
        if (extracted.some((b) => b.type === "image") || extracted.length > 0) {
          blocks = extracted;
        }
      }
      if (blocks.length === 0 && def.output && typeof def.output.render === "function") {
        try {
          const rendered = def.output.render(args, value);
          if (Array.isArray(rendered)) {
            blocks = rendered.map((b) => normalizeBlock(b) ?? (isPlainObject(b) ? { type: "text", text: JSON.stringify(b) } : null)).filter(Boolean);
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
    }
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
  screenStreamer = new ShizukuScreenStreamer({
    toolProxy,
    logger: ctx.logger,
    rishPath: opts.rishPath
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
      dshPort: bridgeServer.getDshPort() ?? 3080,
      shizukuStreamReady: Boolean(sc.shizukuStreamReady),
      phoneNativeControlReady: Boolean(sc.phoneNativeControlReady)
    };
  }) : null;
  ctx.on?.("internal/plugin", () => toolProxy.bumpRevision());
  ctx.on?.("internal/status", () => toolProxy.bumpRevision());
  const startPromise = bridgeServer.start().then(() => {
    beacon?.start();
    uiNotifier.notifyAll();
    if (opts.autoEnableWirelessAdb !== false) {
      void ensureWirelessAdbOnStartup(5555).then((res) => {
        if (res?.ok && !res?.alreadyListening) {
          return bridgeServer.refreshSelfCheck();
        }
      }).catch(() => {
      });
    }
  }).catch((err) => {
    ctx.logger?.warn?.(`[dsh-plugin-go-bridge-phone] failed to start bridge server: ${err?.message || err}`);
  });
  ctx.effect?.(() => () => {
    beacon?.stop();
    proxyHook?.dispose();
    void screenStreamer.stop();
    void bridgeServer.stop();
  }, "dsh-plugin-go-bridge-phone: lifecycle");
  return { authStore, toolProxy, bridgeServer, screenStreamer, proxyHook, ready: startPromise };
}
export {
  apply,
  name
};
