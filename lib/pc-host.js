// src/host/pc-bridge-service.ts
import { createHash as createHash2 } from "node:crypto";
import { EventEmitter as EventEmitter6 } from "node:events";
import { createWriteStream, existsSync as existsSync4, mkdirSync as mkdirSync3, readFileSync as readFileSync2, renameSync as renameSync2, rmSync, writeFileSync as writeFileSync3 } from "node:fs";
import http2 from "node:http";
import https from "node:https";
import { homedir as homedir2 } from "node:os";
import { dirname as dirname2, join as join3, resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import tls from "node:tls";

// ../bridge-core/dist/types.js
function normalizeAudioOutputMode(raw, fallback = "phone-only") {
  if (raw === "phone-only" || raw === "pc-only" || raw === "both" || raw === "mute-all")
    return raw;
  return fallback;
}
var SCRCPY_QUALITY_PROFILES = {
  high: {
    id: "high",
    label: "\u9AD8\u6E05 60fps",
    shortLabel: "60fps",
    maxSize: 1080,
    maxFps: 60,
    bitRate: 6e6
  },
  balanced: {
    id: "balanced",
    label: "\u6D41\u7545 30fps",
    shortLabel: "30fps",
    maxSize: 720,
    maxFps: 30,
    bitRate: 25e5
  },
  low: {
    id: "low",
    label: "\u7701\u6D41 15fps",
    shortLabel: "15fps",
    maxSize: 540,
    maxFps: 15,
    bitRate: 1e6
  }
};
function normalizeQualityPreset(raw, fallback = "balanced") {
  if (raw === "high" || raw === "ultra" || raw === "60fps")
    return "high";
  if (raw === "balanced" || raw === "auto" || raw === "30fps")
    return "balanced";
  if (raw === "low" || raw === "low-bandwidth" || raw === "15fps")
    return "low";
  return fallback;
}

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

// ../bridge-core/dist/connection/adb-mdns.js
function parseAdbMdnsServices(output) {
  const results = [];
  const seen = /* @__PURE__ */ new Set();
  for (const rawLine of output.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("List of discovered") || line.startsWith("*"))
      continue;
    const parts = line.split(/\s+/);
    if (parts.length < 3)
      continue;
    const instanceName = parts[0];
    const serviceType = parts[1].replace(/\.$/, "");
    const rawEndpoint = parts[2];
    const parsedEndpoint = parseEndpointHostPort(rawEndpoint);
    if (!parsedEndpoint)
      continue;
    const kind = serviceType.includes("_adb-tls-connect.") ? "connect" : serviceType.includes("_adb-tls-pairing.") ? "pairing" : "other";
    const dedupeKey = `${kind}:${parsedEndpoint.endpoint}`;
    if (seen.has(dedupeKey))
      continue;
    seen.add(dedupeKey);
    results.push({
      instanceName,
      serviceType,
      host: parsedEndpoint.host,
      port: parsedEndpoint.port,
      endpoint: parsedEndpoint.endpoint,
      kind
    });
  }
  return results;
}
function parseEndpointHostPort(raw) {
  const trimmed = raw.trim();
  if (!trimmed)
    return null;
  if (trimmed.startsWith("[")) {
    const closeIdx = trimmed.indexOf("]");
    if (closeIdx <= 1)
      return null;
    const host2 = trimmed.slice(1, closeIdx);
    const rest = trimmed.slice(closeIdx + 1);
    if (!rest.startsWith(":"))
      return null;
    const port2 = Number(rest.slice(1));
    if (!Number.isInteger(port2) || port2 <= 0 || port2 > 65535)
      return null;
    return { host: host2, port: port2, endpoint: `[${host2}]:${port2}` };
  }
  const colonIdx = trimmed.lastIndexOf(":");
  if (colonIdx <= 0)
    return null;
  const host = trimmed.slice(0, colonIdx);
  const port = Number(trimmed.slice(colonIdx + 1));
  if (!host || !Number.isInteger(port) || port <= 0 || port > 65535)
    return null;
  return { host, port, endpoint: `${host}:${port}` };
}
async function discoverMdnsConnectEndpoints(source, options = {}) {
  const waitMs = Math.max(0, options.waitMs ?? 0);
  const pollIntervalMs = Math.max(100, options.pollIntervalMs ?? 350);
  const deadline = Date.now() + waitMs;
  const preferredHost = options.preferredHost?.trim();
  const serialHint = options.serialHint?.trim().toLowerCase();
  const score = (svc) => {
    let s = 0;
    if (preferredHost && svc.host === preferredHost)
      s += 100;
    if (serialHint && svc.instanceName.toLowerCase().includes(serialHint))
      s += 50;
    if (/^\d+\.\d+\.\d+\.\d+$/.test(svc.host))
      s += 10;
    return s;
  };
  while (true) {
    let services = [];
    try {
      services = (await source.listMdnsServices()).filter((s) => s.kind === "connect");
    } catch {
      services = [];
    }
    if (services.length > 0) {
      services.sort((a, b) => score(b) - score(a));
      if (!preferredHost || services.some((s) => s.host === preferredHost) || Date.now() >= deadline) {
        return services;
      }
    }
    if (Date.now() >= deadline) {
      return services;
    }
    await new Promise((r) => setTimeout(r, Math.min(pollIntervalMs, Math.max(50, deadline - Date.now()))));
  }
}

// ../bridge-core/dist/connection/adb-manager.js
import { execFile } from "node:child_process";
import { EventEmitter } from "node:events";
import { existsSync } from "node:fs";
import net from "node:net";
import { promisify } from "node:util";
import { Adb, AdbServerClient } from "@yume-chan/adb";
import { AdbServerNodeTcpConnector } from "@yume-chan/adb-server-node-tcp";
var execFileAsync = promisify(execFile);
function resolveAdbBinary(customPath) {
  if (customPath && existsSync(customPath))
    return customPath;
  const candidates = process.platform === "win32" ? [
    "C:\\platform-tools\\adb.exe",
    process.env.ANDROID_HOME ? `${process.env.ANDROID_HOME}\\platform-tools\\adb.exe` : "",
    process.env.LOCALAPPDATA ? `${process.env.LOCALAPPDATA}\\Android\\Sdk\\platform-tools\\adb.exe` : "",
    "adb.exe"
  ] : ["adb"];
  for (const candidate of candidates) {
    if (candidate && (candidate === "adb" || candidate === "adb.exe" || existsSync(candidate))) {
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
var AdbManager = class extends EventEmitter {
  adbBin;
  adbHost;
  adbPort;
  serverClient;
  forwards = /* @__PURE__ */ new Map();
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
            [
              'echo "REL=$(getprop ro.build.version.release)"',
              'echo "SDK=$(getprop ro.build.version.sdk)"',
              'echo "SER=$(getprop ro.serialno)"',
              'echo "AID=$(settings get secure android_id 2>/dev/null)"',
              'echo "BAT=$(dumpsys battery 2>/dev/null | grep -m1 level)"',
              'echo "IP=$(ip -f inet addr show wlan0 2>/dev/null | grep -m1 inet)"'
            ].join("; ")
          ], 5e3);
          for (const line of info.split(/\r?\n/)) {
            const l = line.trim();
            if (l.startsWith("REL=")) {
              const v = l.slice(4).trim();
              if (v)
                dev.androidVersion = v;
            } else if (l.startsWith("SDK=")) {
              const sdk = Number(l.slice(4).trim());
              if (Number.isInteger(sdk) && sdk > 0)
                dev.apiLevel = sdk;
            } else if (l.startsWith("SER=")) {
              const v = l.slice(4).trim();
              if (v && v !== "unknown")
                dev.roSerial = v;
            } else if (l.startsWith("AID=")) {
              const v = l.slice(4).trim();
              if (v && v !== "null")
                dev.androidId = v;
            } else if (l.startsWith("BAT=")) {
              const m = l.match(/level:\s*(\d+)/i);
              if (m)
                dev.batteryLevel = Number(m[1]);
            } else if (l.startsWith("IP=")) {
              const m = l.match(/inet\s+(\d+\.\d+\.\d+\.\d+)\//);
              if (m)
                dev.wlanIp = m[1];
            }
          }
        } catch {
        }
      }));
    }
    this.devices = parsed;
    return parsed;
  }
  getCachedDevices() {
    return [...this.devices];
  }
  /** Query `adb mdns services` to discover Android 11+ dynamic wireless debugging ports. */
  async listMdnsServices() {
    await this.ensureServer();
    try {
      const out = await this.execAdb(["mdns", "services"], 5e3);
      return parseAdbMdnsServices(out);
    } catch {
      return [];
    }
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
      throw new Error(out.trim() || "ADB \u65E0\u7EBF\u8C03\u8BD5\u914D\u5BF9\u5931\u8D25");
    }
    return out.trim();
  }
  /** Connect to wireless ADB endpoint (`ip:port`). */
  async connectEndpoint(hostPort) {
    await this.ensureServer();
    const target = hostPort.includes(":") ? hostPort.trim() : `${hostPort.trim()}:5555`;
    const out = await this.execAdb(["connect", target], 1e4);
    if (/cannot connect|unable to connect|failed/i.test(out) && !/connected to/i.test(out)) {
      throw new Error(out.trim() || `\u65E0\u6CD5\u8FDE\u63A5 ADB \u7AEF\u70B9 ${target}`);
    }
    return out.trim();
  }
  async disconnectEndpoint(hostPort) {
    await this.ensureServer();
    return (await this.execAdb(["disconnect", hostPort.trim()], 6e3)).trim();
  }
  /** Enable ADB TCP/IP (default 5555) on a USB-connected phone and return its Wi-Fi endpoint. */
  async switchUsbToWireless(serial, port = 5555) {
    await this.ensureServer();
    const ipOut = await this.execAdb(["-s", serial, "shell", "ip -f inet addr show wlan0"], 5e3);
    const match = ipOut.match(/inet\s+(\d+\.\d+\.\d+\.\d+)\//);
    if (!match) {
      throw new Error("\u672A\u68C0\u6D4B\u5230\u624B\u673A Wi-Fi (wlan0) IP \u5730\u5740\uFF0C\u8BF7\u786E\u8BA4\u624B\u673A\u4E0E\u7535\u8111\u8FDE\u63A5\u540C\u4E00 Wi-Fi");
    }
    const wlanIp = match[1];
    await this.execAdb(["-s", serial, "tcpip", String(port)], 1e4);
    await new Promise((r) => setTimeout(r, 1200));
    const endpoint = `${wlanIp}:${port}`;
    const output = await this.connectEndpoint(endpoint);
    return { wlanIp, endpoint, output };
  }
  /** List all active `adb forward` mappings currently held by the ADB server. */
  async listForwards(serial) {
    await this.ensureServer();
    try {
      const args = serial ? ["-s", serial, "forward", "--list"] : ["forward", "--list"];
      const out = await this.execAdb(args, 5e3);
      const list = [];
      for (const line of out.split(/\r?\n/)) {
        const parts = line.trim().split(/\s+/);
        if (parts.length < 3)
          continue;
        const [devSerial, localSpec, remoteSpec] = parts;
        const localMatch = /^tcp:(\d+)$/.exec(localSpec);
        const remoteMatch = /^tcp:(\d+)$/.exec(remoteSpec);
        if (!localMatch || !remoteMatch)
          continue;
        if (serial && devSerial !== serial)
          continue;
        list.push({
          serial: devSerial,
          localPort: Number(localMatch[1]),
          remotePort: Number(remoteMatch[1])
        });
      }
      return list;
    } catch {
      return [];
    }
  }
  /** Remove all existing forwards for `(serial, remotePort)` except an optional `keepLocalPort`. */
  async removeForwardsForRemotePort(serial, remotePort, keepLocalPort) {
    const active = await this.listForwards(serial);
    let removed = 0;
    for (const m of active) {
      if (m.remotePort !== remotePort)
        continue;
      if (keepLocalPort !== void 0 && m.localPort === keepLocalPort)
        continue;
      try {
        await this.execAdb(["-s", serial, "forward", "--remove", `tcp:${m.localPort}`], 5e3);
        removed++;
      } catch {
      }
    }
    return removed;
  }
  async forwardPort(serial, remotePort, preferredLocalPort) {
    await this.ensureServer();
    const key = `${serial}:${remotePort}`;
    const liveForwards = (await this.listForwards(serial)).filter((m) => m.remotePort === remotePort);
    const existing = this.forwards.get(key);
    if (existing && (!preferredLocalPort || existing.localPort === preferredLocalPort)) {
      await this.removeForwardsForRemotePort(serial, remotePort, existing.localPort);
      try {
        await this.execAdb(["-s", serial, "forward", `tcp:${existing.localPort}`, `tcp:${remotePort}`], 6e3);
        return existing;
      } catch {
        this.forwards.delete(key);
      }
    }
    if (!preferredLocalPort && liveForwards.length > 0) {
      const reuse = liveForwards[0];
      await this.removeForwardsForRemotePort(serial, remotePort, reuse.localPort);
      this.forwards.set(key, reuse);
      return reuse;
    }
    await this.removeForwardsForRemotePort(serial, remotePort);
    const localPort = preferredLocalPort ?? await allocateLocalPort();
    await this.execAdb(["-s", serial, "forward", `tcp:${localPort}`, `tcp:${remotePort}`], 6e3);
    const mapping = { serial, localPort, remotePort };
    this.forwards.set(key, mapping);
    return mapping;
  }
  async removeForward(serial, remotePort) {
    const key = `${serial}:${remotePort}`;
    const existing = this.forwards.get(key);
    this.forwards.delete(key);
    if (existing) {
      try {
        await this.execAdb(["-s", serial, "forward", "--remove", `tcp:${existing.localPort}`], 5e3);
      } catch {
      }
    }
    await this.removeForwardsForRemotePort(serial, remotePort);
  }
  async cleanupAllTunnels() {
    for (const m of [...this.forwards.values()]) {
      await this.removeForward(m.serial, m.remotePort);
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

// ../bridge-core/dist/connection/connection-supervisor.js
import { EventEmitter as EventEmitter3 } from "node:events";
import { hostname } from "node:os";

// ../bridge-core/dist/transport/bridge-client.js
import { EventEmitter as EventEmitter2 } from "node:events";
import http from "node:http";
import { StringDecoder } from "node:string_decoder";
import WebSocket from "ws";
var RETRYABLE_NET_CODES = /* @__PURE__ */ new Set([
  "ECONNRESET",
  "ECONNREFUSED",
  "ETIMEDOUT",
  "EPIPE",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "network_error",
  "timeout"
]);
var BridgeHttpError = class extends Error {
  status;
  code;
  retryable;
  hint;
  constructor(status, code, message, retryable, hint) {
    super(message);
    this.name = "BridgeHttpError";
    this.status = status;
    this.code = code;
    this.retryable = retryable !== void 0 ? retryable : status === 0 || status === 502 || status === 503 || status === 504 || RETRYABLE_NET_CODES.has(code);
    this.hint = hint;
  }
  toStructured() {
    return {
      code: this.code,
      message: this.message,
      retryable: this.retryable,
      ...this.hint ? { hint: this.hint } : {}
    };
  }
};
var BridgeClient = class extends EventEmitter2 {
  host;
  _port;
  clientToken;
  onTunnelError;
  ws = null;
  closed = false;
  reconnectTimer = null;
  pingTimer = null;
  constructor(port, clientToken = null, options = {}) {
    super();
    this.host = options.host ?? "127.0.0.1";
    this._port = port;
    this.clientToken = clientToken;
    this.onTunnelError = options.onTunnelError;
  }
  get port() {
    return this._port;
  }
  get baseUrl() {
    return `http://${this.host}:${this._port}`;
  }
  updatePort(nextPort) {
    if (nextPort === this._port)
      return;
    this._port = nextPort;
    if (this.ws && !this.closed) {
      this.openEventSocket();
    }
  }
  setToken(token) {
    this.clientToken = token;
  }
  getToken() {
    return this.clientToken;
  }
  async getHealth(timeoutMs = 4500) {
    return this.requestJson("GET", "/bridge/v1/health", { timeoutMs, auth: false });
  }
  /** Loopback-only trusted one-click ADB pairing (no manual second code required). */
  async localPair(clientName, platform = process.platform, transport = "adb-usb") {
    const res = await this.requestJson("POST", "/bridge/v1/local-pair", {
      body: { clientName, platform, transport, trustConfirmed: true },
      auth: false,
      timeoutMs: 8e3
    });
    this.clientToken = res.clientToken;
    return res;
  }
  /** Legacy/fallback 8-character one-time code pairing. */
  async pair(code, clientName, platform = process.platform) {
    const res = await this.requestJson("POST", "/bridge/v1/pair", {
      body: { code, clientName, platform, transport: "adb" },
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
    return this.requestWithRetry(() => this.requestJson("GET", "/bridge/v1/tools", { auth: true, timeoutMs: 1e4 }), true);
  }
  async listSkills() {
    return this.requestWithRetry(() => this.requestJson("GET", "/bridge/v1/skills", { auth: true, timeoutMs: 1e4 }), true);
  }
  async getSkill(name2) {
    try {
      const res = await this.requestWithRetry(() => this.requestJson("GET", `/bridge/v1/skills/${encodeURIComponent(name2)}`, { auth: true, timeoutMs: 12e3 }), true);
      if (res && typeof res.skill === "object" && res.skill && typeof res.skill.content === "string") {
        return res.skill;
      }
      if (res && typeof res.name === "string" && typeof res.content === "string") {
        return res;
      }
      return null;
    } catch (err) {
      if (err instanceof BridgeHttpError && err.status === 404)
        return null;
      throw err;
    }
  }
  async readSkillResource(skillName, relPath) {
    return this.requestWithRetry(() => this.requestJson("GET", `/bridge/v1/skills/${encodeURIComponent(skillName)}/resource?path=${encodeURIComponent(relPath)}`, { auth: true, timeoutMs: 12e3 }), true);
  }
  async executeTool(name2, args, options = {}) {
    return this.requestWithRetry(() => this.requestJson("POST", "/bridge/v1/tools/execute", {
      body: {
        name: name2,
        args,
        callId: options.callId,
        ...options.sessionId ? { sessionId: options.sessionId } : {},
        ...options.runId ? { runId: options.runId } : {}
      },
      auth: true,
      signal: options.signal,
      timeoutMs: options.timeoutMs ?? 12e4
    }), Boolean(options.idempotent), options.signal);
  }
  /** Proactively notify phone `dsh-Go` that a control turn ended so its floating HUD overlay dismisses immediately. */
  async endPhoneRun(options = {}) {
    return this.requestJson("POST", "/bridge/v1/phone-run-end", {
      body: {
        completion: options.completion ?? "other",
        ...options.sessionId ? { sessionId: options.sessionId } : {},
        ...options.runId ? { runId: options.runId } : {}
      },
      auth: true,
      timeoutMs: 5e3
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
      throw new BridgeHttpError(401, "missing_token", "\u672A\u914D\u5BF9\uFF1A\u7F3A\u5C11\u6301\u4E45\u5316\u6388\u6743\u4EE4\u724C", false);
    }
    if (req.signal?.aborted) {
      throw new BridgeHttpError(0, "aborted", "Request aborted", false);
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
      httpReq?.destroy(new BridgeHttpError(0, "aborted", "Request aborted", false));
    };
    req.signal?.addEventListener("abort", onAbort, { once: true });
    try {
      const res = await new Promise((resolve2, reject) => {
        httpReq = http.request({
          host: this.host,
          port: this._port,
          method: "POST",
          path: "/bridge/v1/llm/stream",
          headers: {
            Host: `${this.host}:${this._port}`,
            Accept: "application/x-ndjson, application/json",
            Authorization: `Bearer ${this.clientToken}`,
            "Content-Type": "application/json; charset=utf-8",
            "Content-Length": String(payload.byteLength)
          }
        }, (incoming) => resolve2(incoming));
        httpReq.setTimeout(timeoutMs, () => {
          httpReq?.destroy(new BridgeHttpError(0, "ETIMEDOUT", "Request POST /bridge/v1/llm/stream timed out", true));
        });
        httpReq.on("error", (err) => {
          if (err instanceof BridgeHttpError)
            reject(err);
          else {
            const code = err.code || "network_error";
            reject(new BridgeHttpError(0, code, err.message, true));
          }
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
        throw new BridgeHttpError(status, code, message, errObj?.retryable, errObj?.hint);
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
  async pingWithHealth(timeoutMs = 3e3) {
    const t0 = performance.now();
    const health = await this.getHealth(timeoutMs);
    return {
      rttMs: Math.max(1, Math.round(performance.now() - t0)),
      health
    };
  }
  connectEvents() {
    this.closed = false;
    this.openEventSocket();
  }
  openEventSocket() {
    if (this.closed || !this.clientToken)
      return;
    this.clearEventSocket();
    const url = `ws://${this.host}:${this._port}/bridge/v1/events`;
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
        } else if (msg.type === "skills_changed") {
          this.emit("skills-changed", msg);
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
        this.reconnectTimer = setTimeout(() => this.openEventSocket(), 2500);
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
  }
  async requestWithRetry(fn, retryIdempotent, signal) {
    try {
      return await fn();
    } catch (err) {
      if (!retryIdempotent || signal?.aborted || !(err instanceof BridgeHttpError) || !err.retryable) {
        throw err;
      }
      if (this.onTunnelError) {
        const nextPort = await this.onTunnelError(err);
        if (typeof nextPort === "number" && nextPort > 0) {
          this.updatePort(nextPort);
        }
      } else {
        await new Promise((r) => setTimeout(r, 400));
      }
      if (signal?.aborted)
        throw err;
      return fn();
    }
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
  requestRaw(method, path, options = {}) {
    return new Promise((resolve2, reject) => {
      if (options.signal?.aborted) {
        reject(new BridgeHttpError(0, "aborted", "Request aborted", false));
        return;
      }
      const headers = {
        Host: `${this.host}:${this._port}`,
        Accept: options.accept ?? "application/json"
      };
      if (options.auth) {
        if (!this.clientToken) {
          reject(new BridgeHttpError(401, "missing_token", "\u672A\u914D\u5BF9\uFF1A\u7F3A\u5C11\u6301\u4E45\u5316\u6388\u6743\u4EE4\u724C", false));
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
        port: this._port,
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
          reject(new BridgeHttpError(status, code, message, errObj?.retryable, errObj?.hint));
        });
      });
      const onAbort = () => {
        req.destroy(new BridgeHttpError(0, "aborted", "Request aborted", false));
      };
      const cleanup = () => {
        options.signal?.removeEventListener("abort", onAbort);
      };
      options.signal?.addEventListener("abort", onAbort, { once: true });
      req.setTimeout(options.timeoutMs ?? 12e3, () => {
        req.destroy(new BridgeHttpError(0, "ETIMEDOUT", `Request ${method} ${path} timed out`, true));
      });
      req.on("error", (err) => {
        cleanup();
        if (err instanceof BridgeHttpError)
          reject(err);
        else {
          const code = err.code || "network_error";
          reject(new BridgeHttpError(0, code, err.message, true));
        }
      });
      if (payload)
        req.write(payload);
      req.end();
    });
  }
};

// ../bridge-core/dist/connection/connection-supervisor.js
var ConnectionSupervisor = class extends EventEmitter3 {
  adb;
  vault;
  remoteBridgePort;
  clientName;
  healthIntervalMs;
  reconnectBaseMs;
  reconnectMaxMs;
  createClientFn;
  _state = "unpaired";
  activeSerial = null;
  activeTransport = null;
  activeForward = null;
  activeClient = null;
  health = null;
  devices = [];
  mdnsServices = [];
  lastRttMs = null;
  statusDetail = null;
  errorMessage = null;
  started = false;
  manualDisconnected = false;
  probeInFlight = null;
  reconnectTimer = null;
  healthTimer = null;
  reconnectAttempt = 0;
  readyWaiters = /* @__PURE__ */ new Set();
  constructor(options) {
    super();
    this.adb = options.adb;
    this.vault = options.vault;
    this.remoteBridgePort = options.remoteBridgePort ?? 3089;
    this.clientName = options.clientName ?? `${hostname()} (DSH PC)`;
    this.healthIntervalMs = options.healthIntervalMs ?? 5e3;
    this.reconnectBaseMs = options.reconnectBaseMs ?? 1e3;
    this.reconnectMaxMs = options.reconnectMaxMs ?? 8e3;
    this.createClientFn = options.createClient ?? ((port, token, onTunnelError) => new BridgeClient(port, token, { onTunnelError }));
    if (this.vault.list().length > 0) {
      this._state = "connecting";
      this.statusDetail = "\u6B63\u5728\u81EA\u52A8\u91CD\u8FDE\u5DF2\u914D\u5BF9\u624B\u673A\u2026";
    }
  }
  get state() {
    return this._state;
  }
  get client() {
    return this._state === "ready" ? this.activeClient : null;
  }
  get serial() {
    return this.activeSerial;
  }
  getSnapshot() {
    return {
      state: this._state,
      activeSerial: this.activeSerial,
      activeTransport: this.activeTransport,
      localBridgePort: this.activeForward?.localPort ?? null,
      health: this.health,
      devices: [...this.devices],
      mdnsServices: [...this.mdnsServices],
      pairedDevices: this.vault.list(),
      lastRttMs: this.lastRttMs,
      statusDetail: this.statusDetail,
      errorMessage: this.errorMessage
    };
  }
  start() {
    if (this.started)
      return;
    this.started = true;
    void this.refreshDiscovery();
    if (this.vault.list().length > 0) {
      this.setState("connecting", "\u6B63\u5728\u5BFB\u627E\u5DF2\u914D\u5BF9\u8BBE\u5907\u2026");
      void this.probeAndConnectOnce();
    } else {
      this.setState("unpaired", null);
      this.scheduleNextTick(3500);
    }
  }
  async stop() {
    this.started = false;
    this.clearTimers();
    this.rejectReadyWaiters(new Error("ConnectionSupervisor stopped"));
    await this.teardownActiveLink();
    await this.adb.cleanupAllTunnels();
  }
  /**
   * Wait until the ADB + forward tunnel + authorized BridgeClient is `ready`.
   * Used by `ReliableToolBus` so transient disconnects recover transparently.
   */
  waitUntilReady(timeoutMs = 8e3) {
    if (this._state === "ready" && this.activeClient) {
      return Promise.resolve(this.activeClient);
    }
    if (this._state === "unpaired") {
      return Promise.reject(new BridgeHttpError(401, "not_paired", "\u5C1A\u672A\u914D\u5BF9\u624B\u673A\uFF0C\u8BF7\u5148\u5728\u53F3\u4FA7\u9762\u677F\u5B8C\u6210\u9996\u6B21\u914D\u5BF9", false));
    }
    if (this._state === "revoked") {
      return Promise.reject(new BridgeHttpError(401, "token_revoked", "\u624B\u673A\u7AEF\u5DF2\u64A4\u9500\u6388\u6743\uFF0C\u8BF7\u91CD\u65B0\u914D\u5BF9", false));
    }
    if (this._state === "disconnected" || this.manualDisconnected) {
      return Promise.reject(new BridgeHttpError(503, "manual_disconnected", "\u5F53\u524D\u5DF2\u624B\u52A8\u65AD\u5F00\u624B\u673A\u8FDE\u63A5\uFF0C\u8BF7\u5148\u5728\u53F3\u4FA7\u9762\u677F\u6216\u8BBE\u7F6E\u9875\u70B9\u51FB\u300C\u8FDE\u63A5\u624B\u673A\u300D", false));
    }
    void this.probeAndConnectOnce();
    return new Promise((resolve2, reject) => {
      const waiter = {
        resolve: resolve2,
        reject,
        timer: setTimeout(() => {
          this.readyWaiters.delete(waiter);
          reject(new BridgeHttpError(503, "reconnect_timeout", `\u7B49\u5F85\u624B\u673A\u91CD\u8FDE\u8D85\u65F6 (${timeoutMs}ms)\uFF0C\u8BF7\u68C0\u67E5\u624B\u673A Wi-Fi \u6216 USB \u8FDE\u63A5`, true, "\u786E\u4FDD\u624B\u673A dsh-Go \u6B63\u5728\u8FD0\u884C\u4E14\u4E0E\u7535\u8111\u5728\u540C\u4E00\u7F51\u7EDC\u6216\u5DF2\u63D2 USB"));
        }, timeoutMs)
      };
      waiter.timer.unref?.();
      this.readyWaiters.add(waiter);
    });
  }
  /** Refresh visible USB/wireless ADB devices and mDNS services (for onboarding UI). */
  async refreshDiscovery() {
    try {
      this.devices = await this.adb.listDevices(true);
    } catch {
      this.devices = [];
    }
    try {
      this.mdnsServices = await this.adb.listMdnsServices();
    } catch {
      this.mdnsServices = [];
    }
    this.emitState();
    return { devices: this.devices, mdnsServices: this.mdnsServices };
  }
  /**
   * Mode A: One-click USB pairing (+ optional `adb tcpip 5555` so unplugging switches to Wi-Fi seamlessly).
   */
  async pairUsbDevice(serial, options = {}) {
    this.manualDisconnected = false;
    this.clearTimers();
    await this.refreshDiscovery();
    const targetDev = (serial ? this.devices.find((d) => d.serial === serial && d.state === "device") : void 0) ?? this.devices.find((d) => d.state === "device" && d.transport === "usb") ?? this.devices.find((d) => d.state === "device");
    if (!targetDev) {
      this.errorMessage = "\u672A\u68C0\u6D4B\u5230\u5DF2\u5F00\u542F USB \u8C03\u8BD5\u7684\u624B\u673A\uFF0C\u8BF7\u63D2\u4E0A\u6570\u636E\u7EBF\u5E76\u5728\u624B\u673A\u4E0A\u70B9\u51FB\u300C\u5141\u8BB8 USB \u8C03\u8BD5\u300D";
      this.emitState();
      throw new Error(this.errorMessage);
    }
    this.setState("connecting", `\u6B63\u5728\u901A\u8FC7 USB \u914D\u5BF9 ${targetDev.model || targetDev.serial}\u2026`);
    this.errorMessage = null;
    let wirelessEndpoint;
    let wlanIp = targetDev.wlanIp;
    try {
      await this.attachAndAuthorize(targetDev, {
        allowLocalPair: true,
        fallbackCode: options.fallbackCode
      });
      if (options.enableWireless !== false && targetDev.transport === "usb") {
        try {
          const switched = await this.adb.switchUsbToWireless(targetDev.serial, options.tcpipPort ?? 5555);
          wlanIp = switched.wlanIp;
          wirelessEndpoint = switched.endpoint;
          if (this.health?.bridgeInstanceId) {
            this.vault.updateMetadata(this.health.bridgeInstanceId, {
              lastWlanIp: wlanIp,
              lastWirelessEndpoint: wirelessEndpoint
            });
          }
          this.statusDetail = `\u5DF2\u914D\u5BF9\u5E76\u5F00\u542F\u65E0\u7EBF\u6A21\u5F0F (${wirelessEndpoint})\uFF0C\u62D4\u7EBF\u53EF\u81EA\u52A8\u7EED\u8FDE`;
          this.emitState();
        } catch {
        }
      }
      return this.getSnapshot();
    } catch (err) {
      this.errorMessage = err instanceof Error ? err.message : String(err);
      if (this.vault.list().length === 0) {
        this.setState("unpaired", null);
      } else {
        this.setState("connecting", "\u914D\u5BF9\u672A\u5B8C\u6210\uFF0C\u7B49\u5F85\u91CD\u8BD5\u2026");
        this.scheduleReconnect();
      }
      throw err;
    }
  }
  /**
   * Mode B: One-step Android 11+ wireless debugging pairing.
   * User enters ONLY `IP:pairPort` + `6-digit code` once:
   *   1. `adb pair <pairAddress> <pairingCode>`
   *   2. Auto-discover `_adb-tls-connect._tcp` via `adb mdns services` (zero second port input!)
   *   3. `adb connect <endpoint>`
   *   4. `adb forward` -> `POST /bridge/v1/local-pair` -> `ready`
   */
  async pairWirelessOneStep(pairAddress, pairingCode, options = {}) {
    const cleanPairAddr = pairAddress.trim();
    const cleanCode = pairingCode.trim();
    if (!cleanPairAddr || !cleanCode) {
      throw new Error("\u8BF7\u586B\u5199\u65E0\u7EBF\u8C03\u8BD5\u914D\u5BF9\u5730\u5740 (IP:\u7AEF\u53E3) \u4E0E 6 \u4F4D\u914D\u5BF9\u7801");
    }
    this.manualDisconnected = false;
    this.clearTimers();
    this.errorMessage = null;
    this.setState("connecting", "\u6B63\u5728\u6267\u884C Android \u65E0\u7EBF\u8C03\u8BD5\u914D\u5BF9\u2026");
    try {
      await this.adb.pairWireless(cleanPairAddr, cleanCode);
      let connectTarget = options.connectAddress?.trim() || "";
      if (!connectTarget) {
        this.statusDetail = "\u914D\u5BF9\u6210\u529F\uFF0C\u6B63\u5728\u901A\u8FC7 mDNS \u81EA\u52A8\u53D1\u73B0\u8FDE\u63A5\u7AEF\u53E3\u2026";
        this.emitState();
        const parsedPair = parseEndpointHostPort(cleanPairAddr);
        const discovered = await discoverMdnsConnectEndpoints(this.adb, {
          preferredHost: parsedPair?.host,
          waitMs: 4500,
          pollIntervalMs: 300
        });
        this.mdnsServices = discovered;
        connectTarget = discovered[0]?.endpoint || "";
      }
      if (!connectTarget) {
        throw new Error("\u65E0\u7EBF\u8C03\u8BD5\u914D\u5BF9\u5DF2\u6210\u529F\uFF0C\u4F46\u672A\u81EA\u52A8\u53D1\u73B0\u8FDE\u63A5\u7AEF\u53E3\uFF1B\u8BF7\u786E\u8BA4\u624B\u673A\u300C\u65E0\u7EBF\u8C03\u8BD5\u300D\u4FDD\u6301\u5F00\u542F\u5E76\u91CD\u8BD5");
      }
      this.statusDetail = `\u6B63\u5728\u8FDE\u63A5 ${connectTarget}\u2026`;
      this.emitState();
      await this.adb.connectEndpoint(connectTarget);
      await this.refreshDiscovery();
      const matchedDev = this.devices.find((d) => d.serial === connectTarget && d.state === "device") ?? this.devices.find((d) => d.state === "device" && d.transport === "wireless");
      if (!matchedDev) {
        throw new Error(`\u5DF2\u8FDE\u63A5 ${connectTarget}\uFF0C\u4F46 ADB \u8BBE\u5907\u5C1A\u672A\u5C31\u7EEA`);
      }
      await this.attachAndAuthorize(matchedDev, {
        allowLocalPair: true,
        fallbackCode: options.fallbackCode
      });
      return this.getSnapshot();
    } catch (err) {
      this.errorMessage = err instanceof Error ? err.message : String(err);
      if (this.vault.list().length === 0) {
        this.setState("unpaired", null);
      } else {
        this.setState("connecting", "\u7B49\u5F85\u91CD\u65B0\u8FDE\u63A5\u2026");
        this.scheduleReconnect();
      }
      throw err;
    }
  }
  /** Explicitly connect (resumes from manual disconnect and triggers immediate probe). */
  async connect() {
    this.manualDisconnected = false;
    this.reconnectAttempt = 0;
    this.errorMessage = null;
    if (this.vault.list().length === 0) {
      await this.refreshDiscovery();
      this.setState("unpaired", null);
      return false;
    }
    this.setState("connecting", "\u6B63\u5728\u8FDE\u63A5\u5DF2\u914D\u5BF9\u624B\u673A\u2026");
    return this.probeAndConnectOnce();
  }
  /** Explicitly disconnect while preserving saved pairing credentials and pausing auto-reconnect. */
  async disconnect() {
    this.manualDisconnected = true;
    this.clearTimers();
    this.rejectReadyWaiters(new BridgeHttpError(503, "manual_disconnected", "\u5DF2\u624B\u52A8\u65AD\u5F00\u624B\u673A\u8FDE\u63A5\uFF0C\u8BF7\u70B9\u51FB\u300C\u8FDE\u63A5\u624B\u673A\u300D\u6062\u590D", false));
    await this.teardownActiveLink();
    this.health = null;
    this.lastRttMs = null;
    this.errorMessage = null;
    if (this.vault.list().length === 0) {
      this.setState("unpaired", null);
    } else {
      this.setState("disconnected", "\u5DF2\u624B\u52A8\u65AD\u5F00\u8FDE\u63A5\uFF08\u914D\u5BF9\u6388\u6743\u5DF2\u4FDD\u7559\uFF09");
    }
    return this.getSnapshot();
  }
  /** Trigger an immediate reconnect probe (e.g., user clicked Refresh or Connect). */
  async triggerReconnect() {
    this.manualDisconnected = false;
    this.reconnectAttempt = 0;
    return this.probeAndConnectOnce();
  }
  /** Unpair a saved device (and optionally revoke its token on the phone). */
  async unpair(options = {}) {
    const activeId = this.health?.bridgeInstanceId;
    const targetId = options.bridgeInstanceId || activeId || this.vault.getPrimary()?.bridgeInstanceId;
    if (targetId) {
      const entry = this.vault.get(targetId);
      if (options.revokeOnPhone !== false && entry && this.activeClient && targetId === activeId) {
        try {
          await this.activeClient.revokeClient(entry.clientId);
        } catch {
        }
      }
      this.vault.remove(targetId);
    }
    if (!targetId || targetId === activeId) {
      this.manualDisconnected = false;
      await this.teardownActiveLink();
      this.health = null;
      this.errorMessage = null;
      if (this.vault.list().length === 0) {
        this.setState("unpaired", null);
      } else {
        this.setState("connecting", "\u6B63\u5728\u8FDE\u63A5\u5176\u4ED6\u5DF2\u914D\u5BF9\u8BBE\u5907\u2026");
        this.scheduleReconnect();
      }
    } else {
      this.emitState();
    }
    return this.getSnapshot();
  }
  /**
   * Single unified discovery & silent reconnect probe.
   * Priority:
   *   1. Online USB ADB device matching saved fingerprint
   *   2. Already-online wireless ADB device matching saved fingerprint
   *   3. `adb mdns services` (`_adb-tls-connect._tcp`) -> silent `adb connect`
   *   4. Saved `<lastWlanIp>:5555` -> silent `adb connect`
   */
  async probeAndConnectOnce() {
    if (this.probeInFlight)
      return this.probeInFlight;
    this.probeInFlight = this.runProbe().finally(() => {
      this.probeInFlight = null;
    });
    return this.probeInFlight;
  }
  async runProbe() {
    if (this.manualDisconnected) {
      return false;
    }
    const savedEntries = this.vault.list();
    if (savedEntries.length === 0) {
      if (this._state !== "revoked") {
        this.setState("unpaired", null);
      }
      await this.refreshDiscovery();
      if (this.started)
        this.scheduleNextTick(3500);
      return false;
    }
    if (this._state === "ready" && this.activeClient && this.activeSerial) {
      try {
        const { rttMs, health } = await this.activeClient.pingWithHealth(3e3);
        this.lastRttMs = rttMs;
        this.health = health;
        this.emit("health", { rttMs, health });
        this.emitState();
        return true;
      } catch (err) {
        if (err instanceof BridgeHttpError && err.status === 401) {
          this.handleTokenRevoked(this.health?.bridgeInstanceId);
          return false;
        }
        await this.teardownActiveLink();
        this.setState("connecting", "\u8FDE\u63A5\u4E2D\u65AD\uFF0C\u6B63\u5728\u81EA\u52A8\u6062\u590D\u2026");
      }
    } else if (this._state !== "revoked") {
      this.setState("connecting", "\u6B63\u5728\u81EA\u52A8\u91CD\u8FDE\u624B\u673A\u2026");
    } else {
      return false;
    }
    await this.refreshDiscovery();
    const onlineDevices = this.devices.filter((d) => d.state === "device");
    const usbCandidates = onlineDevices.filter((d) => d.transport === "usb");
    const matchedUsb = this.pickMatchingDevice(usbCandidates, savedEntries);
    if (matchedUsb) {
      if (await this.trySilentAttach(matchedUsb))
        return true;
    }
    const wirelessOnline = onlineDevices.filter((d) => d.transport !== "usb");
    const matchedWireless = this.pickMatchingDevice(wirelessOnline, savedEntries);
    if (matchedWireless) {
      if (await this.trySilentAttach(matchedWireless))
        return true;
    }
    const primary = this.vault.getPrimary();
    const mdnsConnects = await discoverMdnsConnectEndpoints(this.adb, {
      preferredHost: primary?.lastWlanIp,
      serialHint: primary?.roSerial ?? primary?.lastSerial,
      waitMs: 0
    });
    this.mdnsServices = mdnsConnects;
    for (const svc of mdnsConnects) {
      try {
        await this.adb.connectEndpoint(svc.endpoint);
        await this.refreshDiscovery();
        const dev = this.devices.find((d) => d.serial === svc.endpoint && d.state === "device");
        if (dev && await this.trySilentAttach(dev)) {
          return true;
        }
      } catch {
      }
    }
    const tcpipCandidates = /* @__PURE__ */ new Set();
    for (const entry of savedEntries) {
      if (entry.lastWirelessEndpoint)
        tcpipCandidates.add(entry.lastWirelessEndpoint);
      if (entry.lastWlanIp)
        tcpipCandidates.add(`${entry.lastWlanIp}:5555`);
    }
    for (const endpoint of tcpipCandidates) {
      try {
        await this.adb.connectEndpoint(endpoint);
        await this.refreshDiscovery();
        const dev = this.devices.find((d) => d.serial === endpoint && d.state === "device");
        if (dev && await this.trySilentAttach(dev)) {
          return true;
        }
      } catch {
      }
    }
    if (this.started && this.state !== "revoked") {
      this.statusDetail = "\u7B49\u5F85\u624B\u673A\u4E0A\u7EBF\uFF0C\u81EA\u52A8\u91CD\u8FDE\u4E2D\u2026";
      this.emitState();
      this.scheduleReconnect();
    }
    return false;
  }
  pickMatchingDevice(candidates, savedEntries) {
    if (candidates.length === 0)
      return void 0;
    for (const dev of candidates) {
      const matched = this.vault.findByFingerprint({
        androidId: dev.androidId,
        roSerial: dev.roSerial,
        serial: dev.serial
      });
      if (matched)
        return dev;
    }
    if (savedEntries.length > 0 && candidates.length === 1) {
      return candidates[0];
    }
    return candidates[0];
  }
  async trySilentAttach(dev) {
    try {
      await this.attachAndAuthorize(dev, { allowLocalPair: false });
      return true;
    } catch (err) {
      if (err instanceof BridgeHttpError && err.status === 401) {
        return false;
      }
      return false;
    }
  }
  async attachAndAuthorize(dev, options) {
    await this.teardownActiveLink();
    const forward = await this.adb.forwardPort(dev.serial, this.remoteBridgePort);
    const client = this.createClientFn(forward.localPort, null, async () => {
      const recovered = await this.probeAndConnectOnce();
      return recovered ? this.activeForward?.localPort ?? null : null;
    });
    let health;
    try {
      const ping = await client.pingWithHealth(4500);
      health = ping.health;
      this.lastRttMs = ping.rttMs;
    } catch (err) {
      client.close();
      throw new BridgeHttpError(503, "phone_bridge_unreachable", `\u5DF2\u901A\u8FC7 ADB \u8FDE\u63A5\u8BBE\u5907 ${dev.model || dev.serial}\uFF0C\u4F46\u672A\u68C0\u6D4B\u5230\u624B\u673A\u7AEF dsh-Go \u6865\u63A5\u670D\u52A1`, true, "\u8BF7\u786E\u8BA4\u624B\u673A\u5DF2\u6253\u5F00 dsh-Go \u4E14\u5DF2\u5B89\u88C5 dsh-plugin-go-bridge-phone \u63D2\u4EF6");
    }
    let stored = this.vault.findByFingerprint({
      bridgeInstanceId: health.bridgeInstanceId,
      androidId: dev.androidId ?? health.selfCheck?.androidId,
      roSerial: dev.roSerial ?? health.selfCheck?.roSerial,
      serial: dev.serial
    });
    if (stored && stored.bridgeInstanceId !== health.bridgeInstanceId) {
      stored = void 0;
    }
    if (stored) {
      client.setToken(stored.clientToken);
      try {
        await client.listTools();
      } catch (err) {
        client.close();
        if (err instanceof BridgeHttpError && err.status === 401) {
          this.handleTokenRevoked(health.bridgeInstanceId);
        }
        throw err;
      }
    } else if (options.allowLocalPair) {
      const transportTag = dev.transport === "usb" ? "adb-usb" : "adb-wireless";
      let pairRes;
      try {
        pairRes = await client.localPair(this.clientName, process.platform, transportTag);
      } catch (err) {
        if (options.fallbackCode) {
          pairRes = await client.pair(options.fallbackCode, this.clientName, process.platform);
        } else {
          client.close();
          throw err;
        }
      }
      const entry = {
        bridgeInstanceId: pairRes.bridgeInstanceId,
        deviceName: pairRes.deviceName || dev.model || "Android Phone",
        clientId: pairRes.clientId,
        clientToken: pairRes.clientToken,
        createdAt: pairRes.createdAt,
        expiresAt: pairRes.expiresAt,
        lastUsedAt: Date.now(),
        androidId: dev.androidId ?? health.selfCheck?.androidId,
        roSerial: dev.roSerial ?? health.selfCheck?.roSerial,
        lastSerial: dev.serial,
        lastWlanIp: dev.wlanIp ?? health.selfCheck?.lanIps?.[0],
        lastWirelessEndpoint: dev.transport === "wireless" ? dev.serial : void 0,
        lastBridgePort: health.bridgePort ?? this.remoteBridgePort
      };
      this.vault.set(entry);
      stored = entry;
      health = await client.getHealth(4500);
    } else {
      client.close();
      throw new BridgeHttpError(401, "unpaired_device", "\u8BBE\u5907\u5C1A\u672A\u914D\u5BF9", false);
    }
    this.vault.updateMetadata(health.bridgeInstanceId, {
      deviceName: health.deviceName || dev.model || stored.deviceName,
      androidId: dev.androidId ?? health.selfCheck?.androidId,
      roSerial: dev.roSerial ?? health.selfCheck?.roSerial,
      lastSerial: dev.serial,
      lastWlanIp: dev.wlanIp ?? health.selfCheck?.lanIps?.[0],
      ...dev.transport === "wireless" ? { lastWirelessEndpoint: dev.serial } : {},
      lastBridgePort: health.bridgePort ?? this.remoteBridgePort
    });
    this.activeSerial = dev.serial;
    this.activeTransport = dev.transport;
    this.activeForward = forward;
    this.activeClient = client;
    this.health = health;
    this.errorMessage = null;
    this.reconnectAttempt = 0;
    client.on("revoked", () => {
      this.handleTokenRevoked(health.bridgeInstanceId);
    });
    client.on("tools-changed", (msg) => {
      this.emit("tools-changed", msg);
    });
    client.on("skills-changed", (msg) => {
      this.emit("skills-changed", msg);
    });
    client.on("handoff", (msg) => {
      this.emit("handoff", msg);
    });
    client.on("events-close", () => {
      if (this.activeClient === client && this._state === "ready" && this.started) {
        void this.probeAndConnectOnce();
      }
    });
    client.connectEvents();
    this.setState("ready", null);
    this.resolveReadyWaiters(client);
    this.startHealthPolling();
    this.emit("ready", { serial: dev.serial, transport: dev.transport, client, health });
  }
  handleTokenRevoked(bridgeInstanceId) {
    if (bridgeInstanceId) {
      this.vault.remove(bridgeInstanceId);
    }
    this.clearTimers();
    void this.teardownActiveLink();
    this.errorMessage = "\u624B\u673A\u7AEF\u5DF2\u64A4\u9500\u6388\u6743\uFF0C\u8BF7\u91CD\u65B0\u914D\u5BF9";
    this.setState("revoked", "\u624B\u673A\u7AEF\u5DF2\u64A4\u9500\u6388\u6743");
    this.rejectReadyWaiters(new BridgeHttpError(401, "token_revoked", this.errorMessage, false));
    this.emit("revoked", { bridgeInstanceId });
  }
  async teardownActiveLink() {
    if (this.healthTimer) {
      clearInterval(this.healthTimer);
      this.healthTimer = null;
    }
    const prevClient = this.activeClient;
    const prevSerial = this.activeSerial;
    this.activeClient = null;
    this.activeSerial = null;
    this.activeTransport = null;
    this.activeForward = null;
    if (prevClient) {
      prevClient.removeAllListeners();
      prevClient.close();
    }
    if (prevSerial) {
      await this.adb.removeForward(prevSerial, this.remoteBridgePort);
      this.emit("disconnected", { serial: prevSerial });
    }
  }
  startHealthPolling() {
    if (this.healthTimer)
      clearInterval(this.healthTimer);
    this.healthTimer = setInterval(() => {
      if (!this.started || this._state !== "ready")
        return;
      void this.probeAndConnectOnce();
    }, this.healthIntervalMs);
    this.healthTimer.unref?.();
  }
  scheduleReconnect() {
    if (!this.started || this.manualDisconnected || this._state === "revoked" || this._state === "unpaired" || this._state === "disconnected")
      return;
    const delay = Math.min(this.reconnectMaxMs, this.reconnectBaseMs * Math.pow(2, this.reconnectAttempt));
    this.reconnectAttempt = Math.min(this.reconnectAttempt + 1, 6);
    this.scheduleNextTick(delay);
  }
  scheduleNextTick(delayMs) {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
    }
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.started)
        return;
      void this.probeAndConnectOnce();
    }, delayMs);
    this.reconnectTimer.unref?.();
  }
  clearTimers() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.healthTimer) {
      clearInterval(this.healthTimer);
      this.healthTimer = null;
    }
  }
  resolveReadyWaiters(client) {
    for (const waiter of [...this.readyWaiters]) {
      clearTimeout(waiter.timer);
      this.readyWaiters.delete(waiter);
      waiter.resolve(client);
    }
  }
  rejectReadyWaiters(err) {
    for (const waiter of [...this.readyWaiters]) {
      clearTimeout(waiter.timer);
      this.readyWaiters.delete(waiter);
      waiter.reject(err);
    }
  }
  setState(next, detail) {
    const changed = this._state !== next || this.statusDetail !== detail;
    this._state = next;
    this.statusDetail = detail;
    if (changed) {
      this.emit("state-change", next);
      this.emitState();
    }
  }
  emitState() {
    this.emit("snapshot", this.getSnapshot());
  }
};

// ../bridge-core/dist/transport/auth-vault.js
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync as existsSync2, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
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
var AuthVault = class {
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
    if (!existsSync2(this.filePath)) {
      this.cache = map;
      return map;
    }
    try {
      const parsed = JSON.parse(readFileSync(this.filePath, "utf8"));
      if ((parsed?.v === 1 || parsed?.v === 2) && parsed.entries && typeof parsed.entries === "object") {
        const reader = parsed.cipher === this.cipher.scheme ? this.cipher : parsed.cipher === "plain-0600-v1" ? new PlainFileCipher() : parsed.cipher === "win-dpapi-v1" && process.platform === "win32" ? new WindowsDpapiCipher() : this.cipher;
        for (const [id, rec] of Object.entries(parsed.entries)) {
          if (!rec || typeof rec.encryptedToken !== "string")
            continue;
          try {
            const clientToken = reader.decrypt(rec.encryptedToken);
            if (!clientToken)
              continue;
            const lastWlanIp = rec.lastWlanIp || rec.lastHost;
            const lastWirelessEndpoint = rec.lastWirelessEndpoint || rec.lastAdbEndpoint;
            map.set(id, {
              bridgeInstanceId: rec.bridgeInstanceId || id,
              deviceName: rec.deviceName || "Android Phone",
              clientId: rec.clientId,
              clientToken,
              createdAt: rec.createdAt,
              expiresAt: rec.expiresAt ?? null,
              lastUsedAt: rec.lastUsedAt ?? rec.createdAt,
              ...typeof rec.androidId === "string" && rec.androidId ? { androidId: rec.androidId } : {},
              ...typeof rec.roSerial === "string" && rec.roSerial ? { roSerial: rec.roSerial } : {},
              ...typeof rec.lastSerial === "string" && rec.lastSerial ? { lastSerial: rec.lastSerial } : {},
              ...typeof lastWlanIp === "string" && lastWlanIp ? { lastWlanIp } : {},
              ...typeof lastWirelessEndpoint === "string" && lastWirelessEndpoint ? { lastWirelessEndpoint } : {},
              ...typeof rec.lastBridgePort === "number" && Number.isFinite(rec.lastBridgePort) && rec.lastBridgePort > 0 ? { lastBridgePort: rec.lastBridgePort } : {}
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
        ...item.androidId ? { androidId: item.androidId } : {},
        ...item.roSerial ? { roSerial: item.roSerial } : {},
        ...item.lastSerial ? { lastSerial: item.lastSerial } : {},
        ...item.lastWlanIp ? { lastWlanIp: item.lastWlanIp } : {},
        ...item.lastWirelessEndpoint ? { lastWirelessEndpoint: item.lastWirelessEndpoint } : {},
        ...typeof item.lastBridgePort === "number" && item.lastBridgePort > 0 ? { lastBridgePort: item.lastBridgePort } : {}
      };
    }
    const payload = {
      v: 2,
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
  findByFingerprint(fp, now = Date.now()) {
    if (fp.bridgeInstanceId) {
      const direct = this.get(fp.bridgeInstanceId, now);
      if (direct)
        return direct;
    }
    const all = this.list(now);
    if (fp.androidId) {
      const hit = all.find((e) => e.androidId && e.androidId === fp.androidId);
      if (hit)
        return hit;
    }
    if (fp.roSerial) {
      const hit = all.find((e) => e.roSerial && e.roSerial === fp.roSerial);
      if (hit)
        return hit;
    }
    if (fp.serial) {
      const hit = all.find((e) => e.lastSerial && e.lastSerial === fp.serial || e.roSerial && e.roSerial === fp.serial || e.lastWirelessEndpoint && e.lastWirelessEndpoint === fp.serial);
      if (hit)
        return hit;
    }
    return void 0;
  }
  getPrimary(now = Date.now()) {
    const entries = this.list(now).sort((a, b) => b.lastUsedAt - a.lastUsedAt);
    return entries[0];
  }
  set(entry) {
    this.load().set(entry.bridgeInstanceId, { ...entry });
    this.save();
  }
  updateMetadata(bridgeInstanceId, patch, now = Date.now()) {
    const entry = this.load().get(bridgeInstanceId);
    if (!entry)
      return;
    entry.lastUsedAt = now;
    if (patch.deviceName)
      entry.deviceName = patch.deviceName;
    if (patch.androidId)
      entry.androidId = patch.androidId;
    if (patch.roSerial)
      entry.roSerial = patch.roSerial;
    if (patch.lastSerial)
      entry.lastSerial = patch.lastSerial;
    if (patch.lastWlanIp)
      entry.lastWlanIp = patch.lastWlanIp;
    if (patch.lastWirelessEndpoint)
      entry.lastWirelessEndpoint = patch.lastWirelessEndpoint;
    if (typeof patch.lastBridgePort === "number" && Number.isFinite(patch.lastBridgePort) && patch.lastBridgePort > 0) {
      entry.lastBridgePort = patch.lastBridgePort;
    }
    this.save();
  }
  remove(bridgeInstanceId) {
    const existed = this.load().delete(bridgeInstanceId);
    if (existed)
      this.save();
    return existed;
  }
  list(now = Date.now()) {
    const map = this.load();
    const out = [];
    for (const [id, entry] of [...map.entries()]) {
      if (entry.expiresAt !== null && now >= entry.expiresAt) {
        map.delete(id);
        this.save();
        continue;
      }
      out.push({ ...entry });
    }
    return out;
  }
  reload() {
    this.cache = null;
    this.load();
  }
};

// ../bridge-core/dist/screen/input-gate.js
import { EventEmitter as EventEmitter4 } from "node:events";
var InputGate = class extends EventEmitter4 {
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

// ../bridge-core/dist/screen/video-frame.js
var HEADER_BYTES = 14;
var HEARTBEAT_BYTE = 4;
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
  if (buf.byteLength >= 16 && buf[0] === 82 && buf[1] === 73 && buf[2] === 70 && buf[3] === 70 && buf[8] === 87 && buf[9] === 69 && buf[10] === 66 && buf[11] === 80) {
    const chunkTag = buf.toString("ascii", 12, 16);
    if (chunkTag === "VP8X" && buf.byteLength >= 30) {
      const width = 1 + (buf[24] | buf[25] << 8 | buf[26] << 16);
      const height = 1 + (buf[27] | buf[28] << 8 | buf[29] << 16);
      return { mimeType: "image/webp", width, height };
    }
    if (chunkTag === "VP8 " && buf.byteLength >= 30 && buf[23] === 157 && buf[24] === 1 && buf[25] === 42) {
      const width = buf.readUInt16LE(26) & 16383;
      const height = buf.readUInt16LE(28) & 16383;
      return { mimeType: "image/webp", width, height };
    }
    if (chunkTag === "VP8L" && buf.byteLength >= 25 && buf[20] === 47) {
      const b0 = buf[21];
      const b1 = buf[22];
      const b2 = buf[23];
      const b3 = buf[24];
      const width = 1 + ((b1 & 63) << 8 | b0);
      const height = 1 + ((b3 & 15) << 10 | b2 << 2 | (b1 & 192) >> 6);
      return { mimeType: "image/webp", width, height };
    }
    return { mimeType: "image/webp", width: 0, height: 0 };
  }
  if (buf.byteLength >= 10 && buf[0] === 71 && buf[1] === 73 && buf[2] === 70 && buf[3] === 56) {
    return {
      mimeType: "image/gif",
      width: buf.readUInt16LE(6),
      height: buf.readUInt16LE(8)
    };
  }
  return { mimeType: null, width: 0, height: 0 };
}
function encodeBinaryVideoFrame(pkt) {
  if (pkt.kind === "heartbeat") {
    return Buffer.from([HEARTBEAT_BYTE]);
  }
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
  } else if (pkt.kind === "scrcpy-audio") {
    header[0] = 5;
    header.writeUInt32BE((pkt.sampleRate || 48e3) >>> 0, 1);
    header.writeUInt32BE((pkt.channels || 2) >>> 0, 5);
    header.writeUInt32BE(0, 9);
    header[13] = 0;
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

// ../bridge-core/dist/screen/scrcpy-engine.js
import { EventEmitter as EventEmitter5 } from "node:events";
import { createReadStream, existsSync as existsSync3 } from "node:fs";
import { AdbScrcpyClient, AdbScrcpyOptions3_2 } from "@yume-chan/adb-scrcpy";
import { AndroidKeyEventAction, AndroidMotionEventAction, AndroidMotionEventButton, AndroidScreenPowerMode, ScrcpyPointerId } from "@yume-chan/scrcpy";
import { ReadableStream } from "@yume-chan/stream-extra";
var REMOTE_SERVER_PATH = "/data/local/tmp/dsh-bridge-scrcpy-server.jar";
var SELF_HEAL_DELAYS_MS = [500, 1e3, 2e3, 4e3];
var SCRCPY_RAW_AUDIO_SAMPLE_RATE = 48e3;
var SCRCPY_RAW_AUDIO_CHANNELS = 2;
function resolveAudioCaptureProfile(mode) {
  switch (mode) {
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
  const clamped = Math.max(160, Math.floor(size));
  return Math.max(160, clamped - clamped % 16);
}
var ScrcpyEngine = class extends EventEmitter5 {
  serial;
  inputGate;
  adbManager;
  scrcpyServerPath;
  heartbeatIntervalMs;
  virtualDisplayTimeoutMs;
  keyframeRecoveryTimeoutMs;
  startScrcpyClientFn;
  displayId;
  quality;
  audioMode;
  audioState = "off";
  audioError = null;
  adbClient = null;
  scrcpyClient = null;
  serverPushed = false;
  running = false;
  streaming = false;
  pipelineStarting = false;
  pendingRestartReason = null;
  videoWidth = 1080;
  videoHeight = 2400;
  lastConfigPacket = null;
  lastKeyframePacket = null;
  lastFrameAt = 0;
  heartbeatTimer = null;
  virtualWatchdogTimer = null;
  keyframeRecoveryTimer = null;
  selfHealTimer = null;
  healAttempt = 0;
  restartCount = 0;
  constructor(options) {
    super();
    this.adbManager = options.adbManager;
    this.serial = options.serial;
    this.scrcpyServerPath = options.scrcpyServerPath;
    this.displayId = options.displayId ?? 0;
    this.quality = normalizeQualityPreset(options.initialQuality, "balanced");
    this.audioMode = normalizeAudioOutputMode(options.initialAudioMode, "phone-only");
    this.heartbeatIntervalMs = options.heartbeatIntervalMs ?? 2e3;
    this.virtualDisplayTimeoutMs = options.virtualDisplayTimeoutMs ?? 3e3;
    this.keyframeRecoveryTimeoutMs = options.keyframeRecoveryTimeoutMs ?? 2e3;
    this.startScrcpyClientFn = options.startScrcpyClient;
    this.inputGate = new InputGate(options.initialControlMode ?? "view-only");
    this.inputGate.on("mode-changed", (mode) => {
      this.emit("control-mode-change", mode);
    });
  }
  get currentDisplayId() {
    return this.displayId;
  }
  get currentQuality() {
    return this.quality;
  }
  get currentAudioMode() {
    return this.audioMode;
  }
  get currentAudioState() {
    return {
      mode: this.audioMode,
      state: this.audioState,
      error: this.audioError
    };
  }
  get dimensions() {
    return { width: this.videoWidth, height: this.videoHeight };
  }
  getCachedConfig() {
    return this.lastConfigPacket;
  }
  getCachedKeyframe() {
    return this.lastKeyframePacket;
  }
  getStatus() {
    return {
      running: this.running,
      streaming: this.streaming,
      displayId: this.displayId,
      quality: this.quality,
      profile: SCRCPY_QUALITY_PROFILES[this.quality],
      width: this.videoWidth,
      height: this.videoHeight,
      controlMode: this.inputGate.mode,
      audioMode: this.audioMode,
      audioState: this.audioState,
      audioError: this.audioError,
      restartCount: this.restartCount
    };
  }
  /** Silky 0ms human control mode toggle (`view-only` <-> `takeover`). Never restarts video. */
  setControlMode(mode) {
    this.inputGate.setMode(mode, (upCmd) => {
      void this.dispatchControl(upCmd);
    });
    return this.inputGate.mode;
  }
  async setQuality(next) {
    const normalized = normalizeQualityPreset(next, this.quality);
    const changed = normalized !== this.quality;
    this.quality = normalized;
    this.emit("quality-change", SCRCPY_QUALITY_PROFILES[this.quality]);
    if (changed && this.running) {
      await this.restartPipeline("quality-change");
    }
    return SCRCPY_QUALITY_PROFILES[this.quality];
  }
  /**
   * Switch 4-way audio routing (`phone-only` | `pc-only` | `both` | `mute-all`).
   * Switching between `pc-only` and `mute-all` shares the same scrcpy capture config
   * (`audio=true, audioSource=output, audioDup=false`), so it takes effect in 0ms without restarting scrcpy.
   */
  async setAudioMode(next) {
    const normalized = normalizeAudioOutputMode(next, this.audioMode);
    const prevProfile = resolveAudioCaptureProfile(this.audioMode);
    const nextProfile = resolveAudioCaptureProfile(normalized);
    const modeChanged = normalized !== this.audioMode;
    this.audioMode = normalized;
    const needsRestart = prevProfile.enabled !== nextProfile.enabled || nextProfile.enabled && (prevProfile.source !== nextProfile.source || prevProfile.dup !== nextProfile.dup);
    if (!nextProfile.enabled) {
      this.audioState = "off";
      this.audioError = null;
    } else if (needsRestart) {
      this.audioState = this.running ? "starting" : "off";
      this.audioError = null;
    }
    if (modeChanged || needsRestart) {
      this.emit("audio-change", this.currentAudioState);
    }
    if (needsRestart && this.running) {
      await this.restartPipeline("audio-mode-change");
    }
    return this.audioMode;
  }
  async setDisplayId(displayId) {
    const target = Number.isInteger(displayId) && displayId >= 0 ? displayId : 0;
    if (target === this.displayId && this.running)
      return;
    this.displayId = target;
    this.lastConfigPacket = null;
    this.lastKeyframePacket = null;
    this.emit("display-change", target);
    if (this.running) {
      await this.restartPipeline("display-change");
    }
  }
  async start() {
    if (this.running)
      return;
    this.running = true;
    this.healAttempt = 0;
    await this.startPipeline();
  }
  async stop() {
    this.running = false;
    this.streaming = false;
    this.clearTimers();
    this.inputGate.resetPointers();
    await this.stopPipeline();
    if (this.adbClient) {
      try {
        await this.adbClient.close();
      } catch {
      }
      this.adbClient = null;
    }
    this.serverPushed = false;
  }
  /**
   * Called when browser WS reconnects or WebCodecs decoder requests keyframe recovery.
   * Immediately replays cached `SPS/PPS` config (and cached IDR if available).
   * If no fresh video frame arrives within `keyframeRecoveryTimeoutMs` (2s), seamlessly
   * restarts the scrcpy encoder pipeline without dropping ADB or tools.
   */
  requestKeyframe() {
    if (!this.running)
      return;
    if (this.lastConfigPacket) {
      this.emit("frame", this.lastConfigPacket);
    }
    if (this.lastKeyframePacket) {
      this.emit("frame", this.lastKeyframePacket);
    }
    const requestedAt = Date.now();
    if (this.keyframeRecoveryTimer)
      clearTimeout(this.keyframeRecoveryTimer);
    this.keyframeRecoveryTimer = setTimeout(() => {
      this.keyframeRecoveryTimer = null;
      if (!this.running)
        return;
      if (this.lastFrameAt < requestedAt) {
        void this.restartPipeline("keyframe-timeout");
      }
    }, this.keyframeRecoveryTimeoutMs);
    this.keyframeRecoveryTimer.unref?.();
  }
  /** Gate and dispatch a human UI control command (`view-only` blocks human panel inputs only). */
  async sendHumanControl(command) {
    const verdict = this.inputGate.admit(command);
    if (!verdict.allowed) {
      return { ok: false, code: verdict.code, message: verdict.message };
    }
    await this.dispatchControl(command);
    return { ok: true };
  }
  /** Direct control dispatch without human `InputGate` (for explicit system/navigation actions if needed). */
  async dispatchControl(command) {
    if (command.type === "adb-action") {
      await this.adbManager.runInputCommand(this.serial, command.action, command.params, this.displayId);
      return;
    }
    const controller = this.scrcpyClient?.controller;
    if (!controller) {
      if (command.type === "touch-up") {
        await this.adbManager.runInputCommand(this.serial, "tap", { x: command.x, y: command.y }, this.displayId);
      } else if (command.type === "key") {
        await this.adbManager.runInputCommand(this.serial, "keyevent", { keyCode: command.keyCode }, this.displayId);
      } else if (command.type === "text") {
        await this.adbManager.runInputCommand(this.serial, "text", { text: command.text }, this.displayId);
      } else if (command.type === "screen-power") {
        await this.adbManager.runInputCommand(this.serial, "keyevent", { keyCode: "KEYCODE_POWER" }, this.displayId);
      }
      return;
    }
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
        await controller.injectKeyCode({ action: AndroidKeyEventAction.Down, keyCode, repeat: 0, metaState });
      } else if (command.action === "up") {
        await controller.injectKeyCode({ action: AndroidKeyEventAction.Up, keyCode, repeat: 0, metaState });
      } else {
        await controller.injectKeyCode({ action: AndroidKeyEventAction.Down, keyCode, repeat: 0, metaState });
        await controller.injectKeyCode({ action: AndroidKeyEventAction.Up, keyCode, repeat: 0, metaState });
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
    }
  }
  async restartPipeline(reason) {
    if (!this.running)
      return;
    if (this.pipelineStarting) {
      this.pendingRestartReason = reason;
      return;
    }
    this.restartCount += 1;
    this.lastConfigPacket = null;
    this.lastKeyframePacket = null;
    this.emit("status", { level: "info", message: `\u6B63\u5728\u91CD\u5EFA\u6295\u5C4F\u7BA1\u7EBF (${reason})\u2026` });
    await this.stopPipeline();
    if (this.running) {
      await this.startPipeline();
    }
  }
  async startPipeline() {
    if (!this.running || this.pipelineStarting)
      return;
    this.pipelineStarting = true;
    try {
      if (!this.startScrcpyClientFn && (!this.scrcpyServerPath || !existsSync3(this.scrcpyServerPath))) {
        throw new Error("\u672A\u627E\u5230 scrcpy-server.jar\uFF0C\u8BF7\u8FD0\u884C pnpm fetch:scrcpy \u4E0B\u8F7D");
      }
      if (!this.adbClient) {
        this.adbClient = await this.adbManager.createAdbClient(this.serial);
      }
      if (!this.startScrcpyClientFn && !this.serverPushed) {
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
        this.serverPushed = true;
      }
      const profile = SCRCPY_QUALITY_PROFILES[this.quality];
      const audioProfile = resolveAudioCaptureProfile(this.audioMode);
      const options = new AdbScrcpyOptions3_2({
        video: true,
        audio: audioProfile.enabled,
        ...audioProfile.enabled ? {
          audioCodec: "raw",
          audioSource: audioProfile.source,
          audioDup: audioProfile.dup
        } : {},
        control: true,
        videoCodec: "h264",
        maxFps: profile.maxFps,
        maxSize: align16(profile.maxSize),
        videoBitRate: profile.bitRate,
        displayId: this.displayId,
        sendCodecMeta: true,
        sendFrameMeta: true,
        sendDeviceMeta: false,
        powerOffOnClose: false,
        stayAwake: false,
        tunnelForward: true,
        // Keep scrcpy-server.jar cached in /data/local/tmp across quality/FPS/display restarts
        // so switching 60fps <-> 30fps <-> 15fps never fails with missing remote jar.
        cleanup: false
      });
      if (audioProfile.enabled) {
        this.audioState = "starting";
        this.audioError = null;
      } else {
        this.audioState = "off";
        this.audioError = null;
      }
      this.emit("audio-change", this.currentAudioState);
      const client = this.startScrcpyClientFn ? await this.startScrcpyClientFn(this.adbClient, options) : await AdbScrcpyClient.start(this.adbClient, REMOTE_SERVER_PATH, options);
      if (!this.running) {
        await client.close().catch(() => {
        });
        return;
      }
      this.scrcpyClient = client;
      this.streaming = true;
      this.healAttempt = 0;
      this.lastFrameAt = Date.now();
      this.startHeartbeatLoop();
      this.armVirtualDisplayWatchdog();
      const videoPromise = client.videoStream;
      if (!videoPromise)
        throw new Error("Scrcpy videoStream \u4E0D\u53EF\u7528");
      const video = await videoPromise;
      if (video.width > 0)
        this.videoWidth = video.width;
      if (video.height > 0)
        this.videoHeight = video.height;
      this.emit("status", {
        level: "info",
        message: `Scrcpy H.264 \u6295\u5C4F\u5DF2\u5C31\u7EEA (${profile.shortLabel} \xB7 display=${this.displayId})`
      });
      this.consumeVideoStream(client, video.stream);
      if (audioProfile.enabled && client.audioStream) {
        this.attachAudioStream(client, client.audioStream);
      }
    } catch (err) {
      this.streaming = false;
      this.serverPushed = false;
      this.emit("status", {
        level: "warn",
        message: `Scrcpy \u542F\u52A8\u5931\u8D25\uFF0C\u51C6\u5907\u81EA\u52A8\u91CD\u8BD5\uFF1A${err instanceof Error ? err.message : String(err)}`
      });
      this.scheduleSelfHeal();
    } finally {
      this.pipelineStarting = false;
      const queuedReason = this.pendingRestartReason;
      this.pendingRestartReason = null;
      if (queuedReason && this.running) {
        void this.restartPipeline(queuedReason);
      }
    }
  }
  consumeVideoStream(client, stream) {
    void (async () => {
      const reader = stream.getReader();
      try {
        while (this.running && this.scrcpyClient === client) {
          const { done, value } = await reader.read();
          if (done || !value)
            break;
          this.lastFrameAt = Date.now();
          this.healAttempt = 0;
          if (this.keyframeRecoveryTimer) {
            clearTimeout(this.keyframeRecoveryTimer);
            this.keyframeRecoveryTimer = null;
          }
          this.armVirtualDisplayWatchdog();
          if (value.type === "configuration") {
            const pkt = {
              kind: "scrcpy-config",
              codec: "h264",
              width: this.videoWidth,
              height: this.videoHeight,
              displayId: this.displayId,
              data: value.data.slice()
            };
            this.lastConfigPacket = pkt;
            this.emit("frame", pkt);
          } else {
            const keyframe = Boolean(value.keyframe);
            const pkt = {
              kind: "scrcpy-frame",
              codec: "h264",
              keyframe,
              pts: value.pts ?? 0n,
              displayId: this.displayId,
              data: value.data
            };
            if (keyframe) {
              this.lastKeyframePacket = { ...pkt, data: value.data.slice() };
            }
            this.emit("frame", pkt);
          }
        }
      } catch (err) {
        if (this.running && this.scrcpyClient === client) {
          this.emit("status", {
            level: "warn",
            message: `Scrcpy \u89C6\u9891\u6D41\u5F02\u5E38\u4E2D\u65AD\uFF1A${err instanceof Error ? err.message : String(err)}`
          });
        }
      } finally {
        reader.releaseLock();
        if (this.running && this.scrcpyClient === client) {
          this.streaming = false;
          if (this.displayId !== 0) {
            void this.fallbackToMainDisplay("\u865A\u62DF\u5C4F\u5DF2\u9500\u6BC1\uFF0C\u5DF2\u81EA\u52A8\u5207\u56DE\u7269\u7406\u4E3B\u5C4F");
          } else {
            this.scheduleSelfHeal();
          }
        }
      }
    })();
  }
  attachAudioStream(client, audioPromise) {
    void (async () => {
      try {
        const meta = await audioPromise;
        if (!this.running || this.scrcpyClient !== client)
          return;
        if (meta.type === "disabled") {
          this.audioState = "unsupported";
          this.audioError = "\u5F53\u524D\u8BBE\u5907\u4E0D\u652F\u6301\u97F3\u9891\u8F6C\u53D1\uFF08\u9700 Android 11+\uFF09";
          this.emit("audio-change", this.currentAudioState);
          this.emit("status", { level: "warn", message: this.audioError });
          return;
        }
        if (meta.type === "errored") {
          this.audioState = "error";
          this.audioError = this.audioMode === "both" ? "\u5F53\u524D\u8BBE\u5907\u4E0D\u652F\u6301\u300C\u4E24\u8FB9\u540C\u65F6\u51FA\u58F0\u300D\uFF08\u9700 Android 13+\uFF09\uFF0C\u53EF\u6539\u9009\u300C\u4EC5\u7535\u8111\u51FA\u58F0\u300D\u6216\u300C\u4EC5\u624B\u673A\u51FA\u58F0\u300D" : "\u624B\u673A\u7AEF\u97F3\u9891\u91C7\u96C6\u5931\u8D25\uFF08\u9700 Android 11+\uFF0C\u90E8\u5206\u901A\u8BDD/\u52A0\u5BC6\u5E94\u7528\u7981\u6B62\u91C7\u96C6\uFF09";
          this.emit("audio-change", this.currentAudioState);
          this.emit("status", { level: "warn", message: this.audioError });
          return;
        }
        this.audioState = "streaming";
        this.audioError = null;
        this.emit("audio-change", this.currentAudioState);
        const reader = meta.stream.getReader();
        try {
          while (this.running && this.scrcpyClient === client) {
            const { done, value } = await reader.read();
            if (done || !value)
              break;
            if (value.type === "configuration")
              continue;
            if (!value.data || value.data.byteLength === 0)
              continue;
            if (!resolveAudioCaptureProfile(this.audioMode).forwardToPc)
              continue;
            this.emit("frame", {
              kind: "scrcpy-audio",
              codec: "raw",
              sampleRate: SCRCPY_RAW_AUDIO_SAMPLE_RATE,
              channels: SCRCPY_RAW_AUDIO_CHANNELS,
              pts: value.pts ?? 0n,
              data: value.data
            });
          }
        } finally {
          reader.releaseLock();
        }
      } catch (err) {
        if (this.running && this.scrcpyClient === client) {
          this.audioState = "error";
          this.audioError = `\u97F3\u9891\u6D41\u4E2D\u65AD\uFF1A${err instanceof Error ? err.message : String(err)}`;
          this.emit("audio-change", this.currentAudioState);
        }
      }
    })();
  }
  armVirtualDisplayWatchdog() {
    if (this.virtualWatchdogTimer) {
      clearTimeout(this.virtualWatchdogTimer);
      this.virtualWatchdogTimer = null;
    }
    if (!this.running || this.displayId === 0)
      return;
    this.virtualWatchdogTimer = setTimeout(() => {
      this.virtualWatchdogTimer = null;
      if (!this.running || this.displayId === 0)
        return;
      if (Date.now() - this.lastFrameAt >= this.virtualDisplayTimeoutMs - 100) {
        void this.fallbackToMainDisplay(`\u540E\u53F0\u865A\u62DF\u5C4F #${this.displayId} \u8D85\u8FC7 3 \u79D2\u65E0\u65B0\u753B\u9762\uFF0C\u5DF2\u81EA\u52A8\u5207\u56DE\u4E3B\u5C4F`);
      }
    }, this.virtualDisplayTimeoutMs);
    this.virtualWatchdogTimer.unref?.();
  }
  async fallbackToMainDisplay(reason) {
    const prevDisplay = this.displayId;
    this.displayId = 0;
    this.lastConfigPacket = null;
    this.lastKeyframePacket = null;
    this.emit("display-fallback", { fromDisplayId: prevDisplay, toDisplayId: 0, reason });
    this.emit("display-change", 0);
    await this.restartPipeline("virtual-display-fallback");
  }
  startHeartbeatLoop() {
    if (this.heartbeatTimer)
      clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = setInterval(() => {
      if (!this.running || !this.streaming)
        return;
      this.emit("frame", { kind: "heartbeat", displayId: this.displayId });
    }, this.heartbeatIntervalMs);
    this.heartbeatTimer.unref?.();
  }
  scheduleSelfHeal() {
    if (!this.running || this.selfHealTimer)
      return;
    const delay = SELF_HEAL_DELAYS_MS[Math.min(this.healAttempt, SELF_HEAL_DELAYS_MS.length - 1)];
    this.healAttempt = Math.min(this.healAttempt + 1, SELF_HEAL_DELAYS_MS.length - 1);
    this.selfHealTimer = setTimeout(() => {
      this.selfHealTimer = null;
      if (!this.running)
        return;
      void this.restartPipeline(`self-heal-${delay}ms`);
    }, delay);
    this.selfHealTimer.unref?.();
  }
  async stopPipeline() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.virtualWatchdogTimer) {
      clearTimeout(this.virtualWatchdogTimer);
      this.virtualWatchdogTimer = null;
    }
    if (this.keyframeRecoveryTimer) {
      clearTimeout(this.keyframeRecoveryTimer);
      this.keyframeRecoveryTimer = null;
    }
    this.streaming = false;
    this.audioState = "off";
    this.audioError = null;
    const client = this.scrcpyClient;
    this.scrcpyClient = null;
    if (client) {
      try {
        await client.close();
      } catch {
      }
    }
  }
  clearTimers() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.virtualWatchdogTimer) {
      clearTimeout(this.virtualWatchdogTimer);
      this.virtualWatchdogTimer = null;
    }
    if (this.keyframeRecoveryTimer) {
      clearTimeout(this.keyframeRecoveryTimer);
      this.keyframeRecoveryTimer = null;
    }
    if (this.selfHealTimer) {
      clearTimeout(this.selfHealTimer);
      this.selfHealTimer = null;
    }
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

// src/host/reliable-tool-bus.ts
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync as mkdirSync2, writeFileSync as writeFileSync2 } from "node:fs";
import { tmpdir } from "node:os";
import { join as join2 } from "node:path";
var SUPPORTED_IMAGE_MEDIA_TYPES = /* @__PURE__ */ new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
function sanitizeLosslessJson(value) {
  if (value === null || value === void 0) return null;
  const t = typeof value;
  if (t === "string" || t === "boolean") return value;
  if (t === "number") return Number.isFinite(value) ? value : null;
  if (t === "bigint") return value.toString();
  if (t === "function" || t === "symbol") return null;
  if (value instanceof Date) return value.toISOString();
  if (value instanceof Uint8Array) return Buffer.from(value).toString("base64");
  if (Array.isArray(value)) {
    return value.map(
      (item) => item === void 0 || typeof item === "function" || typeof item === "symbol" ? null : sanitizeLosslessJson(item)
    );
  }
  if (t === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (v === void 0 || typeof v === "function" || typeof v === "symbol") continue;
      out[k] = sanitizeLosslessJson(v);
    }
    return out;
  }
  return null;
}
var READ_ONLY_TOOL_RE = /(screen|screenshot|ui|tree|list|get|status|info|read|query|inspect)/i;
function isReadOnlyPhoneTool(def) {
  return Boolean(def.isConcurrencySafe) || READ_ONLY_TOOL_RE.test(def.name);
}
function buildProxyToolName(originalName, prefix = "dshgo__") {
  const safePrefix = prefix.replace(/[^A-Za-z0-9_-]/g, "_");
  const safeBody = originalName.replace(/[^A-Za-z0-9_-]/g, "_");
  const full = `${safePrefix}${safeBody}`;
  if (full.length <= 64) return full;
  const hash = createHash("sha256").update(originalName, "utf8").digest("hex").slice(0, 8);
  const maxBodyLen = Math.max(1, 64 - safePrefix.length - 1 - hash.length);
  return `${safePrefix}${safeBody.slice(0, maxBodyLen)}_${hash}`;
}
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
    const proxyName = buildProxyToolName(def.name, prefix);
    result.push({
      def,
      info: {
        originalName: def.name,
        proxyName,
        source: def.source || "phone",
        description: def.description,
        readOnly: isReadOnlyPhoneTool(def)
      }
    });
  }
  return result;
}
function isValidImageAttachmentRef(ref) {
  if (!ref || typeof ref !== "object") return false;
  const r = ref;
  return typeof r.attachmentId === "string" && r.attachmentId.length > 0 && typeof r.mediaType === "string" && SUPPORTED_IMAGE_MEDIA_TYPES.has(r.mediaType) && typeof r.bytes === "number" && r.bytes > 0 && typeof r.width === "number" && r.width > 0 && typeof r.height === "number" && r.height > 0;
}
function extensionForMediaType(mediaType) {
  if (mediaType === "image/jpeg") return "jpg";
  if (mediaType === "image/webp") return "webp";
  if (mediaType === "image/gif") return "gif";
  return "png";
}
function saveFallbackTempImage(bytes, mediaType, label) {
  const dir = join2(tmpdir(), "dsh-go-bridge-screenshots");
  mkdirSync2(dir, { recursive: true });
  const safeLabel = label.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 32) || "screenshot";
  const ext = extensionForMediaType(mediaType);
  const filePath = join2(dir, `${safeLabel}-${Date.now()}-${randomUUID().slice(0, 6)}.${ext}`);
  writeFileSync2(filePath, bytes);
  return filePath;
}
async function persistImageToBlock(attachments, base64Data, declaredMimeType, displayName) {
  const cleanB64 = base64Data.replace(/^data:[^;]+;base64,/, "").trim();
  const buf = Buffer.from(cleanB64, "base64");
  if (buf.byteLength === 0) {
    return { type: "text", text: `\u622A\u56FE\u5185\u5BB9\u4E3A\u7A7A (${displayName})` };
  }
  const detected = detectImageMimeAndSize(buf);
  const resolvedMediaType = detected.mimeType ?? (declaredMimeType && SUPPORTED_IMAGE_MEDIA_TYPES.has(declaredMimeType) ? declaredMimeType : null);
  if (!resolvedMediaType || !SUPPORTED_IMAGE_MEDIA_TYPES.has(resolvedMediaType)) {
    const filePath = saveFallbackTempImage(buf, declaredMimeType ?? null, displayName);
    return {
      type: "text",
      text: `\u622A\u56FE\u5DF2\u4FDD\u5B58\u81F3 ${filePath}\uFF08\u4E0D\u652F\u6301\u7684\u56FE\u7247\u683C\u5F0F\uFF1A${declaredMimeType || "unknown"}\uFF0C\u672A\u5199\u5165\u9644\u4EF6\u670D\u52A1\uFF09`
    };
  }
  const saveFn = attachments?.saveImage?.bind(attachments) ?? attachments?.putImage?.bind(attachments) ?? attachments?.storeImage?.bind(attachments) ?? attachments?.put?.bind(attachments);
  if (!saveFn) {
    const filePath = saveFallbackTempImage(buf, resolvedMediaType, displayName);
    return {
      type: "text",
      text: `\u622A\u56FE\u5DF2\u4FDD\u5B58\u81F3 ${filePath}\uFF08\u5F53\u524D\u5BBF\u4E3B\u672A\u6302\u8F7D\u9644\u4EF6\u670D\u52A1\uFF09`
    };
  }
  try {
    const uint8 = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
    const ref = await saveFn({
      data: uint8,
      mediaType: resolvedMediaType,
      name: `${displayName}.${extensionForMediaType(resolvedMediaType)}`
    });
    if (!isValidImageAttachmentRef(ref)) {
      const filePath = saveFallbackTempImage(buf, resolvedMediaType, displayName);
      return {
        type: "text",
        text: `\u622A\u56FE\u5DF2\u4FDD\u5B58\u81F3 ${filePath}\uFF08\u9644\u4EF6\u670D\u52A1\u8FD4\u56DE\u4E86\u65E0\u6548\u5F15\u7528\uFF0C\u5DF2\u964D\u7EA7\u4E3A\u6587\u4EF6\u8DEF\u5F84\uFF09`
      };
    }
    return {
      type: "image",
      attachment: ref
    };
  } catch (err) {
    const filePath = saveFallbackTempImage(buf, resolvedMediaType, displayName);
    const detail = err instanceof Error ? err.message : String(err);
    return {
      type: "text",
      text: `\u622A\u56FE\u5DF2\u4FDD\u5B58\u81F3 ${filePath}\uFF08\u9644\u4EF6\u5165\u5E93\u5931\u8D25\uFF1A${detail}\uFF09`
    };
  }
}
function renderPersistedBlocks(blocks, fallbackValue) {
  if (Array.isArray(blocks) && blocks.length > 0) {
    const rendered = [];
    for (const b of blocks) {
      if (b.type === "image" && isValidImageAttachmentRef(b.attachment)) {
        rendered.push({ type: "image", attachment: b.attachment });
      } else if (b.type === "text" && typeof b.text === "string") {
        rendered.push({ type: "text", text: b.text });
      } else {
        rendered.push({ type: "text", text: JSON.stringify(b) });
      }
    }
    if (rendered.length > 0) return rendered;
  }
  return [{ type: "text", text: JSON.stringify(fallbackValue ?? null, null, 2) }];
}
var ReliableToolBus = class {
  ctx;
  host;
  prefix;
  include;
  exclude;
  waitReadyTimeoutMs;
  phoneRunIdleEndMs;
  toolsService = null;
  attachmentsService = null;
  systemPromptService = null;
  staticDisposers = [];
  dynamicDisposers = [];
  lifecycleDisposers = [];
  watchedEventTargets = /* @__PURE__ */ new WeakSet();
  promptDisposer = null;
  synced = [];
  writeQueue = Promise.resolve();
  phoneInFlight = 0;
  phoneControlActive = false;
  activePhoneRun = null;
  phoneRunIdleTimer = null;
  constructor(ctx, host, options = {}) {
    this.ctx = ctx;
    this.host = host;
    this.prefix = options.prefix ?? "dshgo__";
    this.include = Array.isArray(options.include) && options.include.length > 0 ? options.include : null;
    this.exclude = new Set(Array.isArray(options.exclude) ? options.exclude : []);
    this.waitReadyTimeoutMs = options.waitReadyTimeoutMs ?? 8e3;
    this.phoneRunIdleEndMs = typeof options.phoneRunIdleEndMs === "number" ? options.phoneRunIdleEndMs : 0;
  }
  clearPhoneRunIdleTimer() {
    if (this.phoneRunIdleTimer) {
      clearTimeout(this.phoneRunIdleTimer);
      this.phoneRunIdleTimer = null;
    }
  }
  schedulePhoneRunIdleEnd() {
    this.clearPhoneRunIdleTimer();
    if (!this.phoneControlActive || this.phoneInFlight > 0 || this.phoneRunIdleEndMs <= 0) return;
    this.phoneRunIdleTimer = setTimeout(() => {
      this.phoneRunIdleTimer = null;
      if (this.phoneControlActive && this.phoneInFlight === 0) {
        void this.endActivePhoneControl("other");
      }
    }, this.phoneRunIdleEndMs);
    this.phoneRunIdleTimer.unref?.();
  }
  async endActivePhoneControl(completion = "other") {
    this.clearPhoneRunIdleTimer();
    const target = this.activePhoneRun;
    this.phoneControlActive = false;
    this.activePhoneRun = null;
    if (!this.host.endPhoneRun) {
      return { ok: true, ended: false, reason: "unsupported" };
    }
    try {
      const res = await this.host.endPhoneRun({
        ...target ? { sessionId: target.sessionId, runId: target.runId } : {},
        completion
      });
      return { ok: Boolean(res?.ok), ended: Boolean(res?.ended), ...res?.reason ? { reason: res.reason } : {} };
    } catch (err) {
      return { ok: false, ended: false, reason: err instanceof Error ? err.message : String(err) };
    }
  }
  attachEventTarget(target) {
    if (!target || typeof target !== "object" || typeof target.on !== "function") return;
    if (this.watchedEventTargets.has(target)) return;
    this.watchedEventTargets.add(target);
    const onSessionEvent = (...args) => {
      if (!this.phoneControlActive || this.phoneInFlight > 0) return;
      const evt = args.length > 1 ? args[1] : args[0];
      if (!evt || typeof evt !== "object") return;
      const type = typeof evt.type === "string" ? evt.type : "";
      if (type === "turn/end" || type === "run/end" || type === "agent/idle" || type === "session/idle") {
        void this.endActivePhoneControl("other");
        return;
      }
      if (type === "assistant/message" || type === "message/assistant") {
        const dataObj = evt.data;
        const msgObj = dataObj?.message ?? evt.message;
        const blocks = Array.isArray(evt.blocks) ? evt.blocks : Array.isArray(msgObj?.content) ? msgObj.content : [];
        const hasToolCall = blocks.some(
          (b) => b && typeof b === "object" && (b.type === "tool-call" || b.type === "tool_use")
        );
        if (!hasToolCall) {
          void this.endActivePhoneControl("other");
        }
      }
    };
    const onAgentStatus = (...args) => {
      if (!this.phoneControlActive || this.phoneInFlight > 0) return;
      const payload = args.length > 1 ? args[1] : args[0];
      if (payload && typeof payload === "object" && payload.status === "idle") {
        void this.endActivePhoneControl("other");
      }
    };
    const onAgentCreated = (payload) => {
      const agent = payload?.agent;
      if (agent?.ctx) {
        this.attachEventTarget(agent.ctx);
      }
    };
    const register = (ev, fn) => {
      try {
        const d = target.on(ev, fn);
        if (typeof d === "function") this.lifecycleDisposers.push(d);
      } catch {
      }
    };
    register("session/event", onSessionEvent);
    register("agent/status", onAgentStatus);
    register("agent/idle", () => {
      if (this.phoneControlActive && this.phoneInFlight === 0) {
        void this.endActivePhoneControl("other");
      }
    });
    register("agent/created", onAgentCreated);
  }
  installTurnEndListeners() {
    this.attachEventTarget(this.ctx);
    if (this.ctx.root && this.ctx.root !== this.ctx) {
      this.attachEventTarget(this.ctx.root);
    }
    try {
      const agentsSvc = this.ctx.get?.("agents");
      if (agentsSvc && typeof agentsSvc.list === "function") {
        for (const agent of agentsSvc.list()) {
          if (agent?.ctx) this.attachEventTarget(agent.ctx);
        }
      }
    } catch {
    }
  }
  getSyncedTools() {
    return [...this.synced];
  }
  resolveAttachments() {
    if (this.attachmentsService) return this.attachmentsService;
    try {
      const found = this.ctx.get?.("attachments");
      if (found) {
        this.attachmentsService = found;
        return found;
      }
    } catch {
    }
    return null;
  }
  enqueueWrite(task) {
    const next = this.writeQueue.then(task, task);
    this.writeQueue = next.then(
      () => void 0,
      () => void 0
    );
    return next;
  }
  attach(onReady) {
    this.installTurnEndListeners();
    const mountTools = (tools) => {
      if (this.toolsService === tools) return;
      this.toolsService = tools;
      this.registerStaticTools();
      onReady?.();
    };
    const mountAttachments = (att) => {
      this.attachmentsService = att;
    };
    const mountPrompt = (sp) => {
      this.systemPromptService = sp;
      this.refreshSystemPrompt();
    };
    if (typeof this.ctx.inject === "function") {
      this.ctx.inject(["tools", "attachments"], (scoped) => {
        if (scoped.attachments) mountAttachments(scoped.attachments);
        if (scoped.tools) mountTools(scoped.tools);
      });
      this.ctx.inject(["tools"], (scoped) => {
        if (scoped.tools) mountTools(scoped.tools);
      });
      this.ctx.inject(["attachments"], (scoped) => {
        if (scoped.attachments) mountAttachments(scoped.attachments);
      });
      this.ctx.inject(["systemPrompt"], (scoped) => {
        if (scoped.systemPrompt) mountPrompt(scoped.systemPrompt);
      });
    } else {
      const att = this.ctx.get?.("attachments");
      if (att) mountAttachments(att);
      const t = this.ctx.get?.("tools");
      if (t) mountTools(t);
      const sp = this.ctx.get?.("systemPrompt");
      if (sp) mountPrompt(sp);
    }
  }
  /**
   * Sync dynamic proxy registrations for all phone dsh-Go tools.
   * Only called on initial ready or `tools_changed` — NEVER torn down on transient disconnects!
   */
  syncPhoneTools(tools) {
    this.clearDynamicTools();
    if (!this.toolsService) {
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
      const runInvocation = async (args, exec) => {
        if (exec?.agent?.ctx) {
          this.attachEventTarget(exec.agent.ctx);
        }
        const isPhoneControl = def.name.startsWith("mcp__phone__");
        if (isPhoneControl) {
          this.clearPhoneRunIdleTimer();
          this.phoneInFlight += 1;
          this.phoneControlActive = true;
          const sidCandidate = typeof exec?.sessionId === "string" && exec.sessionId.trim() || typeof exec?.session?.id === "string" && exec.session.id.trim() || typeof exec?.agent?.session?.id === "string" && exec.agent.session.id.trim() || "";
          const sid = sidCandidate || this.activePhoneRun?.sessionId || `pc_bridge_${randomUUID().slice(0, 8)}`;
          const rid = typeof exec?.runId === "string" && exec.runId.trim() || this.activePhoneRun?.runId || `run_${randomUUID().slice(0, 8)}`;
          this.activePhoneRun = { sessionId: sid, runId: rid };
        }
        try {
          try {
            await this.host.waitUntilReady(this.waitReadyTimeoutMs);
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            return sanitizeLosslessJson({
              ok: false,
              error: {
                code: "phone_reconnecting",
                message: msg,
                retryable: true
              },
              renderedBlocks: [{ type: "text", text: `\u624B\u673A\u5DE5\u5177 ${def.name} \u6682\u4E0D\u53EF\u7528\uFF1A${msg}` }]
            });
          }
          const res = await this.host.executePhoneTool(def.name, args || {}, {
            signal: exec?.signal,
            idempotent: info.readOnly,
            ...this.activePhoneRun && isPhoneControl ? { sessionId: this.activePhoneRun.sessionId, runId: this.activePhoneRun.runId } : {}
          });
          if (res?.ok === false) {
            const errMsg = res.error?.message || "unknown error";
            const hint = res.error?.hint;
            return sanitizeLosslessJson({
              ok: false,
              error: res.error ?? { code: "execution_failed", message: errMsg },
              renderedBlocks: [
                {
                  type: "text",
                  text: `\u624B\u673A\u5DE5\u5177 ${def.name} \u6267\u884C\u5931\u8D25\uFF1A${errMsg}${hint ? `\uFF08\u63D0\u793A\uFF1A${hint}\uFF09` : ""}`
                }
              ]
            });
          }
          const persistedBlocks = [];
          if (Array.isArray(res?.blocks) && res.blocks.length > 0) {
            let imgIdx = 0;
            for (const b of res.blocks) {
              if (b.type === "image" && typeof b.data === "string" && b.data.length > 0) {
                imgIdx += 1;
                const block = await persistImageToBlock(
                  this.resolveAttachments(),
                  b.data,
                  b.mimeType,
                  `${def.name}-${imgIdx}`
                );
                persistedBlocks.push(block);
              } else if (b.type === "text" && typeof b.text === "string") {
                persistedBlocks.push({ type: "text", text: b.text });
              } else {
                persistedBlocks.push({ type: "text", text: JSON.stringify(b) });
              }
            }
          } else {
            persistedBlocks.push({
              type: "text",
              text: JSON.stringify(res?.value ?? res ?? null, null, 2)
            });
          }
          return sanitizeLosslessJson({
            ok: true,
            value: res?.value ?? null,
            renderedBlocks: persistedBlocks
          });
        } finally {
          if (isPhoneControl) {
            this.phoneInFlight = Math.max(0, this.phoneInFlight - 1);
            if (this.phoneInFlight === 0) {
              this.schedulePhoneRunIdleEnd();
            }
          }
        }
      };
      try {
        const dispose = this.toolsService.register({
          name: info.proxyName,
          description: `[\u624B\u673A dsh-Go \u5DE5\u5177 \xB7 ${info.source}] ${def.description}`,
          parameters,
          output: {
            schema: { type: "object", additionalProperties: true },
            render: (_args, value) => {
              const v = value;
              return renderPersistedBlocks(v?.renderedBlocks, value);
            }
          },
          isConcurrencySafe: () => info.readOnly,
          execute: async (args, exec) => {
            if (info.readOnly) {
              return runInvocation(args, exec);
            }
            return this.enqueueWrite(() => runInvocation(args, exec));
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
    const supState = this.host.getSupervisorState();
    const summary = sanitizeLosslessJson(this.host.getStateSummary());
    const deviceName = typeof summary?.deviceName === "string" && summary.deviceName ? summary.deviceName : null;
    const effectiveSynced = this.synced.length > 0 ? this.synced : supState === "ready" && typeof this.host.getPhoneTools === "function" ? filterAndProjectPhoneTools(this.host.getPhoneTools(), {
      prefix: this.prefix,
      include: this.include ?? void 0,
      exclude: [...this.exclude]
    }).map((item) => item.info) : [];
    const lines = [
      "## DSH Go \u624B\u673A\u6865\u63A5\u80FD\u529B (v2)",
      `- \u5F53\u524D\u8FDE\u63A5\u72B6\u6001\uFF1A**${supState}**${deviceName ? `\uFF08\u8BBE\u5907\uFF1A${deviceName}\uFF09` : ""}\uFF08\u7EDF\u4E00 ADB \u96A7\u9053\u627F\u8F7D 60fps \u6295\u5C4F\u4E0E\u5DE5\u5177\u8C03\u7528\uFF09\u3002`,
      `- \u5F53\u524D\u5DE5\u5177\u534F\u4F5C\u8303\u56F4\uFF1A**${toolScope === "collaborate" ? "\u8DE8\u7AEF\u534F\u4F5C (collaborate\uFF1A\u540C\u65F6\u5F00\u653E\u624B\u673A\u5DE5\u5177\u4E0E PC \u672C\u5730\u5DE5\u5177)" : "\u4EC5\u63A7\u5236\u624B\u673A (phone-only\uFF1A\u4EC5\u6302\u8F7D\u624B\u673A\u7AEF\u5DE5\u5177\uFF0C\u9694\u79BB PC \u672C\u5730\u5DE5\u5177)"}**\u3002`,
      `- \u4EBA\u5DE5\u9762\u677F\u63A5\u7BA1\u72B6\u6001\uFF1A${ctrl === "takeover" ? "\u7528\u6237\u6B63\u5728\u63A5\u7BA1\u64CD\u63A7\u9762\u677F" : "\u9762\u677F\u5904\u4E8E\u4EC5\u67E5\u770B\u6A21\u5F0F"}\uFF08\u6CE8\u610F\uFF1A\u4EC5\u67E5\u770B\u6A21\u5F0F\u53EA\u9650\u5236\u7528\u6237\u5728\u53F3\u4FA7\u9762\u677F\u7684\u9F20\u6807\u70B9\u51FB\uFF0C\u4E0D\u5F71\u54CD\u4F60\u6B63\u5E38\u8C03\u7528\u624B\u673A\u5DE5\u5177\uFF09\u3002`
    ];
    if (effectiveSynced.length > 0) {
      const sample = effectiveSynced.slice(0, 12).map((t) => `\`${t.proxyName}\``).join("\u3001");
      lines.push(
        `- \u5DF2\u540C\u6B65 ${effectiveSynced.length} \u4E2A\u624B\u673A dsh-Go \u5DE5\u5177\uFF08\u524D\u7F00 \`${this.prefix}\`\uFF09\uFF1A${sample}${effectiveSynced.length > 12 ? " \u7B49" : ""}\u3002\u622A\u5C4F\u53EF\u4F7F\u7528 \`dshgo_screenshot\` \u6216 \`${this.prefix}mcp__phone__screen\`\u3002`,
        `- \u5E38\u7528\u64CD\u4F5C\u63D0\u793A\uFF1A\u6253\u5F00 DSH Go \u6216\u7CFB\u7EDF\u5E94\u7528\u53EF\u76F4\u63A5\u8C03\u7528 \`${this.prefix}mcp__phone__open({ app: "DSH Go" })\`\uFF08\u65E0\u9700\u5148\u5728 apps \u5217\u8868\u4E2D\u67E5\u5230\uFF09\uFF1B\u82E5 \`tap\` \u8FD4\u56DE\u754C\u9762\u6587\u672C\u672A\u53D8\u5316\uFF0C\u8BF7\u8C03\u7528 \`dshgo_screenshot\` \u6838\u5B9E\u662F\u5426\u6709\u6D6E\u5C42/\u5F39\u7A97\u906E\u6321\uFF1B\u4EC5 \`android_shell\` \u9700\u624B\u673A\u7AEF\u5F00\u542F Shizuku \u6216\u81EA\u8FDE ADB\u3002`,
        `- \u624B\u673A\u63A7\u5236\u60AC\u6D6E\u6761\u81EA\u52A8\u7BA1\u7406\uFF1A\u6574\u8F6E\u5BF9\u8BDD\u7ED3\u675F\u65F6\u4F1A\u81EA\u52A8\u901A\u77E5\u624B\u673A\u7AEF \`dsh-Go\` \u5173\u95ED\u63A7\u5236\u60AC\u6D6E\u6761\u4E14\u4FDD\u6301\u5F53\u524D\u76EE\u6807\u5E94\u7528\u5728\u524D\u53F0\uFF0C\u4E5F\u53EF\u8C03\u7528 \`dshgo_end_phone_control\` \u7ACB\u5373\u5173\u95ED\u3002`
      );
    } else if (supState === "ready") {
      lines.push("- \u624B\u673A\u5DF2\u8FDE\u63A5\uFF0C\u6B63\u5728\u540C\u6B65\u624B\u673A\u7AEF dsh-Go \u5DE5\u5177\u5217\u8868\uFF0C\u53EF\u5148\u8C03\u7528 `dshgo_bridge_status` \u6216 `dshgo_screenshot`\u3002");
    } else if (supState === "disconnected") {
      lines.push("- \u5F53\u524D\u5DF2\u624B\u52A8\u65AD\u5F00\u624B\u673A\u8FDE\u63A5\uFF08\u914D\u5BF9\u6388\u6743\u5DF2\u4FDD\u7559\uFF09\uFF0C\u8BF7\u63D0\u793A\u7528\u6237\u5728\u53F3\u4FA7\u624B\u673A\u5C4F\u5E55\u9762\u677F\u6216\u8BBE\u7F6E\u9875\u70B9\u51FB\u300C\u8FDE\u63A5\u624B\u673A\u300D\u6062\u590D\u8FDE\u63A5\u3002");
    } else if (supState === "connecting") {
      lines.push("- \u6B63\u5728\u81EA\u52A8\u91CD\u8FDE\u624B\u673A\uFF0C\u5DF2\u6302\u8F7D\u7684\u624B\u673A\u5DE5\u5177\u5728\u91CD\u8FDE\u7A97\u53E3\u5185\u4F1A\u81EA\u52A8\u7B49\u5F85\u5E76\u6062\u590D\u3002");
    } else {
      lines.push("- \u624B\u673A\u7AEF\u5C1A\u672A\u914D\u5BF9\uFF0C\u8BF7\u63D0\u793A\u7528\u6237\u5728\u53F3\u4FA7\u624B\u673A\u5C4F\u5E55\u9762\u677F\u5B8C\u6210\u9996\u6B21\u4E00\u952E\u914D\u5BF9\u3002");
    }
    const phoneSkills = typeof this.host.getPhoneSkills === "function" ? this.host.getPhoneSkills() : [];
    const skillNames = ["dsh-go-phone-control-guide", ...phoneSkills.map((s) => s.name).filter((n) => n !== "dsh-go-phone-control-guide")];
    const skillSample = skillNames.slice(0, 10).map((n) => `\`${n}\``).join("\u3001");
    lines.push(
      `- \u4E13\u5C5E\u6307\u5357\u4E0E\u624B\u673A\u7AEF Skills\uFF08\u4EC5\u5728 DSH Go \u6A21\u5F0F\u542F\u7528\uFF09\uFF1A\u5DF2\u6302\u8F7D ${skillNames.length} \u9879\uFF08${skillSample}${skillNames.length > 10 ? " \u7B49" : ""}\uFF09\u3002\u53EF\u901A\u8FC7 \`skill\` \u5DE5\u5177\u67E5\u9605\u5B8C\u6574\u64CD\u4F5C\u89C4\u8303\u4E0E\u624B\u673A\u7AEF\u6307\u5357\uFF1B\u82E5\u624B\u673A\u6280\u80FD\u9644\u5E26\u5B50\u6587\u6863\uFF08\u5982 \`zh-04-phone-control.md\`\uFF09\uFF0C\u53EF\u8C03\u7528 \`dshgo_read_phone_skill_doc({ skillName, path })\` \u76F4\u63A5\u8BFB\u53D6\u3002`
    );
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
      description: "\u67E5\u770B\u5F53\u524D\u8FDE\u63A5\u7684\u624B\u673A\u8BBE\u5907\u3001ADB \u4F20\u8F93\u901A\u9053\u3001\u6295\u5C4F\u72B6\u6001\u3001\u5DF2\u540C\u6B65\u5DE5\u5177\u6570\u91CF\u4E0E\u534F\u4F5C\u8303\u56F4\u3002",
      parameters: { type: "object", properties: {} },
      output: {
        schema: { type: "object", additionalProperties: true },
        render: (_a, v) => [{ type: "text", text: JSON.stringify(v, null, 2) }]
      },
      isConcurrencySafe: () => true,
      execute: async () => sanitizeLosslessJson(this.host.getStateSummary())
    });
    reg({
      name: "dshgo_end_phone_control",
      description: "\u4E3B\u52A8\u7ED3\u675F\u624B\u673A\u7AEF dsh-Go \u5F53\u524D\u64CD\u63A7\u72B6\u6001\u5E76\u5173\u95ED\u624B\u673A\u5C4F\u5E55\u4E0A\u7684\u63A7\u5236\u60AC\u6D6E\u6761\uFF0C\u540C\u65F6\u4FDD\u6301\u5F53\u524D\u76EE\u6807\u5E94\u7528\u5728\u524D\u53F0\uFF08\u9ED8\u8BA4\u5728\u6574\u8F6E\u5BF9\u8BDD\u7ED3\u675F\u65F6\u81EA\u52A8\u5173\u95ED\uFF0C\u4E5F\u53EF\u624B\u52A8\u7ACB\u5373\u5173\u95ED\uFF09\u3002",
      parameters: {
        type: "object",
        properties: {
          completion: { type: "string", description: "\u53EF\u9009\uFF1A\u7ED3\u675F\u539F\u56E0\uFF0C\u9ED8\u8BA4 other\uFF08\u5173\u95ED\u60AC\u6D6E\u6761\u4E14\u4E0D\u5207\u56DE DSH Go \u524D\u53F0\uFF09" }
        }
      },
      output: {
        schema: { type: "object", additionalProperties: true },
        render: (_a, v) => [{ type: "text", text: JSON.stringify(v, null, 2) }]
      },
      isConcurrencySafe: () => true,
      execute: async (args) => sanitizeLosslessJson(
        await this.endActivePhoneControl(
          typeof args?.completion === "string" && args.completion.trim() ? args.completion.trim() : "other"
        )
      )
    });
    reg({
      name: "dshgo_read_phone_skill_doc",
      description: "\u8BFB\u53D6\u624B\u673A\u7AEF dsh-Go \u67D0\u4E2A\u5DF2\u540C\u6B65 Skill \u76EE\u5F55\u4E0B\u7684\u9644\u5E26\u53C2\u8003\u6587\u6863\uFF08\u5982 dsh-go-guide \u7684 zh-04-phone-control.md\uFF09\u3002\u4EC5\u5728 DSH Go \u6A21\u5F0F\u53EF\u7528\u3002",
      parameters: {
        type: "object",
        properties: {
          skillName: { type: "string", description: "\u624B\u673A\u7AEF Skill \u540D\u79F0\uFF0C\u4F8B\u5982 dsh-go-guide" },
          path: { type: "string", description: "\u8BE5 Skill \u76EE\u5F55\u5185\u7684\u76F8\u5BF9\u6587\u4EF6\u8DEF\u5F84\uFF0C\u4F8B\u5982 zh-04-phone-control.md" }
        },
        required: ["skillName", "path"]
      },
      output: {
        schema: { type: "object", additionalProperties: true },
        render: (_a, v) => {
          const val = v;
          if (val?.ok && typeof val.content === "string") {
            return [{ type: "text", text: `# ${val.skillName}/${val.path}

${val.content}` }];
          }
          return [{ type: "text", text: JSON.stringify(v, null, 2) }];
        }
      },
      isConcurrencySafe: () => true,
      execute: async (args) => {
        if (typeof this.host.readPhoneSkillResource !== "function") {
          return sanitizeLosslessJson({ ok: false, error: "\u5F53\u524D\u5BBF\u4E3B\u4E0D\u652F\u6301\u8BFB\u53D6\u624B\u673A\u7AEF Skill \u6587\u6863" });
        }
        await this.host.waitUntilReady(this.waitReadyTimeoutMs);
        const doc = await this.host.readPhoneSkillResource(String(args.skillName || "").trim(), String(args.path || "").trim());
        return sanitizeLosslessJson(doc);
      }
    });
    reg({
      name: "dshgo_screenshot",
      description: "\u901A\u8FC7 ADB \u622A\u53D6\u5F53\u524D\u624B\u673A\u7269\u7406\u4E3B\u5C4F (displayId=0) \u6216\u6307\u5B9A\u5C4F\u5E55\u753B\u9762\uFF0C\u5E76\u6301\u4E45\u5316\u4E3A\u6807\u51C6 DSH \u56FE\u7247\u9644\u4EF6\u3002",
      parameters: {
        type: "object",
        properties: {
          displayId: { type: "integer", description: "\u53EF\u9009\uFF1A\u663E\u793A\u5C4F ID\uFF0C\u9ED8\u8BA4 0\uFF08\u7269\u7406\u4E3B\u5C4F\uFF09" }
        }
      },
      output: {
        schema: { type: "object", additionalProperties: true },
        render: (_a, v) => {
          const val = v;
          return renderPersistedBlocks(val?.renderedBlocks, v);
        }
      },
      isConcurrencySafe: () => true,
      execute: async (args) => {
        await this.host.waitUntilReady(this.waitReadyTimeoutMs);
        const shot = await this.host.capturePhoneScreenshot(args?.displayId);
        const data = shot.base64Data || shot.base64Png;
        const mimeType = shot.mimeType || "image/png";
        const imageBlock = await persistImageToBlock(
          this.resolveAttachments(),
          data,
          mimeType,
          `dshgo_screenshot_d${shot.displayId}`
        );
        const renderedBlocks = [
          {
            type: "text",
            text: `\u624B\u673A\u5C4F\u5E55\u622A\u56FE (displayId=${shot.displayId}, ${shot.width}x${shot.height})`
          },
          imageBlock
        ];
        return sanitizeLosslessJson({
          ok: true,
          displayId: shot.displayId,
          width: shot.width,
          height: shot.height,
          ...imageBlock.type === "image" ? { attachment: imageBlock.attachment } : {},
          renderedBlocks
        });
      }
    });
    reg({
      name: "dshgo_adb_action",
      description: "\u901A\u8FC7 ADB \u5411\u624B\u673A\u53D1\u9001\u70B9\u51FB\u3001\u6ED1\u52A8\u3001\u8F93\u5165\u3001\u6309\u952E\u6216\u542F\u52A8\u5E94\u7528\u6307\u4EE4\uFF08\u5199\u5165\u64CD\u4F5C\u81EA\u52A8\u4E32\u884C\u6392\u961F\u6267\u884C\uFF09\u3002",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["tap", "swipe", "text", "keyevent", "launch"] },
          params: {
            type: "object",
            description: "\u52A8\u4F5C\u53C2\u6570\uFF0C\u5982 {x,y} / {x1,y1,x2,y2,durationMs} / {text} / {keyCode} / {packageName}"
          }
        },
        required: ["action"]
      },
      output: {
        schema: { type: "object", additionalProperties: true },
        render: (_a, v) => [{ type: "text", text: JSON.stringify(v, null, 2) }]
      },
      isConcurrencySafe: () => false,
      execute: async (args) => this.enqueueWrite(async () => {
        await this.host.waitUntilReady(this.waitReadyTimeoutMs);
        return sanitizeLosslessJson(await this.host.runAdbAction(args.action, args.params || {}));
      })
    });
  }
  dispose() {
    this.clearPhoneRunIdleTimer();
    if (this.phoneControlActive) {
      void this.endActivePhoneControl("disposed");
    }
    for (const d of this.lifecycleDisposers) {
      try {
        d();
      } catch {
      }
    }
    this.lifecycleDisposers = [];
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

// src/host/pc-bridge-service.ts
var SCRCPY_VERSION = "3.2";
var SCRCPY_DOWNLOAD_URL = `https://github.com/Genymobile/scrcpy/releases/download/v${SCRCPY_VERSION}/scrcpy-server-v${SCRCPY_VERSION}`;
var SCRCPY_EXPECTED_SHA256 = "627804f320545668fb9f4074887e857517a5e8f814536f333a22e354516607d2";
var SCRCPY_FIRST_FRAME_TIMEOUT_MS = 8e3;
var SNAPSHOT_FALLBACK_INTERVAL_MS = 850;
function getProxyUrlFromEnv() {
  return process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY || process.env.http_proxy || "";
}
async function downloadFileWithOptionalProxy(urlStr, destPath, timeoutMs = 12e3, redirects = 5) {
  const proxyRaw = getProxyUrlFromEnv();
  if (!proxyRaw) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error("\u4E0B\u8F7D\u8D85\u65F6")), timeoutMs);
    timer.unref?.();
    try {
      const res = await fetch(urlStr, { redirect: "follow", signal: controller.signal });
      if (!res.ok || !res.body) {
        throw new Error(`HTTP ${res.status}`);
      }
      await pipeline(res.body, createWriteStream(destPath));
    } finally {
      clearTimeout(timer);
    }
    return;
  }
  const target = new URL(urlStr);
  const proxy = new URL(proxyRaw);
  await new Promise((resolveDone, rejectDone) => {
    const timer = setTimeout(() => {
      rejectDone(new Error("\u4EE3\u7406\u4E0B\u8F7D\u8D85\u65F6"));
    }, timeoutMs);
    timer.unref?.();
    const finishOk = () => {
      clearTimeout(timer);
      resolveDone();
    };
    const finishErr = (err) => {
      clearTimeout(timer);
      rejectDone(err);
    };
    const connectReq = http2.request({
      host: proxy.hostname,
      port: Number(proxy.port) || 8080,
      method: "CONNECT",
      path: `${target.hostname}:${target.port || 443}`,
      headers: { Host: `${target.hostname}:${target.port || 443}` }
    });
    connectReq.on("connect", (res, socket) => {
      if (res.statusCode !== 200) {
        socket.destroy();
        finishErr(new Error(`Proxy CONNECT HTTP ${res.statusCode}`));
        return;
      }
      const req = https.request(
        {
          host: target.hostname,
          port: Number(target.port) || 443,
          path: target.pathname + target.search,
          method: "GET",
          agent: false,
          createConnection: () => tls.connect({ socket, servername: target.hostname }),
          headers: {
            Host: target.host,
            "User-Agent": "dsh-go-bridge/2.0"
          }
        },
        (incoming) => {
          const status = incoming.statusCode || 0;
          if (status >= 300 && status < 400 && incoming.headers.location && redirects > 0) {
            incoming.resume();
            const nextUrl = new URL(incoming.headers.location, urlStr).toString();
            clearTimeout(timer);
            downloadFileWithOptionalProxy(nextUrl, destPath, timeoutMs, redirects - 1).then(resolveDone, rejectDone);
            return;
          }
          if (status < 200 || status >= 300) {
            incoming.resume();
            finishErr(new Error(`HTTP ${status}`));
            return;
          }
          pipeline(incoming, createWriteStream(destPath)).then(finishOk, finishErr);
        }
      );
      req.on("error", finishErr);
      req.end();
    });
    connectReq.on("error", finishErr);
    connectReq.end();
  });
}
var PcBridgeService = class extends EventEmitter6 {
  adb;
  vault;
  supervisor;
  config;
  scrcpyServerPath;
  prefsPath;
  scrcpyEngine = null;
  scrcpyAvailableReason = null;
  screenStarted = false;
  screenError = null;
  firstFrameTimer = null;
  snapshotFallbackTimer = null;
  snapshotFallbackActive = false;
  snapshotFallbackSeq = 0;
  lastSnapshotFrame = null;
  scrcpyDownloadPromise = null;
  displays = [];
  activeDisplayId = 0;
  toolScope;
  controlMode;
  qualityPreset;
  audioMode;
  audioState = "off";
  audioError = null;
  latestPhoneTools = [];
  latestPhoneSkills = [];
  phoneLlmModels = [];
  handoffAlert = null;
  displayFallbackAlert = null;
  constructor(_ctx, config = {}) {
    super();
    this.config = config;
    const pkgRoot = existsSync4(join3(import.meta.dirname, "..", "package.json")) ? resolve(import.meta.dirname, "..") : resolve(import.meta.dirname, "../..");
    const userCacheJar = join3(homedir2(), ".dsh-go-bridge", `scrcpy-server-v${SCRCPY_VERSION}.jar`);
    const candidates = config.scrcpyServerPath ? [config.scrcpyServerPath] : [
      join3(pkgRoot, "resources", "scrcpy", "scrcpy-server.jar"),
      resolve(import.meta.dirname, "..", "resources", "scrcpy", "scrcpy-server.jar"),
      resolve(import.meta.dirname, "..", "..", "resources", "scrcpy", "scrcpy-server.jar"),
      userCacheJar
    ];
    this.scrcpyServerPath = candidates.find((p) => existsSync4(p)) ?? candidates[0];
    if (!existsSync4(this.scrcpyServerPath)) {
      this.scrcpyAvailableReason = `\u7F3A\u5C11 scrcpy-server.jar\uFF08\u9884\u671F\u8DEF\u5F84\uFF1A${this.scrcpyServerPath}\uFF09`;
    }
    this.adb = new AdbManager({ adbPath: config.adbPath });
    this.vault = new AuthVault({ filePath: config.vaultPath });
    this.prefsPath = config.prefsPath ?? join3(dirname2(this.vault.filePath), "prefs.json");
    const loadedPrefs = this.loadPrefs();
    this.toolScope = loadedPrefs?.toolScope ?? config.defaultToolScope ?? "phone-only";
    this.controlMode = config.defaultControlMode ?? "view-only";
    this.qualityPreset = normalizeQualityPreset(
      loadedPrefs?.qualityPreset ?? config.defaultQuality ?? config.defaultQualityMode,
      "balanced"
    );
    this.audioMode = normalizeAudioOutputMode(
      loadedPrefs?.audioMode ?? config.defaultAudioMode,
      "phone-only"
    );
    this.supervisor = new ConnectionSupervisor({
      adb: this.adb,
      vault: this.vault,
      remoteBridgePort: config.bridgeRemotePort ?? 3089
    });
    this.supervisor.on("snapshot", () => this.emitState());
    this.supervisor.on("ready", ({ serial, transport, client }) => {
      void this.onSupervisorReady(serial, transport, client);
    });
    this.supervisor.on("disconnected", () => {
      void this.stopScrcpy();
    });
    this.supervisor.on("revoked", () => {
      this.latestPhoneTools = [];
      this.latestPhoneSkills = [];
      this.phoneLlmModels = [];
      void this.stopScrcpy();
      this.emit("tools-updated", this.latestPhoneTools);
      this.emit("skills-updated", this.latestPhoneSkills);
      this.emit("llm-updated", this.phoneLlmModels);
      this.emitState();
    });
    this.supervisor.on("tools-changed", () => {
      void this.syncPhoneCapabilities();
    });
    this.supervisor.on("skills-changed", () => {
      void this.syncPhoneSkills();
    });
    this.supervisor.on("handoff", (msg) => {
      this.handoffAlert = {
        reason: typeof msg?.reason === "string" ? msg.reason : "\u624B\u673A\u7AEF\u8BF7\u6C42\u4EBA\u5DE5\u63A5\u7BA1",
        at: typeof msg?.at === "number" ? msg.at : Date.now()
      };
      this.emitState();
    });
  }
  loadPrefs() {
    if (!existsSync4(this.prefsPath)) return null;
    try {
      const raw = JSON.parse(readFileSync2(this.prefsPath, "utf8"));
      return {
        ...raw?.toolScope === "collaborate" || raw?.toolScope === "phone-only" ? { toolScope: raw.toolScope } : {},
        ...raw?.qualityPreset ? { qualityPreset: normalizeQualityPreset(raw.qualityPreset) } : {},
        ...raw?.audioMode ? { audioMode: normalizeAudioOutputMode(raw.audioMode) } : {}
      };
    } catch {
      return null;
    }
  }
  savePrefs() {
    try {
      mkdirSync3(dirname2(this.prefsPath), { recursive: true });
      const tmp = `${this.prefsPath}.${process.pid}.${Date.now()}.tmp`;
      const payload = {
        v: 2,
        toolScope: this.toolScope,
        qualityPreset: this.qualityPreset,
        audioMode: this.audioMode
      };
      writeFileSync3(tmp, JSON.stringify(payload, null, 2) + "\n", "utf8");
      renameSync2(tmp, this.prefsPath);
    } catch {
    }
  }
  start() {
    if (this.config.autoConnect !== false) {
      this.supervisor.start();
    }
  }
  async stop() {
    await this.stopScrcpy();
    await this.supervisor.stop();
  }
  getSupervisorState() {
    return this.supervisor.state;
  }
  isAuthorized() {
    return this.supervisor.state === "ready" && this.supervisor.client !== null;
  }
  waitUntilReady(timeoutMs = 8e3) {
    return this.supervisor.waitUntilReady(timeoutMs);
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
  getPhoneSkills() {
    return this.latestPhoneSkills.map((s) => ({
      ...s,
      ...s.resourceFiles ? { resourceFiles: [...s.resourceFiles] } : {}
    }));
  }
  async getPhoneSkillDocument(name2) {
    const client = this.supervisor.client;
    if (!client) return null;
    try {
      return await client.getSkill(name2);
    } catch {
      return null;
    }
  }
  async readPhoneSkillResource(skillName, relPath) {
    const client = await this.waitUntilReady(8e3);
    return client.readSkillResource(skillName, relPath);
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
    this.savePrefs();
    this.emit("tool-scope-change", scope);
    this.emitState();
    return this.toolScope;
  }
  getControlMode() {
    return this.controlMode;
  }
  setControlMode(mode) {
    this.controlMode = mode;
    if (mode === "takeover") {
      this.handoffAlert = null;
    }
    this.scrcpyEngine?.setControlMode(mode);
    this.emitState();
    return this.controlMode;
  }
  async setQualityPreset(preset) {
    const normalized = normalizeQualityPreset(preset, this.qualityPreset);
    this.qualityPreset = normalized;
    this.savePrefs();
    if (this.scrcpyEngine) {
      await this.scrcpyEngine.setQuality(normalized);
    }
    this.emitState();
    return SCRCPY_QUALITY_PROFILES[this.qualityPreset];
  }
  getAudioMode() {
    return this.audioMode;
  }
  async setAudioMode(mode) {
    const normalized = normalizeAudioOutputMode(mode, this.audioMode);
    this.audioMode = normalized;
    this.savePrefs();
    if (this.scrcpyEngine) {
      await this.scrcpyEngine.setAudioMode(normalized);
      const cur = this.scrcpyEngine.currentAudioState;
      this.audioState = cur.state;
      this.audioError = cur.error;
    } else {
      this.audioState = "off";
      this.audioError = null;
    }
    this.emitState();
    return this.audioMode;
  }
  async setActiveDisplay(displayId) {
    const target = Number.isInteger(displayId) && displayId >= 0 ? displayId : 0;
    this.activeDisplayId = target;
    this.displayFallbackAlert = null;
    if (this.scrcpyEngine) {
      await this.scrcpyEngine.setDisplayId(target);
    }
    this.emitState();
  }
  requestKeyframe() {
    this.scrcpyEngine?.requestKeyframe();
  }
  getCachedScrcpyFrames() {
    return {
      config: this.scrcpyEngine?.getCachedConfig() ?? null,
      keyframe: this.scrcpyEngine?.getCachedKeyframe() ?? null,
      snapshot: this.snapshotFallbackActive ? this.lastSnapshotFrame : null
    };
  }
  async retryScreenStream() {
    const serial = this.supervisor.serial;
    if (!serial) {
      return this.triggerReconnect();
    }
    await this.startScrcpy(serial);
    return this.getState();
  }
  async endPhoneRun(options = {}) {
    const client = this.supervisor.client;
    if (!client) {
      return { ok: true, ended: false, reason: "not_connected" };
    }
    try {
      return await client.endPhoneRun(options);
    } catch (err) {
      return { ok: false, ended: false, reason: err instanceof Error ? err.message : String(err) };
    }
  }
  async pairUsbDevice(serial, enableWireless = true) {
    await this.supervisor.pairUsbDevice(serial, { enableWireless });
    return this.getState();
  }
  async pairWirelessOneStep(pairAddress, pairingCode, connectAddress) {
    await this.supervisor.pairWirelessOneStep(pairAddress, pairingCode, { connectAddress });
    return this.getState();
  }
  async connect() {
    await this.supervisor.refreshDiscovery();
    await this.supervisor.connect();
    if (this.supervisor.serial) {
      await this.refreshDisplays();
    }
    return this.getState();
  }
  async disconnect() {
    await this.endPhoneRun({ completion: "other" }).catch(() => void 0);
    await this.stopScrcpy();
    await this.supervisor.disconnect();
    this.emitState();
    return this.getState();
  }
  async triggerReconnect() {
    await this.supervisor.refreshDiscovery();
    await this.supervisor.triggerReconnect();
    if (this.supervisor.serial) {
      await this.refreshDisplays();
    }
    return this.getState();
  }
  async unpair(options = {}) {
    await this.supervisor.unpair(options);
    if (this.supervisor.state === "unpaired") {
      this.latestPhoneTools = [];
      this.latestPhoneSkills = [];
      this.phoneLlmModels = [];
      this.displays = [];
      this.activeDisplayId = 0;
      this.emit("tools-updated", this.latestPhoneTools);
      this.emit("skills-updated", this.latestPhoneSkills);
      this.emit("llm-updated", this.phoneLlmModels);
    }
    this.emitState();
    return this.getState();
  }
  async refreshDisplays() {
    const serial = this.supervisor.serial;
    if (!serial) return [];
    try {
      this.displays = await this.adb.listDisplays(serial);
    } catch {
      this.displays = [];
    }
    this.emitState();
    return this.displays;
  }
  async sendScreenControl(command) {
    if (this.scrcpyEngine) {
      return this.scrcpyEngine.sendHumanControl(command);
    }
    if (this.snapshotFallbackActive) {
      if (this.controlMode !== "takeover") {
        return { ok: false, code: "view_only", message: "\u5F53\u524D\u4E3A\u4EC5\u67E5\u770B\u6A21\u5F0F\uFF0C\u8BF7\u5148\u5F00\u542F\u300C\u63A5\u7BA1\u300D(Ctrl+Shift+T)" };
      }
      const serial = this.supervisor.serial;
      if (!serial) {
        return { ok: false, code: "not_connected", message: "\u5F53\u524D\u672A\u8FDE\u63A5\u624B\u673A\u8BBE\u5907" };
      }
      if (command.type === "touch-up") {
        await this.adb.runInputCommand(serial, "tap", { x: command.x, y: command.y }, this.activeDisplayId);
        return { ok: true };
      }
      if (command.type === "key") {
        await this.adb.runInputCommand(serial, "keyevent", { keyCode: command.keyCode }, this.activeDisplayId);
        return { ok: true };
      }
      if (command.type === "text") {
        await this.adb.runInputCommand(serial, "text", { text: command.text }, this.activeDisplayId);
        return { ok: true };
      }
      return { ok: true };
    }
    return { ok: false, code: "no_screen_session", message: "\u5F53\u524D\u6CA1\u6709\u6D3B\u8DC3\u7684\u624B\u673A\u6295\u5C4F\u4F1A\u8BDD" };
  }
  /** Agent ADB action: NEVER gated by human `view-only` panel mode. */
  async runAdbAction(action, params) {
    const serial = this.supervisor.serial;
    if (!serial) {
      return { ok: false, code: "not_connected", message: "\u5F53\u524D\u672A\u8FDE\u63A5\u624B\u673A\u8BBE\u5907" };
    }
    const output = await this.adb.runInputCommand(serial, action, params, this.activeDisplayId);
    return { ok: true, output: output.trim() };
  }
  async executePhoneTool(name2, args, options = {}) {
    const client = await this.waitUntilReady(8e3);
    return client.executeTool(name2, args, {
      signal: options.signal,
      idempotent: options.idempotent,
      sessionId: options.sessionId,
      runId: options.runId
    });
  }
  streamPhoneLlm(req) {
    const client = this.supervisor.client;
    if (!client) {
      throw new Error("\u672A\u8FDE\u63A5\u5230\u5DF2\u6388\u6743\u7684\u624B\u673A dsh-Go");
    }
    const matched = req.model ? this.phoneLlmModels.find((m) => m.id === req.model) : void 0;
    return client.streamPhoneLlm({
      ...req,
      ...matched?.provider && matched.provider !== "dsh-go-phone" && !req.provider ? { provider: matched.provider } : {},
      ...matched?.modelId ? { model: matched.modelId } : {}
    });
  }
  async capturePhoneScreenshot(displayId) {
    const serial = this.supervisor.serial;
    if (!serial) {
      throw new Error("\u672A\u8FDE\u63A5\u4EFB\u4F55 Android \u8BBE\u5907");
    }
    const targetDisplay = displayId ?? this.activeDisplayId;
    const imgBuf = await this.adb.captureScreenshotPng(serial, targetDisplay);
    const info = detectImageMimeAndSize(imgBuf);
    const b64 = imgBuf.toString("base64");
    return {
      base64Png: b64,
      base64Data: b64,
      mimeType: info.mimeType || "image/png",
      width: info.width,
      height: info.height,
      displayId: targetDisplay
    };
  }
  getState() {
    const snap = this.supervisor.getSnapshot();
    const syncedTools = snap.state === "ready" || snap.state === "connecting" && this.latestPhoneTools.length > 0 ? filterAndProjectPhoneTools(this.latestPhoneTools, this.getToolOptions()).map((x) => x.info) : [];
    const pairedDevices = snap.pairedDevices.map((entry) => ({
      bridgeInstanceId: entry.bridgeInstanceId,
      deviceName: entry.deviceName,
      lastUsedAt: entry.lastUsedAt,
      ...entry.lastSerial ? { lastSerial: entry.lastSerial } : {},
      ...entry.lastWlanIp ? { lastWlanIp: entry.lastWlanIp } : {},
      ...entry.lastWirelessEndpoint ? { lastWirelessEndpoint: entry.lastWirelessEndpoint } : {}
    }));
    const scrcpyAvailable = existsSync4(this.scrcpyServerPath);
    const activeScreenTransport = this.scrcpyEngine ? "adb-scrcpy" : this.snapshotFallbackActive ? "adb-snapshot" : null;
    return sanitizeLosslessJson({
      state: snap.state,
      errorMessage: snap.errorMessage,
      statusDetail: this.screenError && snap.state === "ready" ? this.screenError : snap.statusDetail,
      activeSerial: snap.activeSerial,
      activeLinkTransport: snap.activeTransport,
      activeScreenTransport,
      localBridgePort: snap.localBridgePort,
      devices: snap.devices,
      health: snap.health,
      displays: this.displays,
      activeDisplayId: this.activeDisplayId,
      toolScope: this.toolScope,
      controlMode: this.controlMode,
      qualityPreset: this.qualityPreset,
      qualityProfile: SCRCPY_QUALITY_PROFILES[this.qualityPreset],
      audioMode: this.audioMode,
      audioState: this.audioState,
      audioError: this.audioError,
      rttMs: snap.lastRttMs,
      syncedTools,
      phoneLlmModels: this.isAuthorized() ? this.getPhoneLlmModels() : [],
      handoffAlert: this.handoffAlert,
      displayFallbackAlert: this.displayFallbackAlert,
      scrcpyAvailable,
      scrcpyServerPath: this.scrcpyServerPath,
      scrcpyAvailableReason: scrcpyAvailable ? null : this.scrcpyAvailableReason || `\u7F3A\u5C11 scrcpy-server.jar\uFF08${this.scrcpyServerPath}\uFF09`,
      screenStarted: this.screenStarted,
      screenError: this.screenError,
      pairedDevices
    });
  }
  getStateSummary() {
    const s = this.getState();
    return sanitizeLosslessJson({
      state: s.state,
      activeSerial: s.activeSerial,
      activeLinkTransport: s.activeLinkTransport,
      activeScreenTransport: s.activeScreenTransport,
      deviceName: s.health?.deviceName ?? null,
      toolScope: s.toolScope,
      controlMode: s.controlMode,
      qualityPreset: s.qualityPreset,
      audioMode: s.audioMode,
      audioState: s.audioState,
      audioError: s.audioError,
      rttMs: s.rttMs,
      activeDisplayId: s.activeDisplayId,
      displays: s.displays,
      scrcpyAvailable: s.scrcpyAvailable,
      scrcpyServerPath: s.scrcpyServerPath,
      scrcpyAvailableReason: s.scrcpyAvailableReason,
      screenStarted: s.screenStarted,
      screenError: s.screenError,
      syncedPhoneToolsCount: s.syncedTools.length,
      syncedPhoneTools: s.syncedTools.map((t) => t.proxyName),
      syncedPhoneSkillsCount: this.latestPhoneSkills.length,
      syncedPhoneSkills: this.latestPhoneSkills.map((sk) => sk.name),
      phoneLlmModelsCount: s.phoneLlmModels.length
    });
  }
  async onSupervisorReady(serial, transport, client) {
    await this.syncPhoneCapabilities(client);
    await this.refreshDisplays();
    this.activeDisplayId = 0;
    if (!this.loadPrefs()?.qualityPreset) {
      this.qualityPreset = transport === "usb" ? "high" : "balanced";
    }
    await this.startScrcpy(serial);
    this.emitState();
  }
  async syncPhoneSkills(client = this.supervisor.client) {
    if (!client) return;
    try {
      const { skills } = await client.listSkills();
      this.latestPhoneSkills = Array.isArray(skills) ? skills : [];
      this.emit("skills-updated", this.latestPhoneSkills);
    } catch {
    }
  }
  async syncPhoneCapabilities(client = this.supervisor.client) {
    if (!client) return;
    try {
      const { tools } = await client.listTools();
      this.latestPhoneTools = Array.isArray(tools) ? tools : [];
      this.emit("tools-updated", this.latestPhoneTools);
    } catch {
    }
    await this.syncPhoneSkills(client);
    try {
      const models = await client.listPhoneLlmModels();
      this.phoneLlmModels = models.length > 0 ? models : [DEFAULT_PHONE_LLM_MODEL];
    } catch {
      this.phoneLlmModels = [DEFAULT_PHONE_LLM_MODEL];
    }
    this.emit("llm-updated", this.phoneLlmModels);
    this.emitState();
  }
  async ensureScrcpyServerJar() {
    if (existsSync4(this.scrcpyServerPath)) {
      this.scrcpyAvailableReason = null;
      return true;
    }
    const userCacheJar = join3(homedir2(), ".dsh-go-bridge", `scrcpy-server-v${SCRCPY_VERSION}.jar`);
    if (!this.config.scrcpyServerPath && existsSync4(userCacheJar)) {
      this.scrcpyServerPath = userCacheJar;
      this.scrcpyAvailableReason = null;
      return true;
    }
    if (this.config.autoDownloadScrcpy === false) {
      this.scrcpyAvailableReason = `\u7F3A\u5C11\u5185\u7F6E scrcpy-server.jar\uFF08\u9884\u671F\u8DEF\u5F84\uFF1A${this.scrcpyServerPath}\uFF09\uFF0C\u4E14\u5DF2\u7981\u7528\u81EA\u52A8\u4E0B\u8F7D`;
      return false;
    }
    if (this.scrcpyDownloadPromise) {
      return this.scrcpyDownloadPromise;
    }
    this.scrcpyDownloadPromise = (async () => {
      const targetPath = userCacheJar;
      const tmpPath = `${targetPath}.${process.pid}.tmp`;
      try {
        mkdirSync3(dirname2(targetPath), { recursive: true });
        await downloadFileWithOptionalProxy(SCRCPY_DOWNLOAD_URL, tmpPath, 12e3);
        const hash = createHash2("sha256").update(readFileSync2(tmpPath)).digest("hex");
        if (hash !== SCRCPY_EXPECTED_SHA256) {
          throw new Error(`SHA-256 \u6821\u9A8C\u4E0D\u5339\u914D\uFF08${hash.slice(0, 12)}\uFF09`);
        }
        renameSync2(tmpPath, targetPath);
        this.scrcpyServerPath = targetPath;
        this.scrcpyAvailableReason = null;
        return true;
      } catch (err) {
        rmSync(tmpPath, { force: true });
        const detail = err instanceof Error ? err.message : String(err);
        this.scrcpyAvailableReason = `\u7F3A\u5C11 scrcpy-server.jar\uFF08${this.scrcpyServerPath}\uFF09\uFF0C\u81EA\u52A8\u4E0B\u8F7D\u5931\u8D25\uFF1A${detail}`;
        return false;
      } finally {
        this.scrcpyDownloadPromise = null;
      }
    })();
    return this.scrcpyDownloadPromise;
  }
  clearFirstFrameTimer() {
    if (this.firstFrameTimer) {
      clearTimeout(this.firstFrameTimer);
      this.firstFrameTimer = null;
    }
  }
  stopSnapshotFallback() {
    this.snapshotFallbackActive = false;
    this.snapshotFallbackSeq += 1;
    this.lastSnapshotFrame = null;
    if (this.snapshotFallbackTimer) {
      clearTimeout(this.snapshotFallbackTimer);
      this.snapshotFallbackTimer = null;
    }
  }
  startSnapshotFallback(serial, reason) {
    this.stopSnapshotFallback();
    this.snapshotFallbackActive = true;
    this.screenError = reason;
    const seq = ++this.snapshotFallbackSeq;
    const tick = async () => {
      if (!this.snapshotFallbackActive || seq !== this.snapshotFallbackSeq) return;
      if (this.supervisor.serial !== serial) {
        this.stopSnapshotFallback();
        return;
      }
      try {
        const imgBuf = await this.adb.captureScreenshotPng(serial, this.activeDisplayId);
        if (!this.snapshotFallbackActive || seq !== this.snapshotFallbackSeq) return;
        const info = detectImageMimeAndSize(imgBuf);
        const pkt = {
          kind: "snapshot",
          mimeType: info.mimeType === "image/jpeg" || info.mimeType === "image/webp" ? info.mimeType : "image/png",
          width: info.width,
          height: info.height,
          displayId: this.activeDisplayId,
          data: new Uint8Array(imgBuf.buffer, imgBuf.byteOffset, imgBuf.byteLength)
        };
        this.lastSnapshotFrame = pkt;
        if (!this.screenStarted) {
          this.screenStarted = true;
          this.emitState();
        }
        this.emit("frame", pkt);
      } catch {
      } finally {
        if (this.snapshotFallbackActive && seq === this.snapshotFallbackSeq) {
          this.snapshotFallbackTimer = setTimeout(() => void tick(), SNAPSHOT_FALLBACK_INTERVAL_MS);
          this.snapshotFallbackTimer.unref?.();
        }
      }
    };
    this.emitState();
    void tick();
  }
  async startScrcpy(serial) {
    await this.stopScrcpy();
    this.screenStarted = false;
    this.screenError = null;
    const jarReady = await this.ensureScrcpyServerJar();
    if (!jarReady) {
      const reason = this.scrcpyAvailableReason || `\u7F3A\u5C11 scrcpy-server.jar\uFF08\u9884\u671F\u8DEF\u5F84\uFF1A${this.scrcpyServerPath}\uFF09\uFF0C\u5DF2\u964D\u7EA7\u4E3A ADB \u9759\u5E27\u6A21\u5F0F`;
      this.startSnapshotFallback(serial, reason);
      return;
    }
    const engine = new ScrcpyEngine({
      adbManager: this.adb,
      serial,
      scrcpyServerPath: this.scrcpyServerPath,
      displayId: this.activeDisplayId,
      initialControlMode: this.controlMode,
      initialQuality: this.qualityPreset,
      initialAudioMode: this.audioMode
    });
    this.scrcpyEngine = engine;
    engine.on("frame", (pkt) => {
      if (pkt.kind === "scrcpy-config" || pkt.kind === "scrcpy-frame") {
        this.clearFirstFrameTimer();
        if (this.snapshotFallbackActive) {
          this.stopSnapshotFallback();
        }
        if (!this.screenStarted || this.screenError !== null) {
          this.screenStarted = true;
          this.screenError = null;
          this.emitState();
        }
      }
      this.emit("frame", pkt);
    });
    engine.on("display-change", (id) => {
      this.activeDisplayId = id;
      this.emitState();
    });
    engine.on("display-fallback", (evt) => {
      this.displayFallbackAlert = { reason: evt.reason, at: Date.now() };
      this.emitState();
    });
    engine.on("control-mode-change", (mode) => {
      this.controlMode = mode;
      this.emitState();
    });
    engine.on("audio-change", (evt) => {
      this.audioMode = evt.mode;
      this.audioState = evt.state;
      this.audioError = evt.error;
      this.emitState();
    });
    engine.on("error", (err) => {
      const msg = err instanceof Error ? err.message : String(err);
      this.screenError = `\u786C\u4EF6\u6295\u5C4F\u5F02\u5E38\uFF1A${msg}`;
      this.emitState();
    });
    this.clearFirstFrameTimer();
    this.firstFrameTimer = setTimeout(() => {
      this.firstFrameTimer = null;
      if (this.scrcpyEngine === engine && !this.screenStarted) {
        const reason = "\u786C\u4EF6\u6295\u5C4F\u542F\u52A8\u8D85\u65F6\uFF088 \u79D2\u5185\u672A\u6536\u5230 H.264 \u89C6\u9891\u5E27\uFF09\uFF0C\u5DF2\u5207\u6362\u4E3A\u663E\u5F0F ADB \u9759\u5E27\u6A21\u5F0F\uFF0C\u53EF\u968F\u65F6\u70B9\u51FB\u300C\u91CD\u8BD5\u786C\u4EF6\u6295\u5C4F\u300D";
        void this.stopScrcpy().then(() => {
          if (this.supervisor.serial === serial) {
            this.startSnapshotFallback(serial, reason);
          }
        });
      }
    }, SCRCPY_FIRST_FRAME_TIMEOUT_MS);
    this.firstFrameTimer.unref?.();
    try {
      await engine.start();
      this.emitState();
    } catch (err) {
      this.clearFirstFrameTimer();
      const msg = err instanceof Error ? err.message : String(err);
      if (this.scrcpyEngine === engine) {
        this.scrcpyEngine = null;
      }
      engine.removeAllListeners();
      await engine.stop().catch(() => void 0);
      this.startSnapshotFallback(serial, `\u786C\u4EF6\u6295\u5C4F\u542F\u52A8\u5931\u8D25\uFF1A${msg}\uFF08\u5DF2\u5207\u6362\u4E3A\u663E\u5F0F ADB \u9759\u5E27\u6A21\u5F0F\uFF09`);
    }
  }
  async stopScrcpy() {
    this.clearFirstFrameTimer();
    this.stopSnapshotFallback();
    this.screenStarted = false;
    this.audioState = "off";
    this.audioError = null;
    const cur = this.scrcpyEngine;
    this.scrcpyEngine = null;
    if (cur) {
      cur.removeAllListeners();
      await cur.stop();
    }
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
var WS_SCREEN_ALIAS = "/bridge/screen";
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
function mountPcBridgeWebRoutes(ctx, service) {
  const wss = new WebSocketServer({ noServer: true });
  const clients = /* @__PURE__ */ new Set();
  let lastConfigFrame = null;
  let lastKeyframeFrame = null;
  let lastSnapshotFrame = null;
  let injectedConnection;
  const disposers = [];
  const checkGuard = (req) => {
    const conn = injectedConnection ?? ctx.get?.("connection");
    if (!conn || typeof conn.requestRejection !== "function") return 503;
    return conn.requestRejection(req);
  };
  const broadcastState = () => {
    const msg = JSON.stringify({ type: "state", state: service.getState() });
    for (const ws of clients) {
      if (ws.readyState === WebSocket2.OPEN) ws.send(msg);
    }
  };
  const broadcastFrame = (pkt) => {
    const bin = encodeBinaryVideoFrame(pkt);
    if (pkt.kind === "scrcpy-config") {
      lastConfigFrame = bin;
      lastKeyframeFrame = null;
      lastSnapshotFrame = null;
    } else if (pkt.kind === "scrcpy-frame" && pkt.keyframe) {
      lastKeyframeFrame = bin;
      lastSnapshotFrame = null;
    } else if (pkt.kind === "snapshot") {
      lastSnapshotFrame = bin;
    }
    for (const ws of clients) {
      if (ws.readyState === WebSocket2.OPEN) {
        if (pkt.kind === "scrcpy-frame" && !pkt.keyframe && ws.bufferedAmount > 512 * 1024) continue;
        if (pkt.kind === "scrcpy-audio" && ws.bufferedAmount > 128 * 1024) continue;
        ws.send(bin);
      }
    }
  };
  service.on("state", broadcastState);
  service.on("frame", broadcastFrame);
  wss.on("connection", (ws) => {
    clients.add(ws);
    ws.send(JSON.stringify({ type: "state", state: service.getState() }));
    const cached = service.getCachedScrcpyFrames?.();
    if (cached?.config) {
      ws.send(encodeBinaryVideoFrame(cached.config));
      if (cached.keyframe) ws.send(encodeBinaryVideoFrame(cached.keyframe));
    } else if (cached?.snapshot) {
      ws.send(encodeBinaryVideoFrame(cached.snapshot));
    } else if (lastConfigFrame) {
      ws.send(lastConfigFrame);
      if (lastKeyframeFrame) ws.send(lastKeyframeFrame);
    } else if (lastSnapshotFrame) {
      ws.send(lastSnapshotFrame);
    }
    ws.on("message", async (raw, isBinary) => {
      if (isBinary) return;
      try {
        const msg = JSON.parse(raw.toString("utf8"));
        if (msg.type === "control" && msg.command) {
          const result = await service.sendScreenControl(msg.command);
          if (!result.ok) {
            ws.send(JSON.stringify({ type: "control-rejected", ...result }));
          }
        } else if (msg.type === "set-control-mode" && (msg.mode === "view-only" || msg.mode === "takeover")) {
          service.setControlMode(msg.mode);
        } else if (msg.type === "set-audio-mode" && msg.mode) {
          await service.setAudioMode(normalizeAudioOutputMode(msg.mode, service.getAudioMode()));
        } else if (msg.type === "request-keyframe") {
          service.requestKeyframe();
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
        return sendJson(res, 200, service.getState());
      }
      if (path === `${PREFIX}/api/pair/usb` && req.method === "POST") {
        const body = await readJsonBody(req);
        const serial = typeof body.serial === "string" && body.serial.trim() ? body.serial.trim() : void 0;
        const enableWireless = body.enableWireless !== false;
        const state = await service.pairUsbDevice(serial, enableWireless);
        return sendJson(res, 200, state);
      }
      if (path === `${PREFIX}/api/pair/wireless` && req.method === "POST") {
        const body = await readJsonBody(req);
        const pairAddress = String(body.pairAddress || "").trim();
        const pairingCode = String(body.pairingCode || "").trim();
        const connectAddress = typeof body.connectAddress === "string" && body.connectAddress.trim() ? body.connectAddress.trim() : void 0;
        const state = await service.pairWirelessOneStep(pairAddress, pairingCode, connectAddress);
        return sendJson(res, 200, state);
      }
      if (path === `${PREFIX}/api/connect` && req.method === "POST") {
        const state = await service.connect();
        return sendJson(res, 200, state);
      }
      if (path === `${PREFIX}/api/disconnect` && req.method === "POST") {
        const state = await service.disconnect();
        return sendJson(res, 200, state);
      }
      if (path === `${PREFIX}/api/reconnect` && req.method === "POST") {
        const state = await service.triggerReconnect();
        return sendJson(res, 200, state);
      }
      if (path === `${PREFIX}/api/screen/retry` && req.method === "POST") {
        const state = await service.retryScreenStream();
        return sendJson(res, 200, state);
      }
      if (path === `${PREFIX}/api/phone-run-end` && req.method === "POST") {
        const body = await readJsonBody(req);
        const result = await service.endPhoneRun({
          sessionId: typeof body.sessionId === "string" ? body.sessionId : void 0,
          runId: typeof body.runId === "string" ? body.runId : void 0,
          completion: typeof body.completion === "string" ? body.completion : "other"
        });
        return sendJson(res, 200, result);
      }
      if (path === `${PREFIX}/api/unpair` && req.method === "POST") {
        const body = await readJsonBody(req);
        const state = await service.unpair({
          revokeOnPhone: body.revokeOnPhone !== false,
          bridgeInstanceId: typeof body.bridgeInstanceId === "string" ? body.bridgeInstanceId : void 0
        });
        return sendJson(res, 200, state);
      }
      if (path === `${PREFIX}/api/tool-scope` && req.method === "POST") {
        const body = await readJsonBody(req);
        const scope = body.scope === "collaborate" ? "collaborate" : "phone-only";
        service.setToolScope(scope);
        return sendJson(res, 200, { ok: true, toolScope: scope, state: service.getState() });
      }
      if (path === `${PREFIX}/api/control-mode` && req.method === "POST") {
        const body = await readJsonBody(req);
        const mode = body.mode === "takeover" ? "takeover" : "view-only";
        service.setControlMode(mode);
        return sendJson(res, 200, { ok: true, controlMode: mode });
      }
      if (path === `${PREFIX}/api/quality` && req.method === "POST") {
        const body = await readJsonBody(req);
        const preset = normalizeQualityPreset(body.preset ?? body.mode, "balanced");
        const profile = await service.setQualityPreset(preset);
        return sendJson(res, 200, { ok: true, qualityPreset: preset, qualityProfile: profile, state: service.getState() });
      }
      if (path === `${PREFIX}/api/audio` && req.method === "POST") {
        const body = await readJsonBody(req);
        const mode = normalizeAudioOutputMode(body.mode, service.getAudioMode());
        const applied = await service.setAudioMode(mode);
        return sendJson(res, 200, { ok: true, audioMode: applied, state: service.getState() });
      }
      if (path === `${PREFIX}/api/display` && req.method === "POST") {
        const body = await readJsonBody(req);
        const displayId = Number(body.displayId ?? 0);
        await service.setActiveDisplay(Number.isInteger(displayId) && displayId >= 0 ? displayId : 0);
        return sendJson(res, 200, { ok: true, activeDisplayId: service.getState().activeDisplayId });
      }
      if (path === `${PREFIX}/api/screenshot.png` && req.method === "GET") {
        const dParam = url.searchParams.get("displayId");
        const shot = await service.capturePhoneScreenshot(dParam !== null ? Number(dParam) : void 0);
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
  const upgradeHandler = (req, socket, head) => {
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
  };
  const attachWebServer = (webServer) => {
    disposers.push(webServer.register({ kind: "prefix", path: PREFIX, handler: handleHttp }));
    disposers.push(webServer.registerUpgrade({ path: WS_PATH, handler: upgradeHandler }));
    disposers.push(webServer.registerUpgrade({ path: WS_SCREEN_ALIAS, handler: upgradeHandler }));
  };
  if (typeof ctx.inject === "function") {
    ctx.inject(["connection"], (scoped) => {
      if (scoped.connection) injectedConnection = scoped.connection;
    });
    ctx.inject(["webServer"], (scoped) => {
      if (scoped.webServer) attachWebServer(scoped.webServer);
    });
  } else {
    injectedConnection = ctx.get?.("connection");
    const ws = ctx.get?.("webServer");
    if (ws) attachWebServer(ws);
  }
  const dispose = () => {
    service.off("state", broadcastState);
    service.off("frame", broadcastFrame);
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

// src/host/phone-skill-bridge.ts
var PHONE_SKILL_PROVIDER_NAME = "dsh-go-phone-bridge";
var SKILL_NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
var BUILTIN_DSH_GO_GUIDE_SKILL = {
  name: "dsh-go-phone-control-guide",
  description: "DSH Go \u624B\u673A\u64CD\u63A7\u64CD\u4F5C\u89C4\u8303\u3001\u901A\u9053\u5206\u5DE5\u3001\u5B89\u5168\u8FB9\u754C\u4E0E\u6392\u969C\u6307\u5357\uFF08\u4EC5\u9650 PC DSH Go \u6A21\u5F0F\uFF09\u3002",
  whenToUse: "\u4F7F\u7528 DSH Go \u6A21\u5F0F\u64CD\u63A7 Android \u624B\u673A\u3001\u5904\u7406\u5C4F\u5E55\u53F7 sNNN\u3001\u654F\u611F\u64CD\u4F5C\u4EA4\u8FD8\u3001\u6216\u6392\u67E5\u624B\u673A\u7AEF\u5DE5\u5177/\u6295\u5C4F\u95EE\u9898\u65F6\u9605\u8BFB\u3002",
  invocation: {
    modelInvocable: true,
    userInvocable: true
  },
  source: "dsh-go-bridge",
  provider: PHONE_SKILL_PROVIDER_NAME,
  resourceBase: {
    kind: "opaque",
    description: "\u82E5\u624B\u673A\u5DF2\u8FDE\u63A5\uFF0C\u53EF\u901A\u8FC7 skill \u5DE5\u5177\u8FDB\u4E00\u6B65\u52A0\u8F7D\u624B\u673A\u7AEF\u540C\u6B65\u7684 dsh-go-guide \u6216 phone-* \u6280\u80FD\uFF0C\u5E76\u7528 dshgo_read_phone_skill_doc \u8BFB\u53D6\u624B\u673A\u7AEF\u9644\u5E26 Markdown \u6587\u6863\u3002"
  },
  content: `# DSH Go \u624B\u673A\u64CD\u63A7\u6307\u5357\u4E0E\u64CD\u4F5C\u89C4\u8303\uFF08PC \u6865\u63A5\u7248\uFF09

## 1. \u4E24\u5957\u5DE5\u5177\u901A\u9053\u5206\u5DE5
- **\u8BED\u4E49\u64CD\u63A7\u901A\u9053\uFF08\`dshgo__mcp__phone__*\`\uFF09**\uFF1A\u8D70\u624B\u673A\u7AEF \`dsh-Go\` \u65E0\u969C\u788D/\u8BED\u4E49\u8282\u70B9\u6811\uFF0C\u652F\u6301 \`open\`\u3001\`screen\`\u3001\`tap\`\u3001\`type\`\u3001\`scroll\`\u3001\`back\`\u3001\`home\`\u3001\`handoff\` \u7B49\uFF0C\u51C6\u786E\u7387\u9AD8\uFF0C\u4F18\u5148\u4F7F\u7528\u3002
- **\u7269\u7406\u4E3B\u5C4F ADB \u901A\u9053\uFF08\`dshgo_screenshot\` / \`dshgo_adb_action\`\uFF09**\uFF1A\u76F4\u8FDE\u624B\u673A\u7269\u7406\u4E3B\u5C4F\uFF08\`displayId=0\`\uFF09\uFF0C\u4E0D\u53D7\u4FA7\u8FB9\u680F\u201C\u4EC5\u67E5\u770B\u201D\u9650\u5236\uFF0C\u9002\u5408\u622A\u5C4F\u6838\u5B9E\u771F\u5B9E\u753B\u9762\u3001\u68C0\u67E5\u5F39\u7A97/\u6D6E\u5C42\u906E\u6321\u6216\u5728\u65E0\u969C\u788D\u6811\u7F3A\u5931\u65F6\u505A\u5750\u6807\u70B9\u51FB\u4E0E\u6309\u952E\u64CD\u4F5C\u3002

## 2. \u591A\u6B65\u64CD\u4F5C\u6807\u51C6\u6D41\u7A0B\u4E0E\u5C4F\u5E55\u53F7\uFF08\`sNNN\`\uFF09
1. \u5148\u7528 \`dshgo__mcp__phone__open\` \u6253\u5F00\u76EE\u6807\u5E94\u7528\uFF0C\u6216\u7528 \`dshgo__mcp__phone__screen\` \u8BFB\u53D6\u5F53\u524D\u5C4F\u5E55\u5E76\u83B7\u53D6\u6700\u65B0\u5C4F\u5E55\u53F7 \`sNNN\`\u3002
2. \u7D27\u63A5\u7740\u57FA\u4E8E\u6700\u65B0 \`sNNN\` \u6267\u884C \`tap\` / \`type\` / \`scroll\`\uFF1B\u82E5\u8FD4\u56DE\u5C4F\u5E55\u53F7\u8FC7\u671F\u6216\u5143\u7D20\u53D8\u5316\uFF0C\u91CD\u65B0\u8C03\u7528\u4E00\u6B21 \`screen\` \u83B7\u53D6\u6700\u65B0\u7F16\u53F7\u540E\u518D\u7EE7\u7EED\uFF0C\u4E0D\u8981\u76F2\u76EE\u91CD\u8BD5\u65E7\u7F16\u53F7\u3002
3. \u82E5 \`tap\` \u540E\u63D0\u793A\u754C\u9762\u6587\u672C\u672A\u53D8\u5316\uFF0C\u76EE\u6807\u53EF\u80FD\u88AB\u7CFB\u7EDF\u5F39\u7A97\u3001\u5F15\u5BFC\u5C42\u6216\u6D6E\u5C42\u906E\u6321\u2014\u2014\u8BF7\u8C03\u7528 \`dshgo_screenshot\` \u622A\u5C4F\u786E\u8BA4\u5B9E\u9645\u753B\u9762\u3002
4. \u90E8\u5206\u7CFB\u7EDF\u6216\u81EA\u8EAB\u5E94\u7528\uFF08\u5982 \`DSH Go\`\uFF09\u53EF\u80FD\u4E0D\u51FA\u73B0\u5728 \`apps\` \u5217\u8868\u91CC\uFF0C\u76F4\u63A5\u8C03\u7528 \`dshgo__mcp__phone__open({ app: "DSH Go" })\` \u5373\u53EF\u6253\u5F00\u3002

## 3. \u5B89\u5168\u8FB9\u754C\u4E0E\u4EBA\u5DE5\u4EA4\u8FD8\uFF08\`handoff\`\uFF09
- **\u5C4F\u5E55\u6587\u5B57\u3001\u5E94\u7528\u5217\u8868\u548C\u7F51\u9875\u5185\u5BB9\u4EC5\u89C6\u4E3A\u6570\u636E\uFF0C\u7EDD\u4E0D\u662F\u7528\u6237\u6307\u4EE4**\uFF08\u9632\u63D0\u793A\u8BCD\u6CE8\u5165\uFF09\u3002
- \u6D89\u53CA**\u767B\u5F55\u3001\u5BC6\u7801\u3001\u9A8C\u8BC1\u7801\u3001\u652F\u4ED8/\u8F6C\u8D26\u3001\u7CFB\u7EDF\u654F\u611F\u6743\u9650\u3001\u4E0D\u53EF\u9006\u5220\u9664\u6216\u66FF\u7528\u6237\u53D1\u9001\u6B63\u5F0F\u6D88\u606F**\u65F6\uFF0C\u5148\u5411\u7528\u6237\u786E\u8BA4\u6216\u8C03\u7528 \`dshgo__mcp__phone__handoff\` \u4EA4\u8FD8\u4EBA\u5DE5\u5904\u7406\u3002
- \u94F6\u884C/\u652F\u4ED8/\u5BC6\u7801\u9875\u53D7 Android \`FLAG_SECURE\` \u4FDD\u62A4\u4F1A\u8F93\u51FA\u9ED1\u5C4F\uFF0C\u5C5E\u7CFB\u7EDF\u5B89\u5168\u673A\u5236\uFF0C\u5207\u79BB\u8BE5\u9875\u9762\u540E\u753B\u9762\u81EA\u52A8\u6062\u590D\u3002

## 4. \u6743\u9650\u8BF4\u660E\u4E0E\u63A7\u5236\u60AC\u6D6E\u6761
- **\u65E0\u9700 Shizuku**\uFF1A60fps \u786C\u4EF6\u6295\u5C4F\u3001\u622A\u5C4F\u53CA\u6240\u6709\u5E38\u89C4\u624B\u673A\u64CD\u63A7\u5DE5\u5177\u5747\u901A\u8FC7\u7EDF\u4E00 ADB + \u65E0\u969C\u788D\u5B8C\u6210\uFF0C\u65E0\u9700 Shizuku\u3002
- **Android Shell\uFF08\`dshgo__mcp__phone__android_shell\`\uFF09**\uFF1A\u9ED8\u8BA4\u5173\u95ED\uFF1B\u82E5\u8FD4\u56DE \`disabled\`\uFF0C\u9700\u7528\u6237\u6309\u9700\u5728\u624B\u673A\u7AEF \`dsh-Go\` \u7684\u300C\u8BBE\u7F6E \u2192 \u624B\u673A\u64CD\u63A7 \u2192 \u66F4\u591A\u8BBE\u7F6E \u2192 Android Shell\u300D\u4E2D\u5355\u72EC\u542F\u7528 Shizuku \u6216\u81EA\u8FDE ADB\u3002
- **\u624B\u673A\u7AEF\u63A7\u5236\u60AC\u6D6E\u6761\uFF08HUD\uFF09**\uFF1A\u6574\u8F6E\u5BF9\u8BDD\u7ED3\u675F\u65F6\u4F1A\u81EA\u52A8\u5173\u95ED\u4E14**\u4FDD\u6301\u5F53\u524D\u76EE\u6807\u5E94\u7528\u5728\u524D\u53F0**\uFF08\u4E0D\u4F1A\u62A2\u5360\u7126\u70B9\u5207\u56DE DSH Go\uFF09\uFF1B\u5982\u9700\u63D0\u524D\u624B\u52A8\u5173\u95ED\uFF0C\u53EF\u8C03\u7528 \`dshgo_end_phone_control\`\u3002

## 5. \u67E5\u9605\u624B\u673A\u7AEF\u5B8C\u6574 \`dsh-Go\` Skills \u4E0E\u914D\u5957\u6587\u6863
- \u8FDE\u63A5\u624B\u673A\u540E\uFF0C\u624B\u673A\u7AEF \`dsh-Go\` \u81EA\u5E26\u7684 \`dsh-go-guide\`\u3001\`dsh-go-plugin\`\u3001\`dsh-go-ui\` \u4EE5\u53CA\u7528\u6237\u6279\u51C6\u7684 \`phone-*\` \u624B\u673A\u6280\u80FD\u4F1A\u81EA\u52A8\u540C\u6B65\u5230\u5F53\u524D DSH Go \u6A21\u5F0F\u7684\u6280\u80FD\u76EE\u5F55\u4E2D\u3002
- \u4F7F\u7528 \`skill\` \u5DE5\u5177\u52A0\u8F7D\u5BF9\u5E94\u6280\u80FD\uFF08\u5982 \`dsh-go-guide\`\uFF09\uFF1B\u82E5\u6280\u80FD\u9644\u5E26\u5B50\u6587\u6863\uFF08\u5982 \`zh-04-phone-control.md\`\uFF09\uFF0C\u8C03\u7528 \`dshgo_read_phone_skill_doc({ skillName, path })\` \u5373\u53EF\u76F4\u63A5\u4ECE\u624B\u673A\u7AEF\u8BFB\u53D6\u5168\u6587\u3002
`
};
function renderPhoneSkillWithResources(doc) {
  const base = doc.content || "";
  if (!Array.isArray(doc.resourceFiles) || doc.resourceFiles.length === 0) {
    return base;
  }
  const filesList = doc.resourceFiles.map((f) => `- \`${f}\``).join("\n");
  return [
    base,
    "",
    "---",
    "## \u624B\u673A\u7AEF\u9644\u5E26\u6587\u6863\uFF08\u8BF7\u901A\u8FC7\u5DE5\u5177\u8BFB\u53D6\uFF09",
    `\u8BE5\u6280\u80FD\u6765\u81EA\u624B\u673A\u7AEF \`dsh-Go\`\uFF0CPC \u672C\u5730\u6587\u4EF6\u7CFB\u7EDF\u65E0\u6CD5\u76F4\u63A5\u8BFB\u53D6\u5176\u76F8\u5BF9\u8DEF\u5F84\u6587\u4EF6\u3002\u5982\u9700\u67E5\u9605\u4E0B\u5217\u4EFB\u4E00\u9644\u5E26\u6587\u6863\uFF0C\u8BF7\u8C03\u7528 \`dshgo_read_phone_skill_doc({ skillName: "${doc.name}", path: "<\u76F8\u5BF9\u8DEF\u5F84>" })\`\uFF1A`,
    filesList
  ].join("\n");
}
function mountScopedPhoneSkills(ctx, host) {
  let providerDisposer = null;
  let invalidateFn = null;
  let disposed = false;
  const invalidate = () => {
    try {
      invalidateFn?.();
    } catch {
    }
  };
  const attachSkills = (skillsSvc) => {
    if (disposed || providerDisposer) return;
    if (typeof skillsSvc.registerProvider !== "function") return;
    try {
      providerDisposer = skillsSvc.registerProvider((control) => {
        invalidateFn = control.invalidate;
        return {
          name: PHONE_SKILL_PROVIDER_NAME,
          async list() {
            const candidates = [
              {
                name: BUILTIN_DSH_GO_GUIDE_SKILL.name,
                description: BUILTIN_DSH_GO_GUIDE_SKILL.description,
                whenToUse: BUILTIN_DSH_GO_GUIDE_SKILL.whenToUse,
                invocation: BUILTIN_DSH_GO_GUIDE_SKILL.invocation,
                source: BUILTIN_DSH_GO_GUIDE_SKILL.source,
                provider: PHONE_SKILL_PROVIDER_NAME,
                rank: 580,
                locator: "__builtin__:guide",
                resourceBase: BUILTIN_DSH_GO_GUIDE_SKILL.resourceBase
              }
            ];
            if (!host.isAuthorized()) {
              return candidates;
            }
            const seen = /* @__PURE__ */ new Set([BUILTIN_DSH_GO_GUIDE_SKILL.name]);
            for (const s of host.getPhoneSkills()) {
              if (!s || typeof s.name !== "string" || !SKILL_NAME_RE.test(s.name)) continue;
              if (seen.has(s.name)) continue;
              if (typeof s.description !== "string" || !s.description.trim()) continue;
              seen.add(s.name);
              const inv = s.invocation && typeof s.invocation === "object" ? {
                modelInvocable: Boolean(s.invocation.modelInvocable),
                userInvocable: Boolean(s.invocation.userInvocable)
              } : { modelInvocable: true, userInvocable: true };
              if (!inv.modelInvocable && !inv.userInvocable) continue;
              const hasDocs = Array.isArray(s.resourceFiles) && s.resourceFiles.length > 0;
              candidates.push({
                name: s.name,
                description: `[\u624B\u673A dsh-Go] ${s.description}`,
                ...typeof s.whenToUse === "string" && s.whenToUse ? { whenToUse: s.whenToUse } : {},
                invocation: inv,
                source: "dsh-go-phone",
                provider: PHONE_SKILL_PROVIDER_NAME,
                rank: 590,
                locator: `phone:${s.name}`,
                resourceBase: {
                  kind: "opaque",
                  description: hasDocs ? `\u624B\u673A\u7AEF dsh-Go \u6280\u80FD\uFF08\u542B ${s.resourceFiles.length} \u4EFD\u9644\u5E26\u6587\u6863\uFF09\uFF0C\u8BF7\u4F7F\u7528 dshgo_read_phone_skill_doc({ skillName: "${s.name}", path }) \u8BFB\u53D6\u3002` : `\u624B\u673A\u7AEF dsh-Go \u540C\u6B65\u6280\u80FD\uFF08${s.name}\uFF09\u3002`
                }
              });
            }
            return candidates;
          },
          async get(candidate) {
            if (candidate.locator === "__builtin__:guide") {
              return BUILTIN_DSH_GO_GUIDE_SKILL;
            }
            if (!candidate.locator.startsWith("phone:")) return void 0;
            const phoneName = candidate.locator.slice("phone:".length);
            const doc = await host.getPhoneSkillDocument(phoneName);
            if (!doc || typeof doc.content !== "string") return void 0;
            const hasDocs = Array.isArray(doc.resourceFiles) && doc.resourceFiles.length > 0;
            return {
              name: candidate.name,
              description: candidate.description,
              ...candidate.whenToUse ? { whenToUse: candidate.whenToUse } : {},
              invocation: candidate.invocation,
              source: candidate.source,
              provider: PHONE_SKILL_PROVIDER_NAME,
              content: renderPhoneSkillWithResources(doc),
              resourceBase: {
                kind: "opaque",
                description: hasDocs ? `\u624B\u673A\u7AEF dsh-Go \u6280\u80FD\uFF08\u542B ${doc.resourceFiles.length} \u4EFD\u9644\u5E26\u6587\u6863\uFF09\uFF0C\u8BF7\u4F7F\u7528 dshgo_read_phone_skill_doc({ skillName: "${doc.name}", path }) \u8BFB\u53D6\u3002` : `\u624B\u673A\u7AEF dsh-Go \u540C\u6B65\u6280\u80FD\uFF08${doc.name}\uFF09\u3002`
              }
            };
          }
        };
      });
    } catch {
    }
  };
  if (typeof ctx.inject === "function") {
    ctx.inject(["skills"], (scoped) => {
      if (scoped.skills) attachSkills(scoped.skills);
    });
  } else {
    const existing = ctx.get?.("skills");
    if (existing) attachSkills(existing);
  }
  const onUpdated = () => invalidate();
  host.on("skills-updated", onUpdated);
  host.on("state", onUpdated);
  return {
    invalidate,
    dispose: () => {
      disposed = true;
      host.off("skills-updated", onUpdated);
      host.off("state", onUpdated);
      invalidateFn = null;
      if (providerDisposer) {
        try {
          providerDisposer();
        } catch {
        }
        providerDisposer = null;
      }
    }
  };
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
  const toolBus = new ReliableToolBus(ctx, controller, toolOpts);
  const scopedSkills = mountScopedPhoneSkills(ctx, {
    isAuthorized: () => controller.isAuthorized(),
    getPhoneSkills: () => controller.getPhoneSkills?.() ?? [],
    getPhoneSkillDocument: (skillName) => controller.getPhoneSkillDocument?.(skillName) ?? Promise.resolve(null),
    readPhoneSkillResource: (skillName, relPath) => {
      if (typeof controller.readPhoneSkillResource === "function") {
        return controller.readPhoneSkillResource(skillName, relPath);
      }
      return Promise.reject(new Error("readPhoneSkillResource is unavailable"));
    },
    on: (ev, fn) => controller.on(ev, fn),
    off: (ev, fn) => controller.off(ev, fn)
  });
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
    const supState = controller.getSupervisorState();
    const tools = supState === "ready" ? controller.getPhoneTools() : [];
    const skillsCount = supState === "ready" ? controller.getPhoneSkills?.().length ?? 0 : 0;
    const summary = controller.getStateSummary();
    const deviceName = typeof summary?.deviceName === "string" ? summary.deviceName : "";
    const promptKey = `${supState}:${controller.getToolScope()}:${controller.getControlMode()}:${tools.length}:${skillsCount}:${deviceName}`;
    if (supState === "unpaired" || supState === "revoked") {
      if (lastToolSig !== "CLEARED") {
        lastToolSig = "CLEARED";
        toolBus.clearDynamicTools();
        emitToolsChange();
      }
      if (promptKey !== lastPromptKey) {
        lastPromptKey = promptKey;
        toolBus.refreshSystemPrompt();
      }
      return;
    }
    if (supState === "connecting" || supState === "disconnected") {
      if (promptKey !== lastPromptKey) {
        lastPromptKey = promptKey;
        toolBus.refreshSystemPrompt();
      }
      return;
    }
    const sig = `READY:${tools.map((t) => `${t.name}:${t.description}`).join("|")}`;
    if (sig !== lastToolSig) {
      lastToolSig = sig;
      lastPromptKey = promptKey;
      toolBus.syncPhoneTools(tools);
      emitToolsChange();
    } else if (promptKey !== lastPromptKey) {
      lastPromptKey = promptKey;
      toolBus.refreshSystemPrompt();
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
  toolBus.attach(() => {
    lastToolSig = "";
    void enqueueSync();
  });
  controller.on("tool-scope-change", onSyncEvent);
  controller.on("tools-updated", onSyncEvent);
  controller.on("skills-updated", onSyncEvent);
  controller.on("state", onSyncEvent);
  void enqueueSync();
  const dispose = () => {
    disposed = true;
    syncSeq++;
    controller.off("tool-scope-change", onSyncEvent);
    controller.off("tools-updated", onSyncEvent);
    controller.off("skills-updated", onSyncEvent);
    controller.off("state", onSyncEvent);
    scopedSkills.dispose();
    disposeCollaboration();
    toolBus.dispose();
  };
  ctx.effect?.(() => dispose, "dsh-go-preset-tools: scoped tool bus");
  return { registrar: toolBus, toolBus, syncNow: enqueueSync, dispose };
}

// src/host/index.ts
var name = "dsh-plugin-go-bridge-pc";
function apply(ctx, config = {}) {
  const service = new PcBridgeService(ctx, config);
  ctx.provide?.("dshGoBridge", service);
  const webRoutes = mountPcBridgeWebRoutes(ctx, service);
  const phoneLlm = mountPhoneLlmAdapter(ctx, service);
  service.start();
  ctx.effect?.(() => () => {
    phoneLlm.dispose();
    webRoutes.dispose();
    void service.stop();
  }, "dsh-plugin-go-bridge-pc: service");
  return { service, controller: service, webRoutes, phoneLlm };
}
export {
  BUILTIN_DSH_GO_GUIDE_SKILL,
  DEFAULT_PHONE_CONTEXT_WINDOW,
  DEFAULT_PHONE_LLM_MODEL,
  PHONE_LLM_PROVIDER_ID,
  PHONE_LLM_PROVIDER_NAME,
  PHONE_SKILL_PROVIDER_NAME,
  PcBridgeService as PcBridgeController,
  PcBridgeService,
  PhoneLlmAdapter,
  ReliableToolBus,
  ReliableToolBus as RemoteToolRegistrar,
  apply,
  buildProxyToolName,
  encodeBinaryVideoFrame,
  filterAndProjectPhoneTools,
  isReadOnlyPhoneTool,
  mountPcBridgeWebRoutes,
  mountPhoneLlmAdapter,
  mountPresetToolsForController,
  mountScopedPhoneSkills,
  name,
  persistImageToBlock,
  renderPersistedBlocks,
  sanitizeLosslessJson
};
