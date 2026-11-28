import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { networkInterfaces } from "node:os";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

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
 * Lightweight, non-invasive device fingerprint & network self-check inside phone `dsh-Go`.
 * Zero `rish` / Shizuku / screenrecord / UDP broadcast dependencies.
 */
export async function runDeviceSelfCheck({ dshPort = null, bridgePort = 3089 } = {}) {
  const { lanIps, vpnIps } = collectNetworkAddresses();
  const [model, androidVersion, roSerial, androidId] = await Promise.all([
    readAndroidProp("ro.product.model"),
    readAndroidProp("ro.build.version.release"),
    readAndroidProp("ro.serialno"),
    readAndroidId(),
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
  };
}

export { runDeviceSelfCheck as runAdbShizukuSelfCheck };
