import { EventEmitter } from "node:events";
import { hostname } from "node:os";
import type {
  AdbDeviceInfo,
  AdbMdnsService,
  PhoneHealth,
  StoredVaultEntry,
  SupervisorState,
} from "../types.js";
import { AuthVault } from "../transport/auth-vault.js";
import { BridgeClient, BridgeHttpError } from "../transport/bridge-client.js";
import { AdbManager, type ForwardMapping } from "./adb-manager.js";
import { discoverMdnsConnectEndpoints, parseEndpointHostPort } from "./adb-mdns.js";

export interface SupervisorSnapshot {
  state: SupervisorState;
  activeSerial: string | null;
  activeTransport: "usb" | "wireless" | "remote" | null;
  localBridgePort: number | null;
  health: PhoneHealth | null;
  devices: AdbDeviceInfo[];
  mdnsServices: AdbMdnsService[];
  pairedDevices: StoredVaultEntry[];
  lastRttMs: number | null;
  statusDetail: string | null;
  errorMessage: string | null;
}

export interface ConnectionSupervisorOptions {
  adb: AdbManager;
  vault: AuthVault;
  remoteBridgePort?: number;
  clientName?: string;
  /** Interval for health probe while `ready` (default 5000ms). */
  healthIntervalMs?: number;
  /** Base reconnect backoff delay (default 1000ms). */
  reconnectBaseMs?: number;
  /** Maximum reconnect backoff delay (default 8000ms). */
  reconnectMaxMs?: number;
  /** Optional custom client factory for tests. */
  createClient?: (port: number, token: string | null, onTunnelError: (err: BridgeHttpError) => Promise<number | null>) => BridgeClient;
}

interface ReadyWaiter {
  resolve: (client: BridgeClient) => void;
  reject: (err: Error) => void;
  timer: NodeJS.Timeout;
}

/**
 * Single unified connection supervisor ("pair once, zero-friction silent reconnect").
 *
 * State machine (4 user-visible states):
 *   unpaired ──(1-step pair)──> connecting ──(ADB+forward+token)──> ready
 *                                   ▲                                │
 *                                   └──(USB / mDNS / wlanIp:5555)────┘
 *                                                   │
 *                                            (revoked on phone)
 *                                                   ▼
 *                                                revoked
 */
export class ConnectionSupervisor extends EventEmitter {
  readonly adb: AdbManager;
  readonly vault: AuthVault;

  private readonly remoteBridgePort: number;
  private readonly clientName: string;
  private readonly healthIntervalMs: number;
  private readonly reconnectBaseMs: number;
  private readonly reconnectMaxMs: number;
  private readonly createClientFn: NonNullable<ConnectionSupervisorOptions["createClient"]>;

  private _state: SupervisorState = "unpaired";
  private activeSerial: string | null = null;
  private activeTransport: "usb" | "wireless" | "remote" | null = null;
  private activeForward: ForwardMapping | null = null;
  private activeClient: BridgeClient | null = null;
  private health: PhoneHealth | null = null;
  private devices: AdbDeviceInfo[] = [];
  private mdnsServices: AdbMdnsService[] = [];
  private lastRttMs: number | null = null;
  private statusDetail: string | null = null;
  private errorMessage: string | null = null;

  private started = false;
  private manualDisconnected = false;
  private probeInFlight: Promise<boolean> | null = null;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private healthTimer: NodeJS.Timeout | null = null;
  private reconnectAttempt = 0;
  private readonly readyWaiters = new Set<ReadyWaiter>();

  constructor(options: ConnectionSupervisorOptions) {
    super();
    this.adb = options.adb;
    this.vault = options.vault;
    this.remoteBridgePort = options.remoteBridgePort ?? 3089;
    this.clientName = options.clientName ?? `${hostname()} (DSH PC)`;
    this.healthIntervalMs = options.healthIntervalMs ?? 5000;
    this.reconnectBaseMs = options.reconnectBaseMs ?? 1000;
    this.reconnectMaxMs = options.reconnectMaxMs ?? 8000;
    this.createClientFn =
      options.createClient ??
      ((port, token, onTunnelError) => new BridgeClient(port, token, { onTunnelError }));

    if (this.vault.list().length > 0) {
      this._state = "connecting";
      this.statusDetail = "正在自动重连已配对手机…";
    }
  }

  get state(): SupervisorState {
    return this._state;
  }

  get client(): BridgeClient | null {
    return this._state === "ready" ? this.activeClient : null;
  }

  get serial(): string | null {
    return this.activeSerial;
  }

  getSnapshot(): SupervisorSnapshot {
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
      errorMessage: this.errorMessage,
    };
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    void this.refreshDiscovery();
    if (this.vault.list().length > 0) {
      this.setState("connecting", "正在寻找已配对设备…");
      void this.probeAndConnectOnce();
    } else {
      this.setState("unpaired", null);
      this.scheduleNextTick(3500);
    }
  }

  async stop(): Promise<void> {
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
  waitUntilReady(timeoutMs = 8000): Promise<BridgeClient> {
    if (this._state === "ready" && this.activeClient) {
      return Promise.resolve(this.activeClient);
    }
    if (this._state === "unpaired") {
      return Promise.reject(new BridgeHttpError(401, "not_paired", "尚未配对手机，请先在右侧面板完成首次配对", false));
    }
    if (this._state === "revoked") {
      return Promise.reject(new BridgeHttpError(401, "token_revoked", "手机端已撤销授权，请重新配对", false));
    }
    if (this._state === "disconnected" || this.manualDisconnected) {
      return Promise.reject(
        new BridgeHttpError(503, "manual_disconnected", "当前已手动断开手机连接，请先在右侧面板或设置页点击「连接手机」", false)
      );
    }

    // Trigger an immediate probe if we are connecting
    void this.probeAndConnectOnce();

    return new Promise<BridgeClient>((resolve, reject) => {
      const waiter: ReadyWaiter = {
        resolve,
        reject,
        timer: setTimeout(() => {
          this.readyWaiters.delete(waiter);
          reject(
            new BridgeHttpError(
              503,
              "reconnect_timeout",
              `等待手机重连超时 (${timeoutMs}ms)，请检查手机 Wi-Fi 或 USB 连接`,
              true,
              "确保手机 dsh-Go 正在运行且与电脑在同一网络或已插 USB"
            )
          );
        }, timeoutMs),
      };
      waiter.timer.unref?.();
      this.readyWaiters.add(waiter);
    });
  }

  /** Refresh visible USB/wireless ADB devices and mDNS services (for onboarding UI). */
  async refreshDiscovery(): Promise<{ devices: AdbDeviceInfo[]; mdnsServices: AdbMdnsService[] }> {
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
  async pairUsbDevice(
    serial?: string,
    options: { enableWireless?: boolean; tcpipPort?: number; fallbackCode?: string } = {}
  ): Promise<SupervisorSnapshot> {
    this.manualDisconnected = false;
    this.clearTimers();
    await this.refreshDiscovery();

    const targetDev =
      (serial ? this.devices.find((d) => d.serial === serial && d.state === "device") : undefined) ??
      this.devices.find((d) => d.state === "device" && d.transport === "usb") ??
      this.devices.find((d) => d.state === "device");

    if (!targetDev) {
      this.errorMessage = "未检测到已开启 USB 调试的手机，请插上数据线并在手机上点击「允许 USB 调试」";
      this.emitState();
      throw new Error(this.errorMessage);
    }

    this.setState("connecting", `正在通过 USB 配对 ${targetDev.model || targetDev.serial}…`);
    this.errorMessage = null;

    let wirelessEndpoint: string | undefined;
    let wlanIp = targetDev.wlanIp;

    try {
      await this.attachAndAuthorize(targetDev, {
        allowLocalPair: true,
        fallbackCode: options.fallbackCode,
      });

      if (options.enableWireless !== false && targetDev.transport === "usb") {
        try {
          const switched = await this.adb.switchUsbToWireless(targetDev.serial, options.tcpipPort ?? 5555);
          wlanIp = switched.wlanIp;
          wirelessEndpoint = switched.endpoint;
          if (this.health?.bridgeInstanceId) {
            this.vault.updateMetadata(this.health.bridgeInstanceId, {
              lastWlanIp: wlanIp,
              lastWirelessEndpoint: wirelessEndpoint,
            });
          }
          this.statusDetail = `已配对并开启无线模式 (${wirelessEndpoint})，拔线可自动续连`;
          this.emitState();
        } catch {
          // Wireless promotion is best-effort; USB session stays fully ready.
        }
      }

      return this.getSnapshot();
    } catch (err) {
      this.errorMessage = err instanceof Error ? err.message : String(err);
      if (this.vault.list().length === 0) {
        this.setState("unpaired", null);
      } else {
        this.setState("connecting", "配对未完成，等待重试…");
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
  async pairWirelessOneStep(
    pairAddress: string,
    pairingCode: string,
    options: { connectAddress?: string; fallbackCode?: string } = {}
  ): Promise<SupervisorSnapshot> {
    const cleanPairAddr = pairAddress.trim();
    const cleanCode = pairingCode.trim();
    if (!cleanPairAddr || !cleanCode) {
      throw new Error("请填写无线调试配对地址 (IP:端口) 与 6 位配对码");
    }

    this.manualDisconnected = false;
    this.clearTimers();
    this.errorMessage = null;
    this.setState("connecting", "正在执行 Android 无线调试配对…");

    try {
      await this.adb.pairWireless(cleanPairAddr, cleanCode);

      let connectTarget = options.connectAddress?.trim() || "";
      if (!connectTarget) {
        this.statusDetail = "配对成功，正在通过 mDNS 自动发现连接端口…";
        this.emitState();
        const parsedPair = parseEndpointHostPort(cleanPairAddr);
        const discovered = await discoverMdnsConnectEndpoints(this.adb, {
          preferredHost: parsedPair?.host,
          waitMs: 4500,
          pollIntervalMs: 300,
        });
        this.mdnsServices = discovered;
        connectTarget = discovered[0]?.endpoint || "";
      }

      if (!connectTarget) {
        throw new Error("无线调试配对已成功，但未自动发现连接端口；请确认手机「无线调试」保持开启并重试");
      }

      this.statusDetail = `正在连接 ${connectTarget}…`;
      this.emitState();
      await this.adb.connectEndpoint(connectTarget);

      await this.refreshDiscovery();
      const matchedDev =
        this.devices.find((d) => d.serial === connectTarget && d.state === "device") ??
        this.devices.find((d) => d.state === "device" && d.transport === "wireless");

      if (!matchedDev) {
        throw new Error(`已连接 ${connectTarget}，但 ADB 设备尚未就绪`);
      }

      await this.attachAndAuthorize(matchedDev, {
        allowLocalPair: true,
        fallbackCode: options.fallbackCode,
      });

      return this.getSnapshot();
    } catch (err) {
      this.errorMessage = err instanceof Error ? err.message : String(err);
      if (this.vault.list().length === 0) {
        this.setState("unpaired", null);
      } else {
        this.setState("connecting", "等待重新连接…");
        this.scheduleReconnect();
      }
      throw err;
    }
  }

  /** Explicitly connect (resumes from manual disconnect and triggers immediate probe). */
  async connect(): Promise<boolean> {
    this.manualDisconnected = false;
    this.reconnectAttempt = 0;
    this.errorMessage = null;
    if (this.vault.list().length === 0) {
      await this.refreshDiscovery();
      this.setState("unpaired", null);
      return false;
    }
    this.setState("connecting", "正在连接已配对手机…");
    return this.probeAndConnectOnce();
  }

  /** Explicitly disconnect while preserving saved pairing credentials and pausing auto-reconnect. */
  async disconnect(): Promise<SupervisorSnapshot> {
    this.manualDisconnected = true;
    this.clearTimers();
    this.rejectReadyWaiters(
      new BridgeHttpError(503, "manual_disconnected", "已手动断开手机连接，请点击「连接手机」恢复", false)
    );
    await this.teardownActiveLink();
    this.health = null;
    this.lastRttMs = null;
    this.errorMessage = null;
    if (this.vault.list().length === 0) {
      this.setState("unpaired", null);
    } else {
      this.setState("disconnected", "已手动断开连接（配对授权已保留）");
    }
    return this.getSnapshot();
  }

  /** Trigger an immediate reconnect probe (e.g., user clicked Refresh or Connect). */
  async triggerReconnect(): Promise<boolean> {
    this.manualDisconnected = false;
    this.reconnectAttempt = 0;
    return this.probeAndConnectOnce();
  }

  /** Unpair a saved device (and optionally revoke its token on the phone). */
  async unpair(options: { revokeOnPhone?: boolean; bridgeInstanceId?: string } = {}): Promise<SupervisorSnapshot> {
    const activeId = this.health?.bridgeInstanceId;
    const targetId = options.bridgeInstanceId || activeId || this.vault.getPrimary()?.bridgeInstanceId;

    if (targetId) {
      const entry = this.vault.get(targetId);
      if (options.revokeOnPhone !== false && entry && this.activeClient && targetId === activeId) {
        try {
          await this.activeClient.revokeClient(entry.clientId);
        } catch {
          // Best-effort remote revoke.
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
        this.setState("connecting", "正在连接其他已配对设备…");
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
  async probeAndConnectOnce(): Promise<boolean> {
    if (this.probeInFlight) return this.probeInFlight;
    this.probeInFlight = this.runProbe().finally(() => {
      this.probeInFlight = null;
    });
    return this.probeInFlight;
  }

  private async runProbe(): Promise<boolean> {
    if (this.manualDisconnected) {
      return false;
    }
    const savedEntries = this.vault.list();
    if (savedEntries.length === 0) {
      if (this._state !== "revoked") {
        this.setState("unpaired", null);
      }
      await this.refreshDiscovery();
      if (this.started) this.scheduleNextTick(3500);
      return false;
    }

    // If currently ready, verify health & active device first
    if (this._state === "ready" && this.activeClient && this.activeSerial) {
      try {
        const { rttMs, health } = await this.activeClient.pingWithHealth(3000);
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
        // Tunnel dropped -> tear down and fall through to priority recovery
        await this.teardownActiveLink();
        this.setState("connecting", "连接中断，正在自动恢复…");
      }
    } else if (this._state !== "revoked") {
      this.setState("connecting", "正在自动重连手机…");
    } else {
      return false;
    }

    await this.refreshDiscovery();
    const onlineDevices = this.devices.filter((d) => d.state === "device");

    // Priority 1: Online USB device matching saved fingerprint
    const usbCandidates = onlineDevices.filter((d) => d.transport === "usb");
    const matchedUsb = this.pickMatchingDevice(usbCandidates, savedEntries);
    if (matchedUsb) {
      if (await this.trySilentAttach(matchedUsb)) return true;
    }

    // Priority 2: Already-online wireless ADB device matching saved fingerprint
    const wirelessOnline = onlineDevices.filter((d) => d.transport !== "usb");
    const matchedWireless = this.pickMatchingDevice(wirelessOnline, savedEntries);
    if (matchedWireless) {
      if (await this.trySilentAttach(matchedWireless)) return true;
    }

    // Priority 3: `adb mdns services` (`_adb-tls-connect._tcp`) auto-discovery for Android 11+ dynamic port
    const primary = this.vault.getPrimary();
    const mdnsConnects = await discoverMdnsConnectEndpoints(this.adb, {
      preferredHost: primary?.lastWlanIp,
      serialHint: primary?.roSerial ?? primary?.lastSerial,
      waitMs: 0,
    });
    this.mdnsServices = mdnsConnects;

    for (const svc of mdnsConnects) {
      try {
        await this.adb.connectEndpoint(svc.endpoint);
        await this.refreshDiscovery();
        const dev = this.devices.find((d) => d.serial === svc.endpoint && d.state === "device");
        if (dev && (await this.trySilentAttach(dev))) {
          return true;
        }
      } catch {
        // Try next mDNS endpoint.
      }
    }

    // Priority 4: Saved `<lastWlanIp>:5555` (or lastWirelessEndpoint) for `adb tcpip 5555` devices
    const tcpipCandidates = new Set<string>();
    for (const entry of savedEntries) {
      if (entry.lastWirelessEndpoint) tcpipCandidates.add(entry.lastWirelessEndpoint);
      if (entry.lastWlanIp) tcpipCandidates.add(`${entry.lastWlanIp}:5555`);
    }
    for (const endpoint of tcpipCandidates) {
      try {
        await this.adb.connectEndpoint(endpoint);
        await this.refreshDiscovery();
        const dev = this.devices.find((d) => d.serial === endpoint && d.state === "device");
        if (dev && (await this.trySilentAttach(dev))) {
          return true;
        }
      } catch {
        // Try next endpoint.
      }
    }

    // None reachable yet -> schedule exponential backoff retry
    if (this.started && this.state !== "revoked") {
      this.statusDetail = "等待手机上线，自动重连中…";
      this.emitState();
      this.scheduleReconnect();
    }
    return false;
  }

  private pickMatchingDevice(candidates: AdbDeviceInfo[], savedEntries: StoredVaultEntry[]): AdbDeviceInfo | undefined {
    if (candidates.length === 0) return undefined;
    for (const dev of candidates) {
      const matched = this.vault.findByFingerprint({
        androidId: dev.androidId,
        roSerial: dev.roSerial,
        serial: dev.serial,
      });
      if (matched) return dev;
    }
    // If only one saved device exists and one ADB device is online, probe its bridgeInstanceId over forward
    if (savedEntries.length > 0 && candidates.length === 1) {
      return candidates[0];
    }
    return candidates[0];
  }

  private async trySilentAttach(dev: AdbDeviceInfo): Promise<boolean> {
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

  private async attachAndAuthorize(
    dev: AdbDeviceInfo,
    options: { allowLocalPair: boolean; fallbackCode?: string }
  ): Promise<void> {
    await this.teardownActiveLink();

    const forward = await this.adb.forwardPort(dev.serial, this.remoteBridgePort);
    const client = this.createClientFn(forward.localPort, null, async () => {
      // Called by BridgeClient when an idempotent request hits a broken tunnel
      const recovered = await this.probeAndConnectOnce();
      return recovered ? this.activeForward?.localPort ?? null : null;
    });

    let health: PhoneHealth;
    try {
      const ping = await client.pingWithHealth(4500);
      health = ping.health;
      this.lastRttMs = ping.rttMs;
    } catch (err) {
      client.close();
      throw new BridgeHttpError(
        503,
        "phone_bridge_unreachable",
        `已通过 ADB 连接设备 ${dev.model || dev.serial}，但未检测到手机端 dsh-Go 桥接服务`,
        true,
        "请确认手机已打开 dsh-Go 且已安装 dsh-plugin-go-bridge-phone 插件"
      );
    }

    let stored = this.vault.findByFingerprint({
      bridgeInstanceId: health.bridgeInstanceId,
      androidId: dev.androidId ?? health.selfCheck?.androidId,
      roSerial: dev.roSerial ?? health.selfCheck?.roSerial,
      serial: dev.serial,
    });

    if (stored && stored.bridgeInstanceId !== health.bridgeInstanceId) {
      // Fingerprint matched a re-installed phone bridge instance; keep if allowed to re-pair locally
      stored = undefined;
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
      const entry: StoredVaultEntry = {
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
        lastWirelessEndpoint: dev.transport === "wireless" ? dev.serial : undefined,
        lastBridgePort: health.bridgePort ?? this.remoteBridgePort,
      };
      this.vault.set(entry);
      stored = entry;
      health = await client.getHealth(4500);
    } else {
      client.close();
      throw new BridgeHttpError(401, "unpaired_device", "设备尚未配对", false);
    }

    // Refresh vault fingerprint metadata on every successful connect
    this.vault.updateMetadata(health.bridgeInstanceId, {
      deviceName: health.deviceName || dev.model || stored.deviceName,
      androidId: dev.androidId ?? health.selfCheck?.androidId,
      roSerial: dev.roSerial ?? health.selfCheck?.roSerial,
      lastSerial: dev.serial,
      lastWlanIp: dev.wlanIp ?? health.selfCheck?.lanIps?.[0],
      ...(dev.transport === "wireless" ? { lastWirelessEndpoint: dev.serial } : {}),
      lastBridgePort: health.bridgePort ?? this.remoteBridgePort,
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
        // Trigger a quick health probe when event WS drops
        void this.probeAndConnectOnce();
      }
    });
    client.connectEvents();

    this.setState("ready", null);
    this.resolveReadyWaiters(client);
    this.startHealthPolling();
    this.emit("ready", { serial: dev.serial, transport: dev.transport, client, health });
  }

  private handleTokenRevoked(bridgeInstanceId?: string): void {
    if (bridgeInstanceId) {
      this.vault.remove(bridgeInstanceId);
    }
    this.clearTimers();
    void this.teardownActiveLink();
    this.errorMessage = "手机端已撤销授权，请重新配对";
    this.setState("revoked", "手机端已撤销授权");
    this.rejectReadyWaiters(new BridgeHttpError(401, "token_revoked", this.errorMessage, false));
    this.emit("revoked", { bridgeInstanceId });
  }

  private async teardownActiveLink(): Promise<void> {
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

  private startHealthPolling(): void {
    if (this.healthTimer) clearInterval(this.healthTimer);
    this.healthTimer = setInterval(() => {
      if (!this.started || this._state !== "ready") return;
      void this.probeAndConnectOnce();
    }, this.healthIntervalMs);
    this.healthTimer.unref?.();
  }

  private scheduleReconnect(): void {
    if (!this.started || this.manualDisconnected || this._state === "revoked" || this._state === "unpaired" || this._state === "disconnected") return;
    const delay = Math.min(this.reconnectMaxMs, this.reconnectBaseMs * Math.pow(2, this.reconnectAttempt));
    this.reconnectAttempt = Math.min(this.reconnectAttempt + 1, 6);
    this.scheduleNextTick(delay);
  }

  private scheduleNextTick(delayMs: number): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
    }
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.started) return;
      void this.probeAndConnectOnce();
    }, delayMs);
    this.reconnectTimer.unref?.();
  }

  private clearTimers(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.healthTimer) {
      clearInterval(this.healthTimer);
      this.healthTimer = null;
    }
  }

  private resolveReadyWaiters(client: BridgeClient): void {
    for (const waiter of [...this.readyWaiters]) {
      clearTimeout(waiter.timer);
      this.readyWaiters.delete(waiter);
      waiter.resolve(client);
    }
  }

  private rejectReadyWaiters(err: Error): void {
    for (const waiter of [...this.readyWaiters]) {
      clearTimeout(waiter.timer);
      this.readyWaiters.delete(waiter);
      waiter.reject(err);
    }
  }

  private setState(next: SupervisorState, detail: string | null): void {
    const changed = this._state !== next || this.statusDetail !== detail;
    this._state = next;
    this.statusDetail = detail;
    if (changed) {
      this.emit("state-change", next);
      this.emitState();
    }
  }

  private emitState(): void {
    this.emit("snapshot", this.getSnapshot());
  }
}
