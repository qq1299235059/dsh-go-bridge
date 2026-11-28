import dgram from "node:dgram";
import { EventEmitter } from "node:events";
import type { LanDiscoveredPhone } from "../types.js";

export const LAN_DISCOVERY_PORT = 41389;
const STALE_MS = 18_000;

interface RawBeacon {
  type?: string;
  v?: number;
  bridgeInstanceId?: string;
  name?: string;
  lanIp?: string;
  vpnIps?: string[];
  adbTcpPort?: number | null;
  bridgePort?: number;
  dshPort?: number;
  shizukuStreamReady?: boolean;
}

/**
 * Listens for optional lightweight LAN UDP beacons emitted by the phone plugin.
 * Beacons carry only device identity & network hints — never pairing codes or tokens.
 */
export class LanDiscoveryListener extends EventEmitter {
  private socket: dgram.Socket | null = null;
  private pruneTimer: NodeJS.Timeout | null = null;
  private readonly devices = new Map<string, LanDiscoveredPhone>();
  private readonly port: number;

  constructor(port = LAN_DISCOVERY_PORT) {
    super();
    this.port = port;
  }

  start(): void {
    if (this.socket) return;
    const sock = dgram.createSocket({ type: "udp4", reuseAddr: true });
    sock.on("error", () => {
      // Non-fatal if another instance already bound the discovery port.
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
          // Ignore if broadcast flag unsupported.
        }
      });
      this.socket = sock;
      this.pruneTimer = setInterval(() => this.prune(), 5000);
      this.pruneTimer.unref?.();
    } catch {
      try {
        sock.close();
      } catch {
        // Ignore.
      }
    }
  }

  stop(): void {
    if (this.pruneTimer) {
      clearInterval(this.pruneTimer);
      this.pruneTimer = null;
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

  list(): LanDiscoveredPhone[] {
    this.prune();
    return [...this.devices.values()].sort((a, b) => b.lastSeenAt - a.lastSeenAt);
  }

  /** Exposed for unit tests & synthetic injection. */
  handleMessage(msg: Buffer, senderIp: string, now = Date.now()): void {
    let data: RawBeacon;
    try {
      data = JSON.parse(msg.toString("utf8")) as RawBeacon;
    } catch {
      return;
    }
    if (data?.type !== "dsh-go-bridge-beacon" || data.v !== 1) return;
    if (typeof data.bridgeInstanceId !== "string" || !data.bridgeInstanceId) return;
    const lanIp = typeof data.lanIp === "string" && data.lanIp ? data.lanIp : senderIp;
    const entry: LanDiscoveredPhone = {
      bridgeInstanceId: data.bridgeInstanceId,
      name: typeof data.name === "string" && data.name ? data.name.slice(0, 64) : "dsh-Go Phone",
      lanIp,
      vpnIps: Array.isArray(data.vpnIps) ? data.vpnIps.filter((x): x is string => typeof x === "string").slice(0, 4) : [],
      adbTcpPort: typeof data.adbTcpPort === "number" && data.adbTcpPort > 0 ? data.adbTcpPort : null,
      bridgePort: typeof data.bridgePort === "number" && data.bridgePort > 0 ? data.bridgePort : 3089,
      dshPort: typeof data.dshPort === "number" && data.dshPort > 0 ? data.dshPort : 3080,
      lastSeenAt: now,
      ...(typeof data.shizukuStreamReady === "boolean" ? { shizukuStreamReady: data.shizukuStreamReady } : {}),
    };
    this.devices.set(entry.bridgeInstanceId, entry);
    this.emit("change", this.list());
  }

  private prune(now = Date.now()): void {
    let removed = false;
    for (const [id, item] of this.devices.entries()) {
      if (now - item.lastSeenAt > STALE_MS) {
        this.devices.delete(id);
        removed = true;
      }
    }
    if (removed) this.emit("change", this.list());
  }
}
