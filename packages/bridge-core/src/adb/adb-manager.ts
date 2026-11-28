import { execFile } from "node:child_process";
import { EventEmitter } from "node:events";
import { existsSync } from "node:fs";
import net from "node:net";
import { promisify } from "node:util";
import { Adb, AdbServerClient } from "@yume-chan/adb";
import { AdbServerNodeTcpConnector } from "@yume-chan/adb-server-node-tcp";
import type { AdbDeviceInfo, DisplayInfo } from "../types.js";
import { parseDumpsysDisplays } from "./display-parser.js";

const execFileAsync = promisify(execFile);

export interface ForwardMapping {
  serial: string;
  localPort: number;
  remotePort: number;
}

export interface AdbManagerOptions {
  adbPath?: string;
  adbHost?: string;
  adbPort?: number;
}

export function resolveAdbBinary(customPath?: string): string {
  if (customPath && existsSync(customPath)) return customPath;
  const candidates =
    process.platform === "win32"
      ? [
          "C:\\platform-tools\\adb.exe",
          process.env.ANDROID_HOME ? `${process.env.ANDROID_HOME}\\platform-tools\\adb.exe` : "",
          process.env.LOCALAPPDATA ? `${process.env.LOCALAPPDATA}\\Android\\Sdk\\platform-tools\\adb.exe` : "",
          "adb.exe",
        ]
      : ["adb"];
  for (const candidate of candidates) {
    if (candidate && (candidate === "adb" || candidate === "adb.exe" || existsSync(candidate))) {
      return candidate;
    }
  }
  return process.platform === "win32" ? "adb.exe" : "adb";
}

export function classifyTransport(serial: string): "usb" | "wireless" | "remote" {
  if (/^\d+\.\d+\.\d+\.\d+:\d+$/.test(serial)) {
    const ip = serial.split(":")[0];
    if (
      ip.startsWith("192.168.") ||
      ip.startsWith("10.") ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ||
      ip.startsWith("127.")
    ) {
      return "wireless";
    }
    return "remote";
  }
  if (serial.includes("._adb-tls-connect.") || serial.includes(":")) {
    return "wireless";
  }
  return "usb";
}

export async function allocateLocalPort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      server.close(() => {
        if (port > 0) resolve(port);
        else reject(new Error("Failed to allocate free local TCP port"));
      });
    });
  });
}

/**
 * Unified ADB manager talking to the standard ADB server (`127.0.0.1:5037`) via
 * `@yume-chan/adb-server-node-tcp` plus CLI helpers for pairing, forwarding, and
 * cross-network endpoints. Coexists cleanly with `adb.exe` and Android Studio.
 */
export class AdbManager extends EventEmitter {
  private adbBin: string;
  private readonly adbHost: string;
  private readonly adbPort: number;
  private readonly serverClient: AdbServerClient;
  private readonly forwards = new Map<string, ForwardMapping>();
  private readonly reverses = new Map<string, { serial: string; remotePort: number; localPort: number }>();
  private pollTimer: NodeJS.Timeout | null = null;
  private lastSignature = "";
  private devices: AdbDeviceInfo[] = [];

  constructor(options: AdbManagerOptions = {}) {
    super();
    this.adbBin = resolveAdbBinary(options.adbPath);
    this.adbHost = options.adbHost ?? "127.0.0.1";
    this.adbPort = options.adbPort ?? 5037;
    const connector = new AdbServerNodeTcpConnector({
      host: this.adbHost,
      port: this.adbPort,
    });
    this.serverClient = new AdbServerClient(connector);
  }

  get binaryPath(): string {
    return this.adbBin;
  }

  setBinaryPath(path: string): void {
    this.adbBin = resolveAdbBinary(path);
  }

  async ensureServer(): Promise<void> {
    try {
      await this.serverClient.getVersion();
      return;
    } catch {
      await this.execAdb(["start-server"], 10_000);
    }
  }

  async execAdb(args: string[], timeoutMs = 15_000): Promise<string> {
    const { stdout } = await execFileAsync(this.adbBin, args, {
      encoding: "utf8",
      windowsHide: true,
      timeout: timeoutMs,
      maxBuffer: 16 * 1024 * 1024,
    });
    return stdout;
  }

  async execAdbBuffer(args: string[], timeoutMs = 15_000): Promise<Buffer> {
    const { stdout } = await execFileAsync(this.adbBin, args, {
      encoding: "buffer",
      windowsHide: true,
      timeout: timeoutMs,
      maxBuffer: 24 * 1024 * 1024,
    });
    return stdout;
  }

  async listDevices(enrich = true): Promise<AdbDeviceInfo[]> {
    await this.ensureServer();
    const raw = await this.execAdb(["devices", "-l"], 8000);
    const parsed: AdbDeviceInfo[] = [];
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("List of devices") || trimmed.startsWith("*")) continue;
      const parts = trimmed.split(/\s+/);
      if (parts.length < 2) continue;
      const serial = parts[0];
      const state = parts[1];
      const kv = Object.fromEntries(
        parts
          .slice(2)
          .filter((p) => p.includes(":"))
          .map((p) => {
            const idx = p.indexOf(":");
            return [p.slice(0, idx), p.slice(idx + 1)];
          })
      );
      parsed.push({
        serial,
        state,
        transport: classifyTransport(serial),
        model: kv.model?.replace(/_/g, " "),
        product: kv.product,
      });
    }

    if (enrich) {
      await Promise.all(
        parsed
          .filter((d) => d.state === "device")
          .map(async (dev) => {
            try {
              const info = await this.execAdb(
                [
                  "-s",
                  dev.serial,
                  "shell",
                  "getprop ro.build.version.release; getprop ro.build.version.sdk; dumpsys battery | grep level; ip -f inet addr show wlan0 2>/dev/null | grep inet",
                ],
                5000
              );
              const lines = info.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
              if (lines[0]) dev.androidVersion = lines[0];
              const sdk = Number(lines[1]);
              if (Number.isInteger(sdk) && sdk > 0) dev.apiLevel = sdk;
              const bat = info.match(/level:\s*(\d+)/i);
              if (bat) dev.batteryLevel = Number(bat[1]);
              const ipMatch = info.match(/inet\s+(\d+\.\d+\.\d+\.\d+)\//);
              if (ipMatch) dev.wlanIp = ipMatch[1];
            } catch {
              // Best-effort enrichment.
            }
          })
      );
    }

    this.devices = parsed;
    return parsed;
  }

  startTracking(intervalMs = 3000): void {
    if (this.pollTimer) return;
    const tick = async () => {
      try {
        const list = await this.listDevices(true);
        const sig = JSON.stringify(list.map((d) => [d.serial, d.state, d.batteryLevel, d.wlanIp]));
        if (sig !== this.lastSignature) {
          this.lastSignature = sig;
          this.emit("devices", list);
        }
      } catch {
        // Ignore transient server restart errors.
      }
    };
    void tick();
    this.pollTimer = setInterval(tick, intervalMs);
    this.pollTimer.unref?.();
  }

  stopTracking(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  getCachedDevices(): AdbDeviceInfo[] {
    return [...this.devices];
  }

  /** Create a Tango `@yume-chan/adb` client bound to a specific serial for scrcpy streaming. */
  async createAdbClient(serial: string): Promise<Adb> {
    await this.ensureServer();
    const transport = await this.serverClient.createTransport({ serial });
    return new Adb(transport);
  }

  /** Android 11+ wireless debugging pairing (`adb pair <ip:port> <code>`). */
  async pairWireless(hostPort: string, pairingCode: string): Promise<string> {
    await this.ensureServer();
    const out = await this.execAdb(["pair", hostPort.trim(), pairingCode.trim()], 15_000);
    if (/failed|error/i.test(out) && !/successfully paired/i.test(out)) {
      throw new Error(out.trim() || "ADB wireless pairing failed");
    }
    return out.trim();
  }

  /** Connect to wireless LAN or cross-network (Tailscale/FRP/SSH) ADB endpoint. */
  async connectEndpoint(hostPort: string): Promise<string> {
    await this.ensureServer();
    const target = hostPort.includes(":") ? hostPort.trim() : `${hostPort.trim()}:5555`;
    const out = await this.execAdb(["connect", target], 12_000);
    if (/cannot connect|unable to connect|failed/i.test(out) && !/connected to/i.test(out)) {
      throw new Error(out.trim() || `Unable to connect to ${target}`);
    }
    return out.trim();
  }

  async disconnectEndpoint(hostPort: string): Promise<string> {
    await this.ensureServer();
    return (await this.execAdb(["disconnect", hostPort.trim()], 8000)).trim();
  }

  /** Switch a USB-connected phone to TCP/IP ADB and connect over Wi-Fi automatically. */
  async switchUsbToWireless(serial: string, port = 5555): Promise<{ endpoint: string; output: string }> {
    await this.ensureServer();
    const ipOut = await this.execAdb(["-s", serial, "shell", "ip -f inet addr show wlan0"], 5000);
    const match = ipOut.match(/inet\s+(\d+\.\d+\.\d+\.\d+)\//);
    if (!match) throw new Error("未检测到手机 Wi-Fi (wlan0) IP 地址，请确认手机已连接 Wi-Fi");
    const ip = match[1];
    await this.execAdb(["-s", serial, "tcpip", String(port)], 10_000);
    await new Promise((r) => setTimeout(r, 1200));
    const endpoint = `${ip}:${port}`;
    const output = await this.connectEndpoint(endpoint);
    return { endpoint, output };
  }

  async forwardPort(serial: string, remotePort: number, preferredLocalPort?: number): Promise<ForwardMapping> {
    await this.ensureServer();
    const key = `${serial}:${remotePort}`;
    const existing = this.forwards.get(key);
    if (existing) {
      // Re-assert forward idempotently in case adbd restarted.
      try {
        await this.execAdb(["-s", serial, "forward", `tcp:${existing.localPort}`, `tcp:${remotePort}`], 6000);
        return existing;
      } catch {
        this.forwards.delete(key);
      }
    }
    const localPort = preferredLocalPort ?? (await allocateLocalPort());
    await this.execAdb(["-s", serial, "forward", `tcp:${localPort}`, `tcp:${remotePort}`], 6000);
    const mapping: ForwardMapping = { serial, localPort, remotePort };
    this.forwards.set(key, mapping);
    return mapping;
  }

  async removeForward(serial: string, remotePort: number): Promise<void> {
    const key = `${serial}:${remotePort}`;
    const existing = this.forwards.get(key);
    if (!existing) return;
    this.forwards.delete(key);
    try {
      await this.execAdb(["-s", serial, "forward", "--remove", `tcp:${existing.localPort}`], 5000);
    } catch {
      // Ignore if device already disconnected.
    }
  }

  async reversePort(serial: string, remotePort: number, localPort: number): Promise<void> {
    await this.ensureServer();
    await this.execAdb(["-s", serial, "reverse", `tcp:${remotePort}`, `tcp:${localPort}`], 6000);
    this.reverses.set(`${serial}:${remotePort}`, { serial, remotePort, localPort });
  }

  async removeReverse(serial: string, remotePort: number): Promise<void> {
    const key = `${serial}:${remotePort}`;
    this.reverses.delete(key);
    try {
      await this.execAdb(["-s", serial, "reverse", "--remove", `tcp:${remotePort}`], 5000);
    } catch {
      // Ignore.
    }
  }

  async cleanupAllTunnels(): Promise<void> {
    for (const m of [...this.forwards.values()]) {
      await this.removeForward(m.serial, m.remotePort);
    }
    for (const r of [...this.reverses.values()]) {
      await this.removeReverse(r.serial, r.remotePort);
    }
  }

  async listDisplays(serial: string): Promise<DisplayInfo[]> {
    const out = await this.execAdb(["-s", serial, "shell", "dumpsys display"], 8000);
    const displays = parseDumpsysDisplays(out);
    if (displays.length === 0) {
      // Fallback: wm size
      try {
        const wm = await this.execAdb(["-s", serial, "shell", "wm size"], 5000);
        const m = wm.match(/(\d+)x(\d+)/);
        if (m) {
          return [
            {
              id: 0,
              name: "主屏幕",
              width: Number(m[1]),
              height: Number(m[2]),
              isVirtual: false,
              isDshBackground: false,
            },
          ];
        }
      } catch {
        // Ignore.
      }
    }
    return displays;
  }

  async captureScreenshotPng(serial: string, displayId = 0): Promise<Buffer> {
    const args = ["-s", serial, "exec-out", "screencap", "-p"];
    if (displayId > 0) args.push("-d", String(displayId));
    const buf = await this.execAdbBuffer(args, 10_000);
    if (buf.byteLength < 16 || buf[0] !== 0x89 || buf[1] !== 0x50) {
      throw new Error(`Invalid PNG screenshot returned for display ${displayId}`);
    }
    return buf;
  }

  async runInputCommand(
    serial: string,
    action: "tap" | "swipe" | "text" | "keyevent" | "launch",
    params: Record<string, unknown>,
    displayId = 0
  ): Promise<string> {
    const dispPrefix = displayId > 0 ? ["-d", String(displayId)] : [];
    if (action === "tap") {
      const x = Math.round(Number(params.x ?? 0));
      const y = Math.round(Number(params.y ?? 0));
      return this.execAdb(["-s", serial, "shell", "input", ...dispPrefix, "tap", String(x), String(y)], 6000);
    }
    if (action === "swipe") {
      const x1 = Math.round(Number(params.x1 ?? 0));
      const y1 = Math.round(Number(params.y1 ?? 0));
      const x2 = Math.round(Number(params.x2 ?? 0));
      const y2 = Math.round(Number(params.y2 ?? 0));
      const dur = Math.max(50, Math.min(3000, Math.round(Number(params.durationMs ?? 250))));
      return this.execAdb(
        ["-s", serial, "shell", "input", ...dispPrefix, "swipe", String(x1), String(y1), String(x2), String(y2), String(dur)],
        6000
      );
    }
    if (action === "keyevent") {
      const key = String(params.keyCode ?? params.key ?? "KEYCODE_BACK").replace(/[^A-Za-z0-9_]/g, "");
      return this.execAdb(["-s", serial, "shell", "input", ...dispPrefix, "keyevent", key], 6000);
    }
    if (action === "text") {
      const raw = String(params.text ?? "");
      const escaped = raw.replace(/([\\'"`$&|;<>()!\s])/g, "\\$1");
      return this.execAdb(["-s", serial, "shell", "input", ...dispPrefix, "text", escaped], 6000);
    }
    if (action === "launch") {
      const pkg = String(params.packageName ?? "").replace(/[^A-Za-z0-9._]/g, "");
      if (!pkg) throw new Error("Missing packageName");
      return this.execAdb(
        ["-s", serial, "shell", "monkey", "-p", pkg, "-c", "android.intent.category.LAUNCHER", "1"],
        8000
      );
    }
    throw new Error(`Unsupported ADB input action: ${String(action)}`);
  }

  async launchDshGo(serial: string): Promise<string> {
    return this.runInputCommand(serial, "launch", { packageName: "io.github.ccch1mneyyy.dsh_app" });
  }

  async pushFile(serial: string, localPath: string, remotePath: string): Promise<string> {
    return (await this.execAdb(["-s", serial, "push", localPath, remotePath], 30_000)).trim();
  }
}
