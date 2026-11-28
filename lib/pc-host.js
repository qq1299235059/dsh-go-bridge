// src/host/bridge-controller.ts
import { EventEmitter as EventEmitter7 } from "node:events";
import { existsSync as existsSync4, mkdirSync as mkdirSync2, readFileSync as readFileSync2, renameSync as renameSync2, writeFileSync as writeFileSync2 } from "node:fs";
import { hostname } from "node:os";
import { dirname as dirname2, join as join2, resolve } from "node:path";

// ../bridge-core/dist/protocol/pair-uri.js
var BARE_CODE_RE = /^[A-Z2-9]{4}-?[A-Z2-9]{4}$/;
function normalizePairingCode(raw) {
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (cleaned.length !== 8)
    return null;
  const formatted = `${cleaned.slice(0, 4)}-${cleaned.slice(4)}`;
  return BARE_CODE_RE.test(formatted) ? formatted : null;
}
function parsePairUri(input) {
  const trimmed = input.trim();
  if (!trimmed)
    return null;
  const bare = normalizePairingCode(trimmed);
  if (bare) {
    return { code: bare, hosts: [] };
  }
  let url;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  if (url.protocol !== "dshbridge:" || url.hostname !== "pair" && url.pathname !== "//pair" && url.pathname !== "/pair") {
    return null;
  }
  const rawCode = url.searchParams.get("code");
  if (!rawCode)
    return null;
  const code = normalizePairingCode(rawCode);
  if (!code)
    return null;
  const hostsRaw = url.searchParams.get("hosts") ?? "";
  const hosts = hostsRaw.split(",").map((h) => h.trim()).filter((h) => h.length > 0 && h.length <= 128);
  const adbPortNum = Number(url.searchParams.get("adbPort"));
  const bridgePortNum = Number(url.searchParams.get("bridgePort"));
  const bridgeInstanceId = url.searchParams.get("id")?.trim() || void 0;
  const name2 = url.searchParams.get("name")?.trim() || void 0;
  return {
    code,
    hosts,
    adbPort: Number.isInteger(adbPortNum) && adbPortNum > 0 && adbPortNum <= 65535 ? adbPortNum : void 0,
    bridgePort: Number.isInteger(bridgePortNum) && bridgePortNum > 0 && bridgePortNum <= 65535 ? bridgePortNum : void 0,
    bridgeInstanceId,
    name: name2
  };
}

// ../bridge-core/dist/auth/token-vault.js
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
var WindowsDpapiCipher = class {
  scheme = "win-dpapi-v1";
  encrypt(plaintext) {
    const b64 = Buffer.from(plaintext, "utf8").toString("base64");
    const script = "Add-Type -AssemblyName System.Security; $raw=[Convert]::FromBase64String($env:DSH_VAULT_IN); $enc=[System.Security.Cryptography.ProtectedData]::Protect($raw,$null,[System.Security.Cryptography.DataProtectionScope]::CurrentUser); [Console]::Out.Write([Convert]::ToBase64String($enc))";
    return execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], {
      env: { ...process.env, DSH_VAULT_IN: b64 },
      encoding: "utf8",
      windowsHide: true,
      timeout: 8e3
    }).trim();
  }
  decrypt(ciphertext) {
    const script = "Add-Type -AssemblyName System.Security; $enc=[Convert]::FromBase64String($env:DSH_VAULT_IN); $raw=[System.Security.Cryptography.ProtectedData]::Unprotect($enc,$null,[System.Security.Cryptography.DataProtectionScope]::CurrentUser); [Console]::Out.Write([Convert]::ToBase64String($raw))";
    const b64 = execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], {
      env: { ...process.env, DSH_VAULT_IN: ciphertext },
      encoding: "utf8",
      windowsHide: true,
      timeout: 8e3
    }).trim();
    return Buffer.from(b64, "base64").toString("utf8");
  }
};
var PlainFileCipher = class {
  scheme = "plain-0600-v1";
  encrypt(plaintext) {
    return Buffer.from(plaintext, "utf8").toString("base64");
  }
  decrypt(ciphertext) {
    return Buffer.from(ciphertext, "base64").toString("utf8");
  }
};
function defaultVaultPath() {
  return join(homedir(), ".dsh-go-bridge", "vault.json");
}
function createDefaultCipher() {
  if (process.platform === "win32") {
    try {
      const dpapi = new WindowsDpapiCipher();
      const probe = dpapi.encrypt("dsh-bridge-probe");
      if (dpapi.decrypt(probe) === "dsh-bridge-probe")
        return dpapi;
    } catch {
    }
  }
  return new PlainFileCipher();
}
var TokenVault = class {
  filePath;
  cipher;
  cache = null;
  constructor(options = {}) {
    this.filePath = options.filePath ?? defaultVaultPath();
    this.cipher = options.cipher ?? createDefaultCipher();
  }
  load() {
    if (this.cache)
      return this.cache;
    const map = /* @__PURE__ */ new Map();
    if (!existsSync(this.filePath)) {
      this.cache = map;
      return map;
    }
    try {
      const parsed = JSON.parse(readFileSync(this.filePath, "utf8"));
      if (parsed?.v === 1 && parsed.entries && typeof parsed.entries === "object") {
        const reader = parsed.cipher === this.cipher.scheme ? this.cipher : parsed.cipher === "plain-0600-v1" ? new PlainFileCipher() : parsed.cipher === "win-dpapi-v1" && process.platform === "win32" ? new WindowsDpapiCipher() : this.cipher;
        for (const [id, rec] of Object.entries(parsed.entries)) {
          if (!rec || typeof rec.encryptedToken !== "string")
            continue;
          try {
            const clientToken = reader.decrypt(rec.encryptedToken);
            if (!clientToken)
              continue;
            map.set(id, {
              bridgeInstanceId: rec.bridgeInstanceId || id,
              deviceName: rec.deviceName || "Android Phone",
              clientId: rec.clientId,
              clientToken,
              createdAt: rec.createdAt,
              expiresAt: rec.expiresAt ?? null,
              lastUsedAt: rec.lastUsedAt ?? rec.createdAt,
              ...typeof rec.lastSerial === "string" && rec.lastSerial ? { lastSerial: rec.lastSerial } : {},
              ...typeof rec.lastHost === "string" && rec.lastHost ? { lastHost: rec.lastHost } : {},
              ...typeof rec.lastBridgePort === "number" && Number.isFinite(rec.lastBridgePort) && rec.lastBridgePort > 0 ? { lastBridgePort: rec.lastBridgePort } : {},
              ...typeof rec.lastAdbEndpoint === "string" && rec.lastAdbEndpoint ? { lastAdbEndpoint: rec.lastAdbEndpoint } : {}
            });
          } catch {
          }
        }
      }
    } catch {
    }
    this.cache = map;
    return map;
  }
  save() {
    const map = this.load();
    const dir = dirname(this.filePath);
    mkdirSync(dir, { recursive: true, mode: 448 });
    const entries = {};
    for (const [id, item] of map.entries()) {
      entries[id] = {
        bridgeInstanceId: item.bridgeInstanceId,
        deviceName: item.deviceName,
        clientId: item.clientId,
        encryptedToken: this.cipher.encrypt(item.clientToken),
        createdAt: item.createdAt,
        expiresAt: item.expiresAt,
        lastUsedAt: item.lastUsedAt,
        ...item.lastSerial ? { lastSerial: item.lastSerial } : {},
        ...item.lastHost ? { lastHost: item.lastHost } : {},
        ...typeof item.lastBridgePort === "number" && item.lastBridgePort > 0 ? { lastBridgePort: item.lastBridgePort } : {},
        ...item.lastAdbEndpoint ? { lastAdbEndpoint: item.lastAdbEndpoint } : {}
      };
    }
    const payload = {
      v: 1,
      cipher: this.cipher.scheme,
      entries
    };
    const tmp = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
    writeFileSync(tmp, JSON.stringify(payload, null, 2) + "\n", { encoding: "utf8", mode: 384 });
    try {
      chmodSync(tmp, 384);
    } catch {
    }
    renameSync(tmp, this.filePath);
  }
  get(bridgeInstanceId, now = Date.now()) {
    const entry = this.load().get(bridgeInstanceId);
    if (!entry)
      return void 0;
    if (entry.expiresAt !== null && now >= entry.expiresAt) {
      this.remove(bridgeInstanceId);
      return void 0;
    }
    return { ...entry };
  }
  set(entry) {
    this.load().set(entry.bridgeInstanceId, { ...entry });
    this.save();
  }
  markUsed(bridgeInstanceId, serial, now = Date.now()) {
    this.updateConnectionHint(bridgeInstanceId, serial ? { lastSerial: serial } : {}, now);
  }
  updateConnectionHint(bridgeInstanceId, hint, now = Date.now()) {
    const entry = this.load().get(bridgeInstanceId);
    if (!entry)
      return;
    entry.lastUsedAt = now;
    if (hint.lastSerial)
      entry.lastSerial = hint.lastSerial;
    if (hint.lastHost)
      entry.lastHost = hint.lastHost;
    if (typeof hint.lastBridgePort === "number" && Number.isFinite(hint.lastBridgePort) && hint.lastBridgePort > 0) {
      entry.lastBridgePort = hint.lastBridgePort;
    }
    if (hint.lastAdbEndpoint)
      entry.lastAdbEndpoint = hint.lastAdbEndpoint;
    this.save();
  }
  remove(bridgeInstanceId) {
    const existed = this.load().delete(bridgeInstanceId);
    if (existed)
      this.save();
    return existed;
  }
  list() {
    return [...this.load().values()].map((e) => ({ ...e }));
  }
  reload() {
    this.cache = null;
    this.load();
  }
};

// ../bridge-core/dist/adb/display-parser.js
function parseDumpsysDisplays(dumpsysOutput) {
  const byId = /* @__PURE__ */ new Map();
  const displayInfoRe = /DisplayInfo\{"([^"]+)",\s*displayId\s+(\d+)[^}]*?\breal\s+(\d+)\s*x\s*(\d+)[^}]*?(?:\bdensity\s+(\d+))?[^}]*\}/g;
  for (const match of dumpsysOutput.matchAll(displayInfoRe)) {
    const name2 = match[1].trim();
    const id = Number(match[2]);
    const width = Number(match[3]);
    const height = Number(match[4]);
    const densityDpi = match[5] ? Number(match[5]) : void 0;
    if (!Number.isInteger(id) || width <= 0 || height <= 0)
      continue;
    const isDshBackground = /dsh[-_ ]?background/i.test(name2);
    const isVirtual = id !== 0 || isDshBackground || /virtual/i.test(name2);
    byId.set(id, {
      id,
      name: id === 0 ? "\u4E3B\u5C4F\u5E55" : isDshBackground ? "dsh-Go \u540E\u53F0\u865A\u62DF\u5C4F" : name2,
      width,
      height,
      densityDpi,
      isVirtual,
      isDshBackground
    });
  }
  const vdRe = /VirtualDisplayDevice:[\s\S]{0,600}?mName=([^\r\n]+)[\s\S]{0,400}?mDisplayId=(\d+)[\s\S]{0,400}?(\d+)\s*x\s*(\d+)/g;
  for (const match of dumpsysOutput.matchAll(vdRe)) {
    const rawName = match[1].trim();
    const id = Number(match[2]);
    const width = Number(match[3]);
    const height = Number(match[4]);
    if (!Number.isInteger(id) || byId.has(id))
      continue;
    const isDshBackground = /dsh[-_ ]?background/i.test(rawName);
    byId.set(id, {
      id,
      name: isDshBackground ? "dsh-Go \u540E\u53F0\u865A\u62DF\u5C4F" : rawName,
      width,
      height,
      isVirtual: true,
      isDshBackground
    });
  }
  if (!byId.has(0)) {
    const fallback = /DisplayDeviceInfo\{"([^"]+)":[^}]*?(\d+)\s*x\s*(\d+)/.exec(dumpsysOutput);
    if (fallback) {
      byId.set(0, {
        id: 0,
        name: "\u4E3B\u5C4F\u5E55",
        width: Number(fallback[2]),
        height: Number(fallback[3]),
        isVirtual: false,
        isDshBackground: false
      });
    }
  }
  return [...byId.values()].sort((a, b) => a.id - b.id);
}

// ../bridge-core/dist/adb/lan-discovery.js
import dgram from "node:dgram";
import { EventEmitter } from "node:events";
var LAN_DISCOVERY_PORT = 41389;
var STALE_MS = 18e3;
var LanDiscoveryListener = class extends EventEmitter {
  socket = null;
  pruneTimer = null;
  devices = /* @__PURE__ */ new Map();
  port;
  constructor(port = LAN_DISCOVERY_PORT) {
    super();
    this.port = port;
  }
  start() {
    if (this.socket)
      return;
    const sock = dgram.createSocket({ type: "udp4", reuseAddr: true });
    sock.on("error", () => {
      this.stop();
    });
    sock.on("message", (msg, rinfo) => {
      this.handleMessage(msg, rinfo.address);
    });
    try {
      sock.bind(this.port, () => {
        try {
          sock.setBroadcast(true);
        } catch {
        }
      });
      this.socket = sock;
      this.pruneTimer = setInterval(() => this.prune(), 5e3);
      this.pruneTimer.unref?.();
    } catch {
      try {
        sock.close();
      } catch {
      }
    }
  }
  stop() {
    if (this.pruneTimer) {
      clearInterval(this.pruneTimer);
      this.pruneTimer = null;
    }
    if (this.socket) {
      try {
        this.socket.close();
      } catch {
      }
      this.socket = null;
    }
  }
  list() {
    this.prune();
    return [...this.devices.values()].sort((a, b) => b.lastSeenAt - a.lastSeenAt);
  }
  /** Exposed for unit tests & synthetic injection. */
  handleMessage(msg, senderIp, now = Date.now()) {
    let data;
    try {
      data = JSON.parse(msg.toString("utf8"));
    } catch {
      return;
    }
    if (data?.type !== "dsh-go-bridge-beacon" || data.v !== 1)
      return;
    if (typeof data.bridgeInstanceId !== "string" || !data.bridgeInstanceId)
      return;
    const lanIp = typeof data.lanIp === "string" && data.lanIp ? data.lanIp : senderIp;
    const entry = {
      bridgeInstanceId: data.bridgeInstanceId,
      name: typeof data.name === "string" && data.name ? data.name.slice(0, 64) : "dsh-Go Phone",
      lanIp,
      vpnIps: Array.isArray(data.vpnIps) ? data.vpnIps.filter((x) => typeof x === "string").slice(0, 4) : [],
      adbTcpPort: typeof data.adbTcpPort === "number" && data.adbTcpPort > 0 ? data.adbTcpPort : null,
      bridgePort: typeof data.bridgePort === "number" && data.bridgePort > 0 ? data.bridgePort : 3089,
      dshPort: typeof data.dshPort === "number" && data.dshPort > 0 ? data.dshPort : 3080,
      lastSeenAt: now,
      ...typeof data.shizukuStreamReady === "boolean" ? { shizukuStreamReady: data.shizukuStreamReady } : {}
    };
    this.devices.set(entry.bridgeInstanceId, entry);
    this.emit("change", this.list());
  }
  prune(now = Date.now()) {
    let removed = false;
    for (const [id, item] of this.devices.entries()) {
      if (now - item.lastSeenAt > STALE_MS) {
        this.devices.delete(id);
        removed = true;
      }
    }
    if (removed)
      this.emit("change", this.list());
  }
};

// ../bridge-core/dist/adb/adb-manager.js
import { execFile } from "node:child_process";
import { EventEmitter as EventEmitter2 } from "node:events";
import { existsSync as existsSync2 } from "node:fs";
import net from "node:net";
import { promisify } from "node:util";
import { Adb, AdbServerClient } from "@yume-chan/adb";
import { AdbServerNodeTcpConnector } from "@yume-chan/adb-server-node-tcp";
var execFileAsync = promisify(execFile);
function resolveAdbBinary(customPath) {
  if (customPath && existsSync2(customPath))
    return customPath;
  const candidates = process.platform === "win32" ? [
    "C:\\platform-tools\\adb.exe",
    process.env.ANDROID_HOME ? `${process.env.ANDROID_HOME}\\platform-tools\\adb.exe` : "",
    process.env.LOCALAPPDATA ? `${process.env.LOCALAPPDATA}\\Android\\Sdk\\platform-tools\\adb.exe` : "",
    "adb.exe"
  ] : ["adb"];
  for (const candidate of candidates) {
    if (candidate && (candidate === "adb" || candidate === "adb.exe" || existsSync2(candidate))) {
      return candidate;
    }
  }
  return process.platform === "win32" ? "adb.exe" : "adb";
}
function classifyTransport(serial) {
  if (/^\d+\.\d+\.\d+\.\d+:\d+$/.test(serial)) {
    const ip = serial.split(":")[0];
    if (ip.startsWith("192.168.") || ip.startsWith("10.") || /^172\.(1[6-9]|2\d|3[01])\./.test(ip) || ip.startsWith("127.")) {
      return "wireless";
    }
    return "remote";
  }
  if (serial.includes("._adb-tls-connect.") || serial.includes(":")) {
    return "wireless";
  }
  return "usb";
}
async function allocateLocalPort() {
  return new Promise((resolve2, reject) => {
    const server = net.createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      server.close(() => {
        if (port > 0)
          resolve2(port);
        else
          reject(new Error("Failed to allocate free local TCP port"));
      });
    });
  });
}
var AdbManager = class extends EventEmitter2 {
  adbBin;
  adbHost;
  adbPort;
  serverClient;
  forwards = /* @__PURE__ */ new Map();
  reverses = /* @__PURE__ */ new Map();
  pollTimer = null;
  lastSignature = "";
  devices = [];
  constructor(options = {}) {
    super();
    this.adbBin = resolveAdbBinary(options.adbPath);
    this.adbHost = options.adbHost ?? "127.0.0.1";
    this.adbPort = options.adbPort ?? 5037;
    const connector = new AdbServerNodeTcpConnector({
      host: this.adbHost,
      port: this.adbPort
    });
    this.serverClient = new AdbServerClient(connector);
  }
  get binaryPath() {
    return this.adbBin;
  }
  setBinaryPath(path) {
    this.adbBin = resolveAdbBinary(path);
  }
  async ensureServer() {
    try {
      await this.serverClient.getVersion();
      return;
    } catch {
      await this.execAdb(["start-server"], 1e4);
    }
  }
  async execAdb(args, timeoutMs = 15e3) {
    const { stdout } = await execFileAsync(this.adbBin, args, {
      encoding: "utf8",
      windowsHide: true,
      timeout: timeoutMs,
      maxBuffer: 16 * 1024 * 1024
    });
    return stdout;
  }
  async execAdbBuffer(args, timeoutMs = 15e3) {
    const { stdout } = await execFileAsync(this.adbBin, args, {
      encoding: "buffer",
      windowsHide: true,
      timeout: timeoutMs,
      maxBuffer: 24 * 1024 * 1024
    });
    return stdout;
  }
  async listDevices(enrich = true) {
    await this.ensureServer();
    const raw = await this.execAdb(["devices", "-l"], 8e3);
    const parsed = [];
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("List of devices") || trimmed.startsWith("*"))
        continue;
      const parts = trimmed.split(/\s+/);
      if (parts.length < 2)
        continue;
      const serial = parts[0];
      const state = parts[1];
      const kv = Object.fromEntries(parts.slice(2).filter((p) => p.includes(":")).map((p) => {
        const idx = p.indexOf(":");
        return [p.slice(0, idx), p.slice(idx + 1)];
      }));
      parsed.push({
        serial,
        state,
        transport: classifyTransport(serial),
        model: kv.model?.replace(/_/g, " "),
        product: kv.product
      });
    }
    if (enrich) {
      await Promise.all(parsed.filter((d) => d.state === "device").map(async (dev) => {
        try {
          const info = await this.execAdb([
            "-s",
            dev.serial,
            "shell",
            "getprop ro.build.version.release; getprop ro.build.version.sdk; dumpsys battery | grep level; ip -f inet addr show wlan0 2>/dev/null | grep inet"
          ], 5e3);
          const lines = info.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
          if (lines[0])
            dev.androidVersion = lines[0];
          const sdk = Number(lines[1]);
          if (Number.isInteger(sdk) && sdk > 0)
            dev.apiLevel = sdk;
          const bat = info.match(/level:\s*(\d+)/i);
          if (bat)
            dev.batteryLevel = Number(bat[1]);
          const ipMatch = info.match(/inet\s+(\d+\.\d+\.\d+\.\d+)\//);
          if (ipMatch)
            dev.wlanIp = ipMatch[1];
        } catch {
        }
      }));
    }
    this.devices = parsed;
    return parsed;
  }
  startTracking(intervalMs = 3e3) {
    if (this.pollTimer)
      return;
    const tick = async () => {
      try {
        const list = await this.listDevices(true);
        const sig = JSON.stringify(list.map((d) => [d.serial, d.state, d.batteryLevel, d.wlanIp]));
        if (sig !== this.lastSignature) {
          this.lastSignature = sig;
          this.emit("devices", list);
        }
      } catch {
      }
    };
    void tick();
    this.pollTimer = setInterval(tick, intervalMs);
    this.pollTimer.unref?.();
  }
  stopTracking() {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }
  getCachedDevices() {
    return [...this.devices];
  }
  /** Create a Tango `@yume-chan/adb` client bound to a specific serial for scrcpy streaming. */
  async createAdbClient(serial) {
    await this.ensureServer();
    const transport = await this.serverClient.createTransport({ serial });
    return new Adb(transport);
  }
  /** Android 11+ wireless debugging pairing (`adb pair <ip:port> <code>`). */
  async pairWireless(hostPort, pairingCode) {
    await this.ensureServer();
    const out = await this.execAdb(["pair", hostPort.trim(), pairingCode.trim()], 15e3);
    if (/failed|error/i.test(out) && !/successfully paired/i.test(out)) {
      throw new Error(out.trim() || "ADB wireless pairing failed");
    }
    return out.trim();
  }
  /** Connect to wireless LAN or cross-network (Tailscale/FRP/SSH) ADB endpoint. */
  async connectEndpoint(hostPort) {
    await this.ensureServer();
    const target = hostPort.includes(":") ? hostPort.trim() : `${hostPort.trim()}:5555`;
    const out = await this.execAdb(["connect", target], 12e3);
    if (/cannot connect|unable to connect|failed/i.test(out) && !/connected to/i.test(out)) {
      throw new Error(out.trim() || `Unable to connect to ${target}`);
    }
    return out.trim();
  }
  async disconnectEndpoint(hostPort) {
    await this.ensureServer();
    return (await this.execAdb(["disconnect", hostPort.trim()], 8e3)).trim();
  }
  /** Switch a USB-connected phone to TCP/IP ADB and connect over Wi-Fi automatically. */
  async switchUsbToWireless(serial, port = 5555) {
    await this.ensureServer();
    const ipOut = await this.execAdb(["-s", serial, "shell", "ip -f inet addr show wlan0"], 5e3);
    const match = ipOut.match(/inet\s+(\d+\.\d+\.\d+\.\d+)\//);
    if (!match)
      throw new Error("\u672A\u68C0\u6D4B\u5230\u624B\u673A Wi-Fi (wlan0) IP \u5730\u5740\uFF0C\u8BF7\u786E\u8BA4\u624B\u673A\u5DF2\u8FDE\u63A5 Wi-Fi");
    const ip = match[1];
    await this.execAdb(["-s", serial, "tcpip", String(port)], 1e4);
    await new Promise((r) => setTimeout(r, 1200));
    const endpoint = `${ip}:${port}`;
    const output = await this.connectEndpoint(endpoint);
    return { endpoint, output };
  }
  async forwardPort(serial, remotePort, preferredLocalPort) {
    await this.ensureServer();
    const key = `${serial}:${remotePort}`;
    const existing = this.forwards.get(key);
    if (existing) {
      try {
        await this.execAdb(["-s", serial, "forward", `tcp:${existing.localPort}`, `tcp:${remotePort}`], 6e3);
        return existing;
      } catch {
        this.forwards.delete(key);
      }
    }
    const localPort = preferredLocalPort ?? await allocateLocalPort();
    await this.execAdb(["-s", serial, "forward", `tcp:${localPort}`, `tcp:${remotePort}`], 6e3);
    const mapping = { serial, localPort, remotePort };
    this.forwards.set(key, mapping);
    return mapping;
  }
  async removeForward(serial, remotePort) {
    const key = `${serial}:${remotePort}`;
    const existing = this.forwards.get(key);
    if (!existing)
      return;
    this.forwards.delete(key);
    try {
      await this.execAdb(["-s", serial, "forward", "--remove", `tcp:${existing.localPort}`], 5e3);
    } catch {
    }
  }
  async reversePort(serial, remotePort, localPort) {
    await this.ensureServer();
    await this.execAdb(["-s", serial, "reverse", `tcp:${remotePort}`, `tcp:${localPort}`], 6e3);
    this.reverses.set(`${serial}:${remotePort}`, { serial, remotePort, localPort });
  }
  async removeReverse(serial, remotePort) {
    const key = `${serial}:${remotePort}`;
    this.reverses.delete(key);
    try {
      await this.execAdb(["-s", serial, "reverse", "--remove", `tcp:${remotePort}`], 5e3);
    } catch {
    }
  }
  async cleanupAllTunnels() {
    for (const m of [...this.forwards.values()]) {
      await this.removeForward(m.serial, m.remotePort);
    }
    for (const r of [...this.reverses.values()]) {
      await this.removeReverse(r.serial, r.remotePort);
    }
  }
  async listDisplays(serial) {
    const out = await this.execAdb(["-s", serial, "shell", "dumpsys display"], 8e3);
    const displays = parseDumpsysDisplays(out);
    if (displays.length === 0) {
      try {
        const wm = await this.execAdb(["-s", serial, "shell", "wm size"], 5e3);
        const m = wm.match(/(\d+)x(\d+)/);
        if (m) {
          return [
            {
              id: 0,
              name: "\u4E3B\u5C4F\u5E55",
              width: Number(m[1]),
              height: Number(m[2]),
              isVirtual: false,
              isDshBackground: false
            }
          ];
        }
      } catch {
      }
    }
    return displays;
  }
  async captureScreenshotPng(serial, displayId = 0) {
    const args = ["-s", serial, "exec-out", "screencap", "-p"];
    if (displayId > 0)
      args.push("-d", String(displayId));
    const buf = await this.execAdbBuffer(args, 1e4);
    if (buf.byteLength < 16 || buf[0] !== 137 || buf[1] !== 80) {
      throw new Error(`Invalid PNG screenshot returned for display ${displayId}`);
    }
    return buf;
  }
  async runInputCommand(serial, action, params, displayId = 0) {
    const dispPrefix = displayId > 0 ? ["-d", String(displayId)] : [];
    if (action === "tap") {
      const x = Math.round(Number(params.x ?? 0));
      const y = Math.round(Number(params.y ?? 0));
      return this.execAdb(["-s", serial, "shell", "input", ...dispPrefix, "tap", String(x), String(y)], 6e3);
    }
    if (action === "swipe") {
      const x1 = Math.round(Number(params.x1 ?? 0));
      const y1 = Math.round(Number(params.y1 ?? 0));
      const x2 = Math.round(Number(params.x2 ?? 0));
      const y2 = Math.round(Number(params.y2 ?? 0));
      const dur = Math.max(50, Math.min(3e3, Math.round(Number(params.durationMs ?? 250))));
      return this.execAdb(["-s", serial, "shell", "input", ...dispPrefix, "swipe", String(x1), String(y1), String(x2), String(y2), String(dur)], 6e3);
    }
    if (action === "keyevent") {
      const key = String(params.keyCode ?? params.key ?? "KEYCODE_BACK").replace(/[^A-Za-z0-9_]/g, "");
      return this.execAdb(["-s", serial, "shell", "input", ...dispPrefix, "keyevent", key], 6e3);
    }
    if (action === "text") {
      const raw = String(params.text ?? "");
      const escaped = raw.replace(/([\\'"`$&|;<>()!\s])/g, "\\$1");
      return this.execAdb(["-s", serial, "shell", "input", ...dispPrefix, "text", escaped], 6e3);
    }
    if (action === "launch") {
      const pkg = String(params.packageName ?? "").replace(/[^A-Za-z0-9._]/g, "");
      if (!pkg)
        throw new Error("Missing packageName");
      return this.execAdb(["-s", serial, "shell", "monkey", "-p", pkg, "-c", "android.intent.category.LAUNCHER", "1"], 8e3);
    }
    throw new Error(`Unsupported ADB input action: ${String(action)}`);
  }
  async launchDshGo(serial) {
    return this.runInputCommand(serial, "launch", { packageName: "io.github.ccch1mneyyy.dsh_app" });
  }
  async pushFile(serial, localPath, remotePath) {
    return (await this.execAdb(["-s", serial, "push", localPath, remotePath], 3e4)).trim();
  }
};

// ../bridge-core/dist/screen/input-gate.js
import { EventEmitter as EventEmitter3 } from "node:events";
var InputGate = class extends EventEmitter3 {
  _mode;
  activePointers = /* @__PURE__ */ new Map();
  constructor(initialMode = "view-only") {
    super();
    this._mode = initialMode;
  }
  get mode() {
    return this._mode;
  }
  get activePointerCount() {
    return this.activePointers.size;
  }
  /**
   * Atomically switch control mode without interrupting the screen stream.
   * Returns synthetic `touch-up` commands that MUST be flushed to the device
   * when leaving `takeover` so no drag/press gets stuck on Android.
   */
  setMode(nextMode, flushRelease) {
    if (nextMode === this._mode)
      return [];
    const releases = [];
    if (this._mode === "takeover" && nextMode === "view-only") {
      for (const ptr of this.activePointers.values()) {
        const up = {
          type: "touch-up",
          pointerId: ptr.pointerId,
          x: ptr.x,
          y: ptr.y,
          width: ptr.width,
          height: ptr.height
        };
        releases.push(up);
        try {
          flushRelease?.(up);
        } catch {
        }
      }
      this.activePointers.clear();
    }
    this._mode = nextMode;
    this.emit("mode-changed", nextMode);
    return releases;
  }
  /**
   * Check whether a control command is allowed under the current mode and update
   * pointer state tracking for sticky-touch prevention.
   */
  admit(command) {
    if (this._mode !== "takeover") {
      return {
        allowed: false,
        code: "CONTROL_MODE_VIEW_ONLY",
        message: "\u5F53\u524D\u5904\u4E8E\u300C\u4EC5\u67E5\u770B\u300D\u6A21\u5F0F\uFF0C\u5DF2\u62E6\u622A\u64CD\u63A7\u6307\u4EE4\u3002\u8BF7\u5148\u5207\u6362\u81F3\u300C\u63A5\u7BA1\u64CD\u4F5C\u300D\u6A21\u5F0F\u3002"
      };
    }
    if (command.type === "touch-down" || command.type === "touch-move") {
      this.activePointers.set(command.pointerId, {
        pointerId: command.pointerId,
        x: command.x,
        y: command.y,
        width: command.width,
        height: command.height
      });
    } else if (command.type === "touch-up") {
      this.activePointers.delete(command.pointerId);
    }
    return { allowed: true };
  }
  /** Clear tracked pointers when the screen transport itself disconnects. */
  resetPointers() {
    this.activePointers.clear();
  }
};

// ../bridge-core/dist/screen/adaptive-stream.js
import { EventEmitter as EventEmitter4 } from "node:events";
var QUALITY_ORDER = [
  "ultra",
  "balanced",
  "low-bandwidth",
  "snapshot"
];
var QUALITY_PROFILES = {
  ultra: {
    id: "ultra",
    label: "\u8D85\u6E05 60fps",
    shortLabel: "\u8D85\u6E05",
    transport: "scrcpy",
    maxSize: 1080,
    maxFps: 60,
    bitRate: 8e6
  },
  balanced: {
    id: "balanced",
    label: "\u5747\u8861 30fps",
    shortLabel: "\u5747\u8861",
    transport: "scrcpy",
    maxSize: 720,
    maxFps: 30,
    bitRate: 25e5
  },
  "low-bandwidth": {
    id: "low-bandwidth",
    label: "\u8DE8\u7F51\u7701\u6D41",
    shortLabel: "\u7701\u6D41",
    transport: "scrcpy",
    maxSize: 540,
    maxFps: 15,
    bitRate: 8e5
  },
  snapshot: {
    id: "snapshot",
    label: "\u9759\u6001\u5E27\u515C\u5E95",
    shortLabel: "\u9759\u6001\u5E27",
    transport: "snapshot",
    maxSize: 720,
    maxFps: 2,
    bitRate: 0,
    snapshotIntervalMs: 800
  }
};
var DEFAULT_THRESHOLDS = {
  balancedRttMs: 20,
  lowBandwidthRttMs: 65,
  snapshotRttMs: 220,
  downgradeStreak: 3,
  upgradeStreak: 8
};
var AdaptiveStreamController = class extends EventEmitter4 {
  mode;
  activePreset;
  lastRttMs = null;
  reason = null;
  changedAt = Date.now();
  degradeStreak = 0;
  recoverStreak = 0;
  thresholds;
  constructor(initialMode = "auto", initialPreset = "balanced", thresholds = {}) {
    super();
    this.thresholds = { ...DEFAULT_THRESHOLDS, ...thresholds };
    this.mode = initialMode;
    this.activePreset = initialMode === "auto" ? initialPreset : initialMode;
  }
  getState() {
    return {
      mode: this.mode,
      activePreset: this.activePreset,
      profile: QUALITY_PROFILES[this.activePreset],
      lastRttMs: this.lastRttMs,
      reason: this.reason,
      changedAt: this.changedAt
    };
  }
  /** User manual override (`auto` re-enables adaptive selection; explicit preset locks it). */
  setMode(nextMode, now = Date.now()) {
    const prevMode = this.mode;
    const prevPreset = this.activePreset;
    this.mode = nextMode;
    this.degradeStreak = 0;
    this.recoverStreak = 0;
    if (nextMode !== "auto") {
      this.activePreset = nextMode;
      this.reason = `\u5DF2\u624B\u52A8\u9501\u5B9A\u300C${QUALITY_PROFILES[nextMode].label}\u300D`;
    } else {
      this.reason = "\u5DF2\u5F00\u542F\u81EA\u52A8\u8DE8\u7F51\u81EA\u9002\u5E94";
    }
    const changed = prevMode !== this.mode || prevPreset !== this.activePreset;
    if (changed) {
      this.changedAt = now;
      this.emit("change", this.getState());
    }
    return prevPreset !== this.activePreset;
  }
  /** Suggest an initial preset based on connection transport before RTT samples arrive. */
  hintTransport(transport, now = Date.now()) {
    if (this.mode !== "auto")
      return false;
    const target = transport === "usb" ? "ultra" : transport === "wireless" ? "balanced" : "low-bandwidth";
    if (target === this.activePreset)
      return false;
    this.activePreset = target;
    this.reason = transport === "usb" ? "USB \u76F4\u8FDE\uFF0C\u9ED8\u8BA4\u542F\u7528\u8D85\u6E05 60fps" : transport === "wireless" ? "\u65E0\u7EBF\u5C40\u57DF\u7F51\u8FDE\u63A5\uFF0C\u9ED8\u8BA4\u542F\u7528\u5747\u8861 30fps" : "\u68C0\u6D4B\u5230\u8DE8\u7F51\u8FDE\u63A5\uFF0C\u9ED8\u8BA4\u542F\u7528\u8DE8\u7F51\u7701\u6D41\u6863";
    this.changedAt = now;
    this.emit("change", this.getState());
    return true;
  }
  /** Record live link telemetry; returns true when active streaming preset actually changed. */
  recordTelemetry(sample, now = Date.now()) {
    this.lastRttMs = Math.round(sample.rttMs);
    if (sample.scrcpyFailed) {
      if (this.activePreset !== "snapshot") {
        this.activePreset = "snapshot";
        this.degradeStreak = 0;
        this.recoverStreak = 0;
        this.reason = "Scrcpy \u7F16\u7801\u5668\u4E0D\u53EF\u7528\uFF0C\u5DF2\u81EA\u52A8\u964D\u7EA7\u4E3A\u300C\u9759\u6001\u5E27\u515C\u5E95\u300D";
        this.changedAt = now;
        this.emit("change", this.getState());
        return true;
      }
      return false;
    }
    if (this.mode !== "auto") {
      return false;
    }
    const desired = this.classifyDesiredPreset(sample);
    const currentIdx = QUALITY_ORDER.indexOf(this.activePreset);
    const desiredIdx = QUALITY_ORDER.indexOf(desired);
    if (desiredIdx > currentIdx) {
      this.degradeStreak++;
      this.recoverStreak = 0;
      if (this.degradeStreak >= this.thresholds.downgradeStreak) {
        const nextPreset = QUALITY_ORDER[Math.min(currentIdx + 1, QUALITY_ORDER.length - 1)];
        this.activePreset = nextPreset;
        this.degradeStreak = 0;
        this.reason = `\u68C0\u6D4B\u5230\u9AD8\u5EF6\u8FDF (${this.lastRttMs}ms)\uFF0C\u5DF2\u81EA\u52A8\u964D\u81F3\u300C${QUALITY_PROFILES[nextPreset].label}\u300D`;
        this.changedAt = now;
        this.emit("change", this.getState());
        return true;
      }
    } else if (desiredIdx < currentIdx) {
      this.recoverStreak++;
      this.degradeStreak = 0;
      if (this.recoverStreak >= this.thresholds.upgradeStreak) {
        const nextPreset = QUALITY_ORDER[Math.max(currentIdx - 1, 0)];
        this.activePreset = nextPreset;
        this.recoverStreak = 0;
        this.reason = `\u7F51\u7EDC\u7A33\u5B9A (${this.lastRttMs}ms)\uFF0C\u5DF2\u5E73\u6ED1\u5347\u81F3\u300C${QUALITY_PROFILES[nextPreset].label}\u300D`;
        this.changedAt = now;
        this.emit("change", this.getState());
        return true;
      }
    } else {
      this.degradeStreak = 0;
      this.recoverStreak = 0;
    }
    return false;
  }
  classifyDesiredPreset(sample) {
    const rtt = sample.rttMs;
    const heavyDrop = (sample.droppedFrames ?? 0) >= 8 || (sample.decodeQueueDepth ?? 0) >= 6;
    if (rtt >= this.thresholds.snapshotRttMs)
      return "snapshot";
    if (rtt >= this.thresholds.lowBandwidthRttMs || heavyDrop)
      return "low-bandwidth";
    if (rtt >= this.thresholds.balancedRttMs)
      return "balanced";
    return "ultra";
  }
};

// ../bridge-core/dist/screen/video-frame.js
var HEADER_BYTES = 14;
function detectImageMimeAndSize(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input.buffer, input.byteOffset, input.byteLength);
  if (buf.byteLength >= 24 && buf[0] === 137 && buf[1] === 80 && buf[2] === 78 && buf[3] === 71) {
    return {
      mimeType: "image/png",
      width: buf.readUInt32BE(16),
      height: buf.readUInt32BE(20)
    };
  }
  if (buf.byteLength >= 4 && buf[0] === 255 && buf[1] === 216) {
    let offset = 2;
    let width = 0;
    let height = 0;
    while (offset + 4 <= buf.byteLength) {
      if (buf[offset] !== 255) {
        offset++;
        continue;
      }
      while (offset < buf.byteLength && buf[offset] === 255)
        offset++;
      if (offset >= buf.byteLength)
        break;
      const marker = buf[offset++];
      if (marker === 216 || marker === 217 || marker === 1 || marker >= 208 && marker <= 215) {
        continue;
      }
      if (offset + 2 > buf.byteLength)
        break;
      const segLen = buf.readUInt16BE(offset);
      if (segLen < 2 || offset + segLen > buf.byteLength)
        break;
      const isSof = marker >= 192 && marker <= 195 || marker >= 197 && marker <= 199 || marker >= 201 && marker <= 203 || marker >= 205 && marker <= 207;
      if (isSof && segLen >= 7) {
        height = buf.readUInt16BE(offset + 3);
        width = buf.readUInt16BE(offset + 5);
        break;
      }
      offset += segLen;
    }
    return { mimeType: "image/jpeg", width, height };
  }
  if (buf.byteLength >= 12 && buf[0] === 82 && buf[1] === 73 && buf[2] === 70 && buf[3] === 70 && buf[8] === 87 && buf[9] === 69 && buf[10] === 66 && buf[11] === 80) {
    return { mimeType: "image/webp", width: 0, height: 0 };
  }
  return { mimeType: "image/png", width: 0, height: 0 };
}
function encodeBinaryVideoFrame(pkt) {
  const header = Buffer.alloc(HEADER_BYTES);
  if (pkt.kind === "scrcpy-config") {
    header[0] = 1;
    header.writeUInt32BE(pkt.width >>> 0, 1);
    header.writeUInt32BE(pkt.height >>> 0, 5);
    header.writeUInt32BE(pkt.displayId >>> 0, 9);
    header[13] = 0;
  } else if (pkt.kind === "scrcpy-frame") {
    header[0] = 2;
    header.writeUInt32BE(0, 1);
    header.writeUInt32BE(0, 5);
    header.writeUInt32BE(pkt.displayId >>> 0, 9);
    header[13] = pkt.keyframe ? 1 : 0;
  } else {
    header[0] = 3;
    header.writeUInt32BE(pkt.width >>> 0, 1);
    header.writeUInt32BE(pkt.height >>> 0, 5);
    header.writeUInt32BE(pkt.displayId >>> 0, 9);
    header[13] = pkt.mimeType === "image/jpeg" ? 1 : pkt.mimeType === "image/webp" ? 2 : 0;
  }
  const payload = Buffer.from(pkt.data.buffer, pkt.data.byteOffset, pkt.data.byteLength);
  return Buffer.concat([header, payload]);
}
function decodeBinaryVideoFrame(buf) {
  if (buf.byteLength < HEADER_BYTES)
    return null;
  const view = Buffer.isBuffer(buf) ? buf : Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength);
  const kindByte = view[0];
  const width = view.readUInt32BE(1);
  const height = view.readUInt32BE(5);
  const displayId = view.readUInt32BE(9);
  const flags = view[13];
  const data = new Uint8Array(view.buffer, view.byteOffset + HEADER_BYTES, view.byteLength - HEADER_BYTES);
  if (kindByte === 1) {
    return {
      kind: "scrcpy-config",
      codec: "h264",
      width,
      height,
      displayId,
      data
    };
  }
  if (kindByte === 2) {
    return {
      kind: "scrcpy-frame",
      codec: "h264",
      keyframe: (flags & 1) !== 0,
      pts: 0n,
      displayId,
      data
    };
  }
  if (kindByte === 3) {
    const detected = detectImageMimeAndSize(data);
    const mimeType = data.byteLength >= 4 && (data[0] === 255 || data[0] === 137 || data[0] === 82) ? detected.mimeType : flags === 1 ? "image/jpeg" : flags === 2 ? "image/webp" : "image/png";
    return {
      kind: "snapshot",
      mimeType,
      width: width > 0 ? width : detected.width,
      height: height > 0 ? height : detected.height,
      displayId,
      data
    };
  }
  return null;
}

// ../bridge-core/dist/screen/scrcpy-session.js
import { EventEmitter as EventEmitter5 } from "node:events";
import { createReadStream, existsSync as existsSync3 } from "node:fs";
import { AdbScrcpyClient, AdbScrcpyOptions3_2 } from "@yume-chan/adb-scrcpy";
import { AndroidKeyEventAction, AndroidMotionEventAction, AndroidMotionEventButton, AndroidScreenPowerMode, ScrcpyPointerId } from "@yume-chan/scrcpy";
import { ReadableStream } from "@yume-chan/stream-extra";
var REMOTE_SERVER_PATH = "/data/local/tmp/dsh-bridge-scrcpy-server.jar";
var ScreenStreamSession = class extends EventEmitter5 {
  serial;
  inputGate;
  adaptive;
  adbManager;
  phoneClient;
  preferShizuku;
  shizukuStreamReady;
  scrcpyServerPath;
  displayId;
  adbClient = null;
  scrcpyClient = null;
  phoneScreenStream = null;
  snapshotTimer = null;
  running = false;
  restarting = false;
  suppressAdaptiveRestart = false;
  _activeTransport = null;
  videoWidth = 1080;
  videoHeight = 2400;
  firstFrameTimer = null;
  gotVideoFrame = false;
  constructor(options) {
    super();
    this.adbManager = options.adbManager;
    this.serial = options.serial;
    this.phoneClient = options.phoneClient;
    this.preferShizuku = Boolean(options.preferShizuku);
    this.shizukuStreamReady = options.shizukuStreamReady;
    this.scrcpyServerPath = options.scrcpyServerPath;
    this.displayId = options.displayId ?? 0;
    this.inputGate = new InputGate(options.initialControlMode ?? "view-only");
    this.adaptive = new AdaptiveStreamController(options.initialQualityMode ?? "auto", "balanced");
    this.adaptive.on("change", (state) => {
      this.emit("quality-change", state);
      if (!this.running || this.suppressAdaptiveRestart)
        return;
      if (this.phoneScreenStream && !this.shouldPreferAdbScrcpy(state)) {
        this.phoneScreenStream.setQuality(state.activePreset);
        return;
      }
      void this.restartTransport();
    });
    this.inputGate.on("mode-changed", (mode) => {
      this.emit("control-mode-change", mode);
    });
  }
  get currentDisplayId() {
    return this.displayId;
  }
  get activeTransport() {
    return this._activeTransport;
  }
  get dimensions() {
    return { width: this.videoWidth, height: this.videoHeight };
  }
  setActiveTransport(next) {
    if (this._activeTransport === next)
      return;
    this._activeTransport = next;
    this.emit("transport-change", next);
  }
  shouldPreferAdbScrcpy(state) {
    if (!this.adbManager || !this.serial)
      return false;
    if (this.serial.startsWith("direct:"))
      return false;
    const hasServer = Boolean(this.scrcpyServerPath && existsSync3(this.scrcpyServerPath));
    if (!hasServer || state.profile.transport !== "scrcpy")
      return false;
    if (this.shizukuStreamReady === false)
      return true;
    return !this.preferShizuku;
  }
  /**
   * Silky 0ms mode toggle (`view-only` <-> `takeover`): never restarts underlying transport;
   * automatically flushes `touch-up` for any active pointers when leaving `takeover`.
   */
  setControlMode(mode) {
    this.inputGate.setMode(mode, (upCmd) => {
      void this.dispatchControlToTransport(upCmd);
    });
    return this.inputGate.mode;
  }
  setQualityMode(mode) {
    this.adaptive.setMode(mode);
    return this.adaptive.getState();
  }
  async setDisplayId(displayId) {
    if (displayId === this.displayId && this.running)
      return;
    this.displayId = displayId;
    this.emit("display-change", displayId);
    if (this.running) {
      if (this.phoneScreenStream) {
        this.phoneScreenStream.setDisplay(displayId);
        return;
      }
      await this.restartTransport();
    }
  }
  async start() {
    if (this.running)
      return;
    this.running = true;
    await this.startActiveTransport();
  }
  async stop() {
    this.running = false;
    this.inputGate.resetPointers();
    await this.stopActiveTransport();
    this.setActiveTransport(null);
    if (this.adbClient) {
      try {
        await this.adbClient.close();
      } catch {
      }
      this.adbClient = null;
    }
  }
  /** Send a user or agent control command through `InputGate`. */
  async sendControl(command) {
    const verdict = this.inputGate.admit(command);
    if (!verdict.allowed) {
      return { ok: false, code: verdict.code, message: verdict.message };
    }
    await this.dispatchControlToTransport(command);
    if (this.adaptive.getState().profile.transport === "snapshot" && this.running && !this.phoneScreenStream) {
      setTimeout(() => {
        if (this.running)
          void this.captureAndEmitSnapshot();
      }, 180);
    }
    return { ok: true };
  }
  async restartTransport() {
    if (this.restarting || !this.running)
      return;
    this.restarting = true;
    try {
      await this.stopActiveTransport();
      if (this.running) {
        await this.startActiveTransport();
      }
    } finally {
      this.restarting = false;
    }
  }
  async startActiveTransport() {
    const state = this.adaptive.getState();
    const hasServer = Boolean(this.scrcpyServerPath && existsSync3(this.scrcpyServerPath));
    if (this.shouldPreferAdbScrcpy(state)) {
      try {
        this.setActiveTransport("adb-scrcpy");
        await this.startScrcpy(state.profile);
        return;
      } catch (err) {
        this.emit("status", {
          level: "warn",
          message: `Scrcpy \u542F\u52A8\u5931\u8D25\uFF0C\u81EA\u52A8\u5207\u6362\u515C\u5E95\u901A\u9053\uFF1A${err instanceof Error ? err.message : String(err)}`
        });
        this.suppressAdaptiveRestart = true;
        try {
          this.adaptive.recordTelemetry({ rttMs: state.lastRttMs ?? 999, scrcpyFailed: true });
        } finally {
          this.suppressAdaptiveRestart = false;
        }
      }
    }
    if (this.phoneClient) {
      this.startPhoneScreenStream(this.adaptive.getState());
      return;
    }
    if (this.adbManager && this.serial) {
      if (state.profile.transport === "scrcpy" && hasServer) {
        try {
          this.setActiveTransport("adb-scrcpy");
          await this.startScrcpy(state.profile);
          return;
        } catch (err) {
          this.emit("status", {
            level: "warn",
            message: `Scrcpy \u542F\u52A8\u5931\u8D25\uFF0C\u81EA\u52A8\u5207\u6362\u4E3A\u9759\u6001\u5E27\u515C\u5E95\uFF1A${err instanceof Error ? err.message : String(err)}`
          });
          this.suppressAdaptiveRestart = true;
          try {
            this.adaptive.recordTelemetry({ rttMs: state.lastRttMs ?? 999, scrcpyFailed: true });
          } finally {
            this.suppressAdaptiveRestart = false;
          }
        }
      } else if (state.profile.transport === "scrcpy" && !hasServer) {
        this.emit("status", {
          level: "info",
          message: "\u672A\u68C0\u6D4B\u5230 scrcpy-server.jar\uFF0C\u5DF2\u81EA\u52A8\u542F\u7528\u9759\u6001\u5E27\u6A21\u5F0F\uFF08\u53EF\u8FD0\u884C pnpm fetch:scrcpy \u83B7\u53D6 60fps \u6295\u5C4F\u7EC4\u4EF6\uFF09"
        });
      }
      this.setActiveTransport("adb-snapshot");
      this.startSnapshotLoop(QUALITY_PROFILES.snapshot.snapshotIntervalMs ?? 800);
      return;
    }
    this.setActiveTransport(null);
    this.emit("status", {
      level: "warn",
      message: "\u65E0\u53EF\u7528\u6295\u5C4F\u901A\u9053\uFF08\u7F3A\u5C11 ADB \u8BBE\u5907\u6216\u76F4\u8FDE\u5BA2\u6237\u7AEF\uFF09"
    });
  }
  startPhoneScreenStream(state) {
    if (!this.phoneClient)
      return;
    const initialTransport = this.shizukuStreamReady === false ? "phone-tool-snapshot" : state.activePreset === "snapshot" ? "shizuku-snapshot" : "shizuku-h264";
    this.setActiveTransport(initialTransport);
    const stream = this.phoneClient.openScreenStream({
      quality: state.activePreset,
      displayId: this.displayId
    });
    this.phoneScreenStream = stream;
    stream.on("frame", (pkt) => {
      if (!this.running || this.phoneScreenStream !== stream)
        return;
      if (pkt.kind === "scrcpy-config" || pkt.kind === "snapshot") {
        if (pkt.width > 0 && pkt.height > 0) {
          this.videoWidth = pkt.width;
          this.videoHeight = pkt.height;
        }
      }
      if (pkt.kind === "scrcpy-config" || pkt.kind === "scrcpy-frame") {
        this.setActiveTransport("shizuku-h264");
      } else if (pkt.kind === "snapshot") {
        if (this._activeTransport !== "phone-tool-snapshot" && this._activeTransport !== "shizuku-snapshot") {
          this.setActiveTransport(this.shizukuStreamReady === false ? "phone-tool-snapshot" : "shizuku-snapshot");
        }
      }
      this.emit("frame", pkt);
    });
    stream.on("status", (st) => {
      if (!this.running || this.phoneScreenStream !== stream)
        return;
      if (typeof st.width === "number" && st.width > 0 && typeof st.height === "number" && st.height > 0) {
        this.videoWidth = st.width;
        this.videoHeight = st.height;
      }
      if (st.transport === "shizuku-h264" || st.transport === "shizuku-snapshot" || st.transport === "phone-tool-snapshot") {
        this.setActiveTransport(st.transport);
      }
      const defaultMsg = st.transport === "shizuku-h264" ? "Shizuku H.264 \u6295\u5C4F\u5DF2\u8FDE\u63A5" : st.transport === "phone-tool-snapshot" ? "\u5F53\u524D\u7ECF dsh-Go \u624B\u673A\u901A\u9053\u9759\u5E27\u56DE\u4F20\uFF08\u672A\u914D\u7F6E rish\uFF0C\u975E\u6D41\u7545 H.264 \u6D41\uFF09" : "Shizuku \u9759\u6001\u5E27\u9884\u89C8\u5DF2\u8FDE\u63A5";
      this.emit("status", {
        level: st.level ?? "info",
        transport: st.transport,
        width: st.width,
        height: st.height,
        message: st.detail ?? defaultMsg
      });
    });
    stream.on("revoked", (msg) => {
      if (this.phoneScreenStream !== stream)
        return;
      this.phoneScreenStream = null;
      this.emit("status", {
        level: "warn",
        message: "\u624B\u673A\u7AEF\u6388\u6743\u5DF2\u64A4\u9500\uFF0C\u6295\u5C4F\u6D41\u5DF2\u65AD\u5F00"
      });
      this.emit("revoked", msg);
    });
    stream.on("close", (code) => {
      if (this.phoneScreenStream !== stream)
        return;
      this.phoneScreenStream = null;
      if (this.running && !this.restarting) {
        this.emit("status", {
          level: "warn",
          message: `Shizuku \u6295\u5C4F\u6D41\u5DF2\u65AD\u5F00 (${code})`
        });
      }
    });
  }
  async stopActiveTransport() {
    if (this.firstFrameTimer) {
      clearTimeout(this.firstFrameTimer);
      this.firstFrameTimer = null;
    }
    if (this.snapshotTimer) {
      clearInterval(this.snapshotTimer);
      this.snapshotTimer = null;
    }
    if (this.phoneScreenStream) {
      const ps = this.phoneScreenStream;
      this.phoneScreenStream = null;
      try {
        ps.removeAllListeners();
        ps.close();
      } catch {
      }
    }
    if (this.scrcpyClient) {
      const client = this.scrcpyClient;
      this.scrcpyClient = null;
      try {
        await client.close();
      } catch {
      }
    }
  }
  async startScrcpy(profile) {
    if (!this.scrcpyServerPath)
      throw new Error("Missing scrcpy-server.jar");
    if (!this.adbManager || !this.serial)
      throw new Error("Missing ADB device");
    if (!this.adbClient) {
      this.adbClient = await this.adbManager.createAdbClient(this.serial);
    }
    const nodeStream = createReadStream(this.scrcpyServerPath);
    const webStream = new ReadableStream({
      start(controller) {
        nodeStream.on("data", (chunk) => {
          controller.enqueue(chunk instanceof Uint8Array ? chunk : new Uint8Array(Buffer.from(chunk)));
        });
        nodeStream.on("end", () => controller.close());
        nodeStream.on("error", (err) => controller.error(err));
      },
      cancel() {
        nodeStream.destroy();
      }
    });
    await AdbScrcpyClient.pushServer(this.adbClient, webStream, REMOTE_SERVER_PATH);
    const options = new AdbScrcpyOptions3_2({
      video: true,
      audio: false,
      control: true,
      maxSize: profile.maxSize,
      videoBitRate: profile.bitRate,
      maxFps: profile.maxFps,
      displayId: this.displayId,
      videoCodec: "h264",
      tunnelForward: true,
      sendDeviceMeta: false,
      sendFrameMeta: true,
      sendCodecMeta: true,
      cleanup: true
    });
    const client = await AdbScrcpyClient.start(this.adbClient, REMOTE_SERVER_PATH, options);
    this.scrcpyClient = client;
    this.gotVideoFrame = false;
    this.firstFrameTimer = setTimeout(() => {
      if (this.running && this.scrcpyClient === client && !this.gotVideoFrame) {
        this.emit("status", {
          level: "warn",
          message: `\u663E\u793A\u5C4F ${this.displayId} \u5728 3.5 \u79D2\u5185\u672A\u8FD4\u56DE\u89C6\u9891\u5E27\uFF0C\u81EA\u52A8\u964D\u7EA7\u4E3A\u9759\u6001\u5E27\u9884\u89C8`
        });
        this.adaptive.recordTelemetry({ rttMs: this.adaptive.getState().lastRttMs ?? 150, scrcpyFailed: true });
      }
    }, 3500);
    this.firstFrameTimer.unref?.();
    const videoPromise = client.videoStream;
    if (!videoPromise)
      throw new Error("Scrcpy video stream unavailable");
    const video = await videoPromise;
    this.videoWidth = video.width || this.videoWidth;
    this.videoHeight = video.height || this.videoHeight;
    void (async () => {
      const reader = video.stream.getReader();
      try {
        while (this.running && this.scrcpyClient === client) {
          const { done, value } = await reader.read();
          if (done || !value)
            break;
          this.gotVideoFrame = true;
          if (this.firstFrameTimer) {
            clearTimeout(this.firstFrameTimer);
            this.firstFrameTimer = null;
          }
          if (value.type === "configuration") {
            const pkt = {
              kind: "scrcpy-config",
              codec: "h264",
              width: this.videoWidth,
              height: this.videoHeight,
              displayId: this.displayId,
              data: value.data
            };
            this.emit("frame", pkt);
          } else {
            const pkt = {
              kind: "scrcpy-frame",
              codec: "h264",
              keyframe: Boolean(value.keyframe),
              pts: value.pts ?? 0n,
              displayId: this.displayId,
              data: value.data
            };
            this.emit("frame", pkt);
          }
        }
      } catch (err) {
        if (this.running && this.scrcpyClient === client) {
          this.emit("status", {
            level: "warn",
            message: `Scrcpy \u89C6\u9891\u6D41\u4E2D\u65AD\uFF1A${err instanceof Error ? err.message : String(err)}`
          });
          this.adaptive.recordTelemetry({ rttMs: this.adaptive.getState().lastRttMs ?? 300, scrcpyFailed: true });
        }
      } finally {
        reader.releaseLock();
      }
    })();
  }
  startSnapshotLoop(intervalMs) {
    void this.captureAndEmitSnapshot();
    this.snapshotTimer = setInterval(() => {
      if (this.running)
        void this.captureAndEmitSnapshot();
    }, intervalMs);
    this.snapshotTimer.unref?.();
  }
  snapshotBusy = false;
  async captureAndEmitSnapshot() {
    if (this.snapshotBusy || !this.running || !this.adbManager || !this.serial)
      return;
    this.snapshotBusy = true;
    try {
      const png = await this.adbManager.captureScreenshotPng(this.serial, this.displayId);
      if (png.byteLength >= 24) {
        const w = png.readUInt32BE(16);
        const h = png.readUInt32BE(20);
        if (w > 0 && h > 0) {
          this.videoWidth = w;
          this.videoHeight = h;
        }
      }
      const pkt = {
        kind: "snapshot",
        mimeType: "image/png",
        width: this.videoWidth,
        height: this.videoHeight,
        displayId: this.displayId,
        data: new Uint8Array(png.buffer, png.byteOffset, png.byteLength)
      };
      this.emit("frame", pkt);
    } catch (err) {
      this.emit("status", {
        level: "warn",
        message: `ADB \u622A\u5C4F\u5931\u8D25 (display=${this.displayId})\uFF1A${err instanceof Error ? err.message : String(err)}`
      });
    } finally {
      this.snapshotBusy = false;
    }
  }
  async dispatchControlToTransport(command) {
    if (this.phoneScreenStream) {
      this.phoneScreenStream.sendControl(command);
      return;
    }
    const controller = this.scrcpyClient?.controller;
    if (command.type === "adb-action") {
      if (this.adbManager && this.serial) {
        await this.adbManager.runInputCommand(this.serial, command.action, command.params, this.displayId);
        return;
      }
      if (this.phoneClient) {
        await this.phoneClient.sendBridgeScreenControl(command);
        return;
      }
      return;
    }
    if (controller) {
      if (command.type === "touch-down" || command.type === "touch-move" || command.type === "touch-up") {
        const action = command.type === "touch-down" ? AndroidMotionEventAction.Down : command.type === "touch-move" ? AndroidMotionEventAction.Move : AndroidMotionEventAction.Up;
        await controller.injectTouch({
          action,
          pointerId: BigInt(command.pointerId) || ScrcpyPointerId.Finger,
          pointerX: Math.max(0, Math.round(command.x)),
          pointerY: Math.max(0, Math.round(command.y)),
          videoWidth: command.width || this.videoWidth,
          videoHeight: command.height || this.videoHeight,
          pressure: command.type === "touch-up" ? 0 : 1,
          actionButton: AndroidMotionEventButton.Primary,
          buttons: command.type === "touch-up" ? 0 : AndroidMotionEventButton.Primary
        });
        return;
      }
      if (command.type === "scroll") {
        await controller.injectScroll({
          pointerX: Math.max(0, Math.round(command.x)),
          pointerY: Math.max(0, Math.round(command.y)),
          videoWidth: command.width || this.videoWidth,
          videoHeight: command.height || this.videoHeight,
          scrollX: Math.max(-1, Math.min(1, command.deltaX)),
          scrollY: Math.max(-1, Math.min(1, command.deltaY)),
          buttons: 0
        });
        return;
      }
      if (command.type === "key") {
        const keyCode = command.keyCode;
        const metaState = command.metaState ?? 0;
        if (command.action === "down") {
          await controller.injectKeyCode({
            action: AndroidKeyEventAction.Down,
            keyCode,
            repeat: 0,
            metaState
          });
        } else if (command.action === "up") {
          await controller.injectKeyCode({
            action: AndroidKeyEventAction.Up,
            keyCode,
            repeat: 0,
            metaState
          });
        } else {
          await controller.injectKeyCode({
            action: AndroidKeyEventAction.Down,
            keyCode,
            repeat: 0,
            metaState
          });
          await controller.injectKeyCode({
            action: AndroidKeyEventAction.Up,
            keyCode,
            repeat: 0,
            metaState
          });
        }
        return;
      }
      if (command.type === "text") {
        if (/[^\x20-\x7e]/.test(command.text)) {
          await controller.setClipboard({
            sequence: BigInt(Date.now()),
            paste: true,
            content: command.text
          });
        } else {
          await controller.injectText(command.text);
        }
        return;
      }
      if (command.type === "clipboard-set") {
        await controller.setClipboard({
          sequence: BigInt(Date.now()),
          paste: Boolean(command.paste),
          content: command.text
        });
        return;
      }
      if (command.type === "screen-power") {
        await controller.setScreenPowerMode(command.on ? AndroidScreenPowerMode.Normal : AndroidScreenPowerMode.Off);
        return;
      }
    }
    if (this.phoneClient) {
      await this.phoneClient.sendBridgeScreenControl(command);
      return;
    }
    if (this.adbManager && this.serial) {
      if (command.type === "touch-up") {
        await this.adbManager.runInputCommand(this.serial, "tap", { x: command.x, y: command.y }, this.displayId);
      } else if (command.type === "key") {
        await this.adbManager.runInputCommand(this.serial, "keyevent", { keyCode: command.keyCode }, this.displayId);
      } else if (command.type === "text") {
        await this.adbManager.runInputCommand(this.serial, "text", { text: command.text }, this.displayId);
      } else if (command.type === "screen-power") {
        await this.adbManager.runInputCommand(this.serial, "keyevent", { keyCode: "KEYCODE_POWER" }, this.displayId);
      }
    }
  }
};

// ../bridge-core/dist/bridge/phone-bridge-client.js
import { EventEmitter as EventEmitter6 } from "node:events";
import http from "node:http";
import { StringDecoder } from "node:string_decoder";
import WebSocket from "ws";
var BridgeHttpError = class extends Error {
  status;
  code;
  constructor(status, code, message) {
    super(message);
    this.name = "BridgeHttpError";
    this.status = status;
    this.code = code;
  }
};
function rawDataToBuffer(raw) {
  if (Buffer.isBuffer(raw))
    return raw;
  if (Array.isArray(raw))
    return Buffer.concat(raw);
  return Buffer.from(raw);
}
var PhoneScreenStreamHandle = class extends EventEmitter6 {
  ws = null;
  closed = false;
  pendingMessages = [];
  constructor(url, token, onDispose) {
    super();
    if (!token) {
      this.closed = true;
      queueMicrotask(() => {
        this.emit("revoked", { type: "token_revoked", code: "missing_token" });
        this.emit("close", 4401);
        onDispose?.();
      });
      return;
    }
    const ws = new WebSocket(url, {
      headers: {
        Authorization: `Bearer ${token}`
      },
      handshakeTimeout: 8e3
    });
    this.ws = ws;
    ws.on("open", () => {
      while (this.pendingMessages.length > 0 && ws.readyState === WebSocket.OPEN) {
        const msg = this.pendingMessages.shift();
        if (msg)
          ws.send(msg);
      }
      this.emit("open");
    });
    ws.on("message", (raw, isBinary) => {
      if (isBinary) {
        const pkt = decodeBinaryVideoFrame(rawDataToBuffer(raw));
        if (pkt)
          this.emit("frame", pkt);
        return;
      }
      try {
        const text = rawDataToBuffer(raw).toString("utf8");
        const msg = JSON.parse(text);
        if ((msg.type === "screen_status" || msg.type === "status" || msg.type === void 0) && (msg.transport === "shizuku-h264" || msg.transport === "shizuku-snapshot" || msg.transport === "phone-tool-snapshot")) {
          const status = {
            transport: msg.transport,
            ...typeof msg.width === "number" ? { width: msg.width } : {},
            ...typeof msg.height === "number" ? { height: msg.height } : {},
            ...typeof msg.displayId === "number" ? { displayId: msg.displayId } : {},
            ...msg.level === "info" || msg.level === "warn" || msg.level === "error" ? { level: msg.level } : {},
            ...typeof msg.detail === "string" ? { detail: msg.detail } : {}
          };
          this.emit("status", status);
        } else if (msg.type === "token_revoked") {
          this.closed = true;
          this.emit("revoked", msg);
          ws.close();
        } else if (msg.type === "error") {
          this.emit("error", new Error(typeof msg.message === "string" ? msg.message : "Screen stream error"));
        }
      } catch {
      }
    });
    ws.on("unexpected-response", (_req, res) => {
      if (res.statusCode === 401 || res.statusCode === 403) {
        this.closed = true;
        this.emit("revoked", { type: "token_revoked", status: res.statusCode });
      }
    });
    ws.on("close", (code) => {
      this.closed = true;
      this.pendingMessages.length = 0;
      if (code === 4401) {
        this.emit("revoked", { type: "token_revoked", code });
      }
      this.emit("close", code);
      onDispose?.();
    });
    ws.on("error", () => {
    });
  }
  sendJson(payload) {
    if (this.closed || !this.ws)
      return;
    const text = JSON.stringify(payload);
    if (this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(text);
    } else if (this.ws.readyState === WebSocket.CONNECTING) {
      if (this.pendingMessages.length > 64)
        this.pendingMessages.shift();
      this.pendingMessages.push(text);
    }
  }
  sendControl(cmd) {
    this.sendJson({ type: "control", command: cmd });
  }
  setQuality(preset) {
    this.sendJson({ type: "quality", quality: preset });
  }
  setDisplay(displayId) {
    this.sendJson({ type: "display", displayId });
  }
  close() {
    if (this.closed)
      return;
    this.closed = true;
    this.pendingMessages.length = 0;
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
      }
    }
  }
};
var PhoneBridgeClient = class extends EventEmitter6 {
  host;
  port;
  clientToken;
  ws = null;
  closed = false;
  reconnectTimer = null;
  pingTimer = null;
  screenStreams = /* @__PURE__ */ new Set();
  constructor(port, clientToken = null, host = "127.0.0.1") {
    super();
    this.host = host;
    this.port = port;
    this.clientToken = clientToken;
  }
  get baseUrl() {
    return `http://${this.host}:${this.port}`;
  }
  setToken(token) {
    this.clientToken = token;
  }
  async getHealth(timeoutMs = 5e3) {
    return this.requestJson("GET", "/bridge/v1/health", { timeoutMs, auth: false });
  }
  async triggerSelfCheck(timeoutMs = 8e3) {
    return this.requestJson("POST", "/bridge/v1/selfcheck", { timeoutMs, auth: true });
  }
  async enableWirelessAdbViaShizuku(port = 5555, timeoutMs = 1e4) {
    return this.requestJson("POST", "/bridge/v1/shizuku/enable-tcpip", {
      body: { port },
      timeoutMs,
      auth: true
    });
  }
  async pair(code, clientName, platform = process.platform) {
    const res = await this.requestJson("POST", "/bridge/v1/pair", {
      body: { code, clientName, platform },
      auth: false,
      timeoutMs: 8e3
    });
    this.clientToken = res.clientToken;
    return res;
  }
  async openSession(authority) {
    return this.requestJson("POST", "/bridge/v1/session", {
      body: { authority },
      auth: true,
      timeoutMs: 8e3
    });
  }
  async listTools() {
    return this.requestJson("GET", "/bridge/v1/tools", { auth: true, timeoutMs: 1e4 });
  }
  async executeTool(name2, args, options = {}) {
    return this.requestJson("POST", "/bridge/v1/tools/execute", {
      body: { name: name2, args, callId: options.callId },
      auth: true,
      signal: options.signal,
      timeoutMs: options.timeoutMs ?? 12e4
    });
  }
  async listClients() {
    return this.requestJson("GET", "/bridge/v1/clients", { auth: true, timeoutMs: 8e3 });
  }
  async revokeClient(clientId) {
    return this.requestJson("DELETE", `/bridge/v1/clients/${encodeURIComponent(clientId)}`, {
      auth: true,
      timeoutMs: 8e3
    });
  }
  async listPhoneSessions() {
    return this.requestJson("GET", "/bridge/v1/dsh/sessions", { auth: true, timeoutMs: 1e4 });
  }
  async readPhoneSession(sessionId) {
    return this.requestJson("GET", `/bridge/v1/dsh/sessions/${encodeURIComponent(sessionId)}`, {
      auth: true,
      timeoutMs: 15e3
    });
  }
  async sendPhonePrompt(input) {
    return this.requestJson("POST", "/bridge/v1/dsh/prompt", {
      body: {
        sessionId: input.sessionId,
        prompt: input.prompt,
        waitForReply: input.waitForReply ?? true
      },
      auth: true,
      timeoutMs: input.timeoutMs ?? 12e4
    });
  }
  /** Open multiplexed Shizuku H.264 / snapshot screen WebSocket over the bridge port. */
  openScreenStream(options = {}) {
    const params = new URLSearchParams();
    params.set("quality", options.quality ?? "balanced");
    params.set("displayId", String(options.displayId ?? 0));
    const url = `ws://${this.host}:${this.port}/bridge/v1/screen/stream?${params.toString()}`;
    const handle = new PhoneScreenStreamHandle(url, this.clientToken, () => {
      this.screenStreams.delete(handle);
    });
    handle.on("revoked", (msg) => {
      this.emit("revoked", msg);
    });
    this.screenStreams.add(handle);
    return handle;
  }
  async fetchBridgeScreenshotPng(displayId = 0, timeoutMs = 15e3) {
    const path = `/bridge/v1/screen/snapshot?displayId=${encodeURIComponent(String(displayId))}&timeoutMs=${encodeURIComponent(String(timeoutMs))}`;
    return this.requestBuffer("GET", path, { auth: true, timeoutMs: timeoutMs + 2e3 });
  }
  async sendBridgeScreenControl(command, timeoutMs = 8e3) {
    return this.requestJson("POST", "/bridge/v1/screen/control", {
      body: command,
      auth: true,
      timeoutMs
    });
  }
  async listPhoneLlmModels(timeoutMs = 8e3) {
    const res = await this.requestJson("GET", "/bridge/v1/llm/models", { auth: true, timeoutMs });
    if (Array.isArray(res))
      return res;
    if (res && Array.isArray(res.models))
      return res.models;
    return [];
  }
  async *streamPhoneLlm(req) {
    if (!this.clientToken) {
      throw new BridgeHttpError(401, "missing_token", "\u672A\u914D\u5BF9\uFF1A\u7F3A\u5C11\u6301\u4E45\u5316\u6388\u6743\u4EE4\u724C");
    }
    if (req.signal?.aborted) {
      throw new BridgeHttpError(0, "aborted", "Request aborted");
    }
    const bodyObj = {
      messages: req.messages,
      ...req.provider !== void 0 ? { provider: req.provider } : {},
      ...req.model !== void 0 ? { model: req.model } : {},
      ...req.system !== void 0 ? { system: req.system } : {},
      ...req.tools !== void 0 ? { tools: req.tools } : {},
      ...req.reasoningEffort !== void 0 ? { reasoningEffort: req.reasoningEffort } : {},
      ...req.maxTokens !== void 0 ? { maxTokens: req.maxTokens } : {},
      ...req.temperature !== void 0 ? { temperature: req.temperature } : {}
    };
    const payload = Buffer.from(JSON.stringify(bodyObj), "utf8");
    const timeoutMs = req.timeoutMs ?? 12e4;
    let httpReq = null;
    const onAbort = () => {
      httpReq?.destroy(new BridgeHttpError(0, "aborted", "Request aborted"));
    };
    req.signal?.addEventListener("abort", onAbort, { once: true });
    try {
      const res = await new Promise((resolve2, reject) => {
        httpReq = http.request({
          host: this.host,
          port: this.port,
          method: "POST",
          path: "/bridge/v1/llm/stream",
          headers: {
            Host: `${this.host}:${this.port}`,
            Accept: "application/x-ndjson, application/json",
            Authorization: `Bearer ${this.clientToken}`,
            "Content-Type": "application/json; charset=utf-8",
            "Content-Length": String(payload.byteLength)
          }
        }, (incoming) => resolve2(incoming));
        httpReq.setTimeout(timeoutMs, () => {
          httpReq?.destroy(new BridgeHttpError(0, "timeout", "Request POST /bridge/v1/llm/stream timed out"));
        });
        httpReq.on("error", (err) => {
          if (err instanceof BridgeHttpError)
            reject(err);
          else
            reject(new BridgeHttpError(0, "network_error", err.message));
        });
        httpReq.write(payload);
        httpReq.end();
      });
      const status = res.statusCode ?? 0;
      if (status < 200 || status >= 300) {
        const chunks = [];
        for await (const chunk of res) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        }
        const rawText = Buffer.concat(chunks).toString("utf8");
        let parsed;
        try {
          parsed = rawText ? JSON.parse(rawText) : {};
        } catch {
          parsed = { raw: rawText };
        }
        const errObj = parsed?.error;
        const code = errObj?.code ?? `http_${status}`;
        const message = errObj?.message ?? `HTTP ${status}`;
        if (status === 401 && (code === "token_invalid_or_revoked" || code === "token_revoked")) {
          this.emit("revoked", { type: "token_revoked", code, message });
        }
        throw new BridgeHttpError(status, code, message);
      }
      const decoder = new StringDecoder("utf8");
      let lineBuf = "";
      const parseLine = (rawLine) => {
        const trimmed = rawLine.trim();
        if (!trimmed)
          return null;
        const clean = trimmed.startsWith("data:") ? trimmed.slice(5).trim() : trimmed;
        if (!clean || clean === "[DONE]")
          return null;
        return JSON.parse(clean);
      };
      for await (const chunk of res) {
        lineBuf += decoder.write(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        let idx = lineBuf.indexOf("\n");
        while (idx !== -1) {
          const line = lineBuf.slice(0, idx);
          lineBuf = lineBuf.slice(idx + 1);
          const item = parseLine(line);
          if (item)
            yield item;
          idx = lineBuf.indexOf("\n");
        }
      }
      lineBuf += decoder.end();
      if (lineBuf.trim()) {
        const tail = parseLine(lineBuf);
        if (tail)
          yield tail;
      }
    } finally {
      req.signal?.removeEventListener("abort", onAbort);
      if (httpReq && !httpReq.destroyed) {
        httpReq.destroy();
      }
    }
  }
  /** Measure round-trip latency over the active bridge tunnel and return latest health snapshot. */
  async pingWithHealth(timeoutMs = 3e3) {
    const t0 = performance.now();
    const health = await this.getHealth(timeoutMs);
    return {
      rttMs: Math.max(1, Math.round(performance.now() - t0)),
      health
    };
  }
  /** Measure round-trip latency over the active bridge tunnel. */
  async pingRttMs(timeoutMs = 3e3) {
    const { rttMs } = await this.pingWithHealth(timeoutMs);
    return rttMs;
  }
  /** Subscribe to live phone bridge events (`tools_changed`, `token_revoked`, `handoff_requested`). */
  connectEvents() {
    this.closed = false;
    this.openEventSocket();
  }
  openEventSocket() {
    if (this.closed || !this.clientToken)
      return;
    this.clearEventSocket();
    const url = `ws://${this.host}:${this.port}/bridge/v1/events`;
    const ws = new WebSocket(url, {
      headers: {
        Authorization: `Bearer ${this.clientToken}`
      },
      handshakeTimeout: 8e3
    });
    this.ws = ws;
    ws.on("open", () => {
      this.emit("events-open");
      this.pingTimer = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "ping", t: Date.now() }));
        }
      }, 15e3);
      this.pingTimer.unref?.();
    });
    ws.on("message", (raw) => {
      try {
        const msg = JSON.parse(raw.toString("utf8"));
        this.emit("event", msg);
        if (msg.type === "token_revoked") {
          this.closed = true;
          this.emit("revoked", msg);
          ws.close();
        } else if (msg.type === "tools_changed") {
          this.emit("tools-changed", msg);
        } else if (msg.type === "handoff_requested") {
          this.emit("handoff", msg);
        }
      } catch {
      }
    });
    ws.on("unexpected-response", (_req, res) => {
      if (res.statusCode === 401 || res.statusCode === 403) {
        this.closed = true;
        this.emit("revoked", { type: "token_revoked", status: res.statusCode });
      }
    });
    ws.on("close", (code) => {
      this.clearTimers();
      this.emit("events-close", code);
      if (code === 4401) {
        this.closed = true;
        this.emit("revoked", { type: "token_revoked", code });
        return;
      }
      if (!this.closed) {
        this.reconnectTimer = setTimeout(() => this.openEventSocket(), 3e3);
        this.reconnectTimer.unref?.();
      }
    });
    ws.on("error", () => {
    });
  }
  clearTimers() {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }
  clearEventSocket() {
    this.clearTimers();
    if (this.ws) {
      try {
        this.ws.removeAllListeners();
        this.ws.close();
      } catch {
      }
      this.ws = null;
    }
  }
  close() {
    this.closed = true;
    this.clearEventSocket();
    for (const stream of [...this.screenStreams]) {
      stream.close();
    }
    this.screenStreams.clear();
  }
  async requestJson(method, path, options = {}) {
    const buf = await this.requestRaw(method, path, {
      ...options,
      accept: "application/json"
    });
    const rawText = buf.toString("utf8");
    try {
      return rawText ? JSON.parse(rawText) : {};
    } catch {
      return { raw: rawText };
    }
  }
  requestBuffer(method, path, options = {}) {
    return this.requestRaw(method, path, {
      ...options,
      accept: "image/png, application/octet-stream, */*"
    });
  }
  requestRaw(method, path, options = {}) {
    return new Promise((resolve2, reject) => {
      if (options.signal?.aborted) {
        reject(new BridgeHttpError(0, "aborted", "Request aborted"));
        return;
      }
      const headers = {
        Host: `${this.host}:${this.port}`,
        Accept: options.accept ?? "application/json"
      };
      if (options.auth) {
        if (!this.clientToken) {
          reject(new BridgeHttpError(401, "missing_token", "\u672A\u914D\u5BF9\uFF1A\u7F3A\u5C11\u6301\u4E45\u5316\u6388\u6743\u4EE4\u724C"));
          return;
        }
        headers.Authorization = `Bearer ${this.clientToken}`;
      }
      let payload;
      if (options.body !== void 0) {
        payload = Buffer.from(JSON.stringify(options.body), "utf8");
        headers["Content-Type"] = "application/json; charset=utf-8";
        headers["Content-Length"] = String(payload.byteLength);
      }
      const req = http.request({
        host: this.host,
        port: this.port,
        method,
        path,
        headers
      }, (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => {
          cleanup();
          const bodyBuf = Buffer.concat(chunks);
          const status = res.statusCode ?? 0;
          if (status >= 200 && status < 300) {
            resolve2(bodyBuf);
            return;
          }
          const rawText = bodyBuf.toString("utf8");
          let parsed;
          try {
            parsed = rawText ? JSON.parse(rawText) : {};
          } catch {
            parsed = { raw: rawText };
          }
          const errObj = parsed?.error;
          const code = errObj?.code ?? `http_${status}`;
          const message = errObj?.message ?? `HTTP ${status}`;
          if (status === 401 && (code === "token_invalid_or_revoked" || code === "token_revoked")) {
            this.emit("revoked", { type: "token_revoked", code, message });
          }
          reject(new BridgeHttpError(status, code, message));
        });
      });
      const onAbort = () => {
        req.destroy(new BridgeHttpError(0, "aborted", "Request aborted"));
      };
      const cleanup = () => {
        options.signal?.removeEventListener("abort", onAbort);
      };
      options.signal?.addEventListener("abort", onAbort, { once: true });
      req.setTimeout(options.timeoutMs ?? 1e4, () => {
        req.destroy(new BridgeHttpError(0, "timeout", `Request ${method} ${path} timed out`));
      });
      req.on("error", (err) => {
        cleanup();
        if (err instanceof BridgeHttpError)
          reject(err);
        else
          reject(new BridgeHttpError(0, "network_error", err.message));
      });
      if (payload)
        req.write(payload);
      req.end();
    });
  }
};

// src/host/phone-llm-adapter.ts
var PHONE_LLM_PROVIDER_ID = "dsh-go-phone";
var PHONE_LLM_PROVIDER_NAME = "\u624B\u673A dsh-Go";
var DEFAULT_PHONE_CONTEXT_WINDOW = 131072;
var DEFAULT_PHONE_LLM_MODEL = {
  provider: PHONE_LLM_PROVIDER_ID,
  id: "phone-default",
  name: "\u624B\u673A dsh-Go \u9ED8\u8BA4",
  inputModalities: ["text"],
  contextWindow: DEFAULT_PHONE_CONTEXT_WINDOW
};
function normalizeMessageBlocks(content) {
  if (Array.isArray(content)) {
    return content.map((block) => {
      if (typeof block === "string") return { type: "text", text: block };
      if (block && typeof block === "object") return block;
      return null;
    }).filter((b) => b !== null);
  }
  if (typeof content === "string") {
    return content.length === 0 ? [] : [{ type: "text", text: content }];
  }
  if (content === void 0 || content === null) return [];
  return [{ type: "text", text: String(content) }];
}
function normalizeOutgoingMessages(messages, explicitSystem) {
  const sysParts = [];
  if (typeof explicitSystem === "string" && explicitSystem.trim()) {
    sysParts.push(explicitSystem);
  }
  const normalized = messages.map((m) => {
    const blocks = normalizeMessageBlocks(m.content);
    if (m.role === "system" && sysParts.length === 0) {
      const txt = blocks.filter((b) => b.type === "text" && typeof b.text === "string").map((b) => b.text).join("\n").trim();
      if (txt) sysParts.push(txt);
    }
    return {
      ...m,
      content: blocks
    };
  });
  return {
    ...sysParts.length > 0 ? { system: sysParts.join("\n\n") } : {},
    messages: normalized
  };
}
function sanitizeReasoning(raw) {
  if (!raw || !Array.isArray(raw.efforts) || raw.efforts.length === 0) return void 0;
  const seen = /* @__PURE__ */ new Set();
  const efforts = [];
  for (const e of raw.efforts) {
    if (!e || typeof e.id !== "string" || !e.id || seen.has(e.id)) continue;
    const name2 = typeof e.name === "string" && e.name.trim() ? e.name.trim() : e.id;
    seen.add(e.id);
    efforts.push({
      id: e.id,
      name: name2,
      ...typeof e.description === "string" ? { description: e.description } : {}
    });
  }
  if (efforts.length === 0) return void 0;
  const defaultEffort = typeof raw.defaultEffort === "string" && seen.has(raw.defaultEffort) ? raw.defaultEffort : void 0;
  return {
    efforts,
    ...defaultEffort !== void 0 ? { defaultEffort } : {}
  };
}
function normalizeFinishReason(rawReason) {
  const kind = typeof rawReason === "string" ? rawReason : typeof rawReason?.kind === "string" ? rawReason.kind : "stop";
  if (kind === "tool-calls") return { kind: "tool-calls" };
  if (kind === "max-tokens") return { kind: "max-tokens" };
  if (kind === "aborted") {
    const failure = rawReason?.failure;
    return {
      kind: "aborted",
      failure: {
        message: failure?.message || "\u8BF7\u6C42\u5DF2\u53D6\u6D88",
        code: failure?.code || "ABORTED"
      }
    };
  }
  if (kind === "error") {
    const failure = rawReason?.failure;
    return {
      kind: "error",
      failure: {
        message: failure?.message || "\u624B\u673A\u7AEF\u6A21\u578B\u8C03\u7528\u5931\u8D25",
        code: failure?.code || "PHONE_LLM_ERROR"
      }
    };
  }
  return { kind: "stop" };
}
var PhoneLlmAdapter = class {
  host;
  constructor(host) {
    this.host = host;
  }
  providerInfo(provider) {
    return {
      id: provider,
      name: PHONE_LLM_PROVIDER_NAME
    };
  }
  providerRetryPolicy(_provider) {
    return void 0;
  }
  imageRequestPricing(_provider, _model) {
    return void 0;
  }
  imageRequestTarget(_provider, _model, image) {
    return {
      width: image.width,
      height: image.height,
      maxBytes: image.bytes
    };
  }
  async listModels(provider) {
    if (provider !== PHONE_LLM_PROVIDER_ID || !this.host.isAuthorized()) {
      return [];
    }
    const raw = this.host.getPhoneLlmModels();
    const seen = /* @__PURE__ */ new Set();
    const deduped = [];
    for (const m of raw) {
      if (!m || typeof m.id !== "string") continue;
      const id = m.id.trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const name2 = typeof m.name === "string" && m.name.trim() ? m.name.trim() : id;
      deduped.push({
        provider: PHONE_LLM_PROVIDER_ID,
        id,
        name: name2,
        ...typeof m.description === "string" && m.description ? { description: m.description } : {},
        ...Array.isArray(m.inputModalities) && m.inputModalities.length > 0 ? { inputModalities: [...m.inputModalities] } : {}
      });
    }
    if (deduped.length === 0) {
      return [
        {
          provider: PHONE_LLM_PROVIDER_ID,
          id: DEFAULT_PHONE_LLM_MODEL.id,
          name: DEFAULT_PHONE_LLM_MODEL.name,
          inputModalities: [...DEFAULT_PHONE_LLM_MODEL.inputModalities ?? ["text"]]
        }
      ];
    }
    return deduped;
  }
  async resolveModel(provider, model, _signal) {
    const found = this.host.getPhoneLlmModels().find((m) => m.id === model);
    const contextWindow = typeof found?.contextWindow === "number" && Number.isInteger(found.contextWindow) && found.contextWindow > 0 ? found.contextWindow : DEFAULT_PHONE_CONTEXT_WINDOW;
    const defaultMaxTokens = typeof found?.defaultMaxTokens === "number" && Number.isSafeInteger(found.defaultMaxTokens) && found.defaultMaxTokens > 0 && found.defaultMaxTokens < contextWindow ? found.defaultMaxTokens : void 0;
    const reasoning = sanitizeReasoning(found?.reasoning);
    return {
      provider,
      id: model,
      name: found?.name ?? (model === DEFAULT_PHONE_LLM_MODEL.id ? DEFAULT_PHONE_LLM_MODEL.name : model),
      context: { contextWindow },
      ...defaultMaxTokens !== void 0 ? { defaultMaxTokens } : {},
      ...found?.description ? { description: found.description } : {},
      ...Array.isArray(found?.inputModalities) && found.inputModalities.length > 0 ? { inputModalities: [...found.inputModalities] } : { inputModalities: ["text"] },
      ...reasoning !== void 0 ? { reasoning } : {}
    };
  }
  async prepareCall(provider, model, signal) {
    return {
      model: await this.resolveModel(provider, model, signal),
      stream: (options) => this.stream(options)
    };
  }
  async *stream(options) {
    if (!this.host.isAuthorized()) {
      yield {
        type: "finish",
        reason: {
          kind: "error",
          failure: {
            message: "\u624B\u673A dsh-Go \u672A\u8FDE\u63A5\u6216\u672A\u6388\u6743\uFF0C\u65E0\u6CD5\u8C03\u7528\u624B\u673A\u7AEF\u6A21\u578B",
            code: "PHONE_NOT_CONNECTED"
          }
        }
      };
      return;
    }
    let nextIndex = 0;
    let passthroughFraming = false;
    let openBlock = null;
    const openToolCalls = /* @__PURE__ */ new Map();
    const closeOpenBlock = () => {
      if (!openBlock) return null;
      const chunk = {
        type: "block-end",
        index: openBlock.index,
        block: { type: openBlock.blockType, text: openBlock.text }
      };
      openBlock = null;
      return chunk;
    };
    const closeOpenToolCalls = () => {
      const out = [];
      for (const tc of openToolCalls.values()) {
        out.push({
          type: "block-end",
          index: tc.index,
          block: {
            type: "tool-call",
            id: tc.id,
            name: tc.name,
            arguments: tc.arguments
          }
        });
      }
      openToolCalls.clear();
      return out;
    };
    try {
      const prepared = normalizeOutgoingMessages(options.messages ?? [], options.system);
      const upstream = this.host.streamPhoneLlm({
        model: options.model,
        messages: prepared.messages,
        ...prepared.system !== void 0 ? { system: prepared.system } : {},
        ...Array.isArray(options.tools) ? { tools: options.tools } : {},
        ...options.reasoningEffort !== void 0 ? { reasoningEffort: options.reasoningEffort } : {},
        ...options.maxTokens !== void 0 ? { maxTokens: options.maxTokens } : {},
        ...options.temperature !== void 0 ? { temperature: options.temperature } : {},
        ...options.signal !== void 0 ? { signal: options.signal } : {}
      });
      for await (const chunk of upstream) {
        if (options.signal?.aborted) {
          if (!passthroughFraming) {
            const end = closeOpenBlock();
            if (end) yield end;
            for (const tcEnd of closeOpenToolCalls()) yield tcEnd;
          }
          yield {
            type: "finish",
            reason: {
              kind: "aborted",
              failure: { message: "\u8BF7\u6C42\u5DF2\u53D6\u6D88", code: "ABORTED" }
            }
          };
          return;
        }
        if (chunk.type === "block-start") {
          passthroughFraming = true;
          nextIndex = Math.max(nextIndex, chunk.index + 1);
          yield { type: "block-start", index: chunk.index, blockType: chunk.blockType };
          continue;
        }
        if (chunk.type === "block-end") {
          passthroughFraming = true;
          openToolCalls.delete(chunk.index);
          if (openBlock && openBlock.index === chunk.index) openBlock = null;
          yield { type: "block-end", index: chunk.index, block: chunk.block };
          continue;
        }
        if (chunk.type === "usage") {
          yield { type: "usage", usage: chunk.usage };
          continue;
        }
        if (chunk.type === "tool-call-delta") {
          if (passthroughFraming && typeof chunk.index === "number") {
            yield {
              type: "tool-call-delta",
              index: chunk.index,
              id: chunk.id,
              ...chunk.name !== void 0 ? { name: chunk.name } : {},
              argumentsDelta: chunk.argumentsDelta ?? ""
            };
          } else {
            const end = closeOpenBlock();
            if (end) yield end;
            const idx = typeof chunk.index === "number" ? chunk.index : nextIndex++;
            nextIndex = Math.max(nextIndex, idx + 1);
            let tc = openToolCalls.get(idx);
            if (!tc) {
              tc = { index: idx, id: chunk.id || `call-${idx}`, name: chunk.name || "", arguments: "" };
              openToolCalls.set(idx, tc);
              yield { type: "block-start", index: idx, blockType: "tool-call" };
            }
            if (chunk.id) tc.id = chunk.id;
            if (chunk.name) tc.name = chunk.name;
            tc.arguments += chunk.argumentsDelta ?? "";
            yield {
              type: "tool-call-delta",
              index: idx,
              id: tc.id,
              ...chunk.name !== void 0 ? { name: chunk.name } : {},
              argumentsDelta: chunk.argumentsDelta ?? ""
            };
          }
          continue;
        }
        if (chunk.type === "reasoning-delta") {
          if (passthroughFraming && typeof chunk.index === "number") {
            yield { type: "reasoning-delta", index: chunk.index, text: chunk.text };
          } else {
            if (openBlock && openBlock.blockType !== "reasoning") {
              const end = closeOpenBlock();
              if (end) yield end;
            }
            if (!openBlock) {
              const idx = typeof chunk.index === "number" ? chunk.index : nextIndex++;
              nextIndex = Math.max(nextIndex, idx + 1);
              openBlock = { index: idx, blockType: "reasoning", text: "" };
              yield { type: "block-start", index: openBlock.index, blockType: "reasoning" };
            }
            openBlock.text += chunk.text;
            yield { type: "reasoning-delta", index: openBlock.index, text: chunk.text };
          }
        } else if (chunk.type === "text-delta") {
          if (passthroughFraming && typeof chunk.index === "number") {
            yield { type: "text-delta", index: chunk.index, text: chunk.text };
          } else {
            if (openBlock && openBlock.blockType !== "text") {
              const end = closeOpenBlock();
              if (end) yield end;
            }
            if (!openBlock) {
              const idx = typeof chunk.index === "number" ? chunk.index : nextIndex++;
              nextIndex = Math.max(nextIndex, idx + 1);
              openBlock = { index: idx, blockType: "text", text: "" };
              yield { type: "block-start", index: openBlock.index, blockType: "text" };
            }
            openBlock.text += chunk.text;
            yield { type: "text-delta", index: openBlock.index, text: chunk.text };
          }
        } else if (chunk.type === "error") {
          if (!passthroughFraming) {
            const end = closeOpenBlock();
            if (end) yield end;
            for (const tcEnd of closeOpenToolCalls()) yield tcEnd;
          }
          yield {
            type: "finish",
            reason: {
              kind: "error",
              failure: {
                message: chunk.message || "\u624B\u673A\u7AEF\u6A21\u578B\u8C03\u7528\u5931\u8D25",
                code: chunk.code || "PHONE_LLM_ERROR"
              }
            }
          };
          return;
        } else if (chunk.type === "finish") {
          if (!passthroughFraming) {
            const end = closeOpenBlock();
            if (end) yield end;
            for (const tcEnd of closeOpenToolCalls()) yield tcEnd;
          }
          yield {
            type: "finish",
            reason: normalizeFinishReason(chunk.reason)
          };
          return;
        }
      }
      if (!passthroughFraming) {
        const end = closeOpenBlock();
        if (end) yield end;
        for (const tcEnd of closeOpenToolCalls()) yield tcEnd;
      }
      yield { type: "finish", reason: { kind: "stop" } };
    } catch (err) {
      if (!passthroughFraming) {
        const end = closeOpenBlock();
        if (end) yield end;
        for (const tcEnd of closeOpenToolCalls()) yield tcEnd;
      }
      const aborted = Boolean(options.signal?.aborted);
      yield {
        type: "finish",
        reason: {
          kind: aborted ? "aborted" : "error",
          failure: {
            message: err instanceof Error ? err.message : String(err),
            code: aborted ? "ABORTED" : "TRANSPORT"
          }
        }
      };
    }
  }
};
function mountPhoneLlmAdapter(ctx, host) {
  const adapter = new PhoneLlmAdapter(host);
  let llmService = null;
  let unregister = null;
  let lastSnapshotKey = "";
  const computeKey = () => `${host.isAuthorized() ? "1" : "0"}:${host.getPhoneLlmModels().map((m) => `${m.id}=${m.name}:${m.contextWindow ?? ""}`).join(",")}`;
  const notifyIfChanged = () => {
    const nextKey = computeKey();
    if (nextKey === lastSnapshotKey) return;
    lastSnapshotKey = nextKey;
    try {
      llmService?.emitAdaptersUpdated?.();
      ctx.emit?.("llm/models-updated", PHONE_LLM_PROVIDER_ID);
    } catch {
    }
  };
  const attachLlm = (llm) => {
    if (unregister) {
      try {
        unregister();
      } catch {
      }
      unregister = null;
    }
    llmService = llm;
    lastSnapshotKey = computeKey();
    unregister = llm.registerAdapter([PHONE_LLM_PROVIDER_ID], adapter);
  };
  if (typeof ctx.inject === "function") {
    ctx.inject(["llm"], (scoped) => {
      if (scoped.llm) attachLlm(scoped.llm);
    });
  } else {
    const llm = ctx.get?.("llm");
    if (llm) attachLlm(llm);
  }
  host.on("llm-updated", notifyIfChanged);
  host.on("state", notifyIfChanged);
  const dispose = () => {
    host.off("llm-updated", notifyIfChanged);
    host.off("state", notifyIfChanged);
    if (unregister) {
      try {
        unregister();
      } catch {
      }
      unregister = null;
    }
    llmService = null;
  };
  ctx.effect?.(() => dispose, "dsh-plugin-go-bridge-pc: phone llm adapter");
  return { adapter, dispose };
}

// src/host/remote-tool-registrar.ts
function filterAndProjectPhoneTools(tools, options = {}) {
  const prefix = options.prefix ?? "dshgo__";
  const include = Array.isArray(options.include) && options.include.length > 0 ? options.include : null;
  const exclude = new Set(Array.isArray(options.exclude) ? options.exclude : []);
  const result = [];
  for (const def of tools) {
    if (exclude.has(def.name)) continue;
    if (include && !include.some((pat) => pat.endsWith("*") ? def.name.startsWith(pat.slice(0, -1)) : def.name === pat)) {
      continue;
    }
    const proxyName = `${prefix}${def.name}`.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 64);
    result.push({
      def,
      info: {
        originalName: def.name,
        proxyName,
        source: def.source || "phone",
        description: def.description
      }
    });
  }
  return result;
}
var RemoteToolRegistrar = class {
  ctx;
  host;
  prefix;
  include;
  exclude;
  toolsService = null;
  systemPromptService = null;
  staticDisposers = [];
  dynamicDisposers = [];
  promptDisposer = null;
  synced = [];
  constructor(ctx, host, options = {}) {
    this.ctx = ctx;
    this.host = host;
    this.prefix = options.prefix ?? "dshgo__";
    this.include = Array.isArray(options.include) && options.include.length > 0 ? options.include : null;
    this.exclude = new Set(Array.isArray(options.exclude) ? options.exclude : []);
  }
  getSyncedTools() {
    return [...this.synced];
  }
  attach(onReady) {
    const mountTools = (tools) => {
      this.toolsService = tools;
      this.registerStaticTools();
      onReady?.();
    };
    const mountPrompt = (sp) => {
      this.systemPromptService = sp;
      this.refreshSystemPrompt();
    };
    if (typeof this.ctx.inject === "function") {
      this.ctx.inject(["tools"], (scoped) => {
        if (scoped.tools) mountTools(scoped.tools);
      });
      this.ctx.inject(["systemPrompt"], (scoped) => {
        if (scoped.systemPrompt) mountPrompt(scoped.systemPrompt);
      });
    } else {
      const t = this.ctx.get?.("tools");
      if (t) mountTools(t);
      const sp = this.ctx.get?.("systemPrompt");
      if (sp) mountPrompt(sp);
    }
  }
  /** Sync dynamic proxy registrations for all phone dsh-Go tools inside this preset scope. */
  syncPhoneTools(tools, active = true) {
    this.clearDynamicTools();
    if (!active || !this.toolsService) {
      this.refreshSystemPrompt();
      return [];
    }
    const projected = filterAndProjectPhoneTools(tools, {
      prefix: this.prefix,
      include: this.include ?? void 0,
      exclude: [...this.exclude]
    });
    const mounted = [];
    for (const { def, info } of projected) {
      const parameters = def.parameters && typeof def.parameters === "object" ? def.parameters : { type: "object", properties: {} };
      try {
        const dispose = this.toolsService.register({
          name: info.proxyName,
          description: `[\u624B\u673A dsh-Go \u5DE5\u5177 \xB7 ${info.source}] ${def.description}`,
          parameters,
          output: {
            schema: { type: "object", additionalProperties: true },
            render: (_args, value) => {
              const res = value;
              if (res?.ok === false) {
                return [{ type: "text", text: `\u624B\u673A\u5DE5\u5177 ${def.name} \u6267\u884C\u5931\u8D25\uFF1A${res.error?.message || "unknown error"}` }];
              }
              if (Array.isArray(res?.blocks) && res.blocks.length > 0) {
                return res.blocks.map(
                  (b) => b.type === "image" && b.data ? { type: "image", mimeType: b.mimeType || "image/png", data: b.data } : { type: "text", text: b.text ?? JSON.stringify(b) }
                );
              }
              return [{ type: "text", text: JSON.stringify(res ?? null, null, 2) }];
            }
          },
          isConcurrencySafe: () => Boolean(def.isConcurrencySafe),
          execute: async (args, exec) => {
            return this.host.executePhoneTool(def.name, args || {}, exec?.signal);
          }
        });
        this.dynamicDisposers.push(dispose);
        mounted.push(info);
      } catch {
      }
    }
    this.synced = mounted;
    this.refreshSystemPrompt();
    return mounted;
  }
  clearDynamicTools() {
    for (const d of this.dynamicDisposers) {
      try {
        d();
      } catch {
      }
    }
    this.dynamicDisposers = [];
    this.synced = [];
  }
  refreshSystemPrompt() {
    if (this.promptDisposer) {
      try {
        this.promptDisposer();
      } catch {
      }
      this.promptDisposer = null;
    }
    if (!this.systemPromptService) return;
    const toolScope = this.host.getToolScope();
    const ctrl = this.host.getControlMode();
    const lines = [
      "## DSH Go \u624B\u673A\u6865\u63A5\u80FD\u529B",
      `- \u5F53\u524D\u5DE5\u5177\u534F\u4F5C\u8303\u56F4\uFF1A**${toolScope === "collaborate" ? "\u8DE8\u7AEF\u534F\u4F5C (collaborate\uFF1A\u540C\u65F6\u5F00\u653E\u624B\u673A\u5DE5\u5177\u4E0E PC \u672C\u5730\u6587\u4EF6/\u7EC8\u7AEF/\u8054\u7F51\u5DE5\u5177)" : "\u4EC5\u63A7\u5236\u624B\u673A (phone-only\uFF1A\u4EC5\u6302\u8F7D\u624B\u673A\u7AEF\u5DE5\u5177\uFF0C\u9694\u79BB PC \u672C\u5730\u5DE5\u5177)"}**\u3002`,
      `- \u5F53\u524D\u5C4F\u5E55\u64CD\u63A7\u6A21\u5F0F\uFF1A**${ctrl === "takeover" ? "\u63A5\u7BA1\u64CD\u4F5C (takeover)" : "\u4EC5\u67E5\u770B (view-only\uFF0C\u5DF2\u62E6\u622A\u5199\u5165\u578B\u5C4F\u5E55\u64CD\u63A7\uFF0C\u4EC5\u5141\u8BB8\u770B\u5C4F\u4E0E\u53EA\u8BFB\u67E5\u8BE2)"}**\u3002`
    ];
    if (this.synced.length > 0) {
      const sample = this.synced.slice(0, 12).map((t) => `\`${t.proxyName}\``).join("\u3001");
      lines.push(
        `- \u5DF2\u540C\u6B65 ${this.synced.length} \u4E2A\u624B\u673A dsh-Go \u5DE5\u5177\uFF08\u524D\u7F00 \`${this.prefix}\`\uFF09\uFF1A${sample}${this.synced.length > 12 ? " \u7B49" : ""}\u3002\u64CD\u63A7\u624B\u673A\u4F18\u5148\u4F7F\u7528 \`${this.prefix}mcp__phone__*\` \u5DE5\u5177\uFF0C\u5B83\u4EEC\u4FDD\u7559\u624B\u673A\u7AEF\u539F\u751F SafetyGate \u4E0E\u540E\u53F0\u865A\u62DF\u5C4F\u3002`
      );
    } else {
      lines.push("- \u624B\u673A\u7AEF\u5C1A\u672A\u6388\u6743\u6216\u5C1A\u672A\u540C\u6B65\u5DE5\u5177\uFF0C\u8BF7\u5148\u5728\u300C\u8BBE\u7F6E -> \u63D2\u4EF6 -> DSH Go\u300D\u6216\u53F3\u4FA7\u624B\u673A\u5C4F\u5E55\u9762\u677F\u5B8C\u6210\u4E00\u6B21\u6027\u914D\u5BF9\u3002");
    }
    try {
      this.promptDisposer = this.systemPromptService.section({
        name: "plugin:dsh-go-bridge-preset",
        order: 10160,
        text: lines.join("\n"),
        interpolate: false
      });
    } catch {
    }
  }
  registerStaticTools() {
    for (const d of this.staticDisposers) {
      try {
        d();
      } catch {
      }
    }
    this.staticDisposers = [];
    if (!this.toolsService) return;
    const reg = (def) => {
      try {
        this.staticDisposers.push(this.toolsService.register(def));
      } catch {
      }
    };
    reg({
      name: "dshgo_bridge_status",
      description: "\u67E5\u770B\u5F53\u524D\u8FDE\u63A5\u7684\u624B\u673A\u8BBE\u5907\u3001Shizuku/ADB \u4F20\u8F93\u901A\u9053\u3001\u5DF2\u540C\u6B65\u5DE5\u5177\u6570\u91CF\u3001\u534F\u4F5C\u8303\u56F4(phone-only/collaborate)\u4E0E\u5C4F\u5E55\u6A21\u5F0F(view-only/takeover)\u3002",
      parameters: { type: "object", properties: {} },
      output: {
        schema: { type: "object", additionalProperties: true },
        render: (_a, v) => [{ type: "text", text: JSON.stringify(v, null, 2) }]
      },
      isConcurrencySafe: () => true,
      execute: async () => this.host.getStateSummary()
    });
    reg({
      name: "dshgo_screen_snapshot",
      description: "\u622A\u53D6\u5F53\u524D\u624B\u673A\u4E3B\u5C4F\u6216 dsh-Go \u540E\u53F0\u865A\u62DF\u5C4F\u753B\u9762\uFF08\u652F\u6301 ADB \u6216 Shizuku \u6865\u63A5\u76F4\u8FDE\uFF0C\u53EA\u8BFB\u64CD\u4F5C\uFF0C\u4EC5\u67E5\u770B\u6A21\u5F0F\u4E5F\u53EF\u7528\uFF09\u3002",
      parameters: {
        type: "object",
        properties: {
          displayId: { type: "integer", description: "\u53EF\u9009\uFF1A\u663E\u793A\u5C4F ID\uFF0C\u9ED8\u8BA4 0\uFF08\u4E3B\u5C4F\uFF09\u6216\u5F53\u524D\u9009\u4E2D\u7684\u5C4F\u5E55" }
        }
      },
      output: {
        schema: { type: "object", additionalProperties: true },
        render: (_a, v) => {
          const shot = v;
          const data = shot.base64Data || shot.base64Png;
          const mimeType = shot.mimeType || "image/png";
          const blocks = [
            { type: "text", text: `\u624B\u673A\u5C4F\u5E55\u622A\u56FE (displayId=${shot.displayId ?? 0}, ${shot.width}x${shot.height}, ${mimeType})` }
          ];
          if (data) {
            blocks.push({ type: "image", mimeType, data });
          }
          return blocks;
        }
      },
      isConcurrencySafe: () => true,
      execute: async (args) => this.host.capturePhoneScreenshot(args?.displayId)
    });
    reg({
      name: "dshgo_adb_action",
      description: "\u5411\u624B\u673A\u53D1\u9001\u70B9\u51FB\u3001\u6ED1\u52A8\u3001\u8F93\u5165\u3001\u6309\u952E\u6216\u542F\u52A8\u5E94\u7528\u6307\u4EE4\uFF08\u652F\u6301 ADB \u4E0E Shizuku \u6865\u63A5\uFF09\u3002\u4EC5\u5728\u300C\u63A5\u7BA1\u64CD\u4F5C (takeover)\u300D\u6A21\u5F0F\u4E0B\u5141\u8BB8\u6267\u884C\uFF0C\u5904\u4E8E\u300C\u4EC5\u67E5\u770B\u300D\u6A21\u5F0F\u65F6\u5C06\u88AB\u5B89\u5168\u95E8\u62E6\u622A\u3002",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["tap", "swipe", "text", "keyevent", "launch"] },
          params: { type: "object", description: "\u52A8\u4F5C\u53C2\u6570\uFF0C\u5982 {x,y} / {x1,y1,x2,y2,durationMs} / {text} / {keyCode} / {packageName}" }
        },
        required: ["action"]
      },
      output: {
        schema: { type: "object", additionalProperties: true },
        render: (_a, v) => [{ type: "text", text: JSON.stringify(v, null, 2) }]
      },
      isConcurrencySafe: () => false,
      execute: async (args) => this.host.runAdbAction(args.action, args.params || {})
    });
  }
  dispose() {
    this.clearDynamicTools();
    for (const d of this.staticDisposers) {
      try {
        d();
      } catch {
      }
    }
    this.staticDisposers = [];
    if (this.promptDisposer) {
      try {
        this.promptDisposer();
      } catch {
      }
      this.promptDisposer = null;
    }
  }
};

// src/host/bridge-controller.ts
function parseHostPort(raw, defaultPort) {
  const trimmed = raw.trim();
  if (trimmed.startsWith("[")) {
    const closeIdx = trimmed.indexOf("]");
    if (closeIdx > 0) {
      const host = trimmed.slice(1, closeIdx);
      const rest = trimmed.slice(closeIdx + 1);
      if (rest.startsWith(":")) {
        const port = Number(rest.slice(1));
        if (Number.isInteger(port) && port > 0 && port <= 65535) {
          return { host, port, explicitPort: true };
        }
      }
      return { host, port: defaultPort, explicitPort: false };
    }
  }
  const colonIdx = trimmed.lastIndexOf(":");
  if (colonIdx > 0 && !trimmed.slice(0, colonIdx).includes(":")) {
    const port = Number(trimmed.slice(colonIdx + 1));
    if (Number.isInteger(port) && port > 0 && port <= 65535) {
      return { host: trimmed.slice(0, colonIdx), port, explicitPort: true };
    }
  }
  return { host: trimmed, port: defaultPort, explicitPort: false };
}
var PcBridgeController = class extends EventEmitter7 {
  adb;
  vault;
  lanDiscovery;
  config;
  scrcpyServerPath;
  prefsPath;
  phase = "idle";
  errorMessage = null;
  activeSerial = null;
  activeHost = null;
  activeBridgePort = null;
  activeTransport = null;
  phoneClient = null;
  screenSession = null;
  health = null;
  displays = [];
  activeDisplayId = 0;
  toolScope;
  controlMode;
  qualityMode;
  latestPhoneTools = [];
  phoneLlmModels = [];
  handoffAlert = null;
  statusBanner = null;
  rttTimer = null;
  autoReconnectInFlight = false;
  lastStreamState = {
    mode: "auto",
    activePreset: "balanced",
    profile: {
      id: "balanced",
      label: "\u5747\u8861 30fps",
      shortLabel: "\u5747\u8861",
      transport: "scrcpy",
      maxSize: 720,
      maxFps: 30,
      bitRate: 25e5
    },
    lastRttMs: null,
    reason: null,
    changedAt: Date.now()
  };
  constructor(_ctx, config = {}) {
    super();
    this.config = config;
    const pkgRoot = existsSync4(join2(import.meta.dirname, "..", "package.json")) ? resolve(import.meta.dirname, "..") : resolve(import.meta.dirname, "../..");
    const candidates = [
      config.scrcpyServerPath,
      join2(pkgRoot, "resources", "scrcpy", "scrcpy-server.jar"),
      resolve(import.meta.dirname, "..", "resources", "scrcpy", "scrcpy-server.jar"),
      resolve(import.meta.dirname, "..", "..", "resources", "scrcpy", "scrcpy-server.jar")
    ].filter((p) => Boolean(p));
    this.scrcpyServerPath = candidates.find((p) => existsSync4(p)) ?? candidates[0];
    this.adb = new AdbManager({ adbPath: config.adbPath });
    this.vault = new TokenVault({ filePath: config.vaultPath });
    this.prefsPath = config.prefsPath ?? join2(dirname2(this.vault.filePath), "prefs.json");
    this.toolScope = this.loadToolScopePref() ?? config.defaultToolScope ?? "phone-only";
    this.controlMode = config.defaultControlMode ?? "view-only";
    this.qualityMode = config.defaultQualityMode ?? "auto";
    this.lanDiscovery = new LanDiscoveryListener();
    this.adb.on("devices", (devices) => {
      this.emitState();
      if (this.config.autoConnect !== false && !this.activeSerial && !this.activeHost && !this.autoReconnectInFlight) {
        const ready = devices.find((d) => d.state === "device");
        if (ready) void this.connectDevice(ready.serial);
      }
      if (this.activeSerial && !devices.some((d) => d.serial === this.activeSerial && d.state === "device")) {
        void this.disconnectCurrent("\u8BBE\u5907\u5DF2\u79BB\u7EBF\uFF0C\u7B49\u5F85\u91CD\u65B0\u8FDE\u63A5\u2026");
      }
    });
    this.lanDiscovery.on("change", (phones) => {
      this.emitState();
      if (this.config.autoConnect !== false && !this.activeSerial && !this.activeHost && !this.phoneClient && !this.autoReconnectInFlight) {
        const matched = phones.find((p) => Boolean(this.vault.get(p.bridgeInstanceId)));
        if (matched) {
          void this.trySilentConnectDirect(matched.lanIp, matched.bridgePort);
        }
      }
    });
  }
  loadToolScopePref() {
    if (!existsSync4(this.prefsPath)) return null;
    try {
      const raw = JSON.parse(readFileSync2(this.prefsPath, "utf8"));
      if (raw?.toolScope === "collaborate" || raw?.toolScope === "phone-only") {
        return raw.toolScope;
      }
    } catch {
    }
    return null;
  }
  saveToolScopePref() {
    try {
      mkdirSync2(dirname2(this.prefsPath), { recursive: true });
      const tmp = `${this.prefsPath}.${process.pid}.${Date.now()}.tmp`;
      const payload = { v: 1, toolScope: this.toolScope };
      writeFileSync2(tmp, JSON.stringify(payload, null, 2) + "\n", "utf8");
      renameSync2(tmp, this.prefsPath);
    } catch {
    }
  }
  start() {
    this.adb.startTracking(3500);
    this.lanDiscovery.start();
    if (this.config.autoConnect !== false) {
      void this.attemptAutoReconnect();
    }
  }
  async stop() {
    this.adb.stopTracking();
    this.lanDiscovery.stop();
    await this.disconnectCurrent();
    await this.adb.cleanupAllTunnels();
  }
  isAuthorized() {
    return this.phase === "authorized" && this.phoneClient !== null;
  }
  getToolOptions() {
    return {
      prefix: this.config.toolPrefix ?? "dshgo__",
      include: this.config.toolInclude,
      exclude: this.config.toolExclude
    };
  }
  getPhoneTools() {
    return [...this.latestPhoneTools];
  }
  getPhoneLlmModels() {
    return this.phoneLlmModels.map((m) => ({ ...m }));
  }
  getToolScope() {
    return this.toolScope;
  }
  setToolScope(scope) {
    if (this.toolScope === scope) return this.toolScope;
    this.toolScope = scope;
    this.saveToolScopePref();
    this.emit("tool-scope-change", scope);
    this.emitState();
    return this.toolScope;
  }
  getControlMode() {
    return this.controlMode;
  }
  /** Silky 0ms zero-flicker toggle between `view-only` and `takeover`. */
  setControlMode(mode) {
    this.controlMode = mode;
    if (mode === "takeover") {
      this.handoffAlert = null;
    }
    if (this.screenSession) {
      this.screenSession.setControlMode(mode);
    }
    this.emitState();
    return this.controlMode;
  }
  setQualityMode(mode) {
    this.qualityMode = mode;
    if (this.screenSession) {
      this.lastStreamState = this.screenSession.setQualityMode(mode);
    } else {
      this.lastStreamState = { ...this.lastStreamState, mode };
    }
    this.emitState();
    return this.lastStreamState;
  }
  async setActiveDisplay(displayId) {
    this.activeDisplayId = displayId;
    if (this.screenSession) {
      await this.screenSession.setDisplayId(displayId);
    }
    this.emitState();
  }
  async refreshDisplays() {
    if (!this.activeSerial) return [];
    this.displays = await this.adb.listDisplays(this.activeSerial);
    this.emitState();
    return this.displays;
  }
  getState() {
    const syncedTools = this.isAuthorized() ? filterAndProjectPhoneTools(this.latestPhoneTools, this.getToolOptions()).map((x) => x.info) : [];
    const pairedDevices = this.vault.list().map((entry) => ({
      bridgeInstanceId: entry.bridgeInstanceId,
      deviceName: entry.deviceName,
      lastUsedAt: entry.lastUsedAt,
      ...entry.lastSerial ? { lastSerial: entry.lastSerial } : {},
      ...entry.lastHost ? { lastHost: entry.lastHost } : {},
      ...entry.lastBridgePort ? { lastBridgePort: entry.lastBridgePort } : {},
      ...entry.lastAdbEndpoint ? { lastAdbEndpoint: entry.lastAdbEndpoint } : {}
    }));
    return {
      phase: this.phase,
      errorMessage: this.errorMessage,
      activeSerial: this.activeSerial,
      activeHost: this.activeHost,
      activeBridgePort: this.activeBridgePort,
      activeTransport: this.activeTransport,
      devices: this.adb.getCachedDevices(),
      lanPhones: this.lanDiscovery.list(),
      health: this.health,
      displays: this.displays,
      activeDisplayId: this.activeDisplayId,
      toolScope: this.toolScope,
      controlMode: this.controlMode,
      streamState: this.screenSession ? this.screenSession.adaptive.getState() : this.lastStreamState,
      syncedTools,
      phoneLlmModels: this.isAuthorized() ? this.getPhoneLlmModels() : [],
      handoffAlert: this.handoffAlert,
      scrcpyAvailable: existsSync4(this.scrcpyServerPath),
      statusBanner: this.statusBanner,
      pairedDevices
    };
  }
  getStateSummary() {
    const s = this.getState();
    return {
      phase: s.phase,
      activeSerial: s.activeSerial,
      activeHost: s.activeHost,
      activeBridgePort: s.activeBridgePort,
      activeTransport: s.activeTransport,
      deviceName: s.health?.deviceName ?? null,
      toolScope: s.toolScope,
      controlMode: s.controlMode,
      qualityPreset: s.streamState.activePreset,
      rttMs: s.streamState.lastRttMs,
      activeDisplayId: s.activeDisplayId,
      displays: s.displays,
      syncedPhoneToolsCount: s.syncedTools.length,
      syncedPhoneTools: s.syncedTools.map((t) => t.proxyName),
      phoneLlmModelsCount: s.phoneLlmModels.length,
      selfCheck: s.health?.selfCheck ?? null
    };
  }
  /**
   * Direct TCP connection to phone `host:bridgePort` (`3089`) with zero PC ADB required.
   * Reuses saved `TokenVault` authorization or consumes `pairingCode` if supplied.
   */
  async connectDirect(host, bridgePort = this.config.bridgeRemotePort ?? 3089, pairingCode) {
    const cleanHost = host.trim();
    if (!cleanHost) throw new Error("\u8BF7\u8F93\u5165\u624B\u673A IP \u6216\u4E3B\u673A\u540D");
    await this.disconnectCurrent();
    this.activeHost = cleanHost;
    this.activeBridgePort = bridgePort;
    this.activeSerial = null;
    this.phase = "connecting";
    this.errorMessage = null;
    this.statusBanner = null;
    this.emitState();
    try {
      const client = new PhoneBridgeClient(bridgePort, null, cleanHost);
      this.phoneClient = client;
      let health;
      try {
        health = await client.getHealth(5e3);
      } catch {
        this.phase = "plugin-missing";
        this.errorMessage = `\u65E0\u6CD5\u8FDE\u63A5\u624B\u673A\u6865\u63A5\u670D\u52A1 ${cleanHost}:${bridgePort}\uFF08\u8BF7\u786E\u8BA4\u624B\u673A dsh-Go \u5DF2\u8FD0\u884C\u4E14\u5141\u8BB8\u76F4\u8FDE\uFF09`;
        this.emitState();
        return this.getState();
      }
      this.health = health;
      if (pairingCode && pairingCode.trim()) {
        const res = await client.pair(pairingCode.trim(), `${hostname()} (DSH PC)`, process.platform);
        this.vault.set({
          bridgeInstanceId: res.bridgeInstanceId,
          deviceName: res.deviceName,
          clientId: res.clientId,
          clientToken: res.clientToken,
          createdAt: res.createdAt,
          expiresAt: res.expiresAt,
          lastUsedAt: Date.now(),
          lastHost: cleanHost,
          lastBridgePort: bridgePort
        });
        const refreshed = await client.getHealth(5e3);
        this.health = refreshed;
        await this.completeAuthorizedAttach({ host: cleanHost, bridgePort }, refreshed, client);
        return this.getState();
      }
      const stored = this.vault.get(health.bridgeInstanceId);
      if (stored) {
        client.setToken(stored.clientToken);
        try {
          await this.completeAuthorizedAttach({ host: cleanHost, bridgePort }, health, client);
          this.vault.updateConnectionHint(health.bridgeInstanceId, {
            lastHost: cleanHost,
            lastBridgePort: bridgePort
          });
          return this.getState();
        } catch (err) {
          if (err instanceof BridgeHttpError && err.status === 401) {
            this.vault.remove(health.bridgeInstanceId);
            this.phase = "revoked";
            this.errorMessage = "\u624B\u673A\u7AEF\u5DF2\u64A4\u9500\u8BE5\u7535\u8111\u6388\u6743\uFF0C\u8BF7\u8F93\u5165\u65B0\u7684\u4E00\u6B21\u6027\u914D\u5BF9\u7801\u91CD\u65B0\u6388\u6743";
            this.emitState();
            return this.getState();
          }
          throw err;
        }
      }
      this.phase = "needs-pairing";
      this.emitState();
      return this.getState();
    } catch (err) {
      this.phase = "error";
      this.errorMessage = err instanceof Error ? err.message : String(err);
      this.emitState();
      return this.getState();
    }
  }
  /** Connect to an ADB device, forward phone bridge port, and auto-auth if a persistent token exists. */
  async connectDevice(serial, remoteBridgePort = this.config.bridgeRemotePort ?? 3089) {
    await this.disconnectCurrent();
    this.activeSerial = serial;
    this.activeHost = null;
    this.activeBridgePort = remoteBridgePort;
    this.phase = "connecting";
    this.errorMessage = null;
    this.statusBanner = null;
    this.emitState();
    try {
      const fwd = await this.adb.forwardPort(serial, remoteBridgePort);
      const client = new PhoneBridgeClient(fwd.localPort);
      this.phoneClient = client;
      let health;
      try {
        health = await client.getHealth(5e3);
      } catch {
        this.phase = "plugin-missing";
        this.errorMessage = "\u672A\u68C0\u6D4B\u5230\u624B\u673A\u7AEF dsh-plugin-go-bridge-phone \u63D2\u4EF6\uFF08\u8BF7\u5148\u542F\u52A8\u624B\u673A dsh-Go \u5E76\u5B89\u88C5\u6865\u63A5\u63D2\u4EF6\uFF09";
        await this.startScreenForSession({ serial });
        this.emitState();
        return this.getState();
      }
      this.health = health;
      const stored = this.vault.get(health.bridgeInstanceId);
      if (stored) {
        client.setToken(stored.clientToken);
        try {
          await this.completeAuthorizedAttach({ serial }, health, client);
          this.vault.updateConnectionHint(health.bridgeInstanceId, {
            lastSerial: serial,
            ...health.selfCheck?.lanIps?.[0] ? { lastHost: health.selfCheck.lanIps[0] } : {},
            lastBridgePort: health.bridgePort ?? remoteBridgePort,
            ...serial.includes(":") ? { lastAdbEndpoint: serial } : {}
          });
          return this.getState();
        } catch (err) {
          if (err instanceof BridgeHttpError && err.status === 401) {
            this.vault.remove(health.bridgeInstanceId);
            this.phase = "revoked";
            this.errorMessage = "\u624B\u673A\u7AEF\u5DF2\u64A4\u9500\u8BE5\u7535\u8111\u6388\u6743\uFF0C\u8BF7\u8F93\u5165\u65B0\u7684\u4E00\u6B21\u6027\u914D\u5BF9\u7801\u91CD\u65B0\u6388\u6743";
            await this.startScreenForSession({ serial });
            this.emitState();
            return this.getState();
          }
          throw err;
        }
      }
      this.phase = "needs-pairing";
      await this.startScreenForSession({ serial });
      this.emitState();
      return this.getState();
    } catch (err) {
      this.phase = "error";
      this.errorMessage = err instanceof Error ? err.message : String(err);
      this.emitState();
      return this.getState();
    }
  }
  /**
   * Zero-friction quick connect:
   * - `dshbridge://pair?...` with `hosts`: tries direct host:port FIRST (zero wireless ADB!), falls back to ADB.
   * - Bare 8-char pairing code: pairs active connection, or matches LAN-discovered phone, or falls back to ADB.
   * - `ip:3089` (non-5555): direct connect; `ip:5555` / `ip`: tries ADB with auto-fallback to direct `:3089`.
   */
  async quickConnect(input, preferredSerial) {
    const trimmed = input.trim();
    const parsed = parsePairUri(trimmed);
    if (parsed) {
      const bridgePort = parsed.bridgePort ?? this.config.bridgeRemotePort ?? 3089;
      if (parsed.hosts.length > 0) {
        for (const host2 of parsed.hosts) {
          try {
            const st = await this.connectDirect(host2, bridgePort, parsed.code);
            if (st.phase === "authorized") return st;
          } catch {
          }
        }
      }
      if (parsed.hosts.length === 0 && this.phoneClient && (this.activeSerial || this.activeHost)) {
        return this.pairWithCode(parsed.code);
      }
      if (parsed.hosts.length === 0) {
        const lanPhones = this.lanDiscovery.list();
        for (const phone of lanPhones) {
          const candidates = [phone.lanIp, ...phone.vpnIps].filter(Boolean);
          for (const host2 of candidates) {
            try {
              const st = await this.connectDirect(host2, phone.bridgePort || bridgePort, parsed.code);
              if (st.phase === "authorized") return st;
            } catch {
            }
          }
        }
      }
      let serial = preferredSerial || this.activeSerial;
      if (!serial && parsed.hosts.length > 0) {
        const adbPort = parsed.adbPort ?? 5555;
        for (const host2 of parsed.hosts) {
          try {
            const target = `${host2}:${adbPort}`;
            await this.adb.connectEndpoint(target);
            serial = target;
            break;
          } catch {
          }
        }
      }
      if (!serial) {
        try {
          const devs = await this.adb.listDevices(false);
          serial = devs.find((d) => d.state === "device")?.serial ?? null;
        } catch {
          serial = null;
        }
      }
      if (!serial) {
        throw new Error("\u672A\u8FDE\u63A5\u5230\u624B\u673A\uFF1A\u8BF7\u8F93\u5165\u5B8C\u6574\u8FDE\u63A5\u53E3\u4EE4 (dshbridge://...)\u3001\u624B\u673A IP:3089\uFF0C\u6216\u786E\u4FDD\u624B\u673A\u4E0E\u7535\u8111\u5728\u540C\u4E00\u5C40\u57DF\u7F51\u5E76\u5F00\u542F dsh-Go\u3002");
      }
      if (serial !== this.activeSerial || !this.phoneClient) {
        await this.connectDevice(serial, bridgePort);
      }
      return this.pairWithCode(parsed.code);
    }
    const bareCode = normalizePairingCode(trimmed);
    if (bareCode) {
      return this.quickConnect(bareCode, preferredSerial);
    }
    const { host, port, explicitPort } = parseHostPort(trimmed, this.config.bridgeRemotePort ?? 3089);
    if (explicitPort && port !== 5555) {
      return this.connectDirect(host, port);
    }
    try {
      const out = await this.adb.connectEndpoint(trimmed);
      const target = explicitPort ? trimmed : `${host}:5555`;
      this.statusBanner = { level: "info", message: out || `\u5DF2\u8FDE\u63A5 ${target}` };
      await this.adb.listDevices(true);
      return this.connectDevice(target);
    } catch {
      return this.connectDirect(host, this.config.bridgeRemotePort ?? 3089);
    }
  }
  /** Consume a one-time pairing code and persist the reusable token indexed by `bridgeInstanceId`. */
  async pairWithCode(rawCode, clientName = `${hostname()} (DSH PC)`) {
    if (!this.phoneClient || !this.activeSerial && !this.activeHost) {
      throw new Error("\u8BF7\u5148\u9009\u62E9\u5E76\u8FDE\u63A5\u4E00\u90E8 Android \u8BBE\u5907");
    }
    const res = await this.phoneClient.pair(rawCode, clientName, process.platform);
    const health = await this.phoneClient.getHealth(5e3);
    this.health = health;
    const hintHost = this.activeHost ?? health.selfCheck?.lanIps?.[0];
    const hintPort = this.activeBridgePort ?? health.bridgePort ?? (this.config.bridgeRemotePort ?? 3089);
    this.vault.set({
      bridgeInstanceId: res.bridgeInstanceId,
      deviceName: res.deviceName,
      clientId: res.clientId,
      clientToken: res.clientToken,
      createdAt: res.createdAt,
      expiresAt: res.expiresAt,
      lastUsedAt: Date.now(),
      ...this.activeSerial ? { lastSerial: this.activeSerial } : {},
      ...hintHost ? { lastHost: hintHost } : {},
      ...hintPort ? { lastBridgePort: hintPort } : {},
      ...this.activeSerial?.includes(":") ? { lastAdbEndpoint: this.activeSerial } : {}
    });
    await this.completeAuthorizedAttach(
      this.activeSerial ? { serial: this.activeSerial } : { host: this.activeHost, bridgePort: hintPort },
      health,
      this.phoneClient
    );
    return this.getState();
  }
  /** Locally unpair and optionally revoke on the phone. */
  async unpairCurrent(revokeOnPhone = true, targetBridgeInstanceId) {
    const activeId = this.health?.bridgeInstanceId;
    const id = targetBridgeInstanceId || activeId;
    if (id && id !== activeId) {
      this.vault.remove(id);
      this.emitState();
      return this.getState();
    }
    if (id) {
      const entry = this.vault.get(id);
      if (revokeOnPhone && entry && this.phoneClient) {
        try {
          await this.phoneClient.revokeClient(entry.clientId);
        } catch {
        }
      }
      this.vault.remove(id);
    }
    this.latestPhoneTools = [];
    this.phoneLlmModels = [];
    this.emit("tools-updated", this.latestPhoneTools);
    this.emit("llm-updated", this.phoneLlmModels);
    if (!this.activeSerial && this.screenSession) {
      await this.screenSession.stop();
      this.screenSession = null;
      this.activeTransport = null;
    }
    this.phase = "needs-pairing";
    this.errorMessage = null;
    this.emitState();
    return this.getState();
  }
  async triggerPhoneShizukuWirelessAdb(port = 5555) {
    if (!this.phoneClient || this.phase !== "authorized") {
      throw new Error("\u9700\u5148\u6388\u6743\u8FDE\u63A5\u624B\u673A\u7AEF\u63D2\u4EF6");
    }
    const res = await this.phoneClient.enableWirelessAdbViaShizuku(port);
    this.health = await this.phoneClient.getHealth(5e3);
    this.emitState();
    return res;
  }
  async sendScreenControl(command) {
    if (!this.screenSession) {
      return { ok: false, code: "no_screen_session", message: "\u5F53\u524D\u6CA1\u6709\u6D3B\u8DC3\u7684\u624B\u673A\u5C4F\u5E55\u4F1A\u8BDD" };
    }
    return this.screenSession.sendControl(command);
  }
  async executePhoneTool(name2, args, signal) {
    if (!this.phoneClient || this.phase !== "authorized") {
      return { ok: false, error: { code: "not_connected", message: "\u672A\u8FDE\u63A5\u5230\u5DF2\u6388\u6743\u7684\u624B\u673A dsh-Go" } };
    }
    return this.phoneClient.executeTool(name2, args, { signal });
  }
  streamPhoneLlm(req) {
    if (!this.phoneClient || this.phase !== "authorized") {
      throw new Error("\u672A\u8FDE\u63A5\u5230\u5DF2\u6388\u6743\u7684\u624B\u673A dsh-Go");
    }
    const matched = req.model ? this.phoneLlmModels.find((m) => m.id === req.model) : void 0;
    return this.phoneClient.streamPhoneLlm({
      ...req,
      ...matched?.provider && matched.provider !== "dsh-go-phone" && !req.provider ? { provider: matched.provider } : {},
      ...matched?.modelId ? { model: matched.modelId } : {}
    });
  }
  async capturePhoneScreenshot(displayId) {
    const targetDisplay = displayId ?? this.activeDisplayId;
    let imgBuf;
    if (this.activeSerial) {
      imgBuf = await this.adb.captureScreenshotPng(this.activeSerial, targetDisplay);
    } else if (this.phoneClient && this.phase === "authorized") {
      imgBuf = await this.phoneClient.fetchBridgeScreenshotPng(targetDisplay);
    } else {
      throw new Error("\u672A\u8FDE\u63A5\u4EFB\u4F55 Android \u8BBE\u5907");
    }
    const info = detectImageMimeAndSize(imgBuf);
    const b64 = imgBuf.toString("base64");
    return {
      base64Png: b64,
      base64Data: b64,
      mimeType: info.mimeType,
      width: info.width,
      height: info.height,
      displayId: targetDisplay
    };
  }
  async refreshPhoneSelfCheck() {
    if (!this.phoneClient || this.phase !== "authorized") return;
    try {
      const res = await this.phoneClient.triggerSelfCheck(8e3);
      const nextSelfCheck = res?.selfCheck;
      if (this.health && nextSelfCheck) {
        this.health = { ...this.health, selfCheck: nextSelfCheck };
      } else {
        this.health = await this.phoneClient.getHealth(5e3);
      }
      this.emitState();
    } catch {
    }
  }
  async runAdbAction(action, params) {
    if (!this.activeSerial && (!this.phoneClient || this.phase !== "authorized")) {
      return { ok: false, code: "no_device", message: "\u672A\u8FDE\u63A5\u4EFB\u4F55 Android \u8BBE\u5907" };
    }
    return this.sendScreenControl({ type: "adb-action", action, params });
  }
  async attemptAutoReconnect() {
    if (this.autoReconnectInFlight || this.activeSerial || this.activeHost || this.phoneClient) return;
    this.autoReconnectInFlight = true;
    try {
      try {
        const devs = await this.adb.listDevices(false);
        const ready = devs.find((d) => d.state === "device");
        if (ready) {
          await this.connectDevice(ready.serial);
          return;
        }
      } catch {
      }
      const saved = this.vault.list();
      for (const entry of saved) {
        if (!entry.lastHost) continue;
        const ok = await this.trySilentConnectDirect(entry.lastHost, entry.lastBridgePort ?? 3089);
        if (ok) return;
      }
      const lanPhones = this.lanDiscovery.list();
      for (const phone of lanPhones) {
        if (!this.vault.get(phone.bridgeInstanceId)) continue;
        const ok = await this.trySilentConnectDirect(phone.lanIp, phone.bridgePort || 3089);
        if (ok) return;
      }
    } finally {
      this.autoReconnectInFlight = false;
    }
  }
  async trySilentConnectDirect(host, port) {
    if (this.activeSerial || this.activeHost || this.phoneClient) return false;
    try {
      const probe = new PhoneBridgeClient(port, null, host);
      const health = await probe.getHealth(2e3);
      const stored = this.vault.get(health.bridgeInstanceId);
      if (!stored) return false;
      const st = await this.connectDirect(host, port);
      return st.phase === "authorized";
    } catch {
      return false;
    }
  }
  async completeAuthorizedAttach(target, health, client) {
    await this.syncPhoneTools(client);
    await this.syncPhoneLlmModels(client);
    this.phase = "authorized";
    this.errorMessage = null;
    client.removeAllListeners("revoked");
    client.removeAllListeners("tools-changed");
    client.removeAllListeners("handoff");
    client.on("revoked", () => {
      if (this.health?.bridgeInstanceId) {
        this.vault.remove(this.health.bridgeInstanceId);
      }
      this.latestPhoneTools = [];
      this.phoneLlmModels = [];
      this.emit("tools-updated", this.latestPhoneTools);
      this.emit("llm-updated", this.phoneLlmModels);
      if (!this.activeSerial && this.screenSession) {
        void this.screenSession.stop();
        this.screenSession = null;
        this.activeTransport = null;
      }
      this.phase = "revoked";
      this.errorMessage = "\u624B\u673A\u7AEF\u5DF2\u64A4\u9500\u672C\u673A\u6388\u6743\uFF0C\u8FDE\u63A5\u5DF2\u7ACB\u5373\u7EC8\u6B62";
      this.statusBanner = { level: "warn", message: "\u624B\u673A\u7AEF\u5DF2\u64A4\u9500\u6388\u6743\uFF0C\u8BF7\u91CD\u65B0\u751F\u6210\u4E00\u6B21\u6027\u914D\u5BF9\u7801" };
      this.emitState();
    });
    client.on("tools-changed", () => {
      if (this.phase === "authorized" && this.phoneClient === client) {
        void this.syncPhoneTools(client).then(() => this.emitState());
      }
    });
    client.on("handoff", (msg) => {
      this.handoffAlert = {
        reason: typeof msg.reason === "string" ? msg.reason : "\u624B\u673A\u7AEF AI \u8BF7\u6C42\u4EBA\u5DE5\u63A5\u7BA1\u64CD\u4F5C",
        at: typeof msg.at === "number" ? msg.at : Date.now()
      };
      this.emitState();
    });
    client.connectEvents();
    await this.startScreenForSession(target);
    if (target.host && health.bridgeInstanceId) {
      this.vault.updateConnectionHint(health.bridgeInstanceId, {
        lastHost: target.host,
        lastBridgePort: target.bridgePort ?? health.bridgePort ?? 3089
      });
    }
    this.startRttMonitor();
    this.emitState();
  }
  async syncPhoneTools(client) {
    const payload = await client.listTools();
    this.latestPhoneTools = Array.isArray(payload.tools) ? payload.tools : [];
    this.emit("tools-updated", this.latestPhoneTools);
  }
  async syncPhoneLlmModels(client) {
    try {
      const models = await client.listPhoneLlmModels();
      const normalized = (Array.isArray(models) ? models : []).filter((m) => m && typeof m.id === "string" && m.id.length > 0).map((m) => ({
        ...m,
        provider: m.provider || PHONE_LLM_PROVIDER_ID,
        name: m.name || m.id
      }));
      this.phoneLlmModels = normalized.length > 0 ? normalized : [DEFAULT_PHONE_LLM_MODEL];
    } catch {
      this.phoneLlmModels = [DEFAULT_PHONE_LLM_MODEL];
    }
    this.emit("llm-updated", this.phoneLlmModels);
  }
  findMatchingAdbSerial(host) {
    if (!existsSync4(this.scrcpyServerPath)) return void 0;
    const cached = this.adb.getCachedDevices();
    if (cached.length === 0) {
      void this.adb.listDevices(false).catch(() => {
      });
    }
    const online = cached.filter((d) => d.state === "device");
    if (online.length === 0) return void 0;
    if (host) {
      const exact = online.find((d) => d.wlanIp === host || d.serial.startsWith(`${host}:`));
      if (exact) return exact.serial;
      const lanIps = this.health?.selfCheck?.lanIps ?? [];
      if (online.length === 1 && lanIps.includes(host)) {
        return online[0].serial;
      }
    }
    return void 0;
  }
  async startScreenForSession(target) {
    const resolvedSerial = target.serial ?? this.findMatchingAdbSerial(target.host);
    if (resolvedSerial && this.screenSession && this.screenSession.serial === resolvedSerial) return;
    if (this.screenSession) {
      await this.screenSession.stop();
      this.screenSession = null;
    }
    if (resolvedSerial) {
      try {
        this.displays = await this.adb.listDisplays(resolvedSerial);
      } catch {
        this.displays = [];
      }
    } else {
      this.displays = [
        {
          id: 0,
          name: "\u4E3B\u5C4F",
          width: 1080,
          height: 2400,
          isVirtual: false,
          isDshBackground: false
        }
      ];
    }
    const session = new ScreenStreamSession({
      ...resolvedSerial ? { adbManager: this.adb, serial: resolvedSerial } : {},
      ...this.phoneClient ? { phoneClient: this.phoneClient } : {},
      preferShizuku: !resolvedSerial,
      shizukuStreamReady: this.health?.selfCheck?.shizukuStreamReady,
      scrcpyServerPath: this.scrcpyServerPath,
      displayId: this.activeDisplayId,
      initialControlMode: this.controlMode,
      initialQualityMode: this.qualityMode
    });
    if (resolvedSerial) {
      const dev = this.adb.getCachedDevices().find((d) => d.serial === resolvedSerial);
      if (dev) session.adaptive.hintTransport(dev.transport);
    }
    this.activeTransport = session.activeTransport;
    session.on("frame", (pkt) => {
      if ((pkt.kind === "snapshot" || pkt.kind === "scrcpy-config") && pkt.width > 0 && pkt.height > 0) {
        const primary = this.displays.find((d) => d.id === pkt.displayId);
        if (primary && (primary.width !== pkt.width || primary.height !== pkt.height)) {
          primary.width = pkt.width;
          primary.height = pkt.height;
        }
      }
      this.emit("frame", pkt);
    });
    session.on("transport-change", (transport) => {
      this.activeTransport = transport;
      this.emitState();
    });
    session.on("quality-change", (st) => {
      this.lastStreamState = st;
      this.emitState();
    });
    session.on("control-mode-change", (m) => {
      this.controlMode = m;
      this.emitState();
    });
    session.on("status", (banner) => {
      this.statusBanner = banner;
      this.emitState();
    });
    this.screenSession = session;
    await session.start();
    this.activeTransport = session.activeTransport;
  }
  startRttMonitor() {
    if (this.rttTimer) clearInterval(this.rttTimer);
    this.rttTimer = setInterval(async () => {
      if (!this.phoneClient || !this.screenSession) return;
      try {
        const { rttMs, health } = await this.phoneClient.pingWithHealth(3e3);
        const prevChecked = this.health?.selfCheck?.checkedAt ?? 0;
        const nextChecked = health?.selfCheck?.checkedAt ?? 0;
        if (health && (nextChecked !== prevChecked || !this.health)) {
          this.health = health;
          this.emitState();
        }
        this.screenSession.adaptive.recordTelemetry({ rttMs });
      } catch {
        this.screenSession?.adaptive.recordTelemetry({ rttMs: 350 });
      }
    }, 4e3);
    this.rttTimer.unref?.();
  }
  async disconnectCurrent(reason) {
    if (this.rttTimer) {
      clearInterval(this.rttTimer);
      this.rttTimer = null;
    }
    this.latestPhoneTools = [];
    this.phoneLlmModels = [];
    this.emit("tools-updated", this.latestPhoneTools);
    this.emit("llm-updated", this.phoneLlmModels);
    if (this.phoneClient) {
      this.phoneClient.close();
      this.phoneClient = null;
    }
    if (this.screenSession) {
      await this.screenSession.stop();
      this.screenSession = null;
    }
    this.activeSerial = null;
    this.activeHost = null;
    this.activeBridgePort = null;
    this.activeTransport = null;
    this.health = null;
    this.displays = [];
    this.handoffAlert = null;
    this.phase = "idle";
    this.errorMessage = reason ?? null;
    this.emitState();
  }
  emitState() {
    this.emit("state", this.getState());
  }
};

// src/host/web-routes.ts
import { STATUS_CODES } from "node:http";
import { WebSocket as WebSocket2, WebSocketServer } from "ws";
var PREFIX = "/dsh-go-bridge";
var WS_PATH = "/dsh-go-bridge/ws";
function sendJson(res, status, body) {
  const text = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "content-length": Buffer.byteLength(text)
  });
  res.end(text);
}
function readJsonBody(req) {
  return new Promise((resolveBody, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (c) => {
      size += c.length;
      if (size > 2 * 1024 * 1024) {
        req.destroy();
        reject(new Error("Body too large"));
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => {
      try {
        const text = Buffer.concat(chunks).toString("utf8").trim();
        resolveBody(text ? JSON.parse(text) : {});
      } catch {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}
function mountPcBridgeWebRoutes(ctx, controller) {
  const wss = new WebSocketServer({ noServer: true });
  const clients = /* @__PURE__ */ new Set();
  let lastConfigFrame = null;
  let lastSnapshotFrame = null;
  const disposers = [];
  const checkGuard = (req) => {
    const conn = ctx.get?.("connection");
    if (!conn || typeof conn.requestRejection !== "function") return 503;
    return conn.requestRejection(req);
  };
  const broadcastState = () => {
    const msg = JSON.stringify({ type: "state", state: controller.getState() });
    for (const ws of clients) {
      if (ws.readyState === WebSocket2.OPEN) ws.send(msg);
    }
  };
  const broadcastFrame = (pkt) => {
    const bin = encodeBinaryVideoFrame(pkt);
    if (pkt.kind === "scrcpy-config") {
      lastConfigFrame = bin;
      lastSnapshotFrame = null;
    } else if (pkt.kind === "snapshot") {
      lastSnapshotFrame = bin;
      lastConfigFrame = null;
    }
    for (const ws of clients) {
      if (ws.readyState === WebSocket2.OPEN) {
        if (pkt.kind === "scrcpy-frame" && !pkt.keyframe && ws.bufferedAmount > 512 * 1024) continue;
        ws.send(bin);
      }
    }
  };
  controller.on("state", broadcastState);
  controller.on("frame", broadcastFrame);
  wss.on("connection", (ws) => {
    clients.add(ws);
    ws.send(JSON.stringify({ type: "state", state: controller.getState() }));
    if (lastConfigFrame) ws.send(lastConfigFrame);
    else if (lastSnapshotFrame) ws.send(lastSnapshotFrame);
    ws.on("message", async (raw, isBinary) => {
      if (isBinary) return;
      try {
        const msg = JSON.parse(raw.toString("utf8"));
        if (msg.type === "control" && msg.command) {
          const result = await controller.sendScreenControl(msg.command);
          if (!result.ok) {
            ws.send(JSON.stringify({ type: "control-rejected", ...result }));
          }
        } else if (msg.type === "set-control-mode" && (msg.mode === "view-only" || msg.mode === "takeover")) {
          controller.setControlMode(msg.mode);
        }
      } catch {
      }
    });
    ws.on("close", () => clients.delete(ws));
    ws.on("error", () => clients.delete(ws));
  });
  const handleHttp = async (req, res) => {
    const rejection = checkGuard(req);
    if (rejection !== void 0) {
      sendJson(res, rejection, { error: { code: "unauthorized", message: STATUS_CODES[rejection] || "Rejected" } });
      return;
    }
    const url = new URL(req.url || "/", "http://127.0.0.1");
    const path = url.pathname;
    try {
      if (path === `${PREFIX}/api/state` && req.method === "GET") {
        return sendJson(res, 200, controller.getState());
      }
      if (path === `${PREFIX}/api/refresh-devices` && req.method === "POST") {
        let devices = [];
        try {
          devices = await controller.adb.listDevices(true);
        } catch {
          devices = [];
        }
        await controller.refreshPhoneSelfCheck();
        const displays = controller.getState().activeSerial ? await controller.refreshDisplays() : controller.getState().displays;
        return sendJson(res, 200, { devices, displays, state: controller.getState() });
      }
      if (path === `${PREFIX}/api/connect` && req.method === "POST") {
        const body = await readJsonBody(req);
        const serial = String(body.serial || "").trim();
        if (!serial) return sendJson(res, 400, { error: { code: "missing_serial", message: "Missing serial" } });
        const state = await controller.connectDevice(serial, typeof body.bridgePort === "number" ? body.bridgePort : void 0);
        return sendJson(res, 200, state);
      }
      if (path === `${PREFIX}/api/connect-direct` && req.method === "POST") {
        const body = await readJsonBody(req);
        const host = String(body.host || "").trim();
        if (!host) return sendJson(res, 400, { error: { code: "missing_host", message: "\u8BF7\u8F93\u5165\u624B\u673A IP \u6216\u4E3B\u673A\u540D" } });
        const port = typeof body.port === "number" && Number.isInteger(body.port) && body.port > 0 ? body.port : 3089;
        const code = typeof body.code === "string" && body.code.trim() ? body.code.trim() : void 0;
        const state = await controller.connectDirect(host, port, code);
        return sendJson(res, 200, state);
      }
      if (path === `${PREFIX}/api/quick-connect` && req.method === "POST") {
        const body = await readJsonBody(req);
        const input = String(body.input || "").trim();
        if (!input) return sendJson(res, 400, { error: { code: "missing_input", message: "\u8BF7\u8F93\u5165\u4E00\u6B21\u6027\u914D\u5BF9\u7801\u3001\u8FDE\u63A5\u53E3\u4EE4\u6216\u624B\u673A IP" } });
        const state = await controller.quickConnect(input, typeof body.serial === "string" ? body.serial : void 0);
        return sendJson(res, 200, state);
      }
      if (path === `${PREFIX}/api/pair` && req.method === "POST") {
        const body = await readJsonBody(req);
        const state = await controller.pairWithCode(String(body.code || ""), typeof body.clientName === "string" ? body.clientName : void 0);
        return sendJson(res, 200, state);
      }
      if (path === `${PREFIX}/api/wireless-pair` && req.method === "POST") {
        const body = await readJsonBody(req);
        const pairOut = await controller.adb.pairWireless(String(body.pairAddress || ""), String(body.pairingCode || ""));
        let connectOut = "";
        if (typeof body.connectAddress === "string" && body.connectAddress.trim()) {
          connectOut = await controller.adb.connectEndpoint(body.connectAddress.trim());
          await controller.adb.listDevices(true);
        }
        return sendJson(res, 200, { ok: true, pairOut, connectOut, state: controller.getState() });
      }
      if (path === `${PREFIX}/api/usb-to-wireless` && req.method === "POST") {
        const body = await readJsonBody(req);
        const serial = String(body.serial || controller.getState().activeSerial || "").trim();
        if (!serial) return sendJson(res, 400, { error: { code: "missing_serial", message: "\u8BF7\u5148\u8FDE\u63A5 USB \u8BBE\u5907" } });
        const resTcp = await controller.adb.switchUsbToWireless(serial, typeof body.port === "number" ? body.port : 5555);
        await controller.adb.listDevices(true);
        return sendJson(res, 200, { ok: true, ...resTcp, state: controller.getState() });
      }
      if (path === `${PREFIX}/api/shizuku-tcpip` && req.method === "POST") {
        const body = await readJsonBody(req);
        const out = await controller.triggerPhoneShizukuWirelessAdb(typeof body.port === "number" ? body.port : 5555);
        return sendJson(res, out.ok ? 200 : 400, out);
      }
      if (path === `${PREFIX}/api/tool-scope` && req.method === "POST") {
        const body = await readJsonBody(req);
        const scope = body.scope === "collaborate" ? "collaborate" : "phone-only";
        controller.setToolScope(scope);
        return sendJson(res, 200, { ok: true, toolScope: scope, state: controller.getState() });
      }
      if (path === `${PREFIX}/api/control-mode` && req.method === "POST") {
        const body = await readJsonBody(req);
        const mode = body.mode === "takeover" ? "takeover" : "view-only";
        controller.setControlMode(mode);
        return sendJson(res, 200, { ok: true, controlMode: mode });
      }
      if (path === `${PREFIX}/api/quality-mode` && req.method === "POST") {
        const body = await readJsonBody(req);
        const allowed = ["auto", "ultra", "balanced", "low-bandwidth", "snapshot"];
        const mode = allowed.includes(body.mode) ? body.mode : "auto";
        const streamState = controller.setQualityMode(mode);
        return sendJson(res, 200, { ok: true, streamState });
      }
      if (path === `${PREFIX}/api/display` && req.method === "POST") {
        const body = await readJsonBody(req);
        const displayId = Number(body.displayId ?? 0);
        await controller.setActiveDisplay(Number.isInteger(displayId) && displayId >= 0 ? displayId : 0);
        return sendJson(res, 200, { ok: true, activeDisplayId: controller.getState().activeDisplayId });
      }
      if (path === `${PREFIX}/api/launch-dsh-go` && req.method === "POST") {
        const serial = controller.getState().activeSerial;
        if (!serial) return sendJson(res, 400, { error: { code: "no_device", message: "\u672A\u8FDE\u63A5 ADB \u8BBE\u5907" } });
        const out = await controller.adb.launchDshGo(serial);
        return sendJson(res, 200, { ok: true, output: out });
      }
      if (path === `${PREFIX}/api/unpair` && req.method === "POST") {
        const body = await readJsonBody(req);
        const state = await controller.unpairCurrent(
          body.revokeOnPhone !== false,
          typeof body.bridgeInstanceId === "string" ? body.bridgeInstanceId : void 0
        );
        return sendJson(res, 200, state);
      }
      if (path === `${PREFIX}/api/screenshot.png` && req.method === "GET") {
        const dParam = url.searchParams.get("displayId");
        const shot = await controller.capturePhoneScreenshot(dParam !== null ? Number(dParam) : void 0);
        const imgBuf = Buffer.from(shot.base64Data || shot.base64Png, "base64");
        res.writeHead(200, {
          "content-type": shot.mimeType || "image/png",
          "cache-control": "no-store",
          "content-length": imgBuf.byteLength
        });
        res.end(imgBuf);
        return;
      }
      sendJson(res, 404, { error: { code: "not_found", message: `Unknown route: ${path}` } });
    } catch (err) {
      sendJson(res, 400, {
        error: { code: "request_failed", message: err instanceof Error ? err.message : String(err) }
      });
    }
  };
  const attachWebServer = (webServer) => {
    disposers.push(webServer.register({ kind: "prefix", path: PREFIX, handler: handleHttp }));
    disposers.push(
      webServer.registerUpgrade({
        path: WS_PATH,
        handler: (req, socket, head) => {
          const rejection = checkGuard(req);
          if (rejection !== void 0) {
            socket.end(`HTTP/1.1 ${rejection} ${STATUS_CODES[rejection] || "Rejected"}\r
Connection: close\r
Content-Length: 0\r
\r
`);
            return;
          }
          wss.handleUpgrade(req, socket, head, (ws) => {
            wss.emit("connection", ws, req);
          });
        }
      })
    );
  };
  if (typeof ctx.inject === "function") {
    ctx.inject(["webServer"], (scoped) => {
      if (scoped.webServer) attachWebServer(scoped.webServer);
    });
  } else {
    const ws = ctx.get?.("webServer");
    if (ws) attachWebServer(ws);
  }
  const dispose = () => {
    controller.off("state", broadcastState);
    controller.off("frame", broadcastFrame);
    for (const ws of clients) {
      try {
        ws.close();
      } catch {
      }
    }
    clients.clear();
    wss.close();
    for (const d of disposers) {
      try {
        d();
      } catch {
      }
    }
    disposers.length = 0;
  };
  ctx.effect?.(() => dispose, "dsh-plugin-go-bridge-pc: web routes");
  return { handleHttp, dispose };
}

// src/host/preset-tools.ts
function getCollaborationPlugins() {
  return [
    { pkg: "@deepseek-ai/dsh-tool-fs", config: { applyPatch: false } },
    { pkg: "@deepseek-ai/dsh-tool-fs-search", config: { sampleOverCapGlobResults: false } },
    {
      pkg: process.platform === "win32" ? "@deepseek-ai/dsh-tool-pwsh" : "@deepseek-ai/dsh-tool-bash",
      config: {}
    },
    { pkg: "@deepseek-ai/dsh-tool-web", config: { fetch: true, searchTimeoutMs: 6e4 } }
  ];
}
function disposeHandle(handle) {
  if (!handle) return;
  if (typeof handle === "function") {
    handle();
  } else if (typeof handle.dispose === "function") {
    handle.dispose();
  }
}
function mountPresetToolsForController(ctx, controller) {
  const toolOpts = controller.getToolOptions?.() ?? { prefix: "dshgo__" };
  const registrar = new RemoteToolRegistrar(ctx, controller, toolOpts);
  let disposed = false;
  let lastToolSig = "";
  let lastPromptKey = "";
  let mountedScope = null;
  let syncSeq = 0;
  let collabHandles = [];
  const emitToolsChange = () => {
    try {
      ctx.root?.emit?.("tools/change");
    } catch {
    }
    try {
      ctx.emit?.("tools/change");
    } catch {
    }
  };
  const disposeCollaboration = () => {
    if (collabHandles.length === 0) return;
    for (const h of collabHandles) {
      try {
        disposeHandle(h);
      } catch {
      }
    }
    collabHandles = [];
    emitToolsChange();
  };
  const syncPhoneTools = () => {
    if (disposed) return;
    const authorized = controller.isAuthorized();
    const tools = authorized ? controller.getPhoneTools() : [];
    const sig = `${authorized ? "1" : "0"}:${tools.map((t) => `${t.name}:${t.description}`).join("|")}`;
    const promptKey = `${controller.getToolScope()}:${controller.getControlMode()}`;
    if (sig !== lastToolSig) {
      lastToolSig = sig;
      lastPromptKey = promptKey;
      registrar.syncPhoneTools(tools, authorized);
    } else if (promptKey !== lastPromptKey) {
      lastPromptKey = promptKey;
      registrar.refreshSystemPrompt();
    }
  };
  const syncCollaboration = async () => {
    if (disposed) return;
    const desired = controller.getToolScope();
    if (desired === mountedScope) return;
    const mySeq = ++syncSeq;
    if (desired === "phone-only") {
      mountedScope = "phone-only";
      disposeCollaboration();
      return;
    }
    mountedScope = "collaborate";
    const loader = ctx.loader ?? ctx.get?.("loader");
    if (!loader || typeof loader.import !== "function" || typeof ctx.plugin !== "function") {
      return;
    }
    const loaded = [];
    for (const spec of getCollaborationPlugins()) {
      try {
        const mod = await loader.import(spec.pkg);
        if (disposed || mySeq !== syncSeq || controller.getToolScope() !== "collaborate") {
          return;
        }
        const plugin = mod?.default ?? mod;
        if (plugin) loaded.push({ plugin, config: spec.config });
      } catch (err) {
        ctx.logger?.warn?.(`dsh-go-preset-tools: unable to import ${spec.pkg}:`, err);
      }
    }
    if (disposed || mySeq !== syncSeq || controller.getToolScope() !== "collaborate") {
      return;
    }
    disposeCollaboration();
    for (const item of loaded) {
      try {
        const handle = ctx.plugin(item.plugin, item.config);
        if (handle) collabHandles.push(handle);
      } catch (err) {
        ctx.logger?.warn?.("dsh-go-preset-tools: unable to mount collaboration plugin:", err);
      }
    }
    emitToolsChange();
  };
  let syncChain = Promise.resolve();
  const enqueueSync = () => {
    syncChain = syncChain.then(async () => {
      syncPhoneTools();
      await syncCollaboration();
    });
    return syncChain;
  };
  const onSyncEvent = () => {
    void enqueueSync();
  };
  registrar.attach(() => {
    lastToolSig = "";
    void enqueueSync();
  });
  controller.on("tool-scope-change", onSyncEvent);
  controller.on("tools-updated", onSyncEvent);
  controller.on("state", onSyncEvent);
  void enqueueSync();
  const dispose = () => {
    disposed = true;
    syncSeq++;
    controller.off("tool-scope-change", onSyncEvent);
    controller.off("tools-updated", onSyncEvent);
    controller.off("state", onSyncEvent);
    disposeCollaboration();
    registrar.dispose();
  };
  ctx.effect?.(() => dispose, "dsh-go-preset-tools: scoped registrar");
  return { registrar, syncNow: enqueueSync, dispose };
}

// src/host/index.ts
var name = "dsh-plugin-go-bridge-pc";
function apply(ctx, config = {}) {
  const controller = new PcBridgeController(ctx, config);
  ctx.provide?.("dshGoBridge", controller);
  const webRoutes = mountPcBridgeWebRoutes(ctx, controller);
  const phoneLlm = mountPhoneLlmAdapter(ctx, controller);
  controller.start();
  ctx.effect?.(() => () => {
    phoneLlm.dispose();
    webRoutes.dispose();
    void controller.stop();
  }, "dsh-plugin-go-bridge-pc: controller");
  return { controller, webRoutes, phoneLlm };
}
export {
  DEFAULT_PHONE_CONTEXT_WINDOW,
  DEFAULT_PHONE_LLM_MODEL,
  PHONE_LLM_PROVIDER_ID,
  PHONE_LLM_PROVIDER_NAME,
  PcBridgeController,
  PhoneLlmAdapter,
  RemoteToolRegistrar,
  apply,
  encodeBinaryVideoFrame,
  filterAndProjectPhoneTools,
  mountPcBridgeWebRoutes,
  mountPhoneLlmAdapter,
  mountPresetToolsForController,
  name
};
