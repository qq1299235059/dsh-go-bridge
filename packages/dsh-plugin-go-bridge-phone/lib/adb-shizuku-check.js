import { execFile } from "node:child_process";
import dgram from "node:dgram";
import { accessSync, constants, existsSync } from "node:fs";
import net from "node:net";
import { homedir, networkInterfaces } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
export const LAN_DISCOVERY_PORT = 41389;

function isPrivateLanIp(ip) {
  return (
    ip.startsWith("192.168.") ||
    ip.startsWith("10.") ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(ip)
  );
}

function isVpnInterface(ifaceName, ip) {
  return (
    /^(tun|tap|wg|tailscale|zt|utun)/i.test(ifaceName) ||
    /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(ip)
  );
}

export function collectNetworkAddresses() {
  const ifaces = networkInterfaces();
  const lanIps = [];
  const vpnIps = [];
  for (const [name, addrs] of Object.entries(ifaces)) {
    if (!Array.isArray(addrs)) continue;
    for (const addr of addrs) {
      if (addr.internal || addr.family !== "IPv4") continue;
      if (isVpnInterface(name, addr.address)) {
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

export function findRishBinary() {
  const candidates = [
    process.env.DSH_BRIDGE_RISH_PATH || "",
    join(homedir(), ".local", "bin", "rish"),
    "/data/local/tmp/rish",
    "/sdcard/Download/rish",
    "/usr/local/bin/rish",
  ].filter(Boolean);
  for (const candidate of candidates) {
    try {
      accessSync(candidate, constants.X_OK);
      return candidate;
    } catch {
      // Continue.
    }
  }
  return null;
}

/**
 * Runs non-invasive ADB + Shizuku + network self-check inside the phone's dsh-Go runtime.
 */
export async function runAdbShizukuSelfCheck({ dshPort = null, bridgePort = 3089 } = {}) {
  const { lanIps, vpnIps } = collectNetworkAddresses();
  const [adbdSvc, tcpPortStr, wifiGuid, usbState, model] = await Promise.all([
    readAndroidProp("init.svc.adbd"),
    readAndroidProp("service.adb.tcp.port"),
    readAndroidProp("persist.adb.wifi.guid"),
    readAndroidProp("sys.usb.state"),
    readAndroidProp("ro.product.model"),
  ]);

  const parsedTcpPort = Number(tcpPortStr);
  const adbTcpPort = Number.isInteger(parsedTcpPort) && parsedTcpPort > 0 && parsedTcpPort <= 65535 ? parsedTcpPort : null;
  const adbTcpListening = await probeLocalTcp(adbTcpPort ?? 5555);
  const effectiveTcpPort = adbTcpPort ?? (adbTcpListening ? 5555 : null);

  const rishBin = findRishBinary();
  const phoneBridgePresent = existsSync("/var/lib/dsh-app/phone/bridge.json");
  let shizukuStatus = "unavailable";
  let shizukuDetail = "未检测到 rish；可使用 USB 直连或 Android 无线调试配对";
  if (rishBin) {
    shizukuStatus = "rish-ready";
    shizukuDetail = `已检测到 Shizuku rish (${rishBin})，支持一键开启无线 ADB (5555)`;
  } else if (phoneBridgePresent) {
    shizukuStatus = "detected-no-rish";
    shizukuDetail = "dsh-Go 手机操控通道已挂载；如需一键开 5555 请将 Shizuku rish 放入 ~/.local/bin/rish，或直接用系统无线调试/USB";
  }

  return {
    checkedAt: Date.now(),
    deviceModel: model || undefined,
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
    bridgePort,
  };
}

/**
 * Silently ensure wireless ADB TCP (default 5555) is enabled via Shizuku `rish`
 * on startup when `rish` is present and the port is not already listening.
 */
export async function ensureWirelessAdbOnStartup(port = 5555) {
  const numPort = Number(port);
  if (!Number.isInteger(numPort) || numPort < 1024 || numPort > 65535) {
    return { ok: false, skipped: true, message: "端口必须在 1024-65535 之间" };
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

/**
 * Attempt to enable ADB over TCP (default 5555) via Shizuku `rish` with strict port validation.
 */
export async function enableWirelessAdbViaShizuku(port = 5555) {
  const numPort = Number(port);
  if (!Number.isInteger(numPort) || numPort < 1024 || numPort > 65535) {
    return { ok: false, message: "端口必须在 1024-65535 之间" };
  }
  const rishBin = findRishBinary();
  if (!rishBin) {
    return {
      ok: false,
      message: "当前 Linux 环境中未找到可执行 rish。请在 Shizuku App 导出 rish 到 ~/.local/bin/rish，或在 PC 端直接用 USB 一键切无线 / 无线调试配对。",
    };
  }
  try {
    const cmd = `setprop service.adb.tcp.port ${numPort} && stop adbd && start adbd`;
    await execFileAsync(rishBin, ["-c", cmd], { encoding: "utf8", timeout: 8000 });
    await new Promise((r) => setTimeout(r, 900));
    const listening = await probeLocalTcp(numPort, 500);
    return {
      ok: listening,
      adbTcpPort: numPort,
      message: listening
        ? `已通过 Shizuku 成功开启无线 ADB (端口 ${numPort})`
        : `Shizuku 命令已执行，但未探测到 127.0.0.1:${numPort}，请检查 Shizuku 是否已授权`,
    };
  } catch (err) {
    return {
      ok: false,
      message: `Shizuku 执行失败：${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

export function buildConnectUri({ code, selfCheck, bridgeInstanceId, deviceName, bridgePort }) {
  const params = new URLSearchParams();
  params.set("code", code);
  const hosts = [...(selfCheck?.lanIps ?? []), ...(selfCheck?.vpnIps ?? [])];
  if (hosts.length > 0) params.set("hosts", hosts.join(","));
  if (selfCheck?.adbTcpPort) params.set("adbPort", String(selfCheck.adbTcpPort));
  if (bridgePort) params.set("bridgePort", String(bridgePort));
  if (bridgeInstanceId) params.set("id", bridgeInstanceId);
  if (deviceName) params.set("name", deviceName);
  return `dshbridge://pair?${params.toString()}`;
}

/**
 * Optional lightweight UDP beacon on LAN so PC on the same Wi-Fi sees the phone without typing IPs.
 * Never broadcasts pairing codes or auth tokens.
 */
export class LanBeaconBroadcaster {
  constructor(getPayload, intervalMs = 5000) {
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
        // Ignore broadcast errors when network is down.
      });
      sock.bind(0, () => {
        try {
          sock.setBroadcast(true);
        } catch {
          // Ignore.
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
        phoneNativeControlReady: Boolean(payload.phoneNativeControlReady),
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
        // Ignore individual target failures.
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
        // Ignore.
      }
      this.socket = null;
    }
  }
}
