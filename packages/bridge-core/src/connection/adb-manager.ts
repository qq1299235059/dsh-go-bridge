import { execFile } from "node:child_process";
import { EventEmitter } from "node:events";
import { existsSync } from "node:fs";
import net from "node:net";
import { promisify } from "node:util";
import { Adb, AdbServerClient, type AdbIncomingSocketHandler } from "@yume-chan/adb";
import { MaybeConsumable, PushReadableStream, tryClose } from "@yume-chan/stream-extra";
import { parseDumpsysDisplays } from "../adb/display-parser.js";
import type { AdbDeviceInfo, AdbMdnsService, DisplayInfo } from "../types.js";
import { parseAdbMdnsServices } from "./adb-mdns.js";

const execFileAsync = promisify(execFile);

function safeNodeSocketToConnection(socket: net.Socket): AdbServerClient.ServerConnection {
  socket.setNoDelay(true);
  // Keep a persistent error listener after connect so EPIPE / writeAfterFIN / ECONNRESET
  // on a closed scrcpy/ADB stream NEVER becomes an uncaught exception that kills `dsh web`.
  socket.on("error", () => {
    // Surfaced cleanly via writable reject / readable close / closed promise.
  });

  const closed = new Promise<undefined>((resolve) => {
    if (socket.destroyed) resolve(undefined);
    else socket.once("close", () => resolve(undefined));
  });

  return {
    readable: new PushReadableStream<Uint8Array>((controller) => {
      socket.on("data", async (data: Buffer) => {
        if (controller.abortSignal.aborted) return;
        socket.pause();
        try {
          await controller.enqueue(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
        } catch {
          // Consumer cancelled.
        }
        if (!socket.destroyed) socket.resume();
      });
      socket.on("end", () => tryClose(controller));
      socket.on("close", () => tryClose(controller));
      socket.on("error", () => tryClose(controller));
    }),
    writable: new MaybeConsumable.WritableStream<Uint8Array>({
      write: (chunk) =>
        new Promise<void>((resolve, reject) => {
          if (socket.destroyed || socket.writableEnded) {
            reject(Object.assign(new Error("ADB socket already closed"), { code: "EPIPE" }));
            return;
          }
          try {
            socket.write(chunk, (err) => {
              if (err) reject(err);
              else resolve();
            });
          } catch (err) {
            reject(err);
          }
        }),
    }),
    get closed() {
      return closed;
    },
    close() {
      try {
        if (!socket.destroyed) socket.end();
      } catch {
        // Ignore close errors on already-ended sockets.
      }
    },
  };
}

/**
 * Crash-safe Node TCP connector for `AdbServerClient` replacing upstream
 * `@yume-chan/adb-server-node-tcp`, which omits a post-connect `socket.on("error")`
 * handler and lets `writeAfterFIN` (`EPIPE`) crash the host Node.js process.
 */
export class SafeAdbServerNodeTcpConnector implements AdbServerClient.ServerConnector {
  readonly spec: net.SocketConnectOpts;
  private readonly listeners = new Map<string, net.Server>();

  constructor(spec: net.SocketConnectOpts) {
    this.spec = spec;
  }

  async connect({ unref, signal }: AdbServerClient.ServerConnectionOptions = {}): Promise<AdbServerClient.ServerConnection> {
    const socket = new net.Socket({ signal: signal as AbortSignal | undefined });
    if (unref) socket.unref();
    socket.connect(this.spec);
    await new Promise<void>((resolve, reject) => {
      const onConnect = () => {
        socket.off("error", onError);
        resolve();
      };
      const onError = (err: Error) => {
        socket.off("connect", onConnect);
        reject(err);
      };
      socket.once("connect", onConnect);
      socket.once("error", onError);
    });
    return safeNodeSocketToConnection(socket);
  }

  async addReverseTunnel(handler: AdbIncomingSocketHandler, address?: string): Promise<string> {
    const server = new net.Server((socket) => {
      const connection = safeNodeSocketToConnection(socket);
      void Promise.resolve(
        handler({
          service: address ?? "",
          readable: connection.readable,
          writable: connection.writable,
          get closed() {
            return connection.closed;
          },
          async close() {
            await connection.close();
          },
        })
      ).catch(() => {
        try {
          socket.end();
        } catch {
          // Ignore.
        }
      });
    });

    server.on("error", () => {
      // Prevent unhandled server errors.
    });

    if (address) {
      const url = new URL(address);
      if (url.protocol === "tcp:") {
        server.listen(Number.parseInt(url.port, 10), url.hostname);
      } else if (url.protocol === "unix:") {
        server.listen(url.pathname);
      } else {
        throw new TypeError(`Unsupported protocol ${url.protocol}`);
      }
    } else {
      server.listen();
    }

    await new Promise<void>((resolve, reject) => {
      server.once("listening", () => resolve());
      server.once("error", (err) => reject(err));
    });

    const addr = server.address();
    const resolved =
      typeof addr === "string"
        ? `unix:${addr}`
        : addr
          ? `tcp:${addr.port}`
          : address || "tcp:0";
    this.listeners.set(resolved, server);
    return resolved;
  }

  removeReverseTunnel(address: string): void {
    const server = this.listeners.get(address);
    if (!server) return;
    this.listeners.delete(address);
    try {
      server.close();
    } catch {
      // Ignore.
    }
  }

  clearReverseTunnels(): void {
    for (const server of this.listeners.values()) {
      try {
        server.close();
      } catch {
        // Ignore.
      }
    }
    this.listeners.clear();
  }
}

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

/**
 * Fast non-blocking TCP reachability pre-check used BEFORE `adb connect` so a blackholed
 * or closed IP:port (such as a phone cellular `10.x` NAT IP) fails in <1s instead of
 * freezing the Windows `adb.exe` server daemon for 20-60 seconds.
 */
export function canTcpReach(host: string, port: number, timeoutMs = 900): Promise<boolean> {
  if (!host || !Number.isInteger(port) || port <= 0 || port > 65535) {
    return Promise.resolve(false);
  }
  return new Promise<boolean>((resolve) => {
    const sock = new net.Socket();
    let settled = false;
    const finish = (ok: boolean) => {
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
 * Streamlined ADB manager talking to the standard ADB server (`127.0.0.1:5037`) via
 * `@yume-chan/adb-server-node-tcp` plus CLI helpers for pair / connect / tcpip / forward / mdns.
 */
export class AdbManager extends EventEmitter {
  private adbBin: string;
  private readonly adbHost: string;
  private readonly adbPort: number;
  private readonly serverClient: AdbServerClient;
  private readonly forwards = new Map<string, ForwardMapping>();
  private devices: AdbDeviceInfo[] = [];

  constructor(options: AdbManagerOptions = {}) {
    super();
    this.adbBin = resolveAdbBinary(options.adbPath);
    this.adbHost = options.adbHost ?? "127.0.0.1";
    this.adbPort = options.adbPort ?? 5037;
    const connector = new SafeAdbServerNodeTcpConnector({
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
      killSignal: "SIGKILL",
      maxBuffer: 16 * 1024 * 1024,
    });
    return stdout;
  }

  async execAdbBuffer(args: string[], timeoutMs = 15_000): Promise<Buffer> {
    const { stdout } = await execFileAsync(this.adbBin, args, {
      encoding: "buffer",
      windowsHide: true,
      timeout: timeoutMs,
      killSignal: "SIGKILL",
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
                  [
                    'echo "REL=$(getprop ro.build.version.release)"',
                    'echo "SDK=$(getprop ro.build.version.sdk)"',
                    'echo "SER=$(getprop ro.serialno)"',
                    'echo "AID=$(settings get secure android_id 2>/dev/null)"',
                    'echo "BAT=$(dumpsys battery 2>/dev/null | grep -m1 level)"',
                    'echo "IP=$(ip -f inet addr show wlan0 2>/dev/null | grep -m1 inet)"',
                  ].join("; "),
                ],
                5000
              );
              for (const line of info.split(/\r?\n/)) {
                const l = line.trim();
                if (l.startsWith("REL=")) {
                  const v = l.slice(4).trim();
                  if (v) dev.androidVersion = v;
                } else if (l.startsWith("SDK=")) {
                  const sdk = Number(l.slice(4).trim());
                  if (Number.isInteger(sdk) && sdk > 0) dev.apiLevel = sdk;
                } else if (l.startsWith("SER=")) {
                  const v = l.slice(4).trim();
                  if (v && v !== "unknown") dev.roSerial = v;
                } else if (l.startsWith("AID=")) {
                  const v = l.slice(4).trim();
                  if (v && v !== "null") dev.androidId = v;
                } else if (l.startsWith("BAT=")) {
                  const m = l.match(/level:\s*(\d+)/i);
                  if (m) dev.batteryLevel = Number(m[1]);
                } else if (l.startsWith("IP=")) {
                  const m = l.match(/inet\s+(\d+\.\d+\.\d+\.\d+)\//);
                  if (m) dev.wlanIp = m[1];
                }
              }
            } catch {
              // Best-effort enrichment.
            }
          })
      );
    }

    this.devices = parsed;
    return parsed;
  }

  getCachedDevices(): AdbDeviceInfo[] {
    return [...this.devices];
  }

  /** Query `adb mdns services` to discover Android 11+ dynamic wireless debugging ports. */
  async listMdnsServices(): Promise<AdbMdnsService[]> {
    await this.ensureServer();
    try {
      const out = await this.execAdb(["mdns", "services"], 5000);
      return parseAdbMdnsServices(out);
    } catch {
      return [];
    }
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
      throw new Error(out.trim() || "ADB 无线调试配对失败");
    }
    return out.trim();
  }

  /** Connect to wireless ADB endpoint (`ip:port`). Pre-checks TCP reachability so unreachable IPs never freeze `adb.exe`. */
  async connectEndpoint(
    hostPort: string,
    options: { skipPrecheck?: boolean; precheckTimeoutMs?: number } = {}
  ): Promise<string> {
    const target = hostPort.includes(":") ? hostPort.trim() : `${hostPort.trim()}:5555`;
    if (!options.skipPrecheck) {
      const m = /^(\d+\.\d+\.\d+\.\d+):(\d+)$/.exec(target);
      if (m) {
        const host = m[1];
        const port = Number(m[2]);
        const reachable = await canTcpReach(host, port, options.precheckTimeoutMs ?? 900);
        if (!reachable) {
          throw new Error(`无法连接 ADB 端点 ${target}（端口不可达或无线调试未开启）`);
        }
      }
    }
    await this.ensureServer();
    const out = await this.execAdb(["connect", target], 6000);
    if (/cannot connect|unable to connect|failed/i.test(out) && !/connected to/i.test(out)) {
      throw new Error(out.trim() || `无法连接 ADB 端点 ${target}`);
    }
    return out.trim();
  }

  async disconnectEndpoint(hostPort: string): Promise<string> {
    await this.ensureServer();
    return (await this.execAdb(["disconnect", hostPort.trim()], 6000)).trim();
  }

  /** Enable ADB TCP/IP (default 5555) on a USB-connected phone and return its Wi-Fi endpoint. */
  async switchUsbToWireless(serial: string, port = 5555): Promise<{ wlanIp: string; endpoint: string; output: string }> {
    await this.ensureServer();
    const ipOut = await this.execAdb(["-s", serial, "shell", "ip -f inet addr show wlan0"], 5000);
    const match = ipOut.match(/inet\s+(\d+\.\d+\.\d+\.\d+)\//);
    if (!match) {
      throw new Error("未检测到手机 Wi-Fi (wlan0) IP 地址，请确认手机与电脑连接同一 Wi-Fi");
    }
    const wlanIp = match[1];
    await this.execAdb(["-s", serial, "tcpip", String(port)], 10_000);
    await new Promise((r) => setTimeout(r, 1200));
    const endpoint = `${wlanIp}:${port}`;
    const output = await this.connectEndpoint(endpoint);
    return { wlanIp, endpoint, output };
  }

  /**
   * Pin an existing wireless/USB ADB connection onto a stable TCP/IP port (default 5555)
   * so scrcpy survives Android's automatic Wireless Debugging timeout until device reboot.
   */
  async pinWirelessTcpipPort(
    serial: string,
    knownWlanIp?: string,
    port = 5555
  ): Promise<{ wlanIp: string; endpoint: string; pinned: boolean }> {
    await this.ensureServer();
    let wlanIp = knownWlanIp?.trim() || "";
    if (!wlanIp) {
      const m = /^(\d+\.\d+\.\d+\.\d+):\d+$/.exec(serial.trim());
      if (m) wlanIp = m[1];
    }
    if (!wlanIp) {
      const ipOut = await this.execAdb(["-s", serial, "shell", "ip -f inet addr show wlan0"], 5000);
      const match = ipOut.match(/inet\s+(\d+\.\d+\.\d+\.\d+)\//);
      if (match) wlanIp = match[1];
    }
    if (!wlanIp) {
      throw new Error("无法获取手机 Wi-Fi IP，跳过 5555 端口固化");
    }
    const targetEndpoint = `${wlanIp}:${port}`;
    if (serial.trim() === targetEndpoint) {
      return { wlanIp, endpoint: targetEndpoint, pinned: true };
    }
    await this.execAdb(["-s", serial, "tcpip", String(port)], 10_000);
    // Poll TCP reachability briefly while adbd restarts on :5555 so we never block adb.exe prematurely.
    const deadline = Date.now() + 3500;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 350));
      if (await canTcpReach(wlanIp, port, 600)) break;
    }
    await this.connectEndpoint(targetEndpoint, { precheckTimeoutMs: 1200 });
    return { wlanIp, endpoint: targetEndpoint, pinned: true };
  }

  /** List all active `adb forward` mappings currently held by the ADB server. */
  async listForwards(serial?: string): Promise<ForwardMapping[]> {
    await this.ensureServer();
    try {
      const args = serial ? ["-s", serial, "forward", "--list"] : ["forward", "--list"];
      const out = await this.execAdb(args, 5000);
      const list: ForwardMapping[] = [];
      for (const line of out.split(/\r?\n/)) {
        const parts = line.trim().split(/\s+/);
        if (parts.length < 3) continue;
        const [devSerial, localSpec, remoteSpec] = parts;
        const localMatch = /^tcp:(\d+)$/.exec(localSpec);
        const remoteMatch = /^tcp:(\d+)$/.exec(remoteSpec);
        if (!localMatch || !remoteMatch) continue;
        if (serial && devSerial !== serial) continue;
        list.push({
          serial: devSerial,
          localPort: Number(localMatch[1]),
          remotePort: Number(remoteMatch[1]),
        });
      }
      return list;
    } catch {
      return [];
    }
  }

  /** Remove all existing forwards for `(serial, remotePort)` except an optional `keepLocalPort`. */
  async removeForwardsForRemotePort(serial: string, remotePort: number, keepLocalPort?: number): Promise<number> {
    const active = await this.listForwards(serial);
    let removed = 0;
    for (const m of active) {
      if (m.remotePort !== remotePort) continue;
      if (keepLocalPort !== undefined && m.localPort === keepLocalPort) continue;
      try {
        await this.execAdb(["-s", serial, "forward", "--remove", `tcp:${m.localPort}`], 5000);
        removed++;
      } catch {
        // Ignore stale entry.
      }
    }
    return removed;
  }

  async forwardPort(serial: string, remotePort: number, preferredLocalPort?: number): Promise<ForwardMapping> {
    await this.ensureServer();
    const key = `${serial}:${remotePort}`;

    // Deduplicate any stale forwards left behind by prior restarts or reconnects for this (serial, remotePort)
    const liveForwards = (await this.listForwards(serial)).filter((m) => m.remotePort === remotePort);
    const existing = this.forwards.get(key);

    if (existing && (!preferredLocalPort || existing.localPort === preferredLocalPort)) {
      // Remove any duplicate forwards pointing to the same remotePort
      await this.removeForwardsForRemotePort(serial, remotePort, existing.localPort);
      try {
        await this.execAdb(["-s", serial, "forward", `tcp:${existing.localPort}`, `tcp:${remotePort}`], 6000);
        return existing;
      } catch {
        this.forwards.delete(key);
      }
    }

    // Reuse a single pre-existing healthy forward if preferredLocalPort is not specified, removing all duplicates
    if (!preferredLocalPort && liveForwards.length > 0) {
      const reuse = liveForwards[0];
      await this.removeForwardsForRemotePort(serial, remotePort, reuse.localPort);
      this.forwards.set(key, reuse);
      return reuse;
    }

    // Otherwise clean all stale forwards for this remotePort before creating one fresh forward
    await this.removeForwardsForRemotePort(serial, remotePort);

    const localPort = preferredLocalPort ?? (await allocateLocalPort());
    await this.execAdb(["-s", serial, "forward", `tcp:${localPort}`, `tcp:${remotePort}`], 6000);
    const mapping: ForwardMapping = { serial, localPort, remotePort };
    this.forwards.set(key, mapping);
    return mapping;
  }

  async removeForward(serial: string, remotePort: number): Promise<void> {
    const key = `${serial}:${remotePort}`;
    const existing = this.forwards.get(key);
    this.forwards.delete(key);
    if (existing) {
      try {
        await this.execAdb(["-s", serial, "forward", "--remove", `tcp:${existing.localPort}`], 5000);
      } catch {
        // Ignore if device already disconnected.
      }
    }
    await this.removeForwardsForRemotePort(serial, remotePort);
  }

  async cleanupAllTunnels(): Promise<void> {
    for (const m of [...this.forwards.values()]) {
      await this.removeForward(m.serial, m.remotePort);
    }
  }

  async listDisplays(serial: string): Promise<DisplayInfo[]> {
    const out = await this.execAdb(["-s", serial, "shell", "dumpsys display"], 8000);
    const displays = parseDumpsysDisplays(out);
    if (displays.length === 0) {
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
