import { execFile } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import net from "node:net";
import { networkInterfaces } from "node:os";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const ADB_CNXN_PAYLOAD = Buffer.from("host::features=shell_v2,stls\0", "ascii");
const ADB_CNXN_PACKET = (() => {
  let csum = 0;
  for (const b of ADB_CNXN_PAYLOAD) csum = (csum + b) >>> 0;
  const hdr = Buffer.alloc(24);
  hdr.write("CNXN", 0, "ascii");
  hdr.writeUInt32LE(0x01000001, 4);
  hdr.writeUInt32LE(1024 * 1024, 8);
  hdr.writeUInt32LE(ADB_CNXN_PAYLOAD.length, 12);
  hdr.writeUInt32LE(csum, 16);
  hdr.writeUInt32LE((0x4e584e43 ^ 0xffffffff) >>> 0, 20);
  return Buffer.concat([hdr, ADB_CNXN_PAYLOAD]);
})();

function isPrivateLanIp(ip) {
  return (
    ip.startsWith("192.168.") ||
    ip.startsWith("10.") ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(ip)
  );
}

export function normalizeRemoteIp(addr) {
  const raw = String(addr || "").trim();
  if (!raw) return "";
  return raw.startsWith("::ffff:") ? raw.slice(7) : raw;
}

export function isLoopbackAddress(addr) {
  const ip = normalizeRemoteIp(addr);
  return ip === "127.0.0.1" || ip === "::1";
}

export function isAllowedLanOrLoopbackAddress(addr) {
  const ip = normalizeRemoteIp(addr);
  if (!ip) return false;
  if (ip === "127.0.0.1" || ip === "::1") return true;
  return isPrivateLanIp(ip);
}

function isVpnInterface(ifaceName, ip) {
  return (
    /^(tun|tap|wg|tailscale|zt|utun)/i.test(ifaceName) ||
    /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(ip)
  );
}

/**
 * Exclude Android cellular carrier-NAT interfaces (`rmnet_data*`, `ccmni*`, `wwan*`, `clat*`, etc.)
 * and virtual/internal interfaces whose RFC1918 `10.x` addresses are unreachable from the PC LAN.
 */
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

export function filterAndSortLanAddresses(ifaces) {
  const lanCandidates = [];
  const vpnIps = [];
  for (const [name, addrs] of Object.entries(ifaces || {})) {
    if (!Array.isArray(addrs)) continue;
    for (const addr of addrs) {
      if (!addr || addr.internal || addr.family !== "IPv4" || !addr.address) continue;
      if (isVpnInterface(name, addr.address)) {
        if (!vpnIps.includes(addr.address)) vpnIps.push(addr.address);
      } else if (isPrivateLanIp(addr.address) && !isCellularOrVirtualInterface(name)) {
        lanCandidates.push({
          address: addr.address,
          priority: lanInterfacePriority(name, addr.address),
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

export function collectNetworkAddresses() {
  return filterAndSortLanAddresses(networkInterfaces());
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

async function readAndroidId() {
  try {
    const { stdout } = await execFileAsync("settings", ["get", "secure", "android_id"], {
      encoding: "utf8",
      timeout: 1500,
    });
    const val = stdout.trim();
    return val && val !== "null" ? val : "";
  } catch {
    return "";
  }
}

/**
 * Verify whether `127.0.0.1:<port>` (or a given host) is an active `adbd` listener via a
 * standard 24-byte ADB `CNXN` handshake (`STLS` = Android 11+ wireless TLS, `AUTH`/`CNXN` = tcpip).
 */
export function probeLocalAdbPort(port, { host = "127.0.0.1", timeoutMs = 700 } = {}) {
  if (!Number.isInteger(port) || port <= 0 || port > 65535) return Promise.resolve(null);
  return new Promise((resolve) => {
    const sock = new net.Socket();
    const chunks = [];
    let totalLen = 0;
    let settled = false;

    const finish = (val) => {
      if (settled) return;
      settled = true;
      sock.destroy();
      resolve(val);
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
  return new Promise((resolve) => {
    const sock = new net.Socket();
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      sock.destroy();
      resolve(ok);
    };
    sock.setTimeout(timeoutMs);
    sock.once("connect", () => finish(true));
    sock.once("error", () => finish(false));
    sock.once("timeout", () => finish(false));
    sock.connect(port, host);
  });
}

function readProcListeningPorts(minPort = 5555, maxPort = 49999) {
  const ports = new Set();
  for (const procPath of ["/proc/net/tcp6", "/proc/net/tcp"]) {
    try {
      if (!existsSync(procPath)) continue;
      const lines = readFileSync(procPath, "utf8").split(/\r?\n/);
      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].trim().split(/\s+/);
        if (cols.length < 4) continue;
        // State 0A = TCP_LISTEN
        if (cols[3] !== "0A") continue;
        const localAddr = cols[1];
        const colonIdx = localAddr.lastIndexOf(":");
        if (colonIdx <= 0) continue;
        const port = Number.parseInt(localAddr.slice(colonIdx + 1), 16);
        if (Number.isInteger(port) && (port === 5555 || (port >= minPort && port <= maxPort))) {
          ports.add(port);
        }
      }
    } catch {
      // Android 10+ may hide /proc/net/tcp* from untrusted apps; fall back cleanly.
    }
  }
  return [...ports];
}

function parsePositivePort(raw) {
  const n = Number.parseInt(String(raw || "").trim(), 10);
  return Number.isInteger(n) && n > 0 && n <= 65535 ? n : null;
}

/**
 * Detect whether ADB (wireless debugging TLS, tcpip 5555, or USB) is currently active on this phone
 * and resolve the exact listening TCP port without requiring root or Shizuku.
 */
export async function detectLocalAdbStatus(
  lanIps = [],
  {
    lastKnownPort = null,
    allowLoopbackScan = true,
    forceLoopbackScan = false,
    host = "127.0.0.1",
    minPort = 30000,
    maxPort = 49999,
  } = {}
) {
  const isAndroidRuntime = process.platform === "android" || existsSync("/system/bin/getprop");

  const [adbdSvc, tlsEnableProp, tcpPortProp, tlsPortProp, usbState, usbConfig] = isAndroidRuntime
    ? await Promise.all([
        readAndroidProp("init.svc.adbd"),
        readAndroidProp("persist.adb.tls_server.enable"),
        readAndroidProp("service.adb.tcp.port"),
        readAndroidProp("service.adb.tls.port"),
        readAndroidProp("sys.usb.state"),
        readAndroidProp("persist.sys.usb.config"),
      ])
    : ["", "", "", "", "", ""];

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
  const checked = new Set();

  // 1. Verify high-probability candidate ports in parallel
  const quickHits = await Promise.all(
    candidatePorts.map(async (p) => {
      checked.add(p);
      return probeLocalAdbPort(p, { host, timeoutMs: 650 });
    })
  );
  wirelessHit = quickHits.find(Boolean) || null;

  // 2. On Android, if priority ports missed and wireless debugging may be enabled,
  //    sweep local loopback (30000..49999) — ECONNREFUSED on loopback returns in <0.2ms (~0.5-1.5s total).
  const mightBeWireless =
    forceLoopbackScan ||
    (isAndroidRuntime &&
      allowLoopbackScan &&
      tlsEnableProp !== "0" &&
      (tlsEnableProp === "1" || adbdSvc === "running" || adbdSvc === ""));

  if (!wirelessHit && mightBeWireless) {
    let nextPort = Math.max(1024, minPort);
    const upper = Math.min(65535, maxPort);
    const concurrency = 192;

    const worker = async () => {
      while (!wirelessHit) {
        const port = nextPort++;
        if (port > upper) break;
        if (checked.has(port)) continue;
        checked.add(port);

        const open = await quickLocalTcpOpen(port, host, 60);
        if (!open || wirelessHit) continue;
        const verified = await probeLocalAdbPort(port, { host, timeoutMs: 700 });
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
    checkedAt: Date.now(),
  };
}

/**
 * Tiered on-demand wireless ADB activation orchestrated from the phone control plane:
 * - Tier 0: Return immediately if a wireless/tcpip ADB port is already listening.
 * - Tier 1: Try `settings put global adb_wifi_enabled 1` (succeeds silently if granted WRITE_SECURE_SETTINGS / shell).
 * - Tier 2: Optionally open Android Developer Options so the user can toggle Wireless Debugging in 1 tap.
 */
export async function ensureWirelessAdbEnabled(
  lanIps = [],
  {
    lastKnownPort = null,
    allowUiFallback = true,
    waitMs = 5000,
    detectFn = detectLocalAdbStatus,
    execCommand = execFileAsync,
  } = {}
) {
  const current = await detectFn(lanIps, { lastKnownPort, allowLoopbackScan: true });
  if (current.wirelessEnabled && current.port) {
    return {
      ok: true,
      alreadyEnabled: true,
      needsUserAction: false,
      method: "already-enabled",
      message: `无线 ADB 已就绪 (${current.endpoint || current.port})`,
      adbStatus: current,
    };
  }

  // Tier 1: Try toggling global adb_wifi_enabled directly (zero UI interruption when permitted)
  let settingsSucceeded = false;
  try {
    await execCommand("settings", ["put", "global", "adb_wifi_enabled", "1"], {
      encoding: "utf8",
      timeout: 2500,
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
          message: `已自动开启无线调试 (${polled.endpoint || polled.port})`,
          adbStatus: polled,
        };
      }
    }
  }

  // Tier 2: Graceful fallback — open Developer Options screen on phone so user can flip Wireless Debugging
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
    message: openedSettings
      ? "已在手机打开开发者选项，请开启「无线调试」开关，电脑会自动连接并固化 5555 端口"
      : "未获得自动开启无线调试权限，请在手机「设置 → 开发者选项 → 无线调试」中开启，开启后电脑将自动连接并固化 5555 端口",
    adbStatus: latest,
  };
}

/**
 * Lightweight, non-invasive device fingerprint, network & live ADB status self-check inside phone `dsh-Go`.
 * Zero `rish` / Shizuku / screenrecord / UDP broadcast dependencies.
 */
export async function runDeviceSelfCheck({
  dshPort = null,
  bridgePort = 3089,
  lastKnownAdbPort = null,
  allowLoopbackScan = true,
} = {}) {
  const { lanIps, vpnIps } = collectNetworkAddresses();
  const [model, androidVersion, roSerial, androidId, adbStatus] = await Promise.all([
    readAndroidProp("ro.product.model"),
    readAndroidProp("ro.build.version.release"),
    readAndroidProp("ro.serialno"),
    readAndroidId(),
    detectLocalAdbStatus(lanIps, { lastKnownPort: lastKnownAdbPort, allowLoopbackScan }),
  ]);

  const phoneBridgePresent = existsSync("/var/lib/dsh-app/phone/bridge.json");

  return {
    checkedAt: Date.now(),
    deviceModel: model || undefined,
    androidVersion: androidVersion || undefined,
    roSerial: roSerial && roSerial !== "unknown" ? roSerial : undefined,
    androidId: androidId || undefined,
    lanIps,
    vpnIps,
    phoneNativeControlReady: phoneBridgePresent,
    dshPort,
    bridgePort,
    adbStatus,
  };
}

export { runDeviceSelfCheck as runAdbShizukuSelfCheck };
