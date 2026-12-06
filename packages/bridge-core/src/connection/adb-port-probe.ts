import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import dgram from "node:dgram";
import { EventEmitter } from "node:events";
import net from "node:net";
import { networkInterfaces } from "node:os";
import type { PhoneAdbStatus, PhoneBeaconPayload } from "../types.js";

export interface ProbedAdbEndpoint {
  host: string;
  port: number;
  endpoint: string;
  kind: "tls" | "tcpip";
}

export interface ScanHostAdbOptions {
  /** Priority ports checked in parallel first (e.g., last known port + 5555). */
  priorityPorts?: number[];
  /** Start of Android 11+ wireless debugging port range (default 30000). */
  minPort?: number;
  /** End of Android 11+ wireless debugging port range (default 49999). */
  maxPort?: number;
  /** Whether to scan the full wireless debugging range if priority ports miss (default true). */
  scanWirelessRange?: boolean;
  /** Concurrent TCP probes during range scan (default 384). */
  concurrency?: number;
  /** TCP connect timeout per port during range scan in ms (default 180). */
  connectTimeoutMs?: number;
  /** ADB CNXN handshake verification timeout in ms (default 1400). */
  verifyTimeoutMs?: number;
  /** Stop immediately after verifying the first ADB port when false (default false). */
  findAll?: boolean;
  signal?: AbortSignal;
}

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

/**
 * Verify whether `host:port` is a genuine Android `adbd` listener by sending a valid 24-byte
 * ADB `CNXN` handshake packet and inspecting the 4-byte reply command:
 * - `STLS` -> Android 11+ Wireless Debugging (ADB over TLS)
 * - `AUTH` / `CNXN` -> Classic `adb tcpip` listener
 * Returns `null` for any non-ADB port (zero false positives).
 */
export function probeAdbPort(host: string, port: number, timeoutMs = 1400): Promise<ProbedAdbEndpoint | null> {
  if (!host || !Number.isInteger(port) || port <= 0 || port > 65535) {
    return Promise.resolve(null);
  }
  return new Promise<ProbedAdbEndpoint | null>((resolve) => {
    const sock = new net.Socket();
    const chunks: Buffer[] = [];
    let totalLen = 0;
    let settled = false;

    const finish = (result: ProbedAdbEndpoint | null) => {
      if (settled) return;
      settled = true;
      sock.destroy();
      resolve(result);
    };

    const inspectReply = () => {
      if (totalLen < 4) return null;
      const buf = Buffer.concat(chunks, totalLen);
      const cmd = buf.subarray(0, 4).toString("ascii");
      if (cmd === "STLS") {
        return { host, port, endpoint: `${host}:${port}`, kind: "tls" as const };
      }
      if (cmd === "AUTH" || cmd === "CNXN") {
        return { host, port, endpoint: `${host}:${port}`, kind: "tcpip" as const };
      }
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
    sock.on("data", (chunk: Buffer) => {
      chunks.push(chunk);
      totalLen += chunk.length;
      if (totalLen >= 4) {
        finish(inspectReply());
      }
    });
    sock.once("end", () => finish(inspectReply()));
    sock.once("error", () => finish(null));
    sock.once("timeout", () => finish(null));
    sock.connect(port, host);
  });
}

function quickTcpOpen(host: string, port: number, timeoutMs: number): Promise<boolean> {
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

/**
 * Dynamically discover live ADB wireless ports on a known phone LAN IP even when mDNS multicast
 * is blocked by the router / Windows Firewall / OEM ROM.
 * 1. Fast-checks `priorityPorts` + `5555` in parallel (<200ms).
 * 2. Scans `minPort..maxPort` (default Android wireless debugging range 30000..49999) concurrently
 *    and verifies every open socket via `probeAdbPort` (`CNXN` -> `STLS` / `AUTH` / `CNXN`).
 */
export async function scanHostForAdbPorts(
  host: string,
  options: ScanHostAdbOptions = {}
): Promise<ProbedAdbEndpoint[]> {
  const cleanHost = host.trim();
  if (!cleanHost) return [];

  const verifyTimeoutMs = options.verifyTimeoutMs ?? 1400;
  const connectTimeoutMs = options.connectTimeoutMs ?? 240;
  const concurrency = Math.max(8, Math.min(512, options.concurrency ?? 192));
  const minPort = Math.max(1024, options.minPort ?? 30000);
  const maxPort = Math.min(65535, options.maxPort ?? 49999);
  const findAll = options.findAll === true;
  const signal = options.signal;

  const found: ProbedAdbEndpoint[] = [];
  const checked = new Set<number>();

  // 1. Check priority ports + 5555 immediately in parallel
  const prioritySet = new Set<number>();
  for (const p of options.priorityPorts ?? []) {
    if (Number.isInteger(p) && p > 0 && p <= 65535) prioritySet.add(p);
  }
  prioritySet.add(5555);

  const priorityResults = await Promise.all(
    [...prioritySet].map(async (port) => {
      checked.add(port);
      if (signal?.aborted) return null;
      return probeAdbPort(cleanHost, port, verifyTimeoutMs);
    })
  );
  for (const hit of priorityResults) {
    if (hit) found.push(hit);
  }
  if ((found.length > 0 && !findAll) || options.scanWirelessRange === false || signal?.aborted) {
    return found;
  }

  // 2. Concurrent TCP sweep across Android wireless debugging port range + CNXN verification
  let nextPort = minPort;
  let stopEarly = false;

  const worker = async () => {
    while (!stopEarly && !signal?.aborted) {
      const port = nextPort++;
      if (port > maxPort) break;
      if (checked.has(port)) continue;
      checked.add(port);

      const isOpen = await quickTcpOpen(cleanHost, port, connectTimeoutMs);
      if (!isOpen || stopEarly || signal?.aborted) continue;

      const verified = await probeAdbPort(cleanHost, port, verifyTimeoutMs);
      if (verified) {
        found.push(verified);
        if (!findAll) {
          stopEarly = true;
          break;
        }
      }
    }
  };

  const workerCount = Math.min(concurrency, Math.max(1, maxPort - minPort + 1));
  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return found;
}

function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function canonicalBeaconSignInput(payload: Omit<PhoneBeaconPayload, "sig">): string {
  const adb = payload.adbStatus ?? { enabled: false, wirelessEnabled: false, usbEnabled: false, port: null, kind: "none", endpoint: null, checkedAt: 0 };
  return [
    String(payload.v ?? 1),
    String(payload.bridgeInstanceId ?? ""),
    String(payload.clientId ?? ""),
    String(payload.ts ?? 0),
    Array.isArray(payload.lanIps) ? payload.lanIps.join(",") : "",
    adb.enabled ? "1" : "0",
    adb.wirelessEnabled ? "1" : "0",
    adb.port !== null && adb.port !== undefined ? String(adb.port) : "",
    String(adb.kind ?? "none"),
    String(adb.endpoint ?? ""),
    payload.pausedByPhone ? "1" : "0",
  ].join("|");
}

/** Sign a phone->PC UDP beacon using the phone's stored `tokenHash` (`sha256(clientToken)`). */
export function signPhoneBeacon(tokenHash: string, payload: Omit<PhoneBeaconPayload, "sig">): string {
  return createHmac("sha256", tokenHash).update(canonicalBeaconSignInput(payload), "utf8").digest("hex");
}

/** Verify a phone->PC UDP beacon using the PC's stored `clientToken` and a ±5 minute replay window. */
export function verifyPhoneBeacon(
  clientToken: string,
  beacon: PhoneBeaconPayload,
  now = Date.now(),
  maxSkewMs = 5 * 60 * 1000
): boolean {
  if (!beacon || beacon.v !== 1 || typeof beacon.sig !== "string" || !beacon.sig) return false;
  if (typeof beacon.ts !== "number" || !Number.isFinite(beacon.ts)) return false;
  if (Math.abs(now - beacon.ts) > maxSkewMs) return false;
  const expected = signPhoneBeacon(sha256Hex(clientToken), beacon);
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(beacon.sig, "utf8");
  return a.byteLength === b.byteLength && timingSafeEqual(a, b);
}

export function getLocalLanIpv4Addresses(): string[] {
  const ifaces = networkInterfaces();
  const candidates: Array<{ address: string; priority: number }> = [];
  for (const [name, addrs] of Object.entries(ifaces)) {
    if (!Array.isArray(addrs)) continue;
    if (
      /^(tun|tap|wg|tailscale|zt|utun|veth|docker|br-|virbr|vethernet|vmware|virtualbox|vboxnet|clash|mihomo|meta|sing-box|loopback)/i.test(
        name
      ) ||
      /(hyper-v|wsl|virtual|loopback|clash|mihomo|tailscale|wireguard)/i.test(name)
    ) {
      continue;
    }
    for (const addr of addrs) {
      if (addr.internal || addr.family !== "IPv4") continue;
      if (
        addr.address.startsWith("192.168.") ||
        addr.address.startsWith("10.") ||
        /^172\.(1[6-9]|2\d|3[01])\./.test(addr.address)
      ) {
        const tier = addr.address.startsWith("192.168.")
          ? 0
          : /^172\.(1[6-9]|2\d|3[01])\./.test(addr.address)
            ? 1
            : 2;
        candidates.push({ address: addr.address, priority: tier });
      }
    }
  }
  candidates.sort((a, b) => a.priority - b.priority);
  const ips: string[] = [];
  for (const c of candidates) {
    if (!ips.includes(c.address)) ips.push(c.address);
  }
  return ips;
}

export interface ReceivedBeaconEvent {
  beacon: PhoneBeaconPayload;
  remoteAddress: string;
  remotePort: number;
}

/**
 * Lightweight UDP unicast listener on PC for receiving HMAC-signed ADB port & status reports
 * pushed directly from already-paired phones (immune to router mDNS multicast isolation).
 */
export class PhoneBeaconReceiver extends EventEmitter {
  private socket: dgram.Socket | null = null;
  private boundPort: number | null = null;
  private readonly preferredPort: number;

  constructor(options: { preferredPort?: number } = {}) {
    super();
    this.preferredPort = options.preferredPort ?? 3091;
  }

  get port(): number | null {
    return this.boundPort;
  }

  async start(): Promise<number> {
    if (this.socket && this.boundPort) return this.boundPort;
    const tryPorts = this.preferredPort > 0 ? [this.preferredPort, 0] : [0];

    let lastErr: unknown = null;
    for (const p of tryPorts) {
      const sock = dgram.createSocket({ type: "udp4", reuseAddr: true });
      try {
        await new Promise<void>((resolve, reject) => {
          const onErr = (err: Error) => {
            sock.off("listening", onListen);
            reject(err);
          };
          const onListen = () => {
            sock.off("error", onErr);
            resolve();
          };
          sock.once("error", onErr);
          sock.once("listening", onListen);
          sock.bind(p, "0.0.0.0");
        });
        sock.unref?.();
        sock.on("error", () => {
          // Never crash host on transient UDP socket errors.
        });
        sock.on("message", (msg, rinfo) => {
          if (msg.byteLength > 8192) return;
          try {
            const parsed = JSON.parse(msg.toString("utf8")) as Partial<PhoneBeaconPayload>;
            if (
              parsed &&
              parsed.v === 1 &&
              typeof parsed.bridgeInstanceId === "string" &&
              typeof parsed.clientId === "string" &&
              typeof parsed.sig === "string" &&
              parsed.adbStatus &&
              typeof parsed.adbStatus === "object"
            ) {
              const adbStatus = parsed.adbStatus as PhoneAdbStatus;
              const event: ReceivedBeaconEvent = {
                beacon: {
                  v: 1,
                  bridgeInstanceId: parsed.bridgeInstanceId,
                  clientId: parsed.clientId,
                  ...(typeof parsed.deviceName === "string" ? { deviceName: parsed.deviceName } : {}),
                  ts: typeof parsed.ts === "number" ? parsed.ts : 0,
                  lanIps: Array.isArray(parsed.lanIps)
                    ? parsed.lanIps.filter((ip): ip is string => typeof ip === "string")
                    : [],
                  adbStatus: {
                    enabled: Boolean(adbStatus.enabled),
                    wirelessEnabled: Boolean(adbStatus.wirelessEnabled),
                    usbEnabled: Boolean(adbStatus.usbEnabled),
                    port: typeof adbStatus.port === "number" && Number.isInteger(adbStatus.port) ? adbStatus.port : null,
                    kind:
                      adbStatus.kind === "tls" || adbStatus.kind === "tcpip" || adbStatus.kind === "usb"
                        ? adbStatus.kind
                        : "none",
                    endpoint: typeof adbStatus.endpoint === "string" ? adbStatus.endpoint : null,
                    checkedAt: typeof adbStatus.checkedAt === "number" ? adbStatus.checkedAt : Date.now(),
                  },
                  pausedByPhone: Boolean(parsed.pausedByPhone),
                  sig: parsed.sig,
                },
                remoteAddress: rinfo.address,
                remotePort: rinfo.port,
              };
              this.emit("beacon", event);
            }
          } catch {
            // Ignore malformed UDP datagrams.
          }
        });
        this.socket = sock;
        this.boundPort = sock.address().port;
        return this.boundPort;
      } catch (err) {
        lastErr = err;
        try {
          sock.close();
        } catch {
          // Ignore.
        }
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error(String(lastErr ?? "Failed to bind UDP beacon receiver"));
  }

  stop(): void {
    if (this.socket) {
      try {
        this.socket.close();
      } catch {
        // Ignore.
      }
      this.socket = null;
    }
    this.boundPort = null;
  }
}
