// packages/dsh-plugin-go-bridge-phone/lib/index.js
import { readFileSync as readFileSync7 } from "node:fs";

// packages/dsh-plugin-go-bridge-phone/lib/auth-store.js
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { createHash, randomBytes, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { homedir, hostname } from "node:os";
import { dirname, join } from "node:path";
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
  const home = process.env.DSH_HOME?.trim() || join(homedir(), ".dsh");
  return join(home, "dsh-go-pc-bridge", "auth.json");
}
function sanitizeDeviceName(raw) {
  const s = typeof raw === "string" ? raw.trim() : "";
  if (!s) return "";
  if (/^(localhost|android|unknown|127\.0\.0\.1)$/i.test(s)) return "";
  return s.slice(0, 64);
}
var PhoneAuthStore = class {
  constructor(options = {}) {
    this.filePath = options.filePath ?? defaultAuthStorePath();
    this.tokenTtlDays = Number.isFinite(options.tokenTtlDays) ? Math.max(0, options.tokenTtlDays) : 0;
    this.deviceName = sanitizeDeviceName(options.deviceName) || sanitizeDeviceName(process.env.DSH_GO_DEVICE_NAME) || sanitizeDeviceName(hostname()) || "Android dsh-Go";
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
    if (existsSync(this.filePath)) {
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
    const clean = sanitizeDeviceName(name2);
    if (clean && clean !== this.state.deviceName) {
      this.state.deviceName = clean;
      this.persist();
    }
  }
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
  issueClientToken(meta = {}, now = Date.now()) {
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
      bridgeInstanceId: this.state.bridgeInstanceId,
      deviceName: this.state.deviceName,
      clientId,
      clientToken,
      createdAt: now,
      expiresAt
    };
  }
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
    return {
      ok: true,
      result: this.issueClientToken(meta, now)
    };
  }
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
  updateClientBeaconTarget(clientId, { hosts, port }) {
    const rec = this.state.clients.find((c) => c.clientId === clientId);
    if (!rec) return false;
    const cleanHosts = Array.isArray(hosts) ? [...new Set(hosts.map((h) => String(h || "").trim()).filter(Boolean))].slice(0, 8) : [];
    const cleanPort = Number.isInteger(port) && port > 0 && port <= 65535 ? port : null;
    if (cleanHosts.length === 0 || !cleanPort) return false;
    rec.beaconHosts = cleanHosts;
    rec.beaconPort = cleanPort;
    rec.beaconUpdatedAt = Date.now();
    this.persist();
    return true;
  }
  listBeaconTargets(now = Date.now()) {
    const targets = [];
    for (const c of this.state.clients) {
      if (c.expiresAt !== null && now >= c.expiresAt) continue;
      if (typeof c.tokenHash !== "string" || !c.tokenHash) continue;
      if (!Array.isArray(c.beaconHosts) || c.beaconHosts.length === 0 || !c.beaconPort) continue;
      targets.push({
        clientId: c.clientId,
        tokenHash: c.tokenHash,
        hosts: c.beaconHosts,
        port: c.beaconPort
      });
    }
    return targets;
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
import { createHash as createHash3, createHmac as createHmac2, randomBytes as randomBytes3, timingSafeEqual as timingSafeEqual3 } from "node:crypto";
import dgram from "node:dgram";
import http from "node:http";

// packages/dsh-plugin-go-bridge-phone/lib/adb-shizuku-check.js
import { execFile } from "node:child_process";
import { existsSync as existsSync2, readFileSync as readFileSync2 } from "node:fs";
import net from "node:net";
import { networkInterfaces } from "node:os";
import { promisify } from "node:util";
var execFileAsync = promisify(execFile);
var ADB_CNXN_PAYLOAD = Buffer.from("host::features=shell_v2,stls\0", "ascii");
var ADB_CNXN_PACKET = (() => {
  let csum = 0;
  for (const b of ADB_CNXN_PAYLOAD) csum = csum + b >>> 0;
  const hdr = Buffer.alloc(24);
  hdr.write("CNXN", 0, "ascii");
  hdr.writeUInt32LE(16777217, 4);
  hdr.writeUInt32LE(1024 * 1024, 8);
  hdr.writeUInt32LE(ADB_CNXN_PAYLOAD.length, 12);
  hdr.writeUInt32LE(csum, 16);
  hdr.writeUInt32LE((1314410051 ^ 4294967295) >>> 0, 20);
  return Buffer.concat([hdr, ADB_CNXN_PAYLOAD]);
})();
function isPrivateLanIp(ip) {
  return ip.startsWith("192.168.") || ip.startsWith("10.") || /^172\.(1[6-9]|2\d|3[01])\./.test(ip);
}
function normalizeRemoteIp(addr) {
  const raw = String(addr || "").trim();
  if (!raw) return "";
  return raw.startsWith("::ffff:") ? raw.slice(7) : raw;
}
function isLoopbackAddress(addr) {
  const ip = normalizeRemoteIp(addr);
  return ip === "127.0.0.1" || ip === "::1";
}
function isAllowedLanOrLoopbackAddress(addr) {
  const ip = normalizeRemoteIp(addr);
  if (!ip) return false;
  if (ip === "127.0.0.1" || ip === "::1") return true;
  return isPrivateLanIp(ip);
}
function isVpnInterface(ifaceName, ip) {
  return /^(tun|tap|wg|tailscale|zt|utun)/i.test(ifaceName) || /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(ip);
}
function isCellularOrVirtualInterface(ifaceName) {
  return /^(rmnet|r_rmnet|rev_rmnet|v4-rmnet|ccmni|wwan|pdp|qmi|seth_lte|clat|ims|epdg|dummy|lo|rndis|p2p|docker|veth|br-|virbr)/i.test(
    String(ifaceName || "")
  );
}
function lanInterfacePriority(ifaceName, ip) {
  const isWifiOrEth = /^(wlan|wifi|swlan|ap|eth|en)/i.test(String(ifaceName || ""));
  const ipTier = ip.startsWith("192.168.") ? 0 : /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ? 1 : 2;
  return (isWifiOrEth ? 0 : 10) + ipTier;
}
function filterAndSortLanAddresses(ifaces) {
  const lanCandidates = [];
  const vpnIps = [];
  for (const [name2, addrs] of Object.entries(ifaces || {})) {
    if (!Array.isArray(addrs)) continue;
    for (const addr of addrs) {
      if (!addr || addr.internal || addr.family !== "IPv4" || !addr.address) continue;
      if (isVpnInterface(name2, addr.address)) {
        if (!vpnIps.includes(addr.address)) vpnIps.push(addr.address);
      } else if (isPrivateLanIp(addr.address) && !isCellularOrVirtualInterface(name2)) {
        lanCandidates.push({
          address: addr.address,
          priority: lanInterfacePriority(name2, addr.address)
        });
      }
    }
  }
  lanCandidates.sort((a, b) => a.priority - b.priority);
  const lanIps = [];
  for (const c of lanCandidates) {
    if (!lanIps.includes(c.address)) lanIps.push(c.address);
  }
  return { lanIps, vpnIps };
}
function collectNetworkAddresses() {
  return filterAndSortLanAddresses(networkInterfaces());
}
async function readAndroidProp(key) {
  const bin = existsSync2("/system/bin/getprop") ? "/system/bin/getprop" : "getprop";
  try {
    const { stdout } = await execFileAsync(bin, [key], { encoding: "utf8", timeout: 1500 });
    return stdout.trim();
  } catch {
    return "";
  }
}
async function readAndroidId() {
  try {
    const { stdout } = await execFileAsync("settings", ["get", "secure", "android_id"], {
      encoding: "utf8",
      timeout: 1500
    });
    const val = stdout.trim();
    return val && val !== "null" ? val : "";
  } catch {
    return "";
  }
}
function probeLocalAdbPort(port, { host = "127.0.0.1", timeoutMs = 700 } = {}) {
  if (!Number.isInteger(port) || port <= 0 || port > 65535) return Promise.resolve(null);
  return new Promise((resolve3) => {
    const sock = new net.Socket();
    const chunks = [];
    let totalLen = 0;
    let settled = false;
    const finish = (val) => {
      if (settled) return;
      settled = true;
      sock.destroy();
      resolve3(val);
    };
    const inspect = () => {
      if (totalLen < 4) return null;
      const cmd = Buffer.concat(chunks, totalLen).subarray(0, 4).toString("ascii");
      if (cmd === "STLS") return { port, kind: "tls" };
      if (cmd === "AUTH" || cmd === "CNXN") return { port, kind: "tcpip" };
      return null;
    };
    sock.setTimeout(timeoutMs);
    sock.once("connect", () => {
      try {
        sock.write(ADB_CNXN_PACKET);
      } catch {
        finish(null);
      }
    });
    sock.on("data", (d) => {
      chunks.push(d);
      totalLen += d.length;
      if (totalLen >= 4) finish(inspect());
    });
    sock.once("end", () => finish(inspect()));
    sock.once("error", () => finish(null));
    sock.once("timeout", () => finish(null));
    sock.connect(port, host);
  });
}
function quickLocalTcpOpen(port, host = "127.0.0.1", timeoutMs = 60) {
  return new Promise((resolve3) => {
    const sock = new net.Socket();
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      sock.destroy();
      resolve3(ok);
    };
    sock.setTimeout(timeoutMs);
    sock.once("connect", () => finish(true));
    sock.once("error", () => finish(false));
    sock.once("timeout", () => finish(false));
    sock.connect(port, host);
  });
}
function readProcListeningPorts(minPort = 5555, maxPort = 49999) {
  const ports = /* @__PURE__ */ new Set();
  for (const procPath of ["/proc/net/tcp6", "/proc/net/tcp"]) {
    try {
      if (!existsSync2(procPath)) continue;
      const lines = readFileSync2(procPath, "utf8").split(/\r?\n/);
      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].trim().split(/\s+/);
        if (cols.length < 4) continue;
        if (cols[3] !== "0A") continue;
        const localAddr = cols[1];
        const colonIdx = localAddr.lastIndexOf(":");
        if (colonIdx <= 0) continue;
        const port = Number.parseInt(localAddr.slice(colonIdx + 1), 16);
        if (Number.isInteger(port) && (port === 5555 || port >= minPort && port <= maxPort)) {
          ports.add(port);
        }
      }
    } catch {
    }
  }
  return [...ports];
}
function parsePositivePort(raw) {
  const n = Number.parseInt(String(raw || "").trim(), 10);
  return Number.isInteger(n) && n > 0 && n <= 65535 ? n : null;
}
async function detectLocalAdbStatus(lanIps = [], {
  lastKnownPort = null,
  allowLoopbackScan = true,
  forceLoopbackScan = false,
  host = "127.0.0.1",
  minPort = 3e4,
  maxPort = 49999
} = {}) {
  const isAndroidRuntime = process.platform === "android" || existsSync2("/system/bin/getprop");
  const [adbdSvc, tlsEnableProp, tcpPortProp, tlsPortProp, usbState, usbConfig] = isAndroidRuntime ? await Promise.all([
    readAndroidProp("init.svc.adbd"),
    readAndroidProp("persist.adb.tls_server.enable"),
    readAndroidProp("service.adb.tcp.port"),
    readAndroidProp("service.adb.tls.port"),
    readAndroidProp("sys.usb.state"),
    readAndroidProp("persist.sys.usb.config")
  ]) : ["", "", "", "", "", ""];
  const usbEnabled = /\badb\b/i.test(usbState) || /\badb\b/i.test(usbConfig);
  const candidatePorts = [];
  const addCandidate = (p) => {
    if (Number.isInteger(p) && p > 0 && p <= 65535 && !candidatePorts.includes(p)) {
      candidatePorts.push(p);
    }
  };
  addCandidate(lastKnownPort);
  addCandidate(parsePositivePort(tlsPortProp));
  addCandidate(parsePositivePort(tcpPortProp));
  addCandidate(5555);
  for (const p of readProcListeningPorts(minPort, maxPort)) {
    addCandidate(p);
  }
  let wirelessHit = null;
  const checked = /* @__PURE__ */ new Set();
  const quickHits = await Promise.all(
    candidatePorts.map(async (p) => {
      checked.add(p);
      return probeLocalAdbPort(p, { host, timeoutMs: 650 });
    })
  );
  wirelessHit = quickHits.find(Boolean) || null;
  const mightBeWireless = forceLoopbackScan || isAndroidRuntime && allowLoopbackScan && tlsEnableProp !== "0" && (tlsEnableProp === "1" || adbdSvc === "running" || adbdSvc === "");
  if (!wirelessHit && mightBeWireless) {
    let nextPort = Math.max(1024, minPort);
    const upper = Math.min(65535, maxPort);
    const concurrency = 192;
    const worker = async () => {
      while (!wirelessHit) {
        const port2 = nextPort++;
        if (port2 > upper) break;
        if (checked.has(port2)) continue;
        checked.add(port2);
        const open = await quickLocalTcpOpen(port2, host, 60);
        if (!open || wirelessHit) continue;
        const verified = await probeLocalAdbPort(port2, { host, timeoutMs: 700 });
        if (verified) {
          wirelessHit = verified;
          break;
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(concurrency, Math.max(1, upper - nextPort + 1)) }, () => worker()));
  }
  const primaryLanIp = Array.isArray(lanIps) && lanIps.length > 0 ? lanIps[0] : null;
  const port = wirelessHit ? wirelessHit.port : null;
  const wirelessEnabled = Boolean(wirelessHit);
  const kind = wirelessHit ? wirelessHit.kind : usbEnabled ? "usb" : "none";
  const enabled = wirelessEnabled || usbEnabled;
  const endpoint = wirelessHit && primaryLanIp ? `${primaryLanIp}:${wirelessHit.port}` : null;
  return {
    enabled,
    wirelessEnabled,
    usbEnabled,
    port,
    kind,
    endpoint,
    checkedAt: Date.now()
  };
}
async function ensureWirelessAdbEnabled(lanIps = [], {
  lastKnownPort = null,
  allowUiFallback = true,
  waitMs = 5e3,
  detectFn = detectLocalAdbStatus,
  execCommand = execFileAsync
} = {}) {
  const current = await detectFn(lanIps, { lastKnownPort, allowLoopbackScan: true });
  if (current.wirelessEnabled && current.port) {
    return {
      ok: true,
      alreadyEnabled: true,
      needsUserAction: false,
      method: "already-enabled",
      message: `\u65E0\u7EBF ADB \u5DF2\u5C31\u7EEA (${current.endpoint || current.port})`,
      adbStatus: current
    };
  }
  let settingsSucceeded = false;
  try {
    await execCommand("settings", ["put", "global", "adb_wifi_enabled", "1"], {
      encoding: "utf8",
      timeout: 2500
    });
    settingsSucceeded = true;
  } catch {
    settingsSucceeded = false;
  }
  if (settingsSucceeded) {
    const deadline = Date.now() + Math.max(800, waitMs);
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 450));
      const polled = await detectFn(lanIps, { lastKnownPort, allowLoopbackScan: true });
      if (polled.wirelessEnabled && polled.port) {
        return {
          ok: true,
          alreadyEnabled: false,
          needsUserAction: false,
          method: "settings-global",
          message: `\u5DF2\u81EA\u52A8\u5F00\u542F\u65E0\u7EBF\u8C03\u8BD5 (${polled.endpoint || polled.port})`,
          adbStatus: polled
        };
      }
    }
  }
  let openedSettings = false;
  if (allowUiFallback) {
    try {
      await execCommand(
        "am",
        ["start", "-a", "android.settings.APPLICATION_DEVELOPMENT_SETTINGS"],
        { encoding: "utf8", timeout: 2500 }
      );
      openedSettings = true;
    } catch {
      openedSettings = false;
    }
  }
  const latest = await detectFn(lanIps, { lastKnownPort, allowLoopbackScan: false });
  return {
    ok: false,
    alreadyEnabled: false,
    needsUserAction: true,
    method: openedSettings ? "opened-developer-settings" : "manual-prompt",
    message: openedSettings ? "\u5DF2\u5728\u624B\u673A\u6253\u5F00\u5F00\u53D1\u8005\u9009\u9879\uFF0C\u8BF7\u5F00\u542F\u300C\u65E0\u7EBF\u8C03\u8BD5\u300D\u5F00\u5173\uFF0C\u7535\u8111\u4F1A\u81EA\u52A8\u8FDE\u63A5\u5E76\u56FA\u5316 5555 \u7AEF\u53E3" : "\u672A\u83B7\u5F97\u81EA\u52A8\u5F00\u542F\u65E0\u7EBF\u8C03\u8BD5\u6743\u9650\uFF0C\u8BF7\u5728\u624B\u673A\u300C\u8BBE\u7F6E \u2192 \u5F00\u53D1\u8005\u9009\u9879 \u2192 \u65E0\u7EBF\u8C03\u8BD5\u300D\u4E2D\u5F00\u542F\uFF0C\u5F00\u542F\u540E\u7535\u8111\u5C06\u81EA\u52A8\u8FDE\u63A5\u5E76\u56FA\u5316 5555 \u7AEF\u53E3",
    adbStatus: latest
  };
}
async function runDeviceSelfCheck({
  dshPort = null,
  bridgePort = 3089,
  lastKnownAdbPort = null,
  allowLoopbackScan = true
} = {}) {
  const { lanIps, vpnIps } = collectNetworkAddresses();
  const [model, androidVersion, roSerial, androidId, adbStatus] = await Promise.all([
    readAndroidProp("ro.product.model"),
    readAndroidProp("ro.build.version.release"),
    readAndroidProp("ro.serialno"),
    readAndroidId(),
    detectLocalAdbStatus(lanIps, { lastKnownPort: lastKnownAdbPort, allowLoopbackScan })
  ]);
  const phoneBridgePresent = existsSync2("/var/lib/dsh-app/phone/bridge.json");
  return {
    checkedAt: Date.now(),
    deviceModel: model || void 0,
    androidVersion: androidVersion || void 0,
    roSerial: roSerial && roSerial !== "unknown" ? roSerial : void 0,
    androidId: androidId || void 0,
    lanIps,
    vpnIps,
    phoneNativeControlReady: phoneBridgePresent,
    dshPort,
    bridgePort,
    adbStatus
  };
}

// packages/dsh-plugin-go-bridge-phone/lib/dsh-cookie.js
import { createHash as createHash2, createHmac, randomBytes as randomBytes2, timingSafeEqual as timingSafeEqual2 } from "node:crypto";
import { existsSync as existsSync3, readFileSync as readFileSync3 } from "node:fs";
import { homedir as homedir2 } from "node:os";
import { join as join2 } from "node:path";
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
    const home = process.env.DSH_HOME?.trim() || join2(homedir2(), ".dsh");
    const credFile = join2(home, ".credentials.yaml");
    if (existsSync3(credFile)) {
      const text = readFileSync3(credFile, "utf8");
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
    adb.port !== null && adb.port !== void 0 ? String(adb.port) : "",
    String(adb.kind ?? "none"),
    String(adb.endpoint ?? ""),
    payload.pausedByPhone ? "1" : "0"
  ].join("|");
  return createHmac2("sha256", tokenHash).update(canonical, "utf8").digest("hex");
}
var WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
var MAX_BODY_BYTES = 16 * 1024 * 1024;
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
    "content-length": Buffer.byteLength(body)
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
      ...hint ? { hint } : {}
    }
  });
}
function readJsonBody(req, limit = MAX_BODY_BYTES) {
  return new Promise((resolve3, reject) => {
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
      if (!raw) return resolve3({});
      try {
        resolve3(JSON.parse(raw));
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
    skillProxy,
    proxyHook,
    bindHost = "0.0.0.0",
    pluginVersion = "0.2.0",
    preferredPort = 3089,
    allowProxyFallback = true,
    allowLocalPair = true,
    getDshOrigin,
    onStateChange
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
    this.clientSockets = /* @__PURE__ */ new Map();
    this.clientTransports = /* @__PURE__ */ new Map();
    this.proxyTokens = /* @__PURE__ */ new Map();
    this.pausedByPhone = false;
    this.adbMonitorTimer = null;
    this.lastBeaconSignatureKey = "";
    this.lastAdbPushKey = "";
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
  async refreshSelfCheck({ allowLoopbackScan = true } = {}) {
    if (this.selfCheckPromise) return this.selfCheckPromise;
    this.selfCheckPromise = (async () => {
      const prevAdbPort = this.lastSelfCheck?.adbStatus?.port ?? null;
      this.lastSelfCheck = await runDeviceSelfCheck({
        dshPort: this.getDshPort(),
        bridgePort: this.port ?? this.preferredPort,
        lastKnownAdbPort: prevAdbPort,
        allowLoopbackScan
      });
      if (this.lastSelfCheck.deviceModel) {
        this.authStore.setDeviceName(this.lastSelfCheck.deviceModel);
      }
      this.broadcastToAuthorized({ type: "selfcheck_updated", selfCheck: this.lastSelfCheck });
      const adb = this.lastSelfCheck.adbStatus;
      const nextAdbKey = adb ? `${adb.enabled}|${adb.wirelessEnabled}|${adb.port ?? ""}|${adb.kind}|${adb.endpoint ?? ""}|${(this.lastSelfCheck.lanIps || []).join(",")}` : "";
      if (adb && nextAdbKey !== this.lastAdbPushKey) {
        this.lastAdbPushKey = nextAdbKey;
        this.broadcastToAuthorized({
          type: "adb_status_changed",
          adbStatus: adb,
          lanIps: this.lastSelfCheck.lanIps || []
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
      checkedAt: Date.now()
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
        pausedByPhone: Boolean(this.pausedByPhone)
      };
      const sig = signPhoneBeacon(target.tokenHash, unsigned);
      const buf = Buffer.from(JSON.stringify({ ...unsigned, sig }), "utf8");
      for (const host of target.hosts) {
        sent += 1;
        pending.push(
          new Promise((resolve3) => {
            try {
              sock.send(buf, target.port, host, () => resolve3());
            } catch {
              resolve3();
            }
          })
        );
      }
    }
    void Promise.allSettled(pending).finally(() => {
      try {
        sock.close();
      } catch {
      }
    });
    return sent;
  }
  async ensureWirelessAdb({ allowUiFallback = true, waitMs = 5e3 } = {}) {
    await this.ensureFreshSelfCheck(15e3);
    const lanIps = this.lastSelfCheck?.lanIps ?? [];
    const lastKnownPort = this.lastSelfCheck?.adbStatus?.port ?? null;
    const result = await ensureWirelessAdbEnabled(lanIps, {
      lastKnownPort,
      allowUiFallback,
      waitMs
    });
    if (result.adbStatus) {
      if (this.lastSelfCheck) {
        this.lastSelfCheck = {
          ...this.lastSelfCheck,
          checkedAt: Date.now(),
          adbStatus: result.adbStatus
        };
      }
      const adb = result.adbStatus;
      this.lastAdbPushKey = `${adb.enabled}|${adb.wirelessEnabled}|${adb.port ?? ""}|${adb.kind}|${adb.endpoint ?? ""}|${lanIps.join(",")}`;
      this.broadcastToAuthorized({
        type: "adb_status_changed",
        adbStatus: adb,
        lanIps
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
    const intervalMs = !hasOnlinePc && hasBeaconTargets ? 1e4 : 3e4;
    this.adbMonitorTimer = setTimeout(async () => {
      this.adbMonitorTimer = null;
      if (!this.server) return;
      try {
        const allowScan = !this.getOnlineClientIds().size && (this.authStore.listBeaconTargets?.().length ?? 0) > 0;
        await this.refreshSelfCheck({ allowLoopbackScan: allowScan });
        if (!this.getOnlineClientIds().size && (this.authStore.listBeaconTargets?.().length ?? 0) > 0) {
          this.sendBeaconToRegisteredPcs({ force: true });
        }
      } catch {
      }
      this.scheduleAdbMonitor();
    }, intervalMs);
    this.adbMonitorTimer.unref?.();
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
    const targetIds = Array.isArray(clientIds) && clientIds.length > 0 ? [...new Set(clientIds)] : [...this.clientSockets.keys()];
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
          paused: Boolean(pause)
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
    const candidates = this.preferredPort === 0 ? [0] : Array.from({ length: 11 }, (_, i) => this.preferredPort + i);
    let lastErr = null;
    for (const candidate of candidates) {
      try {
        await new Promise((resolve3, reject) => {
          const onErr = (err) => {
            srv.off("listening", onListen);
            reject(err);
          };
          const onListen = () => {
            srv.off("error", onErr);
            resolve3();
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
      await this.screenStreamer.stop().catch(() => {
      });
    }
    if (!this.server) return;
    const srv = this.server;
    this.server = null;
    this.port = null;
    await new Promise((resolve3) => srv.close(() => resolve3()));
  }
  requireAuth(req, res) {
    const token = extractBearer(req);
    const client = this.authStore.verifyToken(token);
    if (!client) {
      sendError(res, 401, "token_invalid_or_revoked", "\u6388\u6743\u4EE4\u724C\u65E0\u6548\u3001\u5DF2\u8FC7\u671F\u6216\u5DF2\u5728\u624B\u673A\u7AEF\u64A4\u9500\uFF0C\u8BF7\u91CD\u65B0\u914D\u5BF9", {
        retryable: false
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
        isLoopbackAddr(this.bindHost) ? "Bridge accepts loopback connections only" : "Bridge accepts loopback and RFC1918 private LAN connections only",
        { retryable: false }
      );
    }
    const url = new URL(req.url || "/", `http://127.0.0.1:${this.port || 3089}`);
    const path = url.pathname;
    try {
      if (path === "/bridge/v1/health" && req.method === "GET") {
        const forceRefresh = url.searchParams.get("refresh") === "1";
        await this.ensureFreshSelfCheck(forceRefresh ? 0 : 3e4);
        const isLoopback = isLoopbackAddr(remoteAddr);
        const bearerToken = extractBearer(req);
        const isAuthed = Boolean(bearerToken && this.authStore.verifyToken(bearerToken));
        const secret = isLoopback || isAuthed ? await resolveDshCookieSecret(this.ctx) : null;
        const authModes = [];
        if (secret) authModes.push("direct-cookie");
        if (this.allowProxyFallback) authModes.push("proxy");
        const selfCheckOut = isLoopback || isAuthed ? this.lastSelfCheck : this.lastSelfCheck ? {
          checkedAt: this.lastSelfCheck.checkedAt,
          deviceModel: this.lastSelfCheck.deviceModel,
          androidVersion: this.lastSelfCheck.androidVersion,
          lanIps: this.lastSelfCheck.lanIps,
          vpnIps: [],
          dshPort: null,
          bridgePort: this.port,
          adbStatus: this.lastSelfCheck.adbStatus
        } : null;
        return sendJson(res, 200, {
          v: 2,
          ok: true,
          bridgeInstanceId: this.authStore.bridgeInstanceId,
          deviceName: this.authStore.state.deviceName,
          pluginVersion: this.pluginVersion,
          dshOrigin: isLoopback || isAuthed ? this.getDshOrigin?.() ?? null : null,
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
          selfCheck: selfCheckOut
        });
      }
      if (path === "/bridge/v1/local-pair" && req.method === "POST") {
        if (!isLoopbackAddr(req.socket?.remoteAddress)) {
          return sendError(res, 403, "loopback_only", "local-pair \u4EC5\u5141\u8BB8\u901A\u8FC7\u672C\u673A ADB \u96A7\u9053\u8C03\u7528", { retryable: false });
        }
        if (!this.allowLocalPair) {
          return sendError(res, 403, "local_pair_disabled", "\u624B\u673A\u7AEF\u5DF2\u7981\u7528\u4E00\u952E\u914D\u5BF9\uFF0C\u8BF7\u4F7F\u7528 8 \u4F4D\u914D\u5BF9\u7801", { retryable: false });
        }
        const body = await readJsonBody(req);
        if (body.trustConfirmed !== true) {
          return sendError(res, 400, "trust_confirmation_required", "\u9700\u8981\u7528\u6237\u786E\u8BA4\u4FE1\u4EFB\u6B64\u8BBE\u5907 (trustConfirmed: true)", {
            retryable: false
          });
        }
        this.pausedByPhone = false;
        const result = this.authStore.issueClientToken({
          clientName: body.clientName || "PC DSH",
          platform: body.platform || "unknown",
          transport: body.transport || "adb-usb"
        });
        return sendJson(res, 200, result);
      }
      if (path === "/bridge/v1/pair" && req.method === "POST") {
        const body = await readJsonBody(req);
        const outcome = this.authStore.consumePairingCode(body.code, {
          clientName: body.clientName,
          platform: body.platform,
          transport: body.transport || "adb"
        });
        if (!outcome.ok) {
          return sendError(res, outcome.status, outcome.code, outcome.message, { retryable: false });
        }
        this.pausedByPhone = false;
        return sendJson(res, 200, outcome.result);
      }
      if (path.startsWith("/proxy/")) {
        return await this.handleProxyHttp(req, res, url);
      }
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
          port: Number(body.port)
        });
        if (!ok) {
          return sendError(res, 400, "invalid_beacon_target", "\u9700\u8981\u63D0\u4F9B\u6709\u6548\u7684 PC \u5C40\u57DF\u7F51 hosts \u4E0E UDP port", { retryable: false });
        }
        this.sendBeaconToRegisteredPcs({ force: true });
        this.scheduleAdbMonitor();
        return sendJson(res, 200, { ok: true, adbStatus: this.lastSelfCheck?.adbStatus ?? null });
      }
      if (this.pausedByPhone && path !== "/bridge/v1/clients" && !path.startsWith("/bridge/v1/clients/") && path !== "/bridge/v1/phone-run-end") {
        return sendError(
          res,
          503,
          "paused_by_phone",
          "\u624B\u673A\u7AEF\u5DF2\u4E3B\u52A8\u65AD\u5F00\u5E76\u6682\u505C\u8FDE\u63A5\uFF0C\u8BF7\u5728\u624B\u673A\u7AEF\u70B9\u51FB\u300C\u6062\u590D\u8FDE\u63A5\u300D\u6216\u5728\u7535\u8111\u7AEF\u70B9\u51FB\u300C\u8FDE\u63A5\u300D\u6062\u590D",
          { retryable: false }
        );
      }
      if (path === "/bridge/v1/selfcheck" && req.method === "POST") {
        const selfCheck = await this.refreshSelfCheck();
        return sendJson(res, 200, { ok: true, selfCheck });
      }
      if (path === "/bridge/v1/adb/status" && req.method === "GET") {
        const forceRefresh = url.searchParams.get("refresh") === "1";
        const sc = forceRefresh ? await this.refreshSelfCheck({ allowLoopbackScan: true }) : await this.ensureFreshSelfCheck(15e3);
        return sendJson(res, 200, {
          ok: true,
          adbStatus: sc?.adbStatus ?? null,
          lanIps: sc?.lanIps ?? []
        });
      }
      if (path === "/bridge/v1/adb/ensure" && req.method === "POST") {
        const body = await readJsonBody(req);
        const out = await this.ensureWirelessAdb({
          allowUiFallback: body.allowUiFallback !== false,
          waitMs: typeof body.waitMs === "number" ? body.waitMs : 5e3
        });
        return sendJson(res, 200, out);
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
        return sendError(res, 503, "dsh_unavailable", "\u624B\u673A\u7AEF dsh web \u5C1A\u672A\u5C31\u7EEA", { retryable: true });
      }
      if (path === "/bridge/v1/tools" && req.method === "GET") {
        return sendJson(res, 200, this.toolProxy.listToolsPayload());
      }
      if (path === "/bridge/v1/skills" && req.method === "GET") {
        const payload = this.skillProxy ? await this.skillProxy.listSkillsPayload() : { rev: "0", skills: [] };
        return sendJson(res, 200, payload);
      }
      if (path.startsWith("/bridge/v1/skills/") && req.method === "GET") {
        if (!this.skillProxy) {
          return sendError(res, 404, "skills_unavailable", "\u624B\u673A\u7AEF\u672A\u6302\u8F7D skills \u4EE3\u7406", { retryable: false });
        }
        const rest = path.slice("/bridge/v1/skills/".length);
        if (rest.endsWith("/resource")) {
          const skillName2 = decodeURIComponent(rest.slice(0, -"/resource".length));
          const relPath = url.searchParams.get("path") || "";
          const doc = await this.skillProxy.readSkillResource(skillName2, relPath);
          if (!doc.ok) {
            return sendError(res, doc.status || 400, doc.code || "resource_error", doc.message || "\u8BFB\u53D6\u9644\u5E26\u6587\u6863\u5931\u8D25", {
              retryable: false
            });
          }
          return sendJson(res, 200, doc);
        }
        const skillName = decodeURIComponent(rest);
        const skill = await this.skillProxy.getSkillDocument(skillName);
        if (!skill) {
          return sendError(res, 404, "skill_not_found", `\u624B\u673A\u7AEF\u672A\u627E\u5230 skill\uFF1A${skillName}`, { retryable: false });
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
          sessionId: typeof body.sessionId === "string" ? body.sessionId : void 0,
          runId: typeof body.runId === "string" ? body.runId : void 0,
          signal: abortCtrl.signal
        });
        return sendJson(res, 200, result);
      }
      if (path === "/bridge/v1/phone-run-end" && req.method === "POST") {
        const body = await readJsonBody(req);
        const outcome = await this.toolProxy.endPhoneRun?.({
          sessionId: typeof body.sessionId === "string" ? body.sessionId : void 0,
          runId: typeof body.runId === "string" ? body.runId : void 0,
          completion: typeof body.completion === "string" ? body.completion : "other",
          returnToApp: body.returnToApp === true
        });
        return sendJson(res, 200, { ok: true, ...outcome || { ended: false } });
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
          return sendError(res, 503, "mirror_unavailable", "\u624B\u673A\u7AEF\u4F1A\u8BDD\u955C\u50CF\u7BA1\u7406\u5668\u672A\u5C31\u7EEA", { retryable: true });
        }
        const body = await readJsonBody(req);
        await this.mirrorManager.runMirrorTurn({ req, res, body });
        return;
      }
      if (path === "/bridge/v1/screen/status" && req.method === "GET") {
        if (!this.screenStreamer) {
          return sendError(res, 404, "screen_stream_unavailable", "\u624B\u673A\u7AEF\u672A\u542F\u7528\u672C\u5730\u76F4\u63A8\u89C6\u9891\u670D\u52A1", { retryable: false });
        }
        return sendJson(res, 200, { ok: true, status: this.screenStreamer.getStatus() });
      }
      if (path === "/bridge/v1/screen/displays" && req.method === "GET") {
        const displays = this.screenStreamer ? await this.screenStreamer.listDisplays() : [];
        return sendJson(res, 200, { ok: true, displays });
      }
      if (path === "/bridge/v1/screen/stage-binaries" && req.method === "POST") {
        if (!this.screenStreamer) {
          return sendError(res, 404, "screen_stream_unavailable", "\u624B\u673A\u7AEF\u672A\u542F\u7528\u672C\u5730\u76F4\u63A8\u89C6\u9891\u670D\u52A1", { retryable: false });
        }
        const body = await readJsonBody(req);
        const saved = this.screenStreamer.stageUploadedBinaries({
          scrcpyJarBase64: body.scrcpyJarBase64,
          bridgeJarBase64: body.bridgeJarBase64
        });
        return sendJson(res, 200, { ok: true, saved, status: this.screenStreamer.getStatus() });
      }
      if (path === "/bridge/v1/mirror/abort" && req.method === "POST") {
        const body = await readJsonBody(req);
        const out = this.mirrorManager ? this.mirrorManager.abortTurn(typeof body.phoneSessionId === "string" ? body.phoneSessionId : "") : { ok: true, aborted: false };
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
      this.clientTransports.set(client.clientId, isLoopbackAddr(remoteAddr) ? "adb-tunnel" : "lan");
      this.onStateChange?.();
      sendWsText(socket, {
        type: "hello",
        bridgeInstanceId: this.authStore.bridgeInstanceId,
        clientId: client.clientId,
        toolsRev: String(this.toolProxy.rev),
        dshPort: this.getDshPort(),
        transport: isLoopbackAddr(remoteAddr) ? "adb-tunnel" : "lan",
        adbStatus: this.lastSelfCheck?.adbStatus ?? null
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
        headers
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
    if (!origin) throw Object.assign(new Error("DSH Web server not ready"), { status: 503, code: "dsh_unavailable", retryable: true });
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
    return new Promise((resolve3, reject) => {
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
              if (parsed?.result?.ok) resolve3(parsed.result.value);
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

// packages/dsh-plugin-go-bridge-phone/lib/local-scrcpy-streamer.js
import { execFile as execFile2 } from "node:child_process";
import { createHash as createHash4, randomBytes as randomBytes4 } from "node:crypto";
import { existsSync as existsSync4, mkdirSync as mkdirSync2, readFileSync as readFileSync4, statSync, writeFileSync as writeFileSync2 } from "node:fs";
import http2 from "node:http";
import net2 from "node:net";
import { homedir as homedir3 } from "node:os";
import { dirname as dirname2, join as join3, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify as promisify2 } from "node:util";

// packages/dsh-plugin-go-bridge-phone/lib/scrcpy-protocol.js
var SCRCPY_SERVER_VERSION = "3.3.3";
var HEARTBEAT_BYTE = 4;
var HEADER_BYTES = 14;
var QUALITY_PROFILES = {
  high: { preset: "high", maxFps: 60, maxSize: 1080, bitRate: 6e6, shortLabel: "\u9AD8\u6E05 60fps" },
  balanced: { preset: "balanced", maxFps: 30, maxSize: 960, bitRate: 35e5, shortLabel: "\u5747\u8861 30fps" },
  low: { preset: "low", maxFps: 15, maxSize: 720, bitRate: 15e5, shortLabel: "\u7701\u6D41 15fps" }
};
function normalizeQualityPreset(raw, fallback = "balanced") {
  const s = String(raw ?? "").trim().toLowerCase();
  if (s === "high" || s === "ultra") return "high";
  if (s === "low" || s === "low-bandwidth") return "low";
  if (s === "balanced") return "balanced";
  return fallback;
}
function normalizeAudioMode(raw, fallback = "phone-only") {
  const s = String(raw ?? "").trim().toLowerCase();
  if (s === "phone-only" || s === "pc-only" || s === "both" || s === "mute-all") return s;
  return fallback;
}
function resolveAudioCaptureProfile(mode) {
  switch (normalizeAudioMode(mode)) {
    case "pc-only":
      return { enabled: true, source: "output", dup: false, forwardToPc: true };
    case "both":
      return { enabled: true, source: "playback", dup: true, forwardToPc: true };
    case "mute-all":
      return { enabled: true, source: "output", dup: false, forwardToPc: false };
    case "phone-only":
    default:
      return { enabled: false, source: "output", dup: false, forwardToPc: false };
  }
}
function align16(size) {
  const clamped = Math.max(160, Math.floor(Number(size) || 720));
  return Math.max(160, clamped - clamped % 16);
}
function encodeBinaryVideoFrame(pkt) {
  if (pkt.kind === "heartbeat") {
    return Buffer.from([HEARTBEAT_BYTE]);
  }
  const header = Buffer.alloc(HEADER_BYTES);
  if (pkt.kind === "scrcpy-config") {
    header[0] = 1;
    header.writeUInt32BE((pkt.width || 0) >>> 0, 1);
    header.writeUInt32BE((pkt.height || 0) >>> 0, 5);
    header.writeUInt32BE((pkt.displayId || 0) >>> 0, 9);
    header[13] = 0;
  } else if (pkt.kind === "scrcpy-frame") {
    header[0] = 2;
    header.writeUInt32BE(0, 1);
    header.writeUInt32BE(0, 5);
    header.writeUInt32BE((pkt.displayId || 0) >>> 0, 9);
    header[13] = pkt.keyframe ? 1 : 0;
  } else if (pkt.kind === "scrcpy-audio") {
    header[0] = 5;
    header.writeUInt32BE((pkt.sampleRate || 48e3) >>> 0, 1);
    header.writeUInt32BE((pkt.channels || 2) >>> 0, 5);
    header.writeUInt32BE(0, 9);
    header[13] = 0;
  } else {
    header[0] = 3;
    header.writeUInt32BE((pkt.width || 0) >>> 0, 1);
    header.writeUInt32BE((pkt.height || 0) >>> 0, 5);
    header.writeUInt32BE((pkt.displayId || 0) >>> 0, 9);
    header[13] = pkt.mimeType === "image/jpeg" ? 1 : pkt.mimeType === "image/webp" ? 2 : 0;
  }
  const payload = Buffer.isBuffer(pkt.data) ? pkt.data : Buffer.from(pkt.data.buffer, pkt.data.byteOffset, pkt.data.byteLength);
  return Buffer.concat([header, payload]);
}
var ScrcpyVideoStreamParser = class {
  constructor({ displayId = 0, onMeta, onPacket } = {}) {
    this.displayId = displayId;
    this.onMeta = onMeta;
    this.onPacket = onPacket;
    this.buf = Buffer.alloc(0);
    this.metaParsed = false;
    this.width = 1080;
    this.height = 2400;
    this.codecId = 0;
  }
  push(chunk) {
    if (!chunk || chunk.length === 0) return;
    this.buf = this.buf.length === 0 ? Buffer.from(chunk) : Buffer.concat([this.buf, chunk]);
    if (!this.metaParsed) {
      if (this.buf.length < 12) return;
      this.codecId = this.buf.readUInt32BE(0);
      this.width = this.buf.readUInt32BE(4) || this.width;
      this.height = this.buf.readUInt32BE(8) || this.height;
      this.buf = this.buf.subarray(12);
      this.metaParsed = true;
      this.onMeta?.({ codecId: this.codecId, width: this.width, height: this.height });
    }
    while (this.buf.length >= 12) {
      const ptsAndFlags = this.buf.readBigUInt64BE(0);
      const packetSize = this.buf.readUInt32BE(8);
      if (packetSize > 32 * 1024 * 1024) {
        throw new Error(`Invalid scrcpy video packet size: ${packetSize}`);
      }
      if (this.buf.length < 12 + packetSize) return;
      const payload = Buffer.from(this.buf.subarray(12, 12 + packetSize));
      this.buf = this.buf.subarray(12 + packetSize);
      const isConfig = (ptsAndFlags & 1n << 63n) !== 0n;
      const isKeyframe = (ptsAndFlags & 1n << 62n) !== 0n;
      const pts = ptsAndFlags & (1n << 62n) - 1n;
      if (isConfig) {
        this.onPacket?.({
          kind: "scrcpy-config",
          codec: "h264",
          width: this.width,
          height: this.height,
          displayId: this.displayId,
          data: payload
        });
      } else {
        this.onPacket?.({
          kind: "scrcpy-frame",
          codec: "h264",
          keyframe: isKeyframe,
          pts,
          displayId: this.displayId,
          data: payload
        });
      }
    }
  }
};
var ScrcpyAudioStreamParser = class {
  constructor({ onMeta, onPacket, onDisabled } = {}) {
    this.onMeta = onMeta;
    this.onPacket = onPacket;
    this.onDisabled = onDisabled;
    this.buf = Buffer.alloc(0);
    this.metaParsed = false;
    this.disabled = false;
  }
  push(chunk) {
    if (!chunk || chunk.length === 0 || this.disabled) return;
    this.buf = this.buf.length === 0 ? Buffer.from(chunk) : Buffer.concat([this.buf, chunk]);
    if (!this.metaParsed) {
      if (this.buf.length < 4) return;
      const codecId = this.buf.readUInt32BE(0);
      this.buf = this.buf.subarray(4);
      this.metaParsed = true;
      if (codecId === 0 || codecId === 1) {
        this.disabled = true;
        this.onDisabled?.(codecId === 0 ? "audio_disabled_by_device" : "audio_config_error");
        return;
      }
      this.onMeta?.({ codecId, sampleRate: 48e3, channels: 2 });
    }
    while (this.buf.length >= 12) {
      const ptsAndFlags = this.buf.readBigUInt64BE(0);
      const packetSize = this.buf.readUInt32BE(8);
      if (packetSize > 4 * 1024 * 1024) {
        throw new Error(`Invalid scrcpy audio packet size: ${packetSize}`);
      }
      if (this.buf.length < 12 + packetSize) return;
      const payload = Buffer.from(this.buf.subarray(12, 12 + packetSize));
      this.buf = this.buf.subarray(12 + packetSize);
      const isConfig = (ptsAndFlags & 1n << 63n) !== 0n;
      const pts = ptsAndFlags & (1n << 62n) - 1n;
      if (isConfig || payload.length === 0) continue;
      this.onPacket?.({
        kind: "scrcpy-audio",
        codec: "raw",
        sampleRate: 48e3,
        channels: 2,
        pts,
        data: payload
      });
    }
  }
};
var KEY_NAME_MAP = {
  KEYCODE_HOME: 3,
  HOME: 3,
  KEYCODE_BACK: 4,
  BACK: 4,
  KEYCODE_VOLUME_UP: 24,
  VOLUME_UP: 24,
  KEYCODE_VOLUME_DOWN: 25,
  VOLUME_DOWN: 25,
  KEYCODE_POWER: 26,
  POWER: 26,
  KEYCODE_ENTER: 66,
  ENTER: 66,
  KEYCODE_DEL: 67,
  BACKSPACE: 67,
  KEYCODE_APP_SWITCH: 187,
  APP_SWITCH: 187,
  RECENTS: 187,
  KEYCODE_WAKEUP: 224,
  WAKEUP: 224,
  KEYCODE_SLEEP: 223,
  SLEEP: 223
};
function resolveAndroidKeyCode(raw) {
  if (typeof raw === "number" && Number.isInteger(raw) && raw > 0) return raw;
  const s = String(raw ?? "").trim().toUpperCase();
  if (/^\d+$/.test(s)) return Number(s);
  return KEY_NAME_MAP[s] ?? KEY_NAME_MAP[`KEYCODE_${s}`] ?? 0;
}
function encodeScrollFixed16(delta) {
  const clamped = Math.max(-1, Math.min(1, Number(delta || 0) / 16));
  const scaled = Math.round(clamped * 32768);
  return Math.max(-32768, Math.min(32767, scaled));
}
function clampInt(val, min, max) {
  const n = Math.round(Number(val) || 0);
  return Math.max(min, Math.min(max, n));
}
function encodeInjectKeyPacket(action, keyCode, repeat = 0, metaState = 0) {
  const buf = Buffer.alloc(14);
  buf[0] = 0;
  buf[1] = action & 255;
  buf.writeUInt32BE(keyCode >>> 0, 2);
  buf.writeUInt32BE(repeat >>> 0, 6);
  buf.writeUInt32BE(metaState >>> 0, 10);
  return buf;
}
function encodeScrcpyControlCommand(command, dims = { width: 1080, height: 2400 }) {
  if (!command || typeof command !== "object") return [];
  const defaultW = Math.max(1, Math.round(dims?.width || 1080));
  const defaultH = Math.max(1, Math.round(dims?.height || 2400));
  if (command.type === "touch-down" || command.type === "touch-move" || command.type === "touch-up") {
    const w = Math.max(1, Math.min(65535, Math.round(command.width || defaultW)));
    const h = Math.max(1, Math.min(65535, Math.round(command.height || defaultH)));
    const x = clampInt(command.x, 0, w);
    const y = clampInt(command.y, 0, h);
    const action = command.type === "touch-down" ? 0 : command.type === "touch-move" ? 2 : 1;
    const isUp = command.type === "touch-up";
    const pointerId = BigInt(Math.max(0, Math.round(Number(command.pointerId ?? 1))));
    const pressure = isUp ? 0 : 65535;
    const buttons = isUp ? 0 : 1;
    const buf = Buffer.alloc(32);
    buf[0] = 2;
    buf[1] = action;
    buf.writeBigUInt64BE(pointerId, 2);
    buf.writeInt32BE(x, 10);
    buf.writeInt32BE(y, 14);
    buf.writeUInt16BE(w, 18);
    buf.writeUInt16BE(h, 20);
    buf.writeUInt16BE(pressure, 22);
    buf.writeUInt32BE(1, 24);
    buf.writeUInt32BE(buttons, 28);
    return [buf];
  }
  if (command.type === "scroll") {
    const w = Math.max(1, Math.min(65535, Math.round(command.width || defaultW)));
    const h = Math.max(1, Math.min(65535, Math.round(command.height || defaultH)));
    const x = clampInt(command.x, 0, w);
    const y = clampInt(command.y, 0, h);
    const buf = Buffer.alloc(21);
    buf[0] = 3;
    buf.writeInt32BE(x, 1);
    buf.writeInt32BE(y, 5);
    buf.writeUInt16BE(w, 9);
    buf.writeUInt16BE(h, 11);
    buf.writeInt16BE(encodeScrollFixed16(command.deltaX ?? 0), 13);
    buf.writeInt16BE(encodeScrollFixed16(command.deltaY ?? 0), 15);
    buf.writeUInt32BE(0, 17);
    return [buf];
  }
  if (command.type === "key") {
    const keyCode = resolveAndroidKeyCode(command.keyCode);
    if (!keyCode) return [];
    const meta = Number(command.metaState || 0) >>> 0;
    if (command.action === "down") return [encodeInjectKeyPacket(0, keyCode, 0, meta)];
    if (command.action === "up") return [encodeInjectKeyPacket(1, keyCode, 0, meta)];
    return [encodeInjectKeyPacket(0, keyCode, 0, meta), encodeInjectKeyPacket(1, keyCode, 0, meta)];
  }
  if (command.type === "text") {
    const text = String(command.text ?? "");
    if (!text) return [];
    const utf8 = Buffer.from(text, "utf8");
    const buf = Buffer.alloc(5 + utf8.length);
    buf[0] = 1;
    buf.writeUInt32BE(utf8.length, 1);
    utf8.copy(buf, 5);
    return [buf];
  }
  if (command.type === "clipboard") {
    const text = String(command.text ?? "");
    const utf8 = Buffer.from(text, "utf8");
    const buf = Buffer.alloc(14 + utf8.length);
    buf[0] = 9;
    buf.writeBigUInt64BE(BigInt(Date.now() & 2147483647), 1);
    buf[9] = command.paste === false ? 0 : 1;
    buf.writeUInt32BE(utf8.length, 10);
    utf8.copy(buf, 14);
    return [buf];
  }
  if (command.type === "screen-power") {
    const on = command.mode === "normal" || command.mode === true || command.mode === 2;
    return [Buffer.from([10, on ? 1 : 0])];
  }
  return [];
}

// packages/dsh-plugin-go-bridge-phone/lib/local-scrcpy-streamer.js
var MODULE_DIR = dirname2(fileURLToPath(import.meta.url));
var execFileAsync2 = promisify2(execFile2);
var WS_GUID2 = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
var REMOTE_SCRCPY_JAR = `/data/local/tmp/dsh-bridge-scrcpy-server-v${SCRCPY_SERVER_VERSION}.jar`;
var REMOTE_BRIDGE_JAR = "/data/local/tmp/dsh-scrcpy-tcp-bridge.jar";
var REMOTE_LOG_FILE = "/data/local/tmp/dsh-scrcpy-bridge.log";
function encodeWsFrame2(opcode, payloadBuf) {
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
function sendWsText2(socket, obj) {
  if (socket.destroyed || !socket.writable) return;
  try {
    socket.write(encodeWsFrame2(1, Buffer.from(JSON.stringify(obj), "utf8")));
  } catch {
  }
}
function sendWsBinary(socket, buf) {
  if (socket.destroyed || !socket.writable) return;
  try {
    socket.write(encodeWsFrame2(2, buf));
  } catch {
  }
}
function closeWs(socket, code = 1e3, reason = "") {
  if (socket.destroyed || !socket.writable) return;
  try {
    const reasonBuf = Buffer.from(reason, "utf8").subarray(0, 120);
    const payload = Buffer.alloc(2 + reasonBuf.byteLength);
    payload.writeUInt16BE(code, 0);
    reasonBuf.copy(payload, 2);
    socket.end(encodeWsFrame2(8, payload));
  } catch {
    socket.destroy();
  }
}
function attachWsReader2(socket, onText, onClose) {
  let buf = Buffer.alloc(0);
  socket.on("data", (chunk) => {
    buf = buf.length === 0 ? chunk : Buffer.concat([buf, chunk]);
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
        closeWs(socket, 1e3);
        return;
      }
      if (opcode === 9) {
        if (!socket.destroyed && socket.writable) {
          socket.write(encodeWsFrame2(10, payload));
        }
        continue;
      }
      if (opcode === 1) {
        onText(payload.toString("utf8"));
      }
    }
  });
  socket.on("close", onClose);
  socket.on("error", onClose);
}
function extractToken(req, url) {
  const auth = req.headers.authorization;
  if (typeof auth === "string" && auth.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  const q = url.searchParams.get("token");
  return q ? q.trim() : null;
}
function shellQuote(arg) {
  return `'${String(arg).replace(/'/g, "'\\''")}'`;
}
function extractShellText(result) {
  if (typeof result === "string") return result;
  if (result && typeof result === "object") {
    if (typeof result.stdout === "string") return result.stdout;
    if (Array.isArray(result.content)) {
      return result.content.filter((b) => b && b.type === "text" && typeof b.text === "string").map((b) => b.text).join("\n");
    }
    if (typeof result.text === "string") return result.text;
    if (typeof result.output === "string") return result.output;
  }
  return "";
}
function isAndroidShellDisabledOutput(text, result) {
  if (result && typeof result === "object" && result.errorCode === "disabled") return true;
  return /"errorCode"\s*:\s*"disabled"|android_shell.*disabled|Android Shell.*关闭/i.test(text || "");
}
function parseDumpsysDisplaysSimple(raw) {
  const list = [];
  const seen = /* @__PURE__ */ new Set();
  const re = /DisplayInfo\{"([^"]*)"[^}]*?displayId\s+(\d+)[^}]*?real\s+(\d+)\s*x\s*(\d+)/g;
  let m;
  while ((m = re.exec(raw || "")) !== null) {
    const id = Number(m[2]);
    if (seen.has(id)) continue;
    seen.add(id);
    const name2 = m[1] || (id === 0 ? "\u4E3B\u5C4F\u5E55" : `\u5C4F\u5E55 #${id}`);
    list.push({
      id,
      name: id === 0 ? "\u4E3B\u5C4F\u5E55" : name2,
      width: Number(m[3]) || 1080,
      height: Number(m[4]) || 2400,
      isVirtual: id > 0,
      isDshBackground: /dsh/i.test(name2)
    });
  }
  if (list.length === 0) {
    const wm = /(\d+)\s*x\s*(\d+)/.exec(raw || "");
    if (wm) {
      list.push({
        id: 0,
        name: "\u4E3B\u5C4F\u5E55",
        width: Number(wm[1]),
        height: Number(wm[2]),
        isVirtual: false,
        isDshBackground: false
      });
    }
  }
  return list;
}
var PhoneLocalScrcpyStreamer = class {
  constructor({
    authStore,
    toolProxy,
    bindHost = "0.0.0.0",
    preferredPort = 3092,
    getAdbStatus,
    scrcpyJarPath,
    bridgeJarPath,
    cacheDir,
    shellRunner,
    launchBridgeOverride,
    heartbeatIntervalMs = 2e3,
    idleStopDelayMs = 1500
  } = {}) {
    this.authStore = authStore;
    this.toolProxy = toolProxy;
    this.bindHost = typeof bindHost === "string" && bindHost.trim() ? bindHost.trim() : "0.0.0.0";
    this.preferredPort = preferredPort;
    this.getAdbStatus = getAdbStatus || null;
    this.cacheDir = cacheDir || join3(process.env.DSH_HOME?.trim() || join3(homedir3(), ".dsh"), "dsh-go-bridge", "scrcpy");
    this.customScrcpyJarPath = scrcpyJarPath || null;
    this.customBridgeJarPath = bridgeJarPath || null;
    this.customShellRunner = shellRunner || null;
    this.launchBridgeOverride = launchBridgeOverride || null;
    this.heartbeatIntervalMs = heartbeatIntervalMs;
    this.idleStopDelayMs = idleStopDelayMs;
    this.server = null;
    this.port = null;
    this.viewers = /* @__PURE__ */ new Set();
    this.tcpServer = null;
    this.tcpPort = null;
    this.sessionToken = null;
    this.sessionId = 0;
    this.videoTcp = null;
    this.audioTcp = null;
    this.controlTcp = null;
    this.videoParser = null;
    this.audioParser = null;
    this.quality = "balanced";
    this.audioMode = "phone-only";
    this.audioState = "off";
    this.audioError = null;
    this.audioFallbackVideoOnly = false;
    this.displayId = 0;
    this.width = 1080;
    this.height = 2400;
    this.running = false;
    this.streaming = false;
    this.startingPromise = null;
    this.activeRunnerName = null;
    this.lastError = null;
    this.lastConfigFrame = null;
    this.lastKeyframeFrame = null;
    this.heartbeatTimer = null;
    this.idleStopTimer = null;
    this.stagedSignature = null;
  }
  resolveBundledFile(filename) {
    const candidates = [
      join3(this.cacheDir, filename),
      resolve(MODULE_DIR, "..", "resources", "scrcpy", filename),
      resolve(MODULE_DIR, "..", "..", "resources", "scrcpy", filename),
      resolve(MODULE_DIR, "..", "..", "..", "resources", "scrcpy", filename)
    ];
    return candidates.find((p) => existsSync4(p)) || null;
  }
  getScrcpyJarPath() {
    if (this.customScrcpyJarPath && existsSync4(this.customScrcpyJarPath)) return this.customScrcpyJarPath;
    return this.resolveBundledFile("scrcpy-server.jar");
  }
  getBridgeJarPath() {
    if (this.customBridgeJarPath && existsSync4(this.customBridgeJarPath)) return this.customBridgeJarPath;
    return this.resolveBundledFile("dsh-scrcpy-tcp-bridge.jar");
  }
  stageUploadedBinaries({ scrcpyJarBase64, bridgeJarBase64 } = {}) {
    mkdirSync2(this.cacheDir, { recursive: true });
    const saved = {};
    if (typeof scrcpyJarBase64 === "string" && scrcpyJarBase64.trim()) {
      const buf = Buffer.from(scrcpyJarBase64.trim(), "base64");
      const dst = join3(this.cacheDir, "scrcpy-server.jar");
      writeFileSync2(dst, buf);
      saved.scrcpyJarBytes = buf.byteLength;
    }
    if (typeof bridgeJarBase64 === "string" && bridgeJarBase64.trim()) {
      const buf = Buffer.from(bridgeJarBase64.trim(), "base64");
      const dst = join3(this.cacheDir, "dsh-scrcpy-tcp-bridge.jar");
      writeFileSync2(dst, buf);
      saved.bridgeJarBytes = buf.byteLength;
    }
    this.stagedSignature = null;
    return saved;
  }
  getStatus() {
    return {
      port: this.port,
      running: this.running,
      streaming: this.streaming,
      transport: "phone-lan-scrcpy",
      viewersCount: this.viewers.size,
      quality: this.quality,
      audioMode: this.audioMode,
      audioState: this.audioState,
      audioError: this.audioError,
      displayId: this.displayId,
      width: this.width,
      height: this.height,
      runner: this.activeRunnerName,
      binariesReady: Boolean(this.getScrcpyJarPath() && this.getBridgeJarPath()),
      lastError: this.lastError
    };
  }
  async startServer() {
    if (this.server) return this.port;
    const srv = http2.createServer((_req, res) => {
      const body = JSON.stringify({ ok: true, service: "dsh-go-bridge-screen-stream", ...this.getStatus() });
      res.writeHead(200, { "content-type": "application/json; charset=utf-8", "content-length": Buffer.byteLength(body) });
      res.end(body);
    });
    srv.on("upgrade", (req, socket, head) => {
      this.handleUpgrade(req, socket, head);
    });
    srv.on("error", () => {
    });
    const candidates = this.preferredPort === 0 ? [0] : Array.from({ length: 8 }, (_, i) => this.preferredPort + i);
    for (const candidate of candidates) {
      try {
        await new Promise((resolveListen, rejectListen) => {
          const onErr = (err) => {
            srv.off("listening", onListen);
            rejectListen(err);
          };
          const onListen = () => {
            srv.off("error", onErr);
            resolveListen();
          };
          srv.once("error", onErr);
          srv.once("listening", onListen);
          srv.listen(candidate, this.bindHost);
        });
        const addr = srv.address();
        this.server = srv;
        this.port = typeof addr === "object" && addr ? addr.port : candidate;
        return this.port;
      } catch (err) {
        if (err?.code !== "EADDRINUSE") throw err;
      }
    }
    return null;
  }
  async stop() {
    this.clearIdleStopTimer();
    await this.stopStreamSession();
    for (const v of [...this.viewers]) {
      closeWs(v.socket, 1001, "Stream server stopping");
    }
    this.viewers.clear();
    if (this.server) {
      const srv = this.server;
      this.server = null;
      this.port = null;
      await new Promise((r) => srv.close(() => r()));
    }
  }
  kickClientIds(clientIds) {
    const idSet = new Set(clientIds);
    for (const v of [...this.viewers]) {
      if (idSet.has(v.clientId)) {
        closeWs(v.socket, 4401, "Authorization revoked");
        this.viewers.delete(v);
      }
    }
    if (this.viewers.size === 0 && this.running) {
      this.scheduleIdleStop();
    }
  }
  handleUpgrade(req, socket, _head) {
    const remoteAddr = req.socket?.remoteAddress;
    const allowed = isLoopbackAddress(this.bindHost) ? isLoopbackAddress(remoteAddr) : isAllowedLanOrLoopbackAddress(remoteAddr);
    if (!allowed) {
      socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
      return;
    }
    const url = new URL(req.url || "/", `http://127.0.0.1:${this.port || 3092}`);
    if (url.pathname !== "/bridge/v1/screen/ws" && url.pathname !== "/screen/ws") {
      socket.end("HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n");
      return;
    }
    const token = extractToken(req, url);
    const client = this.authStore?.verifyToken(token);
    if (!client) {
      socket.end("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
      return;
    }
    const wsKey = req.headers["sec-websocket-key"];
    if (typeof wsKey !== "string" || !wsKey) {
      socket.end("HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n");
      return;
    }
    const accept = createHash4("sha1").update(wsKey + WS_GUID2).digest("base64");
    socket.write(
      [
        "HTTP/1.1 101 Switching Protocols",
        "Upgrade: websocket",
        "Connection: Upgrade",
        `Sec-WebSocket-Accept: ${accept}`,
        "\r\n"
      ].join("\r\n")
    );
    socket.setNoDelay?.(true);
    this.clearIdleStopTimer();
    const viewer = { socket, clientId: client.clientId };
    this.viewers.add(viewer);
    sendWsText2(socket, { type: "screen-status", ...this.getStatus() });
    if (this.lastConfigFrame) {
      sendWsBinary(socket, this.lastConfigFrame);
      if (this.lastKeyframeFrame) {
        sendWsBinary(socket, this.lastKeyframeFrame);
      }
    }
    const cleanup = () => {
      this.viewers.delete(viewer);
      if (this.viewers.size === 0 && this.running) {
        this.scheduleIdleStop();
      }
    };
    attachWsReader2(
      socket,
      (rawText) => {
        void this.handleClientMessage(socket, rawText);
      },
      cleanup
    );
  }
  async handleClientMessage(socket, rawText) {
    let msg;
    try {
      msg = JSON.parse(rawText);
    } catch {
      return;
    }
    if (!msg || typeof msg !== "object") return;
    try {
      if (msg.type === "start") {
        const quality = normalizeQualityPreset(msg.quality, this.quality);
        const audioMode = normalizeAudioMode(msg.audioMode, this.audioMode);
        const displayId = Number.isInteger(msg.displayId) && msg.displayId >= 0 ? msg.displayId : this.displayId;
        const needRestart = !this.running || quality !== this.quality || displayId !== this.displayId || audioMode !== this.audioMode;
        this.quality = quality;
        this.audioMode = audioMode;
        this.displayId = displayId;
        if (needRestart) {
          await this.startStreamSession();
        } else {
          sendWsText2(socket, { type: "screen-status", ...this.getStatus() });
          if (this.lastConfigFrame) {
            sendWsBinary(socket, this.lastConfigFrame);
            if (this.lastKeyframeFrame) sendWsBinary(socket, this.lastKeyframeFrame);
          }
        }
        return;
      }
      if (msg.type === "set-quality") {
        const next = normalizeQualityPreset(msg.quality, this.quality);
        if (next !== this.quality) {
          this.quality = next;
          if (this.running) await this.startStreamSession();
          else this.broadcastStatus();
        }
        return;
      }
      if (msg.type === "set-audio-mode") {
        const next = normalizeAudioMode(msg.mode, this.audioMode);
        const prevProfile = resolveAudioCaptureProfile(this.audioMode);
        const nextProfile = resolveAudioCaptureProfile(next);
        const wasFallback = this.audioFallbackVideoOnly;
        this.audioMode = next;
        this.audioFallbackVideoOnly = false;
        const needsRestart = wasFallback && nextProfile.enabled || prevProfile.enabled !== nextProfile.enabled || nextProfile.enabled && (prevProfile.source !== nextProfile.source || prevProfile.dup !== nextProfile.dup);
        if (!nextProfile.enabled) {
          this.audioState = "off";
          this.audioError = null;
        }
        if (needsRestart && this.running) {
          await this.startStreamSession();
        } else {
          this.broadcastStatus();
        }
        return;
      }
      if (msg.type === "set-display") {
        const nextId = Number.isInteger(msg.displayId) && msg.displayId >= 0 ? msg.displayId : 0;
        if (nextId !== this.displayId) {
          this.displayId = nextId;
          if (this.running) await this.startStreamSession();
          else this.broadcastStatus();
        }
        return;
      }
      if (msg.type === "request-keyframe") {
        if (this.lastConfigFrame && this.lastKeyframeFrame) {
          sendWsBinary(socket, this.lastConfigFrame);
          sendWsBinary(socket, this.lastKeyframeFrame);
        } else if (this.running) {
          await this.startStreamSession();
        }
        return;
      }
      if (msg.type === "control" && msg.command) {
        const ok = this.sendControlCommand(msg.command);
        if (!ok) {
          sendWsText2(socket, { type: "control-rejected", code: "control_not_ready", message: "\u6295\u5C4F\u63A7\u5236\u901A\u9053\u5C1A\u672A\u5C31\u7EEA" });
        }
        return;
      }
      if (msg.type === "stop") {
        await this.stopStreamSession();
        this.broadcastStatus();
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.lastError = message;
      sendWsText2(socket, {
        type: "screen-error",
        code: err?.code || "stream_start_failed",
        message
      });
      this.broadcastStatus();
    }
  }
  sendControlCommand(command) {
    if (!this.controlTcp || this.controlTcp.destroyed || !this.controlTcp.writable) {
      return false;
    }
    const packets = encodeScrcpyControlCommand(command, { width: this.width, height: this.height });
    if (packets.length === 0) return true;
    try {
      for (const pkt of packets) {
        this.controlTcp.write(pkt);
      }
      return true;
    } catch {
      return false;
    }
  }
  /**
   * Execute a privileged shell command locally on the phone (ZERO PC ADB required).
   * Tries in order:
   *  1. Custom injected runner (tests)
   *  2. `dsh-Go` native `mcp__phone__android_shell` tool (Shizuku / self-ADB)
   *  3. Direct local `rish` / `su` binary
   *  4. Phone-local `adb -s 127.0.0.1:<port> shell`
   */
  async runLocalShell(command, timeoutMs = 8e3) {
    if (this.customShellRunner) {
      this.activeRunnerName = "custom";
      return this.customShellRunner(command, timeoutMs);
    }
    const errors = [];
    if (this.toolProxy && typeof this.toolProxy.executeTool === "function") {
      const androidShellDef = this.toolProxy.listDefinitions?.()?.find((d) => d.name === "mcp__phone__android_shell");
      if (androidShellDef) {
        try {
          const props = androidShellDef?.parameters?.properties || {};
          const argKey = "command" in props ? "command" : "cmd" in props ? "cmd" : "command";
          const out = await this.toolProxy.executeTool("mcp__phone__android_shell", { [argKey]: command });
          const text = extractShellText(out);
          if (!out?.isError && !isAndroidShellDisabledOutput(text, out)) {
            this.activeRunnerName = "dsh-android-shell";
            return text;
          }
          errors.push(`android_shell: ${text.slice(0, 140) || "disabled"}`);
        } catch (err2) {
          errors.push(`android_shell: ${err2 instanceof Error ? err2.message : String(err2)}`);
        }
      }
    }
    const binCandidates = [
      { name: "rish", bin: "/data/local/tmp/rish", args: ["-c", command] },
      { name: "rish", bin: "rish", args: ["-c", command] },
      { name: "su", bin: "su", args: ["-c", command] }
    ];
    for (const cand of binCandidates) {
      if (cand.bin.startsWith("/") && !existsSync4(cand.bin)) continue;
      try {
        const { stdout } = await execFileAsync2(cand.bin, cand.args, {
          encoding: "utf8",
          timeout: timeoutMs,
          killSignal: "SIGKILL",
          maxBuffer: 4 * 1024 * 1024
        });
        this.activeRunnerName = cand.name;
        return stdout;
      } catch (err2) {
        errors.push(`${cand.name}: ${err2?.code || err2?.message || "failed"}`);
      }
    }
    const adbStatus = this.getAdbStatus?.();
    const localPort = adbStatus?.port || 5555;
    try {
      await execFileAsync2("adb", ["connect", `127.0.0.1:${localPort}`], {
        encoding: "utf8",
        timeout: 2500,
        killSignal: "SIGKILL"
      });
      const { stdout } = await execFileAsync2("adb", ["-s", `127.0.0.1:${localPort}`, "shell", command], {
        encoding: "utf8",
        timeout: timeoutMs,
        killSignal: "SIGKILL",
        maxBuffer: 4 * 1024 * 1024
      });
      this.activeRunnerName = `local-adb:${localPort}`;
      return stdout;
    } catch (err2) {
      errors.push(`local-adb: ${err2?.code || err2?.message || "unavailable"}`);
    }
    const err = new Error(
      "\u624B\u673A\u7AEF\u672A\u542F\u7528\u672C\u673A Shell \u6743\u9650\uFF0C\u65E0\u6CD5\u672C\u5730\u62C9\u8D77 scrcpy \u76F4\u63A8\u3002\u8BF7\u5728\u624B\u673A dsh-Go\u300C\u8BBE\u7F6E \u2192 \u624B\u673A\u64CD\u63A7 \u2192 \u66F4\u591A\u8BBE\u7F6E \u2192 Android Shell\u300D\u4E2D\u5F00\u542F Shizuku \u6216\u81EA\u8FDE ADB\uFF08\u5F00\u542F\u540E\u53EF 60fps \u8131\u79BB PC ADB \u76F4\u63A8\uFF09"
    );
    err.code = "shell_unavailable";
    err.details = errors;
    throw err;
  }
  async listDisplays() {
    try {
      const raw = await this.runLocalShell("dumpsys display | grep -E 'DisplayInfo\\{' || wm size", 5e3);
      return parseDumpsysDisplaysSimple(raw);
    } catch {
      return [];
    }
  }
  async stageBinaryViaShell(localPath, remotePath) {
    const buf = readFileSync4(localPath);
    const expectedSize = buf.byteLength;
    try {
      const checkOut = await this.runLocalShell(
        `[ -f ${shellQuote(remotePath)} ] && wc -c < ${shellQuote(remotePath)} || echo 0`,
        4e3
      );
      const remoteSize = Number.parseInt(String(checkOut || "").trim().split(/\s+/)[0], 10);
      if (remoteSize === expectedSize) return;
    } catch {
    }
    const tmpB64 = `${remotePath}.b64`;
    const b64 = buf.toString("base64");
    const chunkSize = 12e3;
    await this.runLocalShell(`rm -f ${shellQuote(tmpB64)} ${shellQuote(remotePath)}`, 4e3);
    for (let i = 0; i < b64.length; i += chunkSize) {
      const slice = b64.slice(i, i + chunkSize);
      const op = i === 0 ? ">" : ">>";
      await this.runLocalShell(`printf '%s' ${shellQuote(slice)} ${op} ${shellQuote(tmpB64)}`, 5e3);
    }
    await this.runLocalShell(
      `base64 -d ${shellQuote(tmpB64)} > ${shellQuote(remotePath)} && rm -f ${shellQuote(tmpB64)} && chmod 644 ${shellQuote(remotePath)}`,
      6e3
    );
  }
  async ensureBinariesStaged() {
    const scrcpyJar = this.getScrcpyJarPath();
    const bridgeJar = this.getBridgeJarPath();
    if (!scrcpyJar || !bridgeJar) {
      const err = new Error("\u624B\u673A\u7AEF\u7F3A\u5C11 scrcpy-server.jar \u6216 dsh-scrcpy-tcp-bridge.jar \u8D44\u6E90\u6587\u4EF6");
      err.code = "binaries_missing";
      throw err;
    }
    const sig = `${statSync(scrcpyJar).size}:${statSync(bridgeJar).size}`;
    if (this.stagedSignature === sig) return;
    await this.stageBinaryViaShell(scrcpyJar, REMOTE_SCRCPY_JAR);
    await this.stageBinaryViaShell(bridgeJar, REMOTE_BRIDGE_JAR);
    this.stagedSignature = sig;
  }
  async startStreamSession() {
    if (this.startingPromise) {
      await this.startingPromise.catch(() => {
      });
    }
    const run = this._startStreamSessionInner().finally(() => {
      if (this.startingPromise === run) this.startingPromise = null;
    });
    this.startingPromise = run;
    return run;
  }
  async _startStreamSessionInner() {
    await this.stopStreamSession();
    const mySessionId = ++this.sessionId;
    this.running = true;
    this.streaming = false;
    this.lastError = null;
    this.lastConfigFrame = null;
    this.lastKeyframeFrame = null;
    const profile = QUALITY_PROFILES[this.quality] || QUALITY_PROFILES.balanced;
    const audioProfile = resolveAudioCaptureProfile(this.audioMode);
    const wantAudio = audioProfile.enabled && !this.audioFallbackVideoOnly;
    if (wantAudio) {
      this.audioState = "starting";
      this.audioError = null;
    } else if (!audioProfile.enabled) {
      this.audioState = "off";
      this.audioError = null;
    }
    this.broadcastStatus();
    const token = randomBytes4(16).toString("hex");
    const scidBuf = randomBytes4(4);
    scidBuf[0] = scidBuf[0] & 127;
    if (scidBuf.readUInt32BE(0) === 0) scidBuf[3] = 1;
    const scidHex = scidBuf.toString("hex");
    this.sessionToken = token;
    let videoReadyResolve;
    let videoReadyReject;
    const videoReadyPromise = new Promise((res, rej) => {
      videoReadyResolve = res;
      videoReadyReject = rej;
    });
    const tcpSrv = net2.createServer((sock) => {
      sock.setNoDelay(true);
      sock.on("error", () => {
      });
      let headerDone = false;
      let role = "";
      let leftover = Buffer.alloc(0);
      sock.on("data", (chunk) => {
        if (this.sessionId !== mySessionId) {
          sock.destroy();
          return;
        }
        if (!headerDone) {
          leftover = leftover.length === 0 ? chunk : Buffer.concat([leftover, chunk]);
          const nl = leftover.indexOf(10);
          if (nl === -1) {
            if (leftover.length > 256) sock.destroy();
            return;
          }
          const line = leftover.subarray(0, nl).toString("ascii").trim();
          const rest = leftover.subarray(nl + 1);
          leftover = Buffer.alloc(0);
          headerDone = true;
          const parts = line.split(/\s+/);
          if (parts.length !== 3 || parts[0] !== "DSH_SCRCPY_V1" || parts[1] !== token) {
            sock.destroy();
            return;
          }
          role = parts[2];
          this.attachBridgeSocket(mySessionId, role, sock, rest, videoReadyResolve, videoReadyReject);
          return;
        }
        this.handleBridgeSocketData(mySessionId, role, chunk);
      });
      sock.on("close", () => {
        if (this.sessionId !== mySessionId) return;
        if (role === "video" && this.videoTcp === sock) {
          this.streaming = false;
          this.videoTcp = null;
          this.broadcastStatus();
        } else if (role === "audio" && this.audioTcp === sock) {
          this.audioTcp = null;
        } else if (role === "control" && this.controlTcp === sock) {
          this.controlTcp = null;
        }
      });
    });
    tcpSrv.on("error", () => {
    });
    await new Promise((res, rej) => {
      tcpSrv.once("error", rej);
      tcpSrv.listen(0, "127.0.0.1", () => {
        tcpSrv.off("error", rej);
        res();
      });
    });
    const addr = tcpSrv.address();
    this.tcpServer = tcpSrv;
    this.tcpPort = typeof addr === "object" && addr ? addr.port : 0;
    const scrcpyArgs = [
      SCRCPY_SERVER_VERSION,
      `scid=${scidHex}`,
      "tunnel_forward=true",
      "send_dummy_byte=true",
      "send_device_meta=false",
      "send_codec_meta=true",
      "send_frame_meta=true",
      "video=true",
      "video_codec=h264",
      `max_fps=${profile.maxFps}`,
      `max_size=${align16(profile.maxSize)}`,
      `video_bit_rate=${profile.bitRate}`,
      `display_id=${this.displayId}`,
      "control=true",
      "power_off_on_close=false",
      "stay_awake=false",
      "cleanup=false",
      `audio=${wantAudio ? "true" : "false"}`
    ];
    if (wantAudio) {
      scrcpyArgs.push("audio_codec=raw", `audio_source=${audioProfile.source}`);
      if (audioProfile.dup) scrcpyArgs.push("audio_dup=true");
    }
    const launchTimer = setTimeout(() => {
      videoReadyReject(new Error("\u7B49\u5F85\u624B\u673A\u672C\u5730 scrcpy \u89C6\u9891\u6D41\u8D85\u65F6\uFF088 \u79D2\u672A\u6536\u5230\u89C6\u9891\u5934\uFF09"));
    }, 8e3);
    launchTimer.unref?.();
    try {
      if (this.launchBridgeOverride) {
        await this.launchBridgeOverride({
          tcpPort: this.tcpPort,
          token,
          scidHex,
          hasAudio: wantAudio,
          hasControl: true,
          scrcpyArgs
        });
      } else {
        await this.ensureBinariesStaged();
        const bridgeCmdArgs = [
          String(this.tcpPort),
          token,
          scidHex,
          wantAudio ? "1" : "0",
          "1",
          ...scrcpyArgs
        ].map(shellQuote).join(" ");
        const launchCmd = [
          `CLASSPATH=${REMOTE_SCRCPY_JAR}:${REMOTE_BRIDGE_JAR}`,
          `nohup app_process / DshScrcpyTcpBridge ${bridgeCmdArgs}`,
          `>${REMOTE_LOG_FILE} 2>&1 </dev/null & echo $!`
        ].join(" ");
        await this.runLocalShell(launchCmd, 6e3);
      }
      await videoReadyPromise;
      clearTimeout(launchTimer);
      if (this.sessionId !== mySessionId) return;
      this.streaming = true;
      this.startHeartbeatLoop();
      this.broadcastStatus();
    } catch (err) {
      clearTimeout(launchTimer);
      if (wantAudio && this.sessionId === mySessionId && this.running && err?.code !== "shell_unavailable") {
        this.audioFallbackVideoOnly = true;
        this.audioState = "unsupported";
        this.audioError = "\u5F53\u524D\u624B\u673A\u6682\u4E0D\u652F\u6301\u6B64\u97F3\u9891\u91C7\u96C6\u6A21\u5F0F\uFF0C\u5DF2\u81EA\u52A8\u5207\u56DE\u7EAF\u753B\u9762 60fps \u6295\u5C4F";
        await this._startStreamSessionInner();
        return;
      }
      await this.stopStreamSession();
      this.lastError = err instanceof Error ? err.message : String(err);
      this.broadcastStatus();
      throw err;
    }
  }
  attachBridgeSocket(sessionId, role, sock, initialData, videoReadyResolve, videoReadyReject) {
    if (this.sessionId !== sessionId) {
      sock.destroy();
      return;
    }
    if (role === "video") {
      this.videoTcp = sock;
      this.videoParser = new ScrcpyVideoStreamParser({
        displayId: this.displayId,
        onMeta: ({ width, height }) => {
          this.width = width;
          this.height = height;
          videoReadyResolve();
        },
        onPacket: (pkt) => {
          const bin = encodeBinaryVideoFrame(pkt);
          if (pkt.kind === "scrcpy-config") {
            this.lastConfigFrame = bin;
            this.lastKeyframeFrame = null;
          } else if (pkt.kind === "scrcpy-frame" && pkt.keyframe) {
            this.lastKeyframeFrame = bin;
          }
          this.broadcastBinary(bin, pkt.kind === "scrcpy-frame" && !pkt.keyframe);
        }
      });
      if (initialData.length > 0) {
        try {
          this.videoParser.push(initialData);
        } catch (err) {
          videoReadyReject(err);
        }
      }
      return;
    }
    if (role === "audio") {
      this.audioTcp = sock;
      this.audioParser = new ScrcpyAudioStreamParser({
        onMeta: () => {
          this.audioState = "streaming";
          this.audioError = null;
          this.broadcastStatus();
        },
        onDisabled: (reason) => {
          this.audioState = "unsupported";
          this.audioError = `\u5F53\u524D\u624B\u673A\u4E0D\u652F\u6301\u6B64\u97F3\u9891\u91C7\u96C6\u6A21\u5F0F (${reason})`;
          this.broadcastStatus();
        },
        onPacket: (pkt) => {
          const audioProfile = resolveAudioCaptureProfile(this.audioMode);
          if (!audioProfile.forwardToPc) return;
          const bin = encodeBinaryVideoFrame(pkt);
          this.broadcastBinary(bin, true);
        }
      });
      if (initialData.length > 0) {
        try {
          this.audioParser.push(initialData);
        } catch {
        }
      }
      return;
    }
    if (role === "control") {
      this.controlTcp = sock;
      return;
    }
    sock.destroy();
  }
  handleBridgeSocketData(sessionId, role, chunk) {
    if (this.sessionId !== sessionId) return;
    if (role === "video" && this.videoParser) {
      try {
        this.videoParser.push(chunk);
      } catch {
      }
    } else if (role === "audio" && this.audioParser) {
      try {
        this.audioParser.push(chunk);
      } catch {
      }
    }
  }
  broadcastBinary(bin, droppable = false) {
    for (const v of this.viewers) {
      if (v.socket.destroyed || !v.socket.writable) continue;
      if (droppable && v.socket.writableLength > 512 * 1024) continue;
      sendWsBinary(v.socket, bin);
    }
  }
  broadcastStatus() {
    const payload = { type: "screen-status", ...this.getStatus() };
    for (const v of this.viewers) {
      sendWsText2(v.socket, payload);
    }
  }
  startHeartbeatLoop() {
    this.stopHeartbeatLoop();
    const hb = encodeBinaryVideoFrame({ kind: "heartbeat", displayId: this.displayId });
    this.heartbeatTimer = setInterval(() => {
      if (!this.streaming || this.viewers.size === 0) return;
      this.broadcastBinary(hb, true);
    }, this.heartbeatIntervalMs);
    this.heartbeatTimer.unref?.();
  }
  stopHeartbeatLoop() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }
  scheduleIdleStop() {
    this.clearIdleStopTimer();
    this.idleStopTimer = setTimeout(() => {
      this.idleStopTimer = null;
      if (this.viewers.size === 0 && this.running) {
        void this.stopStreamSession();
      }
    }, this.idleStopDelayMs);
    this.idleStopTimer.unref?.();
  }
  clearIdleStopTimer() {
    if (this.idleStopTimer) {
      clearTimeout(this.idleStopTimer);
      this.idleStopTimer = null;
    }
  }
  async stopStreamSession() {
    this.sessionId += 1;
    this.running = false;
    this.streaming = false;
    this.sessionToken = null;
    this.stopHeartbeatLoop();
    this.videoParser = null;
    this.audioParser = null;
    this.lastConfigFrame = null;
    this.lastKeyframeFrame = null;
    for (const sock of [this.videoTcp, this.audioTcp, this.controlTcp]) {
      if (sock) {
        try {
          sock.destroy();
        } catch {
        }
      }
    }
    this.videoTcp = null;
    this.audioTcp = null;
    this.controlTcp = null;
    if (this.tcpServer) {
      const srv = this.tcpServer;
      this.tcpServer = null;
      this.tcpPort = null;
      await new Promise((r) => srv.close(() => r()));
    }
  }
};

// packages/dsh-plugin-go-bridge-phone/lib/mirror-session.js
import { randomUUID as randomUUID2 } from "node:crypto";
import { existsSync as existsSync5, mkdirSync as mkdirSync3, readFileSync as readFileSync5, renameSync as renameSync2, writeFileSync as writeFileSync3 } from "node:fs";
import { dirname as dirname3, join as join4 } from "node:path";
var PhoneMirrorSessionManager = class {
  constructor({ ctx, authStore, sendPromptFallback, onDispose }) {
    this.ctx = ctx;
    this.authStore = authStore;
    this.sendPromptFallback = sendPromptFallback;
    this.onDispose = onDispose;
    const baseDir = dirname3(authStore?.filePath || join4(process.cwd(), "auth.json"));
    this.mappingPath = join4(baseDir, "mirror-sessions.json");
    this.mappings = /* @__PURE__ */ new Map();
    this.activeAgents = /* @__PURE__ */ new Map();
    this.loadMappings();
  }
  loadMappings() {
    if (!existsSync5(this.mappingPath)) return;
    try {
      const raw = JSON.parse(readFileSync5(this.mappingPath, "utf8"));
      if (raw && typeof raw === "object" && raw.sessions && typeof raw.sessions === "object") {
        for (const [pcSessionId, entry] of Object.entries(raw.sessions)) {
          if (entry && typeof entry.phoneSessionId === "string" && entry.phoneSessionId) {
            this.mappings.set(pcSessionId, {
              pcSessionId,
              phoneSessionId: entry.phoneSessionId,
              updatedAt: typeof entry.updatedAt === "number" ? entry.updatedAt : Date.now()
            });
          }
        }
      }
    } catch {
    }
  }
  saveMappings() {
    try {
      mkdirSync3(dirname3(this.mappingPath), { recursive: true });
      const sessions = {};
      for (const [k, v] of this.mappings.entries()) {
        sessions[k] = v;
      }
      const tmp = `${this.mappingPath}.${process.pid}.${Date.now()}.tmp`;
      writeFileSync3(tmp, JSON.stringify({ v: 1, sessions }, null, 2) + "\n", "utf8");
      renameSync2(tmp, this.mappingPath);
    } catch {
    }
  }
  listSessions() {
    return [...this.mappings.values()].sort((a, b) => b.updatedAt - a.updatedAt);
  }
  async resolveDefaultAgentOptions() {
    try {
      const defModel = this.ctx?.get?.("agentDefaultModel");
      const cur = defModel?.currentSelection?.();
      if (cur?.provider && cur?.model) {
        return {
          provider: cur.provider,
          model: cur.model,
          ...cur.reasoningEffort !== void 0 ? { reasoningEffort: cur.reasoningEffort } : {}
        };
      }
    } catch {
    }
    try {
      const llm = this.ctx?.get?.("llm");
      const providers = await Promise.resolve(llm?.listProviders?.()) || [];
      for (const p of providers) {
        if (!p?.id) continue;
        const models = await Promise.resolve(llm?.listModels?.(p.id)) || [];
        const first = models.find((m) => m && typeof m.id === "string");
        if (first) {
          return { provider: p.id, model: first.id };
        }
      }
    } catch {
    }
    return {};
  }
  resolveDefaultCwd() {
    try {
      const wd = this.ctx?.get?.("workingDirectory");
      if (typeof wd?.defaultDirectory === "string" && wd.defaultDirectory.trim()) {
        return wd.defaultDirectory.trim();
      }
    } catch {
    }
    try {
      const workspaces = this.ctx?.get?.("workspaceRegistry")?.list?.();
      if (Array.isArray(workspaces) && workspaces.length > 0 && typeof workspaces[0]?.path === "string" && workspaces[0].path.trim()) {
        return workspaces[0].path.trim();
      }
    } catch {
    }
    return process.cwd();
  }
  resolveDefaultWorkspaceId() {
    try {
      const workspaces = this.ctx?.get?.("workspaceRegistry")?.list?.();
      if (Array.isArray(workspaces) && workspaces.length > 0 && typeof workspaces[0]?.id === "string" && workspaces[0].id.trim()) {
        return workspaces[0].id.trim();
      }
    } catch {
    }
    return void 0;
  }
  async resolveDefaultPresetSetup() {
    try {
      const presets = this.ctx?.get?.("agentPresets");
      if (presets && typeof presets.resolve === "function" && typeof presets.mount === "function") {
        const resolved = await presets.resolve(void 0);
        if (resolved?.id && !resolved.broken) {
          return {
            agentPreset: resolved.id,
            setup: async (agentCtx) => {
              await presets.mount(agentCtx, resolved.id);
            }
          };
        }
      }
    } catch {
    }
    return {};
  }
  async getOrCreatePhoneAgent(phoneSessionId, isExistingSession, title) {
    const agents = this.ctx?.get?.("agents");
    const sessionController = this.ctx?.get?.("sessionController");
    if (sessionController) {
      if (isExistingSession && typeof sessionController.resolveAgent === "function") {
        try {
          const resolved = await sessionController.resolveAgent(phoneSessionId);
          if (resolved && !resolved.error && resolved.agent && resolved.agent.session?.header?.cwd) {
            return { agent: resolved.agent, phoneSessionId: resolved.agent.session?.id || phoneSessionId };
          }
        } catch {
        }
      }
      if (typeof sessionController.create === "function") {
        try {
          const workspaceId = this.resolveDefaultWorkspaceId();
          const createReq = workspaceId ? { ...isExistingSession ? {} : { sessionId: phoneSessionId }, workspaceId } : { ...isExistingSession ? {} : { sessionId: phoneSessionId }, cwd: this.resolveDefaultCwd() };
          const created = await sessionController.create(createReq);
          const createdId = created?.sessionId || phoneSessionId;
          const live = agents?.get?.(createdId);
          if (live) {
            return { agent: live, phoneSessionId: createdId };
          }
          if (typeof sessionController.resolveAgent === "function") {
            const resolved = await sessionController.resolveAgent(createdId);
            if (resolved && !resolved.error && resolved.agent) {
              return { agent: resolved.agent, phoneSessionId: createdId };
            }
          }
        } catch {
        }
      }
    }
    if (!agents || typeof agents.get !== "function") {
      return { agent: null, phoneSessionId };
    }
    const existing = agents.get(phoneSessionId);
    if (existing && (existing.session?.header?.cwd || !sessionController)) {
      return { agent: existing, phoneSessionId };
    }
    const agentOptions = await this.resolveDefaultAgentOptions();
    const { agentPreset, setup } = await this.resolveDefaultPresetSetup();
    const cwd = this.resolveDefaultCwd();
    if (isExistingSession && typeof agents.resume === "function") {
      try {
        const handle = await agents.resume({
          resumeSessionId: phoneSessionId,
          agentOptions,
          ...setup ? { setup } : {}
        });
        if (handle?.agent) {
          this.activeAgents.set(phoneSessionId, handle);
          return { agent: handle.agent, phoneSessionId };
        }
      } catch {
      }
    }
    if (typeof agents.create === "function") {
      const meta = {
        cwd,
        ...agentPreset ? { agentPreset } : {},
        ...title ? { title } : {}
      };
      try {
        const handleOrAgent = agents.create.length <= 1 ? await agents.create({
          sessionId: phoneSessionId,
          agentOptions,
          meta,
          ...setup ? { setup } : {}
        }) : await agents.create(phoneSessionId, agentOptions, meta);
        const agent = handleOrAgent?.agent ?? handleOrAgent;
        if (agent) {
          this.activeAgents.set(phoneSessionId, handleOrAgent?.dispose ? handleOrAgent : { agent });
          return { agent, phoneSessionId: agent.session?.id || phoneSessionId };
        }
      } catch (err) {
        try {
          const alt = await agents.create({
            sessionId: phoneSessionId,
            agentOptions,
            meta,
            ...setup ? { setup } : {}
          });
          const agent = alt?.agent ?? alt;
          if (agent) {
            this.activeAgents.set(phoneSessionId, alt?.dispose ? alt : { agent });
            return { agent, phoneSessionId: agent.session?.id || phoneSessionId };
          }
        } catch {
          throw err;
        }
      }
    }
    return { agent: null, phoneSessionId };
  }
  async convertIncomingContentToPhoneBlocks(rawContent) {
    const list = Array.isArray(rawContent) ? rawContent : [];
    const attachments = this.ctx?.get?.("attachments");
    const out = [];
    for (const block of list) {
      if (!block || typeof block !== "object") continue;
      if (block.type === "text" && typeof block.text === "string" && block.text.length > 0) {
        out.push({ type: "text", text: block.text });
        continue;
      }
      if (block.type === "image" && typeof block.base64 === "string" && block.base64.length > 0) {
        const mediaType = typeof block.mediaType === "string" ? block.mediaType : "image/png";
        const name2 = typeof block.name === "string" ? block.name : `pc-upload-${Date.now()}.png`;
        if (attachments && typeof attachments.saveImage === "function") {
          try {
            const ref = await attachments.saveImage({
              data: Buffer.from(block.base64, "base64"),
              mediaType,
              name: name2
            });
            out.push({ type: "image", attachment: ref });
            continue;
          } catch {
          }
        }
        out.push({ type: "text", text: `[\u6765\u81EA PC \u7AEF\u7684\u56FE\u7247\u9644\u4EF6\uFF1A${name2} (${mediaType})\uFF0C\u624B\u673A\u7AEF\u672A\u80FD\u5199\u5165\u9644\u4EF6\u5E93]` });
      }
    }
    if (out.length === 0) {
      out.push({ type: "text", text: "" });
    }
    return out;
  }
  async serializeToolResultBlocks(rawBlocks) {
    const blocks = Array.isArray(rawBlocks) ? rawBlocks : [];
    const attachments = this.ctx?.get?.("attachments");
    const out = [];
    for (const block of blocks) {
      if (!block || typeof block !== "object") continue;
      if (block.type === "text" && typeof block.text === "string") {
        out.push({ type: "text", text: block.text });
        continue;
      }
      if (block.type === "image") {
        if (block.attachment && attachments && typeof attachments.readImage === "function") {
          try {
            const loaded = await attachments.readImage(block.attachment);
            const dataBuf = loaded?.data ? Buffer.from(loaded.data) : Buffer.isBuffer(loaded) ? loaded : null;
            if (dataBuf && dataBuf.byteLength > 0) {
              out.push({
                type: "image",
                mediaType: loaded?.mediaType || block.attachment.mediaType || "image/png",
                base64: dataBuf.toString("base64"),
                ...block.attachment.name ? { name: block.attachment.name } : {}
              });
              continue;
            }
          } catch {
          }
        }
        if (typeof block.data === "string" && block.data.length > 0) {
          out.push({
            type: "image",
            mediaType: block.mimeType || block.mediaType || "image/png",
            base64: block.data
          });
          continue;
        }
        out.push({ type: "text", text: "[\u624B\u673A\u7AEF\u5DE5\u5177\u8FD4\u56DE\u4E86\u4E00\u5F20\u56FE\u7247]" });
        continue;
      }
      out.push({ type: "text", text: JSON.stringify(block) });
    }
    return out;
  }
  async runMirrorTurn({ req, res, body = {} }) {
    res.writeHead(200, {
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff"
    });
    let ended = false;
    let writeChain = Promise.resolve();
    const enqueueLine = (obj) => {
      writeChain = writeChain.then(() => {
        if (ended || res.writableEnded) return;
        res.write(`${JSON.stringify(obj)}
`);
      });
      return writeChain;
    };
    const finishRes = async () => {
      await writeChain.catch(() => {
      });
      if (ended || res.writableEnded) return;
      ended = true;
      res.end();
    };
    const pcSessionId = typeof body.pcSessionId === "string" && body.pcSessionId.trim() ? body.pcSessionId.trim() : `pc_${randomUUID2()}`;
    const existingMapping = this.mappings.get(pcSessionId);
    const explicitPhoneId = typeof body.phoneSessionId === "string" && body.phoneSessionId.trim() ? body.phoneSessionId.trim() : null;
    const isExisting = Boolean(explicitPhoneId || existingMapping?.phoneSessionId);
    let phoneSessionId = explicitPhoneId || existingMapping?.phoneSessionId || `session-${randomUUID2()}`;
    this.mappings.set(pcSessionId, {
      pcSessionId,
      phoneSessionId,
      updatedAt: Date.now()
    });
    this.saveMappings();
    let unsubStream = null;
    let unsubEvent = null;
    let activeAgent = null;
    let turnCompleted = false;
    const cleanupListeners = () => {
      try {
        unsubStream?.();
      } catch {
      }
      try {
        unsubEvent?.();
      } catch {
      }
      unsubStream = null;
      unsubEvent = null;
    };
    const onDisconnect = () => {
      if (!turnCompleted && !ended) {
        try {
          activeAgent?.cancel?.({ kind: "user" });
        } catch {
        }
        cleanupListeners();
      }
    };
    if (typeof res.once === "function") res.once("close", onDisconnect);
    else if (typeof req.once === "function") req.once("close", onDisconnect);
    try {
      const acquired = await this.getOrCreatePhoneAgent(phoneSessionId, isExisting, body.title);
      activeAgent = acquired?.agent ?? null;
      if (acquired?.phoneSessionId && acquired.phoneSessionId !== phoneSessionId) {
        phoneSessionId = acquired.phoneSessionId;
        this.mappings.set(pcSessionId, {
          pcSessionId,
          phoneSessionId,
          updatedAt: Date.now()
        });
        this.saveMappings();
      }
      const selection = activeAgent?.model?.current?.() ?? activeAgent?.options ?? {};
      await enqueueLine({
        type: "session",
        phoneSessionId,
        deviceName: this.authStore?.state?.deviceName || "Android Phone",
        ...selection.provider ? { provider: selection.provider } : {},
        ...selection.model ? { model: selection.model } : {}
      });
      const phoneBlocks = await this.convertIncomingContentToPhoneBlocks(body.content);
      if (activeAgent && typeof activeAgent.followup === "function" && typeof this.ctx?.on === "function") {
        let localStep = 0;
        await new Promise((resolveTurn, rejectTurn) => {
          const settleTurn = (fn) => {
            if (turnCompleted) return;
            turnCompleted = true;
            cleanupListeners();
            fn();
          };
          unsubStream = this.ctx.on("agent/assistant-stream", (payload) => {
            const frame = payload?.frame;
            if (!frame || typeof frame.attemptId !== "string") return;
            if (!frame.attemptId.startsWith(`${phoneSessionId}:`)) return;
            void enqueueLine({ type: "assistant-stream", frame });
          });
          unsubEvent = this.ctx.on("session/event", (session, event) => {
            if (!session || session.id !== phoneSessionId || !event) return;
            if (event.type === "step/start") {
              localStep = typeof event.data?.step === "number" ? event.data.step : localStep + 1;
              void enqueueLine({ type: "step-start", step: localStep });
              return;
            }
            if (event.type === "assistant/message") {
              void enqueueLine({
                type: "assistant-message",
                step: typeof event.data?.step === "number" ? event.data.step : localStep,
                message: event.data?.message || {},
                ...event.data?.usage !== void 0 ? { usage: event.data.usage } : {},
                ...event.data?.stream !== void 0 ? { stream: event.data.stream } : {},
                ...event.data?.interrupted ? { interrupted: true } : {}
              });
              return;
            }
            if (event.type === "tool/call") {
              void enqueueLine({
                type: "tool-call",
                step: typeof event.data?.step === "number" ? event.data.step : localStep,
                callId: event.data?.callId || `call_${Date.now()}`,
                name: event.data?.name || "tool",
                arguments: typeof event.data?.arguments === "string" ? event.data.arguments : JSON.stringify(event.data?.arguments ?? {})
              });
              return;
            }
            if (event.type === "tool/result") {
              writeChain = writeChain.then(async () => {
                if (ended || res.writableEnded) return;
                const blocks = await this.serializeToolResultBlocks(event.data?.message?.content);
                if (ended || res.writableEnded) return;
                res.write(
                  `${JSON.stringify({
                    type: "tool-result",
                    step: typeof event.data?.step === "number" ? event.data.step : localStep,
                    callId: event.data?.message?.toolCallId || event.data?.message?.source?.callId || "",
                    content: blocks,
                    isError: Boolean(event.data?.message?.isError),
                    ...event.data?.error ? { error: event.data.error } : {},
                    ...event.data?.meta !== void 0 ? { meta: event.data.meta } : {}
                  })}
`
                );
              });
              return;
            }
            if (event.type === "step/end") {
              void enqueueLine({
                type: "step-end",
                step: typeof event.data?.step === "number" ? event.data.step : localStep
              });
              return;
            }
            if (event.type === "turn/end") {
              void enqueueLine({
                type: "turn-end",
                reason: event.data?.reason || { kind: "completed" }
              }).then(() => settleTurn(resolveTurn), (err) => settleTurn(() => rejectTurn(err)));
            }
          });
          try {
            activeAgent.followup({
              id: randomUUID2(),
              role: "user",
              content: phoneBlocks,
              source: { kind: "user" }
            });
          } catch (err) {
            settleTurn(() => rejectTurn(err));
          }
        });
        await finishRes();
        return;
      }
      const promptText = phoneBlocks.filter((b) => b.type === "text" && typeof b.text === "string").map((b) => b.text).join("\n").trim();
      if (typeof this.sendPromptFallback === "function") {
        await enqueueLine({ type: "step-start", step: 1 });
        const out = await this.sendPromptFallback({
          sessionId: phoneSessionId,
          prompt: promptText || "(empty)",
          waitForReply: true
        });
        const finalId = out?.sessionId || phoneSessionId;
        this.mappings.set(pcSessionId, {
          pcSessionId,
          phoneSessionId: finalId,
          updatedAt: Date.now()
        });
        this.saveMappings();
        const text = extractFallbackReplyText(out?.response);
        const attemptId = `${finalId}:1`;
        await enqueueLine({
          type: "assistant-stream",
          frame: { type: "start", attemptId, revision: 1, turn: 1, step: 1 }
        });
        if (text) {
          await enqueueLine({
            type: "assistant-stream",
            frame: {
              type: "chunk",
              attemptId,
              revision: 2,
              index: 0,
              time: Date.now(),
              chunk: { type: "block-start", index: 0, blockType: "text" }
            }
          });
          await enqueueLine({
            type: "assistant-stream",
            frame: {
              type: "chunk",
              attemptId,
              revision: 3,
              index: 1,
              time: Date.now(),
              chunk: { type: "text-delta", index: 0, text }
            }
          });
          await enqueueLine({
            type: "assistant-stream",
            frame: {
              type: "chunk",
              attemptId,
              revision: 4,
              index: 2,
              time: Date.now(),
              chunk: { type: "block-end", index: 0, block: { type: "text", text } }
            }
          });
        }
        await enqueueLine({
          type: "assistant-stream",
          frame: { type: "end", attemptId, revision: 5, index: 3, outcome: { kind: "abandoned" } }
        });
        await enqueueLine({
          type: "assistant-message",
          step: 1,
          message: {
            role: "assistant",
            content: text ? [{ type: "text", text }] : [],
            source: { kind: "model", provider: "dsh-go", model: "phone-native" }
          }
        });
        await enqueueLine({ type: "step-end", step: 1 });
        await enqueueLine({ type: "turn-end", reason: { kind: "completed" } });
        turnCompleted = true;
        await finishRes();
        return;
      }
      throw new Error("\u624B\u673A\u7AEF dsh-Go \u4F1A\u8BDD\u8FD0\u884C\u65F6\u672A\u5C31\u7EEA");
    } catch (err) {
      cleanupListeners();
      await enqueueLine({
        type: "error",
        message: err instanceof Error ? err.message : String(err),
        code: err?.code || "MIRROR_TURN_FAILED"
      });
      await finishRes();
    }
  }
  abortTurn(phoneSessionId) {
    if (!phoneSessionId) return { ok: true, aborted: false };
    const agents = this.ctx?.get?.("agents");
    const live = agents?.get?.(phoneSessionId) || this.activeAgents.get(phoneSessionId)?.agent;
    if (live && typeof live.cancel === "function") {
      try {
        live.cancel({ kind: "user" });
        return { ok: true, aborted: true };
      } catch {
      }
    }
    return { ok: true, aborted: false };
  }
  async dispose() {
    for (const handle of this.activeAgents.values()) {
      try {
        await handle?.dispose?.();
      } catch {
      }
    }
    this.activeAgents.clear();
    this.onDispose?.();
  }
};
function extractFallbackReplyText(response) {
  if (typeof response === "string") return response;
  if (response && typeof response === "object") {
    if (typeof response.text === "string") return response.text;
    if (typeof response.content === "string") return response.content;
    if (Array.isArray(response.content)) {
      return response.content.filter((b) => b && b.type === "text" && typeof b.text === "string").map((b) => b.text).join("");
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
        text: zh ? "\u672C\u673A\u6865\u63A5\u72B6\u6001\uFF08\u4F18\u5148\u79C1\u6709\u5C40\u57DF\u7F51\u76F4\u8FDE\uFF0CADB \u96A7\u9053\u81EA\u52A8\u56DE\u9000\uFF09" : "Local Bridge Status (LAN direct + ADB tunnel fallback)",
        tone: "muted"
      },
      {
        type: "keyValue",
        items: [
          [zh ? "\u8FDE\u63A5\u72B6\u6001" : "Status", { $: "data.bridgeStatusText" }],
          [zh ? "\u63A5\u5165\u65B9\u5F0F" : "Access Mode", { $: "data.accessModeText" }],
          [zh ? "ADB \u72B6\u6001" : "ADB Status", { $: "data.adbStatusText" }],
          [zh ? "ADB \u7AEF\u53E3" : "ADB Port", { $: "data.adbPortDisplay" }],
          [zh ? "\u5C40\u57DF\u7F51\u76F4\u8FDE\u5730\u5740" : "LAN Direct", { $: "data.lanDirectDisplay" }],
          [zh ? "\u5C40\u57DF\u7F51\u914D\u5BF9\u7801" : "LAN Pair Code", { $: "data.pairingCodeDisplay" }]
        ]
      },
      {
        type: "actions",
        items: [
          { label: zh ? "\u4E00\u952E\u5F00\u542F\u65E0\u7EBF\u8C03\u8BD5" : "Enable Wireless ADB", icon: "wifi", action: "enable-wireless-adb" },
          { label: zh ? "\u751F\u6210\u5C40\u57DF\u7F51\u914D\u5BF9\u7801" : "LAN Pair Code", icon: "qr", action: "generate-code" },
          { label: zh ? "\u5237\u65B0\u72B6\u6001" : "Refresh", icon: "refresh", action: "refresh-check" },
          { label: zh ? "\u590D\u5236 ADB \u5730\u5740" : "Copy ADB", icon: "copy", action: "copy-adb-endpoint" },
          { label: zh ? "\u65AD\u5F00\u8FDE\u63A5" : "Disconnect", icon: "link_off", action: "disconnect-all" },
          { label: zh ? "\u6062\u590D\u8FDE\u63A5" : "Resume", icon: "link", action: "resume-bridge" }
        ]
      },
      {
        type: "text",
        text: zh ? "\u5DF2\u6388\u6743\u7535\u8111\uFF08\u5728\u7EBF\u8BBE\u5907\u70B9\u51FB\u65AD\u5F00\uFF0C\u79BB\u7EBF\u8BBE\u5907\u70B9\u51FB\u64A4\u9500\uFF09" : "Authorized PCs (tap online to disconnect, offline to revoke)",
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
  const paused = Boolean(bridgeServer.pausedByPhone);
  const adb = sc?.adbStatus;
  const adbStatusText = !adb ? zh ? "\u68C0\u6D4B\u4E2D\u2026" : "Detecting\u2026" : adb.wirelessEnabled ? adb.kind === "tls" ? zh ? "\u5DF2\u5F00\u542F\uFF08\u65E0\u7EBF\u8C03\u8BD5 TLS\uFF09" : "Enabled (Wireless TLS)" : zh ? "\u5DF2\u5F00\u542F\uFF08\u7F51\u7EDC\u8C03\u8BD5 TCP/IP\uFF09" : "Enabled (TCP/IP)" : adb.usbEnabled ? zh ? "\u5DF2\u5F00\u542F\uFF08\u4EC5 USB \u8C03\u8BD5\uFF09" : "Enabled (USB only)" : zh ? "\u672A\u5F00\u542F\uFF08\u8BF7\u5728\u5F00\u53D1\u8005\u9009\u9879\u6253\u5F00\u65E0\u7EBF\u8C03\u8BD5\uFF09" : "Disabled (Turn on Wireless Debugging)";
  const adbPortDisplay = !adb ? zh ? "\u68C0\u6D4B\u4E2D\u2026" : "Detecting\u2026" : adb.endpoint ? adb.endpoint : adb.port ? String(adb.port) : adb.usbEnabled ? zh ? "USB \u6A21\u5F0F\uFF08\u65E0\u7F51\u7EDC\u7AEF\u53E3\uFF09" : "USB (no TCP port)" : zh ? "\u672A\u76D1\u542C" : "Not listening";
  const bindHost = bridgeServer.bindHost || "0.0.0.0";
  const listenPort = bridgeServer.port ?? bridgeServer.preferredPort;
  const lanDirectOn = bindHost !== "127.0.0.1" && bindHost !== "::1";
  const activeTransports = [...bridgeServer.clientTransports?.values?.() ?? []];
  const accessModeText = !lanDirectOn ? zh ? `\u4EC5 ADB \u96A7\u9053 (${bindHost}:${listenPort})` : `ADB Tunnel Only (${bindHost}:${listenPort})` : activeTransports.includes("lan") ? zh ? "\u5C40\u57DF\u7F51\u76F4\u8FDE\u5DF2\u63A5\u5165\uFF08\u79C1\u6709\u7F51\u6BB5\u767D\u540D\u5355\uFF09" : "LAN Direct Connected (RFC1918 only)" : activeTransports.includes("adb-tunnel") ? zh ? "ADB \u96A7\u9053\u5DF2\u63A5\u5165\uFF08\u652F\u6301\u5C40\u57DF\u7F51\u76F4\u8FDE\uFF09" : "ADB Tunnel Connected (LAN Direct Ready)" : zh ? "\u5C40\u57DF\u7F51\u76F4\u8FDE\u5DF2\u5F00\u542F\uFF08\u79C1\u6709\u7F51\u6BB5\u767D\u540D\u5355\uFF09" : "LAN Direct Ready (RFC1918 only)";
  const lanDirectDisplay = sc?.lanIps?.length ? sc.lanIps.map((ip) => `${ip}:${listenPort}`).join(", ") : zh ? "\u65E0 Wi-Fi" : "No Wi-Fi";
  return {
    authorizedCount: String(clients.length),
    onlineCount: String(onlineSet.size),
    toolsCount: String(toolProxy.listDefinitions().length),
    bridgeStatusText: paused ? zh ? "\u5DF2\u4E3B\u52A8\u65AD\u5F00\uFF08\u6682\u505C\u63A5\u6536\u8FDE\u63A5\uFF09" : "Disconnected (Paused)" : onlineSet.size > 0 ? zh ? `\u5DF2\u8FDE\u63A5 ${onlineSet.size} \u53F0\u7535\u8111` : `${onlineSet.size} PC(s) connected` : zh ? "\u5C31\u7EEA\uFF08\u7B49\u5F85\u7535\u8111\u8FDE\u63A5\uFF09" : "Ready",
    accessModeText,
    adbStatusText,
    adbPortDisplay,
    lanDirectDisplay,
    pairingCodeDisplay: pairing ? pairing.code : zh ? "\u70B9\u51FB\u4E0B\u65B9\u751F\u6210\uFF08\u514D ADB \u914D\u5BF9\uFF09" : "Tap below to generate",
    bridgePort: `${bindHost}:${listenPort}`,
    lanIp: sc?.lanIps?.length ? sc.lanIps.join(", ") : zh ? "\u65E0 Wi-Fi" : "No Wi-Fi",
    clients: clients.map((c) => ({
      title: `${c.clientName} (${c.platform})`,
      subtitle: `${c.online ? zh ? "\u5728\u7EBF" : "Online" : paused ? zh ? "\u5DF2\u65AD\u5F00\uFF08\u6682\u505C\uFF09" : "Disconnected" : zh ? "\u79BB\u7EBF" : "Offline"} \xB7 ${formatRelativeTime(c.lastUsedAt, zh)}`,
      trailing: c.online ? zh ? "\u65AD\u5F00" : "Disconnect" : zh ? "\u64A4\u9500" : "Revoke",
      icon: "computer",
      action: c.online ? { id: "disconnect-client", args: { clientId: c.clientId } } : { id: "revoke-client", args: { clientId: c.clientId } }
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
        "disconnect-all": (_scope, event) => {
          const zh = !String(event?.locale || "zh").startsWith("en");
          bridgeServer.disconnectAll({ pause: true });
          notifyAll();
          return {
            type: "toast",
            text: zh ? "\u5DF2\u4E3B\u52A8\u65AD\u5F00\u8FDE\u63A5\u5E76\u6682\u505C\u81EA\u52A8\u91CD\u8FDE\uFF08\u4FDD\u7559\u914D\u5BF9\uFF09" : "Disconnected and paused auto-reconnect"
          };
        },
        "resume-bridge": (_scope, event) => {
          const zh = !String(event?.locale || "zh").startsWith("en");
          bridgeServer.resumeConnections();
          notifyAll();
          return {
            type: "toast",
            text: zh ? "\u5DF2\u6062\u590D\u5141\u8BB8\u7535\u8111\u8FDE\u63A5" : "Bridge resumed for PC connections"
          };
        },
        "disconnect-client": (_scope, event) => {
          const zh = !String(event?.locale || "zh").startsWith("en");
          const clientId = event?.args?.clientId;
          if (typeof clientId !== "string" || !clientId) {
            return { type: "toast", text: zh ? "\u672A\u6307\u5B9A\u8BBE\u5907 ID" : "Missing clientId" };
          }
          bridgeServer.disconnectClients([clientId], { pause: true });
          notifyAll();
          return {
            type: "toast",
            text: zh ? "\u5DF2\u65AD\u5F00\u8BE5\u7535\u8111\u8FDE\u63A5\uFF08\u914D\u5BF9\u5DF2\u4FDD\u7559\uFF09" : "PC disconnected (pairing kept)"
          };
        },
        "enable-wireless-adb": async (_scope, event) => {
          const zh = !String(event?.locale || "zh").startsWith("en");
          const res = await bridgeServer.ensureWirelessAdb({ allowUiFallback: true });
          notifyAll();
          return {
            type: "toast",
            text: res.message || (res.ok ? zh ? "\u65E0\u7EBF\u8C03\u8BD5\u5DF2\u5F00\u542F" : "Wireless ADB enabled" : zh ? "\u8BF7\u5728\u624B\u673A\u5F00\u542F\u65E0\u7EBF\u8C03\u8BD5" : "Please enable Wireless Debugging")
          };
        },
        "generate-code": (_scope, event) => {
          const zh = !String(event?.locale || "zh").startsWith("en");
          const created = authStore.generatePairingCode();
          const lanIp = bridgeServer.lastSelfCheck?.lanIps?.[0];
          const listenPort = bridgeServer.port ?? bridgeServer.preferredPort;
          notifyAll();
          return [
            { type: "copy", text: created.code },
            {
              type: "toast",
              text: lanIp ? zh ? `\u914D\u5BF9\u7801\u5DF2\u590D\u5236\uFF1A${created.code}\uFF08PC \u5C40\u57DF\u7F51\u76F4\u8FDE\u586B ${lanIp}:${listenPort}\uFF09` : `Code copied: ${created.code} (LAN ${lanIp}:${listenPort})` : zh ? `\u914D\u5BF9\u7801\u5DF2\u751F\u6210\u5E76\u590D\u5236\uFF1A${created.code}` : `Code generated & copied: ${created.code}`
            }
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
            text: adbEp ? zh ? `\u72B6\u6001\u5DF2\u5237\u65B0 \xB7 ADB ${adbEp}` : `Refreshed \xB7 ADB ${adbEp}` : zh ? "\u72B6\u6001\u5DF2\u5237\u65B0 \xB7 \u672A\u68C0\u6D4B\u5230\u65E0\u7EBF ADB \u7AEF\u53E3" : "Refreshed \xB7 No wireless ADB port detected"
          };
        },
        "copy-adb-endpoint": async (_scope, event) => {
          const zh = !String(event?.locale || "zh").startsWith("en");
          const sc = bridgeServer.lastSelfCheck || await bridgeServer.refreshSelfCheck({ allowLoopbackScan: true });
          const adbEp = sc?.adbStatus?.endpoint || (sc?.adbStatus?.port ? String(sc.adbStatus.port) : "");
          if (!adbEp) {
            return {
              type: "toast",
              text: zh ? "\u5F53\u524D\u672A\u5F00\u542F\u65E0\u7EBF ADB \u7AEF\u53E3\uFF0C\u8BF7\u5148\u6253\u5F00\u65E0\u7EBF\u8C03\u8BD5\u5E76\u70B9\u51FB\u5237\u65B0" : "Wireless ADB is not active"
            };
          }
          return [
            { type: "copy", text: adbEp },
            { type: "toast", text: zh ? `\u5DF2\u590D\u5236 ADB \u5730\u5740\uFF1A${adbEp}` : `Copied ADB address: ${adbEp}` }
          ];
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
            text: ok ? zh ? "\u5DF2\u64A4\u9500\u8BE5\u7535\u8111\u6388\u6743\u5E76\u7ACB\u5373\u65AD\u5F00" : "Device revoked" : zh ? "\u8BE5\u8BBE\u5907\u4E0D\u5B58\u5728" : "Device not found"
          };
        },
        "revoke-all": (_scope, event) => {
          const zh = !String(event?.locale || "zh").startsWith("en");
          const count = authStore.revokeAll();
          notifyAll();
          return {
            type: "toast",
            text: count > 0 ? zh ? `\u5DF2\u64A4\u9500\u5168\u90E8 ${count} \u53F0\u7535\u8111` : `Revoked ${count} devices` : zh ? "\u5F53\u524D\u6CA1\u6709\u5DF2\u6388\u6743\u7535\u8111" : "No authorized PCs"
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
        const paused = Boolean(bridgeServer.pausedByPhone);
        const text = paused ? zh ? "PC \u6865\u63A5 \xB7 \u5DF2\u65AD\u5F00" : "PC Bridge \xB7 Paused" : online > 0 ? zh ? `PC \u6865\u63A5 \xB7 ${online} \u53F0\u5728\u7EBF` : `PC Bridge \xB7 ${online} online` : total > 0 ? zh ? `PC \u6865\u63A5 \xB7 ${total} \u53F0\u5DF2\u6388\u6743` : `PC Bridge \xB7 ${total} paired` : zh ? "PC \u6865\u63A5 \xB7 \u5C31\u7EEA" : "PC Bridge \xB7 Ready";
        emit({ text, icon: "link" });
      })
    );
  });
  return { notifyAll };
}

// packages/dsh-plugin-go-bridge-phone/lib/skill-proxy.js
import { existsSync as existsSync6, readdirSync, readFileSync as readFileSync6, realpathSync, statSync as statSync2 } from "node:fs";
import { dirname as dirname4, extname, join as join5, posix, resolve as resolve2, sep } from "node:path";
var SKILL_NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
var ALLOWED_RESOURCE_EXTS = /* @__PURE__ */ new Set([".md", ".markdown", ".txt", ".json", ".yml", ".yaml"]);
var MAX_RESOURCE_FILES = 80;
var MAX_RESOURCE_BYTES = 256 * 1024;
function defaultResolveHostPath(p) {
  try {
    const direct = globalThis[Symbol.for("dsh.go.direct")];
    if (direct && typeof direct.toHost === "function") {
      return direct.toHost(p);
    }
  } catch {
  }
  return p;
}
function parseSimpleFrontmatter(raw) {
  const normalized = String(raw || "").replace(/\r\n/g, "\n");
  if (!normalized.startsWith("---\n")) {
    return { meta: {}, body: normalized.trim() };
  }
  const end = normalized.indexOf("\n---\n", 4);
  if (end < 0) {
    return { meta: {}, body: normalized.trim() };
  }
  const header = normalized.slice(4, end);
  const body = normalized.slice(end + 5).trim();
  const meta = {};
  for (const line of header.split("\n")) {
    const idx = line.indexOf(":");
    if (idx <= 0) continue;
    const key = line.slice(0, idx).trim();
    const val = line.slice(idx + 1).trim().replace(/^['"]|['"]$/g, "");
    if (key && val) meta[key] = val;
  }
  return { meta, body };
}
function listDirectoryDocs(baseDir, maxDepth = 2) {
  if (!baseDir || !existsSync6(baseDir)) return [];
  const results = [];
  const walk = (dir, relPrefix, depth) => {
    if (depth > maxDepth || results.length >= MAX_RESOURCE_FILES) return;
    let entries = [];
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of entries) {
      if (results.length >= MAX_RESOURCE_FILES) break;
      if (ent.name.startsWith(".") || ent.name === "node_modules") continue;
      const full = join5(dir, ent.name);
      const rel = relPrefix ? `${relPrefix}/${ent.name}` : ent.name;
      if (ent.isDirectory()) {
        walk(full, rel, depth + 1);
      } else if (ent.isFile()) {
        if (ent.name.toLowerCase() === "skill.md") continue;
        if (ALLOWED_RESOURCE_EXTS.has(extname(ent.name).toLowerCase())) {
          results.push(rel);
        }
      }
    }
  };
  walk(baseDir, "", 0);
  results.sort();
  return results;
}
function resolveSkillDirFromSummary(summary, resolveHostPath) {
  const rb = summary?.resourceBase;
  if (rb && rb.kind === "directory" && typeof rb.path === "string" && rb.path) {
    const hostDir = resolveHostPath(rb.path);
    if (existsSync6(hostDir)) return hostDir;
    if (existsSync6(rb.path)) return rb.path;
  }
  if (typeof summary?.path === "string" && summary.path) {
    const candidate = dirname4(summary.path);
    const hostDir = resolveHostPath(candidate);
    if (existsSync6(hostDir)) return hostDir;
    if (existsSync6(candidate)) return candidate;
  }
  return null;
}
function normalizeRelativeResourcePath(rawPath) {
  if (typeof rawPath !== "string") return null;
  const cleaned = rawPath.replace(/\\/g, "/").trim().replace(/^\.\/+/, "");
  if (!cleaned || cleaned.startsWith("/") || cleaned.includes("\0")) return null;
  const norm = posix.normalize(cleaned);
  if (!norm || norm === "." || norm === ".." || norm.startsWith("../") || norm.includes("/../")) {
    return null;
  }
  return norm;
}
var PhoneSkillProxy = class {
  constructor(ctx, options = {}) {
    this.ctx = ctx;
    this.rev = 1;
    this.onSkillsChanged = typeof options.onSkillsChanged === "function" ? options.onSkillsChanged : null;
    this.resolveHostPath = typeof options.resolveHostPath === "function" ? options.resolveHostPath : defaultResolveHostPath;
    this.extraSkillRoots = Array.isArray(options.extraSkillRoots) ? options.extraSkillRoots : null;
    this.skillDirs = /* @__PURE__ */ new Map();
  }
  bumpRevision() {
    this.rev += 1;
    this.onSkillsChanged?.(String(this.rev));
  }
  getSkillsService() {
    try {
      return this.ctx?.get?.("skills");
    } catch {
      return void 0;
    }
  }
  getCandidateFilesystemRoots() {
    if (this.extraSkillRoots) return this.extraSkillRoots;
    const rawRoots = [
      "/opt/dsh-app/skills",
      "/var/lib/dsh-app/skills",
      "/root/.dsh/skills"
    ];
    const resolved = [];
    for (const r of rawRoots) {
      const host = this.resolveHostPath(r);
      if (existsSync6(host)) resolved.push(host);
    }
    return resolved;
  }
  scanFilesystemSkills() {
    const out = /* @__PURE__ */ new Map();
    for (const rootDir of this.getCandidateFilesystemRoots()) {
      let entries = [];
      try {
        entries = readdirSync(rootDir, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const ent of entries) {
        if (!ent.isDirectory() || !SKILL_NAME_RE.test(ent.name)) continue;
        if (out.has(ent.name)) continue;
        const skillDir = join5(rootDir, ent.name);
        const skillMd = join5(skillDir, "SKILL.md");
        if (!existsSync6(skillMd)) continue;
        try {
          const raw = readFileSync6(skillMd, "utf8");
          const { meta, body } = parseSimpleFrontmatter(raw);
          const name2 = typeof meta.name === "string" && SKILL_NAME_RE.test(meta.name) ? meta.name : ent.name;
          const description = meta.description || `Phone dsh-Go skill: ${name2}`;
          const whenToUse = meta["when-to-use"] || meta.whenToUse || void 0;
          const resourceFiles = listDirectoryDocs(skillDir);
          out.set(name2, {
            summary: {
              name: name2,
              description,
              ...whenToUse ? { whenToUse } : {},
              source: "dsh-go-phone",
              provider: "dsh-go-fs",
              invocation: { modelInvocable: true, userInvocable: true },
              ...resourceFiles.length > 0 ? { resourceFiles } : {}
            },
            content: body,
            dir: skillDir
          });
        } catch {
        }
      }
    }
    return out;
  }
  async listSkillsPayload() {
    const byName = /* @__PURE__ */ new Map();
    const skillsSvc = this.getSkillsService();
    if (skillsSvc && typeof skillsSvc.list === "function") {
      try {
        const listed = await skillsSvc.list();
        if (Array.isArray(listed)) {
          for (const s of listed) {
            if (!s || typeof s.name !== "string" || !SKILL_NAME_RE.test(s.name)) continue;
            if (typeof s.description !== "string" || !s.description) continue;
            const dir = resolveSkillDirFromSummary(s, this.resolveHostPath);
            if (dir) this.skillDirs.set(s.name, dir);
            const resourceFiles = dir ? listDirectoryDocs(dir) : [];
            const inv = s.invocation && typeof s.invocation === "object" ? {
              modelInvocable: Boolean(s.invocation.modelInvocable),
              userInvocable: Boolean(s.invocation.userInvocable)
            } : { modelInvocable: true, userInvocable: true };
            if (!inv.modelInvocable && !inv.userInvocable) continue;
            byName.set(s.name, {
              name: s.name,
              description: s.description,
              ...typeof s.whenToUse === "string" && s.whenToUse ? { whenToUse: s.whenToUse } : {},
              source: typeof s.source === "string" ? s.source : "dsh-go-phone",
              provider: typeof s.provider === "string" ? s.provider : "dsh-go-phone",
              invocation: inv,
              ...resourceFiles.length > 0 ? { resourceFiles } : {}
            });
          }
        }
      } catch {
      }
    }
    const fsSkills = this.scanFilesystemSkills();
    for (const [name2, entry] of fsSkills.entries()) {
      if (entry.dir && !this.skillDirs.has(name2)) {
        this.skillDirs.set(name2, entry.dir);
      }
      if (!byName.has(name2)) {
        byName.set(name2, entry.summary);
      } else if (entry.summary.resourceFiles?.length && !byName.get(name2).resourceFiles?.length) {
        byName.get(name2).resourceFiles = entry.summary.resourceFiles;
      }
    }
    const skills = [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
    return {
      rev: String(this.rev),
      skills
    };
  }
  async getSkillDocument(name2) {
    if (typeof name2 !== "string" || !SKILL_NAME_RE.test(name2)) return null;
    const skillsSvc = this.getSkillsService();
    if (skillsSvc && typeof skillsSvc.get === "function") {
      try {
        const def = await skillsSvc.get(name2);
        if (def && typeof def.content === "string") {
          const dir = resolveSkillDirFromSummary(def, this.resolveHostPath) ?? this.skillDirs.get(name2) ?? null;
          if (dir) this.skillDirs.set(name2, dir);
          const resourceFiles = dir ? listDirectoryDocs(dir) : [];
          return {
            name: def.name,
            description: def.description,
            ...typeof def.whenToUse === "string" && def.whenToUse ? { whenToUse: def.whenToUse } : {},
            source: typeof def.source === "string" ? def.source : "dsh-go-phone",
            provider: typeof def.provider === "string" ? def.provider : "dsh-go-phone",
            invocation: def.invocation && typeof def.invocation === "object" ? {
              modelInvocable: Boolean(def.invocation.modelInvocable),
              userInvocable: Boolean(def.invocation.userInvocable)
            } : { modelInvocable: true, userInvocable: true },
            content: def.content,
            ...resourceFiles.length > 0 ? { resourceFiles } : {}
          };
        }
      } catch {
      }
    }
    const fsSkills = this.scanFilesystemSkills();
    const hit = fsSkills.get(name2);
    if (!hit) return null;
    this.skillDirs.set(name2, hit.dir);
    return {
      ...hit.summary,
      content: hit.content
    };
  }
  async readSkillResource(skillName, rawRelPath) {
    if (typeof skillName !== "string" || !SKILL_NAME_RE.test(skillName)) {
      return { ok: false, status: 400, code: "invalid_skill_name", message: "\u65E0\u6548\u7684 skill \u540D\u79F0" };
    }
    const relPath = normalizeRelativeResourcePath(rawRelPath);
    if (!relPath) {
      return { ok: false, status: 400, code: "invalid_resource_path", message: "\u65E0\u6548\u7684\u6587\u6863\u76F8\u5BF9\u8DEF\u5F84" };
    }
    let skillDir = this.skillDirs.get(skillName) || null;
    if (!skillDir) {
      await this.listSkillsPayload();
      skillDir = this.skillDirs.get(skillName) || null;
    }
    if (!skillDir || !existsSync6(skillDir)) {
      return { ok: false, status: 404, code: "skill_dir_not_found", message: `\u672A\u627E\u5230 skill "${skillName}" \u7684\u9644\u5E26\u6587\u6863\u76EE\u5F55` };
    }
    const realBase = realpathSync(skillDir);
    const candidate = resolve2(realBase, relPath);
    if (!existsSync6(candidate)) {
      return { ok: false, status: 404, code: "resource_not_found", message: `\u672A\u627E\u5230\u6587\u6863\uFF1A${skillName}/${relPath}` };
    }
    const realTarget = realpathSync(candidate);
    if (realTarget !== realBase && !realTarget.startsWith(realBase + sep)) {
      return { ok: false, status: 403, code: "path_traversal_denied", message: "\u62D2\u7EDD\u8D8A\u754C\u8DEF\u5F84\u8BBF\u95EE" };
    }
    const st = statSync2(realTarget);
    if (!st.isFile()) {
      return { ok: false, status: 400, code: "not_a_file", message: "\u76EE\u6807\u4E0D\u662F\u53EF\u8BFB\u6587\u4EF6" };
    }
    const buf = readFileSync6(realTarget);
    const truncated = buf.byteLength > MAX_RESOURCE_BYTES;
    const content = (truncated ? buf.subarray(0, MAX_RESOURCE_BYTES) : buf).toString("utf8");
    return {
      ok: true,
      skillName,
      path: relPath,
      content,
      truncated
    };
  }
};

// packages/dsh-plugin-go-bridge-phone/lib/tool-proxy.js
import { randomUUID as randomUUID4 } from "node:crypto";

// packages/dsh-plugin-go-bridge-phone/lib/phone-run-controller.js
import { spawn } from "node:child_process";
import { randomUUID as randomUUID3 } from "node:crypto";
import { existsSync as existsSync7 } from "node:fs";
var DEFAULT_RELAY_SCRIPT = "/opt/dsh-app/phone/relay.cjs";
var DEFAULT_BRIDGE_CONFIG = "/var/lib/dsh-app/phone/bridge.json";
function defaultResolveHostPath2(p) {
  try {
    const direct = globalThis[Symbol.for("dsh.go.direct")];
    if (direct && typeof direct.toHost === "function") {
      return direct.toHost(p);
    }
  } catch {
  }
  return p;
}
async function sendRelayJsonRpcBatch({ relayScriptPath, bridgeConfigPath, requests, timeoutMs = 2500 }) {
  if (!relayScriptPath || !bridgeConfigPath) return { sent: false, reason: "paths_missing" };
  if (!existsSync7(relayScriptPath) || !existsSync7(bridgeConfigPath)) {
    return { sent: false, reason: "relay_not_found" };
  }
  return new Promise((resolve3) => {
    let settled = false;
    let child = null;
    const pendingIds = new Set(requests.map((r) => r.id));
    let stdoutBuf = "";
    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (child && !child.killed) {
        try {
          child.stdin?.end();
        } catch {
        }
        try {
          child.kill("SIGTERM");
        } catch {
        }
      }
      resolve3(result);
    };
    const timer = setTimeout(() => {
      finish({ sent: true, timedOut: true, remaining: pendingIds.size });
    }, timeoutMs);
    timer.unref?.();
    try {
      child = spawn(process.execPath, [relayScriptPath, bridgeConfigPath], {
        stdio: ["pipe", "pipe", "ignore"],
        windowsHide: true
      });
    } catch (err) {
      finish({ sent: false, reason: err instanceof Error ? err.message : String(err) });
      return;
    }
    child.on("error", (err) => {
      finish({ sent: false, reason: err instanceof Error ? err.message : String(err) });
    });
    child.on("exit", () => {
      finish({ sent: true, remaining: pendingIds.size });
    });
    child.stdout?.on("data", (chunk) => {
      stdoutBuf += chunk.toString("utf8");
      let nl = stdoutBuf.indexOf("\n");
      while (nl !== -1) {
        const line = stdoutBuf.slice(0, nl).trim();
        stdoutBuf = stdoutBuf.slice(nl + 1);
        if (line) {
          try {
            const msg = JSON.parse(line);
            if (msg && msg.id !== void 0) {
              pendingIds.delete(msg.id);
              if (pendingIds.size === 0) {
                finish({ sent: true, remaining: 0 });
                return;
              }
            }
          } catch {
          }
        }
        nl = stdoutBuf.indexOf("\n");
      }
    });
    try {
      for (const req of requests) {
        child.stdin?.write(`${JSON.stringify(req)}
`);
      }
    } catch (err) {
      finish({ sent: false, reason: err instanceof Error ? err.message : String(err) });
    }
  });
}
var PhoneRunController = class {
  constructor(ctx, options = {}) {
    this.ctx = ctx;
    this.idleEndMs = typeof options.idleEndMs === "number" && options.idleEndMs >= 0 ? options.idleEndMs : 0;
    this.resolveHostPath = typeof options.resolveHostPath === "function" ? options.resolveHostPath : defaultResolveHostPath2;
    this.relayScriptPath = options.relayScriptPath || DEFAULT_RELAY_SCRIPT;
    this.bridgeConfigPath = options.bridgeConfigPath || DEFAULT_BRIDGE_CONFIG;
    this.relayDispatcher = typeof options.relayDispatcher === "function" ? options.relayDispatcher : null;
    this.activeRun = null;
    this.inFlight = 0;
    this.idleTimer = null;
    this.disposed = false;
  }
  getActiveRun() {
    return this.activeRun ? { ...this.activeRun } : null;
  }
  beginCall(toolName, options = {}) {
    if (!toolName || !toolName.startsWith("mcp__phone__")) {
      return null;
    }
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    const reqSessionId = typeof options.sessionId === "string" && options.sessionId.trim() ? options.sessionId.trim() : null;
    const reqRunId = typeof options.runId === "string" && options.runId.trim() ? options.runId.trim() : null;
    if (!this.activeRun) {
      this.activeRun = {
        sessionId: reqSessionId || `dshgo_bridge_${randomUUID3().slice(0, 8)}`,
        runId: reqRunId || `run_${randomUUID3().slice(0, 8)}`,
        runLifecycle: 1
      };
    } else if (reqSessionId && reqSessionId !== this.activeRun.sessionId || reqRunId && reqRunId !== this.activeRun.runId) {
      this.activeRun = {
        sessionId: reqSessionId || this.activeRun.sessionId,
        runId: reqRunId || `run_${randomUUID3().slice(0, 8)}`,
        runLifecycle: 1
      };
    }
    this.inFlight += 1;
    return { ...this.activeRun };
  }
  finishCall(toolName) {
    if (!toolName || !toolName.startsWith("mcp__phone__")) return;
    this.inFlight = Math.max(0, this.inFlight - 1);
    if (this.inFlight === 0 && this.activeRun && !this.disposed && this.idleEndMs > 0) {
      if (this.idleTimer) clearTimeout(this.idleTimer);
      this.idleTimer = setTimeout(() => {
        this.idleTimer = null;
        if (this.inFlight === 0 && this.activeRun) {
          void this.endRun({ completion: "other" });
        }
      }, this.idleEndMs);
      this.idleTimer.unref?.();
    }
  }
  async endRun(options = {}) {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    const requestedCompletion = typeof options.completion === "string" && options.completion.trim() ? options.completion.trim() : "other";
    const completion = requestedCompletion === "completed" && options.returnToApp !== true ? "other" : requestedCompletion;
    const target = this.activeRun ? { ...this.activeRun } : typeof options.sessionId === "string" && options.sessionId.trim() ? {
      sessionId: options.sessionId.trim(),
      runId: typeof options.runId === "string" && options.runId.trim() ? options.runId.trim() : `run_${randomUUID3().slice(0, 8)}`,
      runLifecycle: 1
    } : null;
    if (!target) {
      return { ended: false, reason: "no_active_run" };
    }
    this.activeRun = null;
    const via = [];
    const eventPayload = {
      sessionId: target.sessionId,
      runId: target.runId,
      runLifecycle: target.runLifecycle,
      completion
    };
    try {
      if (typeof this.ctx?.emit === "function") {
        this.ctx.emit("dsh-go/phone-run-end", eventPayload);
        via.push("ctx.emit");
      }
      if (this.ctx?.root && this.ctx.root !== this.ctx && typeof this.ctx.root.emit === "function") {
        this.ctx.root.emit("dsh-go/phone-run-end", eventPayload);
        via.push("ctx.root.emit");
      }
    } catch {
    }
    const requests = [
      {
        jsonrpc: "2.0",
        id: 1,
        method: "dsh-go/phone-run-end",
        params: {
          sessionId: target.sessionId,
          runId: target.runId,
          runLifecycle: target.runLifecycle,
          completion
        }
      },
      {
        jsonrpc: "2.0",
        id: 2,
        method: "dsh-go/phone-skills",
        params: {
          op: "finish",
          sessionId: target.sessionId,
          runId: target.runId,
          runLifecycle: target.runLifecycle,
          completion,
          draft: false,
          observationComplete: false
        }
      }
    ];
    try {
      if (this.relayDispatcher) {
        await this.relayDispatcher(requests, target);
        via.push("relay-custom");
      } else {
        const relayScriptPath = this.resolveHostPath(this.relayScriptPath);
        const bridgeConfigPath = this.resolveHostPath(this.bridgeConfigPath);
        const relayRes = await sendRelayJsonRpcBatch({
          relayScriptPath,
          bridgeConfigPath,
          requests
        });
        if (relayRes.sent) {
          via.push("relay-rpc");
        }
      }
    } catch {
    }
    return {
      ended: true,
      sessionId: target.sessionId,
      runId: target.runId,
      completion,
      via
    };
  }
  dispose() {
    this.disposed = true;
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    if (this.activeRun) {
      void this.endRun({ completion: "disposed" });
    }
  }
};

// packages/dsh-plugin-go-bridge-phone/lib/tool-proxy.js
var SELF_PREFIX = "dshgo_bridge_";
var IMAGE_COMPRESS_THRESHOLD_BYTES = 3 * 1024 * 1024;
function isPlainObject(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function enrichToolHints(name2, args, value, blocks) {
  const combinedText = [
    ...blocks.filter((b) => b.type === "text" && typeof b.text === "string").map((b) => b.text),
    typeof value === "string" ? value : ""
  ].join("\n");
  const hints = [];
  if (name2 === "mcp__phone__diagnostics" && /diagnostics_caller_required/i.test(combinedText)) {
    hints.push(
      "\u63D0\u793A\uFF1A\u624B\u673A\u7AEF diagnostics \u5DE5\u5177\u9700\u8981\u6709\u6548\u7684 phoneCaller \u4E0A\u4E0B\u6587\u3002\u8BF7\u786E\u8BA4\u624B\u673A\u7AEF dsh-go-bridge \u63D2\u4EF6\u5DF2\u66F4\u65B0\u81F3\u6700\u65B0\u7248\u672C\u5E76\u91CD\u542F dsh-Go\u3002"
    );
  }
  if (name2 === "mcp__phone__android_shell" && (isPlainObject(value) && value.errorCode === "disabled" || /"errorCode"\s*:\s*"disabled"|\bdisabled\b/i.test(combinedText))) {
    hints.push(
      "\u63D0\u793A\uFF1AAndroid Shell \u5F53\u524D\u5904\u4E8E\u5173\u95ED\u72B6\u6001\u3002\u5982\u9700\u4F7F\u7528 shell \u547D\u4EE4\uFF0C\u8BF7\u5728\u624B\u673A\u7AEF dsh-Go\u300C\u624B\u673A\u64CD\u63A7 \u2192 \u66F4\u591A\u8BBE\u7F6E \u2192 Android Shell\u300D\u4E2D\u5F00\u542F Shizuku \u6216\u81EA\u8FDE ADB \u6743\u9650\uFF08\u6CE8\u610F\uFF1A\u6295\u5C4F\u4E0E\u5E38\u89C4\u70B9\u51FB/\u6ED1\u5C4F/\u622A\u5C4F\u5DE5\u5177\u65E0\u9700 Shizuku\uFF09\u3002"
    );
  }
  if (name2 === "mcp__phone__apps") {
    const query = typeof args?.query === "string" ? args.query : "";
    const emptyLike = /"\s*apps\s*"\s*:\s*\[\s*\]|^\s*\[\s*\]\s*$|未找到|0\s*个/i.test(combinedText);
    if (emptyLike || /dsh/i.test(query)) {
      hints.push(
        '\u63D0\u793A\uFF1A\u90E8\u5206\u7CFB\u7EDF\u6216\u81EA\u8EAB\u5E94\u7528\uFF08\u5982 DSH Go\uFF09\u53EF\u80FD\u4E0D\u51FA\u73B0\u5728 apps \u641C\u7D22\u7ED3\u679C\u4E2D\uFF0C\u4F46\u53EF\u76F4\u63A5\u8C03\u7528 open({ app: "DSH Go" }) \u6253\u5F00\u3002'
      );
    }
  }
  if ((name2 === "mcp__phone__tap" || name2 === "mcp__phone__tap_xy") && /文本没变|界面没变|屏幕没变|未变化|unchanged|no change/i.test(combinedText)) {
    hints.push(
      "\u63D0\u793A\uFF1A\u70B9\u51FB\u540E\u754C\u9762\u6587\u672C\u672A\u53D8\u5316\uFF0C\u76EE\u6807\u4F4D\u7F6E\u53EF\u80FD\u88AB\u5F15\u5BFC\u6D6E\u5C42\u3001\u7CFB\u7EDF\u5F39\u7A97\u6216\u60AC\u6D6E\u63A7\u5236\u6761\u906E\u6321\uFF0C\u5EFA\u8BAE\u8C03\u7528 dshgo_screenshot \u622A\u5C4F\u6838\u5B9E\u5B9E\u9645\u753B\u9762\u3002"
    );
  }
  if (hints.length === 0) return blocks;
  return [...blocks, { type: "text", text: hints.join("\n") }];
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
function coerceArgsBySchema(rawArgs, schema) {
  if (!isPlainObject(rawArgs)) return {};
  const properties = isPlainObject(schema?.properties) ? schema.properties : null;
  if (!properties) return { ...rawArgs };
  const out = { ...rawArgs };
  for (const [key, propSchema] of Object.entries(properties)) {
    if (!(key in out) || !isPlainObject(propSchema)) continue;
    const val = out[key];
    const targetType = Array.isArray(propSchema.type) ? propSchema.type.find((t) => t !== "null") : propSchema.type;
    if ((targetType === "number" || targetType === "integer") && typeof val === "string") {
      const trimmed = val.trim();
      if (trimmed !== "" && /^-?\d+(?:\.\d+)?$/.test(trimmed)) {
        const parsed = Number(trimmed);
        if (Number.isFinite(parsed)) {
          out[key] = targetType === "integer" ? Math.round(parsed) : parsed;
        }
      }
    } else if (targetType === "boolean" && typeof val === "string") {
      const lower = val.trim().toLowerCase();
      if (lower === "true" || lower === "1") out[key] = true;
      else if (lower === "false" || lower === "0") out[key] = false;
    } else if (targetType === "string" && (typeof val === "number" || typeof val === "boolean")) {
      out[key] = String(val);
    } else if ((targetType === "object" || targetType === "array") && typeof val === "string") {
      const trimmed = val.trim();
      if (targetType === "object" && trimmed.startsWith("{") && trimmed.endsWith("}") || targetType === "array" && trimmed.startsWith("[") && trimmed.endsWith("]")) {
        try {
          const parsed = JSON.parse(trimmed);
          if (targetType === "array" ? Array.isArray(parsed) : isPlainObject(parsed)) {
            out[key] = parsed;
          }
        } catch {
        }
      }
    }
  }
  return out;
}
var cachedSharp = void 0;
async function tryLoadSharp() {
  if (cachedSharp !== void 0) return cachedSharp;
  try {
    const mod = await import("sharp");
    cachedSharp = mod?.default ?? mod;
  } catch {
    cachedSharp = null;
  }
  return cachedSharp;
}
async function maybeCompressImageBlock(block) {
  if (!block || block.type !== "image" || typeof block.data !== "string") return block;
  const approxBytes = Math.floor(block.data.length * 3 / 4);
  if (approxBytes <= IMAGE_COMPRESS_THRESHOLD_BYTES) return block;
  const sharp = await tryLoadSharp();
  if (!sharp) return block;
  try {
    const inputBuf = Buffer.from(block.data, "base64");
    const webpBuf = await sharp(inputBuf).resize({ width: 1440, height: 1440, fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
    if (webpBuf.byteLength > 0 && webpBuf.byteLength < inputBuf.byteLength) {
      return {
        type: "image",
        mimeType: "image/webp",
        data: webpBuf.toString("base64")
      };
    }
  } catch {
  }
  return block;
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
    this.phoneRunController = options.phoneRunController || new PhoneRunController(ctx, {
      idleEndMs: options.phoneRunIdleEndMs,
      relayDispatcher: options.relayDispatcher
    });
  }
  async endPhoneRun(options = {}) {
    return this.phoneRunController.endRun(options);
  }
  dispose() {
    this.phoneRunController?.dispose?.();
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
  async executeTool(name2, rawArgs, options = {}) {
    const toolsSvc = this.getToolsService();
    if (!toolsSvc) {
      return {
        ok: false,
        error: {
          code: "tools_unavailable",
          message: "\u624B\u673A\u7AEF dsh-Go \u5DE5\u5177\u670D\u52A1\u672A\u5C31\u7EEA",
          retryable: true,
          hint: "\u8BF7\u7B49\u5F85\u624B\u673A\u7AEF dsh-Go \u542F\u52A8\u5B8C\u6210\u540E\u91CD\u8BD5"
        }
      };
    }
    const defs = this.listDefinitions();
    const def = defs.find((d) => d.name === name2);
    if (!def) {
      return {
        ok: false,
        error: {
          code: "tool_not_found",
          message: `\u624B\u673A\u7AEF\u672A\u627E\u5230\u5DE5\u5177\uFF1A${name2}`,
          retryable: false,
          hint: "\u68C0\u67E5\u624B\u673A\u7AEF\u63D2\u4EF6\u6216 MCP \u670D\u52A1\u662F\u5426\u5DF2\u542F\u7528"
        }
      };
    }
    const schema = normalizeSchema(def);
    const args = coerceArgsBySchema(rawArgs, schema);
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
    const phoneCaller = this.phoneRunController.beginCall(name2, {
      sessionId: options.sessionId,
      runId: options.runId
    });
    const execContext = {
      callId: options.callId || `pc_call_${randomUUID4()}`,
      caller: options.caller || "dsh-go-bridge",
      signal: controller.signal,
      ctx: this.ctx,
      ...phoneCaller ? { phoneCaller } : {}
    };
    try {
      let value;
      if (typeof def.execute === "function") {
        value = await def.execute(args, execContext);
      } else {
        return {
          ok: false,
          error: {
            code: "tool_not_executable",
            message: `\u5DE5\u5177 ${name2} \u7F3A\u5C11 execute \u65B9\u6CD5`,
            retryable: false
          }
        };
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
      blocks = await Promise.all(blocks.map((b) => maybeCompressImageBlock(b)));
      blocks = enrichToolHints(name2, args, value, blocks);
      return { ok: true, value, blocks };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isAborted = controller.signal.aborted;
      const isTransient = /ECONNRESET|ETIMEDOUT|EPIPE|temporarily|busy|timeout/i.test(msg);
      return {
        ok: false,
        error: {
          code: isAborted ? "aborted" : isTransient ? "transient_error" : "execution_failed",
          message: msg,
          retryable: !isAborted && isTransient,
          ...isTransient ? { hint: "\u624B\u673A\u7AEF\u5DE5\u5177\u6682\u65F6\u7E41\u5FD9\u6216\u8D85\u65F6\uFF0C\u53EF\u91CD\u8BD5" } : {}
        }
      };
    } finally {
      this.phoneRunController.finishCall(name2);
    }
  }
};

// packages/dsh-plugin-go-bridge-phone/lib/index.js
var name = "dsh-plugin-go-bridge-phone";
var PKG_VERSION = JSON.parse(readFileSync7(new URL("../package.json", import.meta.url), "utf8")).version;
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
    onRevoke: (clientIds) => {
      bridgeServer?.kickClients(clientIds);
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
  const skillProxy = new PhoneSkillProxy(ctx, {
    extraSkillRoots: opts.extraSkillRoots,
    onSkillsChanged: (rev) => {
      bridgeServer?.broadcastToAuthorized({ type: "skills_changed", rev });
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
    onStateChange: () => uiNotifier.notifyAll()
  });
  mirrorManager = new PhoneMirrorSessionManager({
    ctx,
    authStore,
    sendPromptFallback: (payload) => bridgeServer.sendPromptToPhoneDsh(payload)
  });
  bridgeServer.mirrorManager = mirrorManager;
  const preferredScreenPort = Number.isInteger(opts.screenPort) ? opts.screenPort : opts.port === 0 ? 0 : 3092;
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
        launchBridgeOverride: opts.screenLaunchBridgeOverride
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
  const startPromise = bridgeServer.start().then(() => {
    uiNotifier.notifyAll();
  }).catch((err) => {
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
export {
  apply,
  name
};
