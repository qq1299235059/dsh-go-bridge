import { EventEmitter } from "node:events";
import { hostname } from "node:os";
import type {
  AdbDeviceInfo,
  AdbMdnsService,
  ControlTransportKind,
  PhoneAdbStatus,
  PhoneBeaconPayload,
  PhoneHealth,
  ScreenLinkState,
  StoredVaultEntry,
  SupervisorState,
} from "../types.js";
import { AuthVault } from "../transport/auth-vault.js";
import { BridgeClient, BridgeHttpError } from "../transport/bridge-client.js";
import { AdbManager, type ForwardMapping } from "./adb-manager.js";
import { discoverMdnsConnectEndpoints, parseEndpointHostPort } from "./adb-mdns.js";
import {
  getLocalLanIpv4Addresses,
  scanHostForAdbPorts,
  verifyPhoneBeacon,
  type ProbedAdbEndpoint,
  type ScanHostAdbOptions,
} from "./adb-port-probe.js";

function isPrivateLanHost(host?: string | null): host is string {
  const s = typeof host === "string" ? host.trim() : "";
  if (!s || s === "127.0.0.1" || s === "::1" || s === "localhost") return false;
  return s.startsWith("192.168.") || s.startsWith("10.") || /^172\.(1[6-9]|2\d|3[01])\./.test(s);
}

function sameSubnet24(a: string, b: string): boolean {
  const pa = a.split(".");
  const pb = b.split(".");
  return pa.length === 4 && pb.length === 4 && pa[0] === pb[0] && pa[1] === pb[1] && pa[2] === pb[2];
}

function pickBestLanHost(candidates: Array<string | null | undefined>, localLanIps: string[]): string | undefined {
  const scored: Array<{ host: string; score: number; index: number }> = [];
  const seen = new Set<string>();
  candidates.forEach((raw, index) => {
    if (!isPrivateLanHost(raw)) return;
    const host = raw.trim();
    if (seen.has(host)) return;
    seen.add(host);
    const sameNet = localLanIps.some((localIp) => sameSubnet24(localIp, host));
    const tier = host.startsWith("192.168.") ? 0 : /^172\.(1[6-9]|2\d|3[01])\./.test(host) ? 10 : 20;
    scored.push({ host, score: (sameNet ? -100 : 0) + tier, index });
  });
  scored.sort((a, b) => a.score - b.score || a.index - b.index);
  return scored[0]?.host;
}

function buildOrderedAdbEndpoints(
  preferredHost: string | undefined,
  rawEndpoint: string | null | undefined,
  port: number | null | undefined,
  localLanIps: string[]
): string[] {
  const out: string[] = [];
  const add = (ep?: string | null) => {
    const clean = typeof ep === "string" ? ep.trim() : "";
    if (clean && !out.includes(clean)) out.push(clean);
  };

  const parsedRaw = rawEndpoint ? parseEndpointHostPort(rawEndpoint) : null;
  const effectivePort =
    typeof port === "number" && Number.isInteger(port) && port > 0 && port <= 65535
      ? port
      : parsedRaw?.port ?? null;

  // Always try the PC-verified reachable LAN host FIRST (e.g. 192.168.0.103:41127),
  // never a phone cellular carrier-NAT 10.x IP reported as lanIps[0].
  if (preferredHost && effectivePort) {
    add(`${preferredHost}:${effectivePort}`);
  }
  if (parsedRaw) {
    const rawHostMatchesPcSubnet =
      localLanIps.length === 0 || localLanIps.some((localIp) => sameSubnet24(localIp, parsedRaw.host));
    if (!preferredHost || parsedRaw.host === preferredHost || rawHostMatchesPcSubnet) {
      add(parsedRaw.endpoint);
    }
  }
  return out;
}

export interface DeviceSlotSnapshot {
  deviceId: string;
  deviceName: string;
  state: SupervisorState;
  controlState: SupervisorState;
  screenState: ScreenLinkState;
  serial: string | null;
  transport: ControlTransportKind | null;
  localBridgePort: number | null;
  health: PhoneHealth | null;
  rttMs: number | null;
  statusDetail: string | null;
  errorMessage: string | null;
  manualDisconnected: boolean;
  phoneAdbStatus: PhoneAdbStatus | null;
}

export interface MultiDeviceSnapshot {
  activeDeviceId: string | null;
  state: SupervisorState;
  controlState: SupervisorState;
  screenState: ScreenLinkState;
  activeSerial: string | null;
  activeTransport: ControlTransportKind | null;
  localBridgePort: number | null;
  health: PhoneHealth | null;
  devices: AdbDeviceInfo[];
  mdnsServices: AdbMdnsService[];
  pairedDevices: StoredVaultEntry[];
  slots: DeviceSlotSnapshot[];
  lastRttMs: number | null;
  statusDetail: string | null;
  errorMessage: string | null;
}

export interface EnsureAdbReadyResult {
  ok: boolean;
  serial: string | null;
  pinnedEndpoint?: string | null;
  needsUserAction?: boolean;
  message?: string;
}

export interface MultiDeviceManagerOptions {
  adb: AdbManager;
  vault: AuthVault;
  remoteBridgePort?: number;
  clientName?: string;
  healthIntervalMs?: number;
  reconnectBaseMs?: number;
  reconnectMaxMs?: number;
  /** Prefer LAN direct control plane (`http://<phoneIp>:3089`) before falling back to ADB tunnel (default true). */
  enableLanDirect?: boolean;
  /** Automatically pin random wireless ADB ports to a stable TCP/IP port (default 5555, set false to disable). */
  autoPinTcpipPort?: number | false;
  /** Enable PC-side dynamic ADB wireless port sweep when mDNS fails (default true). */
  enableDynamicPortScan?: boolean;
  /** Minimum interval between full port sweeps per IP in ms (default 25000). */
  dynamicScanCooldownMs?: number;
  /** Optional custom port scanner for unit tests. */
  scanHostAdb?: (host: string, options?: ScanHostAdbOptions) => Promise<ProbedAdbEndpoint[]>;
  /** Optional provider returning this PC's LAN IPv4s + UDP beacon port to register on connected phones. */
  getBeaconTarget?: () => { hosts: string[]; port: number } | null;
  createClient?: (
    port: number,
    token: string | null,
    onTunnelError: (err: BridgeHttpError) => Promise<number | null>,
    host?: string
  ) => BridgeClient;
}

interface ReadyWaiter {
  deviceId: string;
  resolve: (client: BridgeClient) => void;
  reject: (err: Error) => void;
  timer: NodeJS.Timeout;
}

interface DeviceConnectionSlot {
  deviceId: string;
  deviceName: string;
  state: SupervisorState;
  screenState: ScreenLinkState;
  serial: string | null;
  transport: ControlTransportKind | null;
  bridgeHost: string | null;
  bridgePort: number | null;
  forward: ForwardMapping | null;
  client: BridgeClient | null;
  health: PhoneHealth | null;
  rttMs: number | null;
  statusDetail: string | null;
  errorMessage: string | null;
  manualDisconnected: boolean;
  phoneAdbStatus: PhoneAdbStatus | null;
  readyWaiters: Set<ReadyWaiter>;
}

/**
 * Multi-phone concurrent connection supervisor.
 * - Maintains independent ADB forward tunnels, BridgeClients, event WebSockets,
 *   and manual disconnect states per paired `bridgeInstanceId` (`deviceId`).
 * - Tracks one user-selected `activeDeviceId` for primary UI screen/audio rendering,
 *   while all other ready phones stay live for isolated tools, mirror sessions, and Subagents.
 */
export class MultiDeviceManager extends EventEmitter {
  readonly adb: AdbManager;
  readonly vault: AuthVault;

  private readonly remoteBridgePort: number;
  private readonly clientName: string;
  private readonly healthIntervalMs: number;
  private readonly reconnectBaseMs: number;
  private readonly reconnectMaxMs: number;
  private readonly enableLanDirect: boolean;
  private readonly autoPinTcpipPort: number | false;
  private readonly enableDynamicPortScan: boolean;
  private readonly dynamicScanCooldownMs: number;
  private readonly scanHostAdbFn: (host: string, options?: ScanHostAdbOptions) => Promise<ProbedAdbEndpoint[]>;
  private readonly getBeaconTargetFn: (() => { hosts: string[]; port: number } | null) | null;
  private readonly createClientFn: NonNullable<MultiDeviceManagerOptions["createClient"]>;

  private readonly slots = new Map<string, DeviceConnectionSlot>();
  private readonly explicitResumeIds = new Set<string>();
  private readonly lastHostScanAt = new Map<string, number>();
  private readonly ensureAdbInFlight = new Map<string, Promise<EnsureAdbReadyResult>>();
  private activeDeviceId: string | null = null;
  private devices: AdbDeviceInfo[] = [];
  private mdnsServices: AdbMdnsService[] = [];
  private lastError: string | null = null;
  private lastDetail: string | null = null;
  private revokedMode = false;

  private started = false;
  private tickInFlight: Promise<boolean> | null = null;
  private tickTimer: NodeJS.Timeout | null = null;
  private reconnectAttempt = 0;

  constructor(options: MultiDeviceManagerOptions) {
    super();
    this.adb = options.adb;
    this.vault = options.vault;
    this.remoteBridgePort = options.remoteBridgePort ?? 3089;
    this.clientName = options.clientName ?? `${hostname()} (DSH PC)`;
    this.healthIntervalMs = options.healthIntervalMs ?? 5000;
    this.reconnectBaseMs = options.reconnectBaseMs ?? 1000;
    this.reconnectMaxMs = options.reconnectMaxMs ?? 8000;
    this.enableLanDirect = options.enableLanDirect !== false;
    this.autoPinTcpipPort = options.autoPinTcpipPort === false ? false : options.autoPinTcpipPort ?? 5555;
    this.enableDynamicPortScan = options.enableDynamicPortScan !== false;
    this.dynamicScanCooldownMs = Math.max(0, options.dynamicScanCooldownMs ?? 25_000);
    this.scanHostAdbFn = options.scanHostAdb ?? scanHostForAdbPorts;
    this.getBeaconTargetFn = options.getBeaconTarget ?? null;
    this.createClientFn =
      options.createClient ??
      ((port, token, onTunnelError, host = "127.0.0.1") => new BridgeClient(port, token, { host, onTunnelError }));

    this.syncSlotsFromVault();
  }

  getActiveDeviceId(): string | null {
    this.ensureActiveDeviceSelection();
    return this.activeDeviceId;
  }

  get state(): SupervisorState {
    const active = this.getActiveSlot();
    if (active) return active.state;
    if (this.revokedMode && this.vault.list().length === 0) return "revoked";
    return this.vault.list().length === 0 ? "unpaired" : "connecting";
  }

  get client(): BridgeClient | null {
    const active = this.getActiveSlot();
    return active?.state === "ready" ? active.client : null;
  }

  get serial(): string | null {
    return this.getActiveSlot()?.serial ?? null;
  }

  getClient(deviceId?: string): BridgeClient | null {
    const id = deviceId ?? this.getActiveDeviceId();
    if (!id) return null;
    const slot = this.slots.get(id);
    return slot?.state === "ready" ? slot.client : null;
  }

  getSlot(deviceId?: string): DeviceSlotSnapshot | null {
    const id = deviceId ?? this.getActiveDeviceId();
    if (!id) return null;
    const slot = this.slots.get(id);
    return slot ? this.toSlotSnapshot(slot) : null;
  }

  listSlots(): DeviceSlotSnapshot[] {
    this.syncSlotsFromVault();
    return [...this.slots.values()].map((s) => this.toSlotSnapshot(s));
  }

  getSnapshot(): MultiDeviceSnapshot {
    this.syncSlotsFromVault();
    this.ensureActiveDeviceSelection();
    const active = this.getActiveSlot();
    const state = active
      ? active.state
      : this.revokedMode && this.vault.list().length === 0
        ? "revoked"
        : "unpaired";

    return {
      activeDeviceId: active?.deviceId ?? null,
      state,
      controlState: state,
      screenState: active?.screenState ?? "off",
      activeSerial: active?.serial ?? null,
      activeTransport: active?.transport ?? null,
      localBridgePort: active?.forward?.localPort ?? active?.bridgePort ?? null,
      health: active?.health ?? null,
      devices: [...this.devices],
      mdnsServices: [...this.mdnsServices],
      pairedDevices: this.vault.list(),
      slots: [...this.slots.values()].map((s) => this.toSlotSnapshot(s)),
      lastRttMs: active?.rttMs ?? null,
      statusDetail: active?.statusDetail ?? this.lastDetail,
      errorMessage: active?.errorMessage ?? this.lastError,
    };
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    this.syncSlotsFromVault();
    void this.refreshDiscovery();
    if (this.vault.list().length > 0) {
      void this.probeAndConnectOnce();
    } else {
      this.scheduleNextTick(3500);
    }
  }

  async stop(): Promise<void> {
    this.started = false;
    this.clearTimer();
    for (const slot of this.slots.values()) {
      this.rejectSlotWaiters(slot, new Error("MultiDeviceManager stopped"));
      await this.teardownSlotLink(slot, false);
    }
    await this.adb.cleanupAllTunnels();
  }

  setActiveDevice(deviceId: string): DeviceSlotSnapshot {
    this.syncSlotsFromVault();
    const slot = this.slots.get(deviceId);
    if (!slot) {
      throw new Error(`未找到已配对设备：${deviceId}`);
    }
    const prev = this.activeDeviceId;
    this.activeDeviceId = deviceId;
    if (prev !== deviceId) {
      this.emit("active-device-changed", { prevDeviceId: prev, deviceId });
    }
    this.emitState();
    return this.toSlotSnapshot(slot);
  }

  waitUntilReady(deviceId?: string, timeoutMs = 8000): Promise<BridgeClient> {
    this.syncSlotsFromVault();
    const targetId = deviceId ?? this.getActiveDeviceId();
    if (!targetId) {
      if (this.revokedMode && this.vault.list().length === 0) {
        return Promise.reject(new BridgeHttpError(401, "token_revoked", "手机端已撤销授权，请重新配对", false));
      }
      return Promise.reject(new BridgeHttpError(401, "not_paired", "尚未配对手机，请先在右侧面板完成首次配对", false));
    }
    const slot = this.slots.get(targetId);
    if (!slot) {
      return Promise.reject(new BridgeHttpError(404, "device_not_found", `未找到设备 ${targetId}`, false));
    }
    if (slot.state === "ready" && slot.client) {
      return Promise.resolve(slot.client);
    }
    if (slot.state === "revoked") {
      return Promise.reject(new BridgeHttpError(401, "token_revoked", "手机端已撤销授权，请重新配对", false));
    }
    if (slot.state === "disconnected" || slot.manualDisconnected) {
      return Promise.reject(
        new BridgeHttpError(503, "manual_disconnected", `已手动断开设备「${slot.deviceName}」，请点击「连接」恢复`, false)
      );
    }

    void this.probeAndConnectOnce();

    return new Promise<BridgeClient>((resolve, reject) => {
      const waiter: ReadyWaiter = {
        deviceId: targetId,
        resolve,
        reject,
        timer: setTimeout(() => {
          slot.readyWaiters.delete(waiter);
          reject(
            new BridgeHttpError(
              503,
              "reconnect_timeout",
              `等待手机「${slot.deviceName}」重连超时 (${timeoutMs}ms)，请检查 Wi-Fi 或 USB 连接`,
              true,
              "确保手机 dsh-Go 正在运行且与电脑在同一网络或已插 USB"
            )
          );
        }, timeoutMs),
      };
      waiter.timer.unref?.();
      slot.readyWaiters.add(waiter);
    });
  }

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

  /** Pair an existing or newly attached USB device without disrupting other connected phones. */
  async pairUsbDevice(
    serial?: string,
    options: { enableWireless?: boolean; tcpipPort?: number; fallbackCode?: string } = {}
  ): Promise<MultiDeviceSnapshot> {
    this.revokedMode = false;
    this.lastError = null;
    await this.refreshDiscovery();

    const activeSerials = new Set(
      [...this.slots.values()].filter((s) => s.state === "ready" && s.serial).map((s) => s.serial as string)
    );

    const online = this.devices.filter((d) => d.state === "device");
    const targetDev =
      (serial ? online.find((d) => d.serial === serial) : undefined) ??
      online.find((d) => d.transport === "usb" && !activeSerials.has(d.serial)) ??
      online.find((d) => !activeSerials.has(d.serial)) ??
      online.find((d) => d.transport === "usb") ??
      online[0];

    if (!targetDev) {
      this.lastError = "未检测到已开启 USB 调试的手机，请插上数据线并在手机上点击「允许 USB 调试」";
      this.emitState();
      throw new Error(this.lastError);
    }

    this.lastDetail = `正在通过 USB 配对 ${targetDev.model || targetDev.serial}…`;
    this.emitState();

    try {
      const slot = await this.attachAndAuthorize(targetDev, {
        allowLocalPair: true,
        fallbackCode: options.fallbackCode,
      });

      this.activeDeviceId = slot.deviceId;

      if (options.enableWireless !== false && targetDev.transport === "usb") {
        try {
          const switched = await this.adb.switchUsbToWireless(targetDev.serial, options.tcpipPort ?? 5555);
          this.vault.updateMetadata(slot.deviceId, {
            lastWlanIp: switched.wlanIp,
            lastWirelessEndpoint: switched.endpoint,
          });
          slot.statusDetail = `已配对并开启无线模式 (${switched.endpoint})，拔线可自动续连`;
        } catch {
          // Best effort.
        }
      }

      this.lastDetail = null;
      this.emitState();
      return this.getSnapshot();
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : String(err);
      this.emitState();
      throw err;
    }
  }

  /** One-step Android 11+ wireless debugging pairing for an additional or primary device. */
  async pairWirelessOneStep(
    pairAddress: string,
    pairingCode: string,
    options: { connectAddress?: string; fallbackCode?: string } = {}
  ): Promise<MultiDeviceSnapshot> {
    const cleanPairAddr = pairAddress.trim();
    const cleanCode = pairingCode.trim();
    if (!cleanPairAddr || !cleanCode) {
      throw new Error("请填写无线调试配对地址 (IP:端口) 与 6 位配对码");
    }

    this.revokedMode = false;
    this.lastError = null;
    this.lastDetail = "正在执行 Android 无线调试配对…";
    this.emitState();

    try {
      await this.adb.pairWireless(cleanPairAddr, cleanCode);

      let connectTarget = options.connectAddress?.trim() || "";
      if (!connectTarget) {
        this.lastDetail = "配对成功，正在通过 mDNS 自动发现连接端口…";
        this.emitState();
        const parsedPair = parseEndpointHostPort(cleanPairAddr);
        const discovered = await discoverMdnsConnectEndpoints(this.adb, {
          preferredHost: parsedPair?.host,
          waitMs: 3500,
          pollIntervalMs: 300,
        });
        this.mdnsServices = discovered;
        connectTarget = discovered[0]?.endpoint || "";

        // Fallback when router/OS drops mDNS multicast: probe wireless debugging port range directly
        if (!connectTarget && parsedPair?.host && this.enableDynamicPortScan) {
          this.lastDetail = `mDNS 未发现端口，正在动态扫描 ${parsedPair.host} 的无线调试端口…`;
          this.emitState();
          const probed = await this.scanHostAdbFn(parsedPair.host, {
            minPort: 30000,
            maxPort: 49999,
          });
          connectTarget = probed[0]?.endpoint || "";
        }
      }

      if (!connectTarget) {
        throw new Error("无线调试配对已成功，但未自动发现连接端口；请确认手机「无线调试」保持开启并重试");
      }

      this.lastDetail = `正在连接 ${connectTarget}…`;
      this.emitState();
      await this.adb.connectEndpoint(connectTarget);

      await this.refreshDiscovery();
      const matchedDev =
        this.devices.find((d) => d.serial === connectTarget && d.state === "device") ??
        this.devices.find((d) => d.state === "device" && d.transport === "wireless");

      if (!matchedDev) {
        throw new Error(`已连接 ${connectTarget}，但 ADB 设备尚未就绪`);
      }

      const slot = await this.attachAndAuthorize(matchedDev, {
        allowLocalPair: true,
        fallbackCode: options.fallbackCode,
      });
      this.activeDeviceId = slot.deviceId;
      this.lastDetail = null;
      this.emitState();
      return this.getSnapshot();
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : String(err);
      this.emitState();
      throw err;
    }
  }

  /** Pure LAN first-time pairing (ZERO ADB required): connect directly to `http://<host>:<port>` using 8-char code. */
  async pairLanDirect(hostOrHostPort: string, pairingCode: string): Promise<MultiDeviceSnapshot> {
    const rawHost = hostOrHostPort.trim();
    const cleanCode = pairingCode.trim();
    if (!rawHost || !cleanCode) {
      throw new Error("请填写手机局域网 IP（或 IP:3089）与 8 位一次性配对码");
    }

    let host = rawHost;
    let port = this.remoteBridgePort;
    if (rawHost.includes(":")) {
      const parsed = parseEndpointHostPort(rawHost);
      if (!parsed) {
        throw new Error(`局域网地址格式无效：${rawHost}`);
      }
      host = parsed.host;
      port = parsed.port;
    }

    this.revokedMode = false;
    this.lastError = null;
    this.lastDetail = `正在通过局域网直连配对 ${host}:${port}…`;
    this.emitState();

    try {
      const slot = await this.attachLanDirect(host, port, { pairingCode: cleanCode });
      this.activeDeviceId = slot.deviceId;
      this.lastDetail = null;
      this.emitState();
      return this.getSnapshot();
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : String(err);
      this.emitState();
      throw err;
    }
  }

  setSlotScreenState(deviceId: string, screenState: ScreenLinkState, detail?: string | null): void {
    const slot = this.slots.get(deviceId);
    if (!slot) return;
    const changed = slot.screenState !== screenState || (detail !== undefined && slot.statusDetail !== detail);
    slot.screenState = screenState;
    if (detail !== undefined) {
      slot.statusDetail = detail;
    }
    if (changed) this.emitState();
  }

  private resolvePreferredAdbHost(
    slot: DeviceConnectionSlot,
    entry?: StoredVaultEntry,
    extraLanIps?: string[]
  ): string | undefined {
    // If PC is actively talking to this phone over a direct LAN IP (e.g. 192.168.0.103),
    // that IP is guaranteed reachable from PC and ALWAYS beats phone-reported cellular 10.x IPs.
    if (isPrivateLanHost(slot.bridgeHost)) {
      return slot.bridgeHost;
    }
    const localLanIps = getLocalLanIpv4Addresses();
    return pickBestLanHost(
      [
        entry?.lastBridgeHost,
        entry?.lastWlanIp,
        ...(extraLanIps ?? []),
        ...(slot.health?.selfCheck?.lanIps ?? []),
      ],
      localLanIps
    );
  }

  /**
   * On-demand media/ADB link orchestration for an already-paired (or LAN-connected) device:
   * 1. Reuse existing live ADB serial if already online.
   * 2. Try pinned `:5555`, reachable LAN endpoint, and mDNS.
   * 3. If control plane (`slot.client`) is online, ask phone `POST /bridge/v1/adb/ensure` to enable/report wireless ADB.
   * 4. Fall back to PC-side dynamic port sweep (`30000-49999`) if needed.
   * 5. Once connected over a random wireless port, automatically execute `adb tcpip 5555` to pin the port until reboot!
   */
  async ensureAdbReadyForDevice(
    deviceId?: string,
    options: { allowUiFallback?: boolean; pinPort?: number | false } = {}
  ): Promise<EnsureAdbReadyResult> {
    this.syncSlotsFromVault();
    const targetId = deviceId ?? this.getActiveDeviceId();
    if (!targetId) {
      return { ok: false, serial: null, message: "当前没有已配对设备" };
    }
    const existingFlight = this.ensureAdbInFlight.get(targetId);
    if (existingFlight) return existingFlight;

    const run = this.runEnsureAdbReadyForDevice(targetId, options).finally(() => {
      this.ensureAdbInFlight.delete(targetId);
    });
    this.ensureAdbInFlight.set(targetId, run);
    return run;
  }

  private async runEnsureAdbReadyForDevice(
    targetId: string,
    options: { allowUiFallback?: boolean; pinPort?: number | false } = {}
  ): Promise<EnsureAdbReadyResult> {
    const slot = this.slots.get(targetId);
    const entry = this.vault.get(targetId);
    if (!slot || !entry) {
      return { ok: false, serial: null, message: `未找到设备 ${targetId}` };
    }

    const pinPort = options.pinPort !== undefined ? options.pinPort : this.autoPinTcpipPort;
    const localLanIps = getLocalLanIpv4Addresses();
    const preferredHost = this.resolvePreferredAdbHost(slot, entry);

    slot.screenState = "connecting";
    slot.statusDetail = "正在按需建立 ADB 投屏通道…";
    this.emitState();

    const findMatchingOnlineAdb = async (enrich = false): Promise<AdbDeviceInfo | null> => {
      try {
        this.devices = await this.adb.listDevices(enrich);
      } catch {
        // Keep current list.
      }
      const online = this.devices.filter((d) => d.state === "device");
      if (online.length === 0) return null;
      if (slot.serial) {
        const cur = online.find((d) => d.serial === slot.serial);
        if (cur) return cur;
      }
      const latestEntry = this.vault.get(targetId) ?? entry;
      const matchCandidate = (list: AdbDeviceInfo[]) =>
        list.find(
          (d) =>
            (preferredHost && (d.wlanIp === preferredHost || d.serial.startsWith(`${preferredHost}:`))) ||
            (latestEntry.androidId && d.androidId === latestEntry.androidId) ||
            (latestEntry.roSerial && d.roSerial === latestEntry.roSerial) ||
            (latestEntry.lastWirelessEndpoint && d.serial === latestEntry.lastWirelessEndpoint) ||
            (latestEntry.lastWlanIp && (d.wlanIp === latestEntry.lastWlanIp || d.serial.startsWith(`${latestEntry.lastWlanIp}:`)))
        );

      const quick = matchCandidate(online);
      if (quick) return quick;
      if (this.slots.size === 1 && online.length === 1) return online[0];
      if (!enrich && online.length > 1) {
        try {
          this.devices = await this.adb.listDevices(true);
          return matchCandidate(this.devices.filter((d) => d.state === "device")) ?? null;
        } catch {
          return null;
        }
      }
      return null;
    };

    const finalizeAndMaybePin = async (dev: AdbDeviceInfo): Promise<EnsureAdbReadyResult> => {
      let finalSerial = dev.serial;
      let pinnedEndpoint: string | null = null;
      const latestEntry = this.vault.get(targetId) ?? entry;
      const serialHost = parseEndpointHostPort(dev.serial)?.host;
      const wlanIp =
        (isPrivateLanHost(preferredHost) ? preferredHost : undefined) ||
        (isPrivateLanHost(serialHost) ? serialHost : undefined) ||
        (isPrivateLanHost(dev.wlanIp) ? dev.wlanIp : undefined) ||
        (isPrivateLanHost(latestEntry.lastWlanIp) ? latestEntry.lastWlanIp : undefined);

      // Auto-pin random wireless port to :5555 so scrcpy survives Android Wireless Debugging timeout until reboot
      if (
        pinPort !== false &&
        Number.isInteger(pinPort) &&
        dev.transport === "wireless" &&
        wlanIp &&
        !finalSerial.endsWith(`:${pinPort}`) &&
        typeof this.adb.pinWirelessTcpipPort === "function"
      ) {
        slot.statusDetail = `已连上 ${finalSerial}，正在固化无线端口至 :${pinPort}…`;
        this.emitState();
        try {
          const pinned = await this.adb.pinWirelessTcpipPort(finalSerial, wlanIp, pinPort);
          finalSerial = pinned.endpoint;
          pinnedEndpoint = pinned.endpoint;
          this.vault.updateMetadata(targetId, {
            lastWlanIp: pinned.wlanIp,
            lastWirelessEndpoint: pinned.endpoint,
            lastSerial: pinned.endpoint,
            pinTcpipPort: pinPort,
          });
        } catch {
          // Pinning is best-effort; keep working on the original wireless serial.
          this.vault.updateMetadata(targetId, {
            ...(wlanIp ? { lastWlanIp: wlanIp } : {}),
            lastWirelessEndpoint: finalSerial,
            lastSerial: finalSerial,
          });
        }
      } else {
        this.vault.updateMetadata(targetId, {
          ...(wlanIp ? { lastWlanIp: wlanIp } : {}),
          ...(dev.transport === "wireless" ? { lastWirelessEndpoint: finalSerial } : {}),
          lastSerial: finalSerial,
        });
      }

      slot.serial = finalSerial;
      slot.screenState = "ready";
      slot.statusDetail = pinnedEndpoint ? `投屏通道已就绪并固化至 ${pinnedEndpoint}` : null;
      this.emit("adb-ready", { deviceId: targetId, serial: finalSerial, pinnedEndpoint });
      this.emitState();
      return { ok: true, serial: finalSerial, pinnedEndpoint };
    };

    try {
      // 1. Check already-online ADB devices first
      let matched = await findMatchingOnlineAdb(false);
      if (matched) return await finalizeAndMaybePin(matched);

      // 2. Try saved pinned :5555, phone-reported port on PC-reachable host, saved endpoint, and mDNS
      const quickEndpoints = new Set<string>();
      if (preferredHost && pinPort !== false) quickEndpoints.add(`${preferredHost}:${pinPort}`);
      for (const ep of buildOrderedAdbEndpoints(
        preferredHost,
        slot.phoneAdbStatus?.endpoint,
        slot.phoneAdbStatus?.port,
        localLanIps
      )) {
        quickEndpoints.add(ep);
      }
      if (entry.lastWirelessEndpoint) {
        const parsedSaved = parseEndpointHostPort(entry.lastWirelessEndpoint);
        if (
          parsedSaved &&
          (!preferredHost ||
            parsedSaved.host === preferredHost ||
            localLanIps.length === 0 ||
            localLanIps.some((ip) => sameSubnet24(ip, parsedSaved.host)))
        ) {
          quickEndpoints.add(parsedSaved.endpoint);
        }
      }

      const mdns = await discoverMdnsConnectEndpoints(this.adb, {
        preferredHost,
        waitMs: 0,
      });
      for (const svc of mdns) quickEndpoints.add(svc.endpoint);

      for (const ep of quickEndpoints) {
        try {
          await this.adb.connectEndpoint(ep);
          matched = await findMatchingOnlineAdb(false);
          if (matched) return await finalizeAndMaybePin(matched);
        } catch {
          // Best effort; TCP pre-check makes unreachable endpoints fail in <1s.
        }
      }

      // 3. Control-plane orchestrated ADB activation: ask the phone directly over LAN/WS!
      if (slot.client && slot.state === "ready") {
        slot.statusDetail = "正在通过控制通道通知手机开启/获取无线调试端口…";
        this.emitState();
        try {
          const ensured = await slot.client.ensureWirelessAdb({
            allowUiFallback: options.allowUiFallback !== false,
          });
          if (ensured.adbStatus) {
            const normalizedEp =
              preferredHost && ensured.adbStatus.port
                ? `${preferredHost}:${ensured.adbStatus.port}`
                : ensured.adbStatus.endpoint;
            slot.phoneAdbStatus = {
              ...ensured.adbStatus,
              endpoint: normalizedEp,
            };
          }
          const candidateEndpoints = buildOrderedAdbEndpoints(
            preferredHost,
            ensured.adbStatus?.endpoint,
            ensured.adbStatus?.port,
            localLanIps
          );
          if (candidateEndpoints.length > 0) {
            let lastConnectErr: string | null = null;
            for (const reportedEp of candidateEndpoints) {
              try {
                await this.adb.connectEndpoint(reportedEp);
                matched = await findMatchingOnlineAdb(false);
                if (matched) return await finalizeAndMaybePin(matched);
              } catch (connectErr) {
                lastConnectErr = connectErr instanceof Error ? connectErr.message : String(connectErr);
              }
            }
            if (lastConnectErr) {
              slot.screenState = "adb-required";
              slot.statusDetail = `手机已开放 ${candidateEndpoints[0]}，但 ADB 连接失败（可能尚未配对无线调试密钥）：${lastConnectErr}`;
              this.emitState();
              return {
                ok: false,
                serial: null,
                needsUserAction: true,
                message: slot.statusDetail,
              };
            }
          }
          if (ensured.needsUserAction) {
            slot.screenState = "adb-required";
            slot.statusDetail = ensured.message;
            this.emitState();
            return {
              ok: false,
              serial: null,
              needsUserAction: true,
              message: ensured.message,
            };
          }
        } catch {
          // Older phone plugins without /bridge/v1/adb/ensure fall through to dynamic scan below.
        }
      }

      // 4. PC-side dynamic wireless port scan fallback (strictly on reachable LAN host)
      if (preferredHost && this.enableDynamicPortScan) {
        slot.statusDetail = `正在动态扫描 ${preferredHost} 的无线调试端口…`;
        this.emitState();
        try {
          const hits = await this.scanHostAdbFn(preferredHost, { minPort: 30000, maxPort: 49999 });
          for (const hit of hits) {
            try {
              await this.adb.connectEndpoint(hit.endpoint);
              matched = await findMatchingOnlineAdb(false);
              if (matched) return await finalizeAndMaybePin(matched);
            } catch {
              // Ignore.
            }
          }
        } catch {
          // Ignore.
        }
      }

      slot.screenState = "adb-required";
      slot.statusDetail = "未检测到已开启的无线调试端口，请在手机开启「无线调试」后重试（AI 控制面不受影响）";
      this.emitState();
      return {
        ok: false,
        serial: null,
        needsUserAction: true,
        message: slot.statusDetail,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      slot.screenState = "error";
      slot.statusDetail = `建立 ADB 投屏通道失败：${msg}`;
      this.emitState();
      return {
        ok: false,
        serial: null,
        message: slot.statusDetail,
      };
    }
  }

  /** Explicitly connect a specific device (or active/all devices). */
  async connect(deviceId?: string): Promise<boolean> {
    this.revokedMode = false;
    this.lastError = null;
    this.syncSlotsFromVault();

    if (deviceId) {
      this.explicitResumeIds.add(deviceId);
      const slot = this.slots.get(deviceId);
      if (slot) {
        slot.manualDisconnected = false;
        slot.errorMessage = null;
        slot.state = "connecting";
        slot.statusDetail = `正在连接 ${slot.deviceName}…`;
      }
    } else {
      for (const slot of this.slots.values()) {
        this.explicitResumeIds.add(slot.deviceId);
        slot.manualDisconnected = false;
        slot.errorMessage = null;
        if (slot.state === "disconnected") {
          slot.state = "connecting";
          slot.statusDetail = `正在连接 ${slot.deviceName}…`;
        }
      }
    }

    if (this.slots.size === 0) {
      await this.refreshDiscovery();
      this.emitState();
      return false;
    }

    this.reconnectAttempt = 0;
    // Allow immediate dynamic port scan on explicit user reconnect/connect
    this.lastHostScanAt.clear();
    this.emitState();
    return this.probeAndConnectOnce();
  }

  /**
   * Manually connect an already-paired device to an explicit `IP:port` (or bare `port` using its saved LAN IP)
   * without repeating wireless pairing.
   */
  async connectManualEndpoint(rawEndpoint: string, deviceId?: string): Promise<boolean> {
    this.syncSlotsFromVault();
    const trimmed = rawEndpoint.trim();
    if (!trimmed) {
      throw new Error("请输入无线调试端口（如 41575 或 192.168.0.103:41575）");
    }

    const targetId = deviceId ?? this.getActiveDeviceId();
    const targetEntry = targetId ? this.vault.get(targetId) : this.vault.getPrimary();
    let endpoint = trimmed;
    if (/^\d{2,5}$/.test(trimmed)) {
      const port = Number(trimmed);
      if (!Number.isInteger(port) || port <= 0 || port > 65535) {
        throw new Error(`无效端口号：${trimmed}`);
      }
      const fallbackIp = targetEntry?.lastWlanIp;
      if (!fallbackIp) {
        throw new Error("尚未记录该设备的局域网 IP，请输入完整的 IP:端口（例如 192.168.0.103:41575）");
      }
      endpoint = `${fallbackIp}:${port}`;
    } else {
      const parsed = parseEndpointHostPort(trimmed);
      if (!parsed) {
        throw new Error(`地址格式无效：${trimmed}，请填写 IP:端口 或端口号`);
      }
      endpoint = parsed.endpoint;
    }

    const parsedFinal = parseEndpointHostPort(endpoint);
    if (targetEntry) {
      this.vault.updateMetadata(targetEntry.bridgeInstanceId, {
        ...(parsedFinal?.host ? { lastWlanIp: parsedFinal.host } : {}),
        lastWirelessEndpoint: endpoint,
      });
      this.explicitResumeIds.add(targetEntry.bridgeInstanceId);
      const slot = this.slots.get(targetEntry.bridgeInstanceId);
      if (slot) {
        slot.manualDisconnected = false;
        slot.errorMessage = null;
        slot.state = "connecting";
        slot.statusDetail = `正在连接 ${endpoint}…`;
      }
    }

    this.revokedMode = false;
    this.lastError = null;
    this.emitState();

    await this.adb.connectEndpoint(endpoint);
    this.lastHostScanAt.clear();
    return this.probeAndConnectOnce();
  }

  /**
   * Handle an HMAC-authenticated UDP unicast status/port beacon pushed directly from a paired phone.
   * Enables sub-second reconnect when the phone changes wireless debugging port OR Wi-Fi IP, and
   * surfaces accurate phone-side ADB status even while ADB is turned off.
   */
  async handlePhoneBeacon(beacon: PhoneBeaconPayload, remoteAddress?: string): Promise<boolean> {
    this.syncSlotsFromVault();
    const stored = this.vault.get(beacon.bridgeInstanceId);
    if (!stored || stored.clientId !== beacon.clientId) return false;
    if (!verifyPhoneBeacon(stored.clientToken, beacon)) return false;

    const slot = this.slots.get(beacon.bridgeInstanceId);
    if (!slot) return false;

    const localLanIps = getLocalLanIpv4Addresses();
    const bestIp =
      (isPrivateLanHost(remoteAddress) ? remoteAddress.trim() : undefined) ||
      (isPrivateLanHost(slot.bridgeHost) ? slot.bridgeHost : undefined) ||
      pickBestLanHost([...beacon.lanIps, stored.lastBridgeHost, stored.lastWlanIp], localLanIps);
    const reportedPort = beacon.adbStatus.port;
    const reportedEndpoint =
      beacon.adbStatus.wirelessEnabled && bestIp && reportedPort
        ? `${bestIp}:${reportedPort}`
        : buildOrderedAdbEndpoints(bestIp, beacon.adbStatus.endpoint, reportedPort, localLanIps)[0] ?? null;

    const normalizedAdbStatus: PhoneAdbStatus = {
      ...beacon.adbStatus,
      endpoint: reportedEndpoint ?? beacon.adbStatus.endpoint,
    };
    slot.phoneAdbStatus = normalizedAdbStatus;

    if (bestIp || reportedEndpoint) {
      this.vault.updateMetadata(beacon.bridgeInstanceId, {
        ...(bestIp ? { lastWlanIp: bestIp, lastBridgeHost: bestIp } : {}),
        ...(reportedEndpoint ? { lastWirelessEndpoint: reportedEndpoint } : {}),
      });
    }

    if (beacon.pausedByPhone) {
      if (slot.state !== "disconnected") {
        await this.handleSlotPhoneDisconnected(beacon.bridgeInstanceId);
      } else {
        this.emitState();
      }
      return true;
    }

    if (slot.state !== "ready" && !slot.manualDisconnected && slot.state !== "revoked") {
      if (reportedEndpoint) {
        slot.statusDetail = `手机已上报无线调试端口 (${reportedEndpoint})，正在自动连接…`;
        this.emitState();
        try {
          await this.adb.connectEndpoint(reportedEndpoint);
        } catch {
          // Probe loop will still try LAN direct + fallback cleanly.
        }
        void this.probeAndConnectOnce();
        return true;
      }
      if (bestIp && this.enableLanDirect) {
        slot.statusDetail = `手机已上报局域网地址 (${bestIp})，正在直连控制通道…`;
        this.emitState();
        void this.probeAndConnectOnce();
        return true;
      }
      if (!normalizedAdbStatus.enabled) {
        slot.statusDetail = "手机端已上报：ADB 无线调试未开启，请在手机开发者选项中开启";
        this.emitState();
        return true;
      }
    }

    this.emitState();
    return true;
  }

  /** Explicitly disconnect a specific device (or active device) while preserving pairing credentials. */
  async disconnect(deviceId?: string): Promise<MultiDeviceSnapshot> {
    this.syncSlotsFromVault();
    const targetId = deviceId ?? this.getActiveDeviceId();
    if (!targetId) return this.getSnapshot();

    const slot = this.slots.get(targetId);
    if (!slot) return this.getSnapshot();

    slot.manualDisconnected = true;
    this.rejectSlotWaiters(
      slot,
      new BridgeHttpError(503, "manual_disconnected", `已手动断开设备「${slot.deviceName}」，请点击「连接」恢复`, false)
    );
    await this.teardownSlotLink(slot, true);
    slot.health = null;
    slot.rttMs = null;
    slot.errorMessage = null;
    slot.state = "disconnected";
    slot.statusDetail = "已手动断开连接（配对授权已保留）";
    if (this.activeDeviceId === targetId) {
      const nextReady = [...this.slots.values()].find(
        (s) => s.deviceId !== targetId && s.state === "ready"
      );
      if (nextReady) {
        this.activeDeviceId = nextReady.deviceId;
        this.emit("active-device-changed", { prevDeviceId: targetId, deviceId: nextReady.deviceId });
      }
    }
    this.emitState();
    return this.getSnapshot();
  }

  async triggerReconnect(): Promise<boolean> {
    return this.connect();
  }

  /** Unpair a specific device (or active device) and optionally revoke its token on the phone. */
  async unpair(options: { revokeOnPhone?: boolean; bridgeInstanceId?: string } = {}): Promise<MultiDeviceSnapshot> {
    this.syncSlotsFromVault();
    const targetId = options.bridgeInstanceId ?? this.getActiveDeviceId() ?? this.vault.getPrimary()?.bridgeInstanceId;

    if (targetId) {
      const slot = this.slots.get(targetId);
      const entry = this.vault.get(targetId);
      if (options.revokeOnPhone !== false && entry && slot?.client) {
        try {
          await slot.client.revokeClient(entry.clientId);
        } catch {
          // Best-effort remote revoke.
        }
      }
      this.vault.remove(targetId);
      if (slot) {
        this.rejectSlotWaiters(slot, new BridgeHttpError(401, "not_paired", "已解除设备配对", false));
        await this.teardownSlotLink(slot, true);
        this.slots.delete(targetId);
      }
      if (this.activeDeviceId === targetId) {
        this.activeDeviceId = null;
      }
    }

    this.ensureActiveDeviceSelection();
    this.emitState();
    return this.getSnapshot();
  }

  async probeAndConnectOnce(): Promise<boolean> {
    if (this.tickInFlight) return this.tickInFlight;
    this.tickInFlight = this.runProbe().finally(() => {
      this.tickInFlight = null;
    });
    return this.tickInFlight;
  }

  private async runProbe(): Promise<boolean> {
    this.syncSlotsFromVault();
    const entries = this.vault.list();
    if (entries.length === 0) {
      await this.refreshDiscovery();
      if (this.started) this.scheduleNextTick(3500);
      return false;
    }

    // 1. Check health on all currently `ready` slots concurrently (both LAN direct and ADB tunnel!)
    const readySlots = [...this.slots.values()].filter((s) => s.state === "ready" && s.client);
    await Promise.all(
      readySlots.map(async (slot) => {
        if (!slot.client) return;
        try {
          const { rttMs, health } = await slot.client.pingWithHealth(3000);
          slot.rttMs = rttMs;
          slot.health = health;
          if (health.selfCheck?.adbStatus) {
            const prefHost = this.resolvePreferredAdbHost(slot, this.vault.get(slot.deviceId), health.selfCheck.lanIps);
            slot.phoneAdbStatus = {
              ...health.selfCheck.adbStatus,
              endpoint:
                prefHost && health.selfCheck.adbStatus.port
                  ? `${prefHost}:${health.selfCheck.adbStatus.port}`
                  : health.selfCheck.adbStatus.endpoint,
            };
          }
          if (health.deviceName && !/^(localhost|android|unknown|127\.0\.0\.1)$/i.test(health.deviceName.trim())) {
            slot.deviceName = health.deviceName.trim();
          }
          this.emit("health", { deviceId: slot.deviceId, rttMs, health });
        } catch (err) {
          if (err instanceof BridgeHttpError && err.status === 401) {
            this.handleSlotRevoked(slot.deviceId);
            return;
          }
          await this.teardownSlotLink(slot, true);
          if (!slot.manualDisconnected) {
            slot.state = "connecting";
            slot.statusDetail = "连接中断，正在自动恢复…";
          }
        }
      })
    );

    // 2A. Control-plane LAN-first direct reconnect (ZERO ADB dependency when on same Wi-Fi!)
    const initialPendingSlots = [...this.slots.values()].filter(
      (s) => !s.manualDisconnected && s.state !== "ready" && s.state !== "revoked"
    );
    if (initialPendingSlots.length > 0 && this.enableLanDirect) {
      await Promise.all(
        initialPendingSlots.map(async (s) => {
          const entry = this.vault.get(s.deviceId);
          const lanHost = entry?.lastBridgeHost || entry?.lastWlanIp;
          const lanPort = entry?.lastBridgePort || this.remoteBridgePort;
          if (!lanHost) return;
          try {
            await this.attachLanDirect(lanHost, lanPort, { expectedDeviceId: s.deviceId });
          } catch {
            // Fall through cleanly to ADB tunnel fallback below.
          }
        })
      );
    }

    // 2B. ADB tunnel fallback for any still-pending slots (USB-only or isolated corporate Wi-Fi)
    const pendingSlots = [...this.slots.values()].filter(
      (s) => !s.manualDisconnected && s.state !== "ready" && s.state !== "revoked"
    );

    if (pendingSlots.length > 0) {
      await this.refreshDiscovery();

      // Track ADB serials already owned by ready slots so we never steal a connected tunnel
      const usedSerials = new Set(
        [...this.slots.values()].filter((s) => s.state === "ready" && s.serial).map((s) => s.serial as string)
      );

      // Try connecting saved/discovered mDNS & tcpip endpoints for pending devices
      const pendingWlanIps = new Set<string>();
      const pendingSerialHints = new Set<string>();
      const tcpipEndpoints = new Set<string>();
      for (const s of pendingSlots) {
        const entry = this.vault.get(s.deviceId);
        if (!entry) continue;
        if (entry.lastWlanIp) pendingWlanIps.add(entry.lastWlanIp);
        if (entry.roSerial) pendingSerialHints.add(entry.roSerial);
        if (entry.lastSerial) pendingSerialHints.add(entry.lastSerial);
        if (entry.lastWirelessEndpoint) tcpipEndpoints.add(entry.lastWirelessEndpoint);
        if (entry.lastWlanIp) tcpipEndpoints.add(`${entry.lastWlanIp}:5555`);
      }

      const mdns = await discoverMdnsConnectEndpoints(this.adb, { waitMs: 0 });
      this.mdnsServices = mdns;
      const onlineSerials = new Set(this.devices.filter((d) => d.state === "device").map((d) => d.serial));

      for (const svc of mdns) {
        if (!onlineSerials.has(svc.endpoint)) {
          try {
            await this.adb.connectEndpoint(svc.endpoint);
          } catch {
            // Best effort.
          }
        }
      }
      for (const ep of tcpipEndpoints) {
        if (!onlineSerials.has(ep)) {
          try {
            await this.adb.connectEndpoint(ep);
          } catch {
            // Best effort.
          }
        }
      }

      // Refresh after silent connects
      try {
        this.devices = await this.adb.listDevices(true);
      } catch {
        // Keep previous list.
      }

      const availableDevs = this.devices
        .filter((d) => d.state === "device" && !usedSerials.has(d.serial))
        .sort((a, b) => (a.transport === "usb" ? -1 : 1) - (b.transport === "usb" ? -1 : 1));

      for (const dev of availableDevs) {
        try {
          const attached = await this.attachAndAuthorize(dev, { allowLocalPair: false });
          usedSerials.add(dev.serial);
          if (!this.activeDeviceId) {
            this.activeDeviceId = attached.deviceId;
          }
        } catch {
          // Device might be unpaired or bridge-host not running yet.
        }
      }

      // 3. Dynamic port scan fallback: when mDNS + lastWirelessEndpoint + :5555 all failed
      //    for any still-pending paired device, sweep Android wireless debugging ports (30000-49999)
      //    on its known LAN IP and verify with 24-byte ADB CNXN -> STLS/AUTH/CNXN fingerprint.
      const stillPendingAfterStandard = [...this.slots.values()].filter(
        (s) => !s.manualDisconnected && s.state !== "ready" && s.state !== "revoked"
      );
      if (stillPendingAfterStandard.length > 0 && this.enableDynamicPortScan) {
        const now = Date.now();
        const hostsToScan = new Map<string, { slotIds: string[]; priorityPorts: number[] }>();
        for (const s of stillPendingAfterStandard) {
          // Skip sweep if phone recently reported ADB is explicitly OFF
          if (
            s.phoneAdbStatus &&
            !s.phoneAdbStatus.wirelessEnabled &&
            now - s.phoneAdbStatus.checkedAt < 20_000
          ) {
            continue;
          }
          const entry = this.vault.get(s.deviceId);
          const host = entry?.lastWlanIp?.trim();
          if (!host) continue;
          const lastAt = this.lastHostScanAt.get(host) ?? 0;
          if (now - lastAt < this.dynamicScanCooldownMs) continue;

          let group = hostsToScan.get(host);
          if (!group) {
            group = { slotIds: [], priorityPorts: [] };
            hostsToScan.set(host, group);
          }
          group.slotIds.push(s.deviceId);
          const prevPort = entry?.lastWirelessEndpoint
            ? parseEndpointHostPort(entry.lastWirelessEndpoint)?.port
            : undefined;
          if (prevPort && !group.priorityPorts.includes(prevPort)) {
            group.priorityPorts.push(prevPort);
          }
        }

        let connectedAnyDynamic = false;
        for (const [host, info] of hostsToScan.entries()) {
          this.lastHostScanAt.set(host, Date.now());
          for (const id of info.slotIds) {
            const s = this.slots.get(id);
            if (s && s.state === "connecting") {
              s.statusDetail = `mDNS 未发现端口，正在动态探测 ${host} 的无线调试端口…`;
            }
          }
          this.emitState();

          try {
            const hits = await this.scanHostAdbFn(host, {
              priorityPorts: info.priorityPorts,
              minPort: 30000,
              maxPort: 49999,
            });
            for (const hit of hits) {
              try {
                await this.adb.connectEndpoint(hit.endpoint);
                connectedAnyDynamic = true;
                for (const id of info.slotIds) {
                  this.vault.updateMetadata(id, { lastWirelessEndpoint: hit.endpoint });
                }
              } catch {
                // Ignore if device rejects unauthorized TLS key.
              }
            }
          } catch {
            // Best-effort scan.
          }
        }

        if (connectedAnyDynamic) {
          try {
            this.devices = await this.adb.listDevices(true);
          } catch {
            // Keep previous list.
          }
          const refreshedAvailable = this.devices
            .filter((d) => d.state === "device" && !usedSerials.has(d.serial))
            .sort((a, b) => (a.transport === "usb" ? -1 : 1) - (b.transport === "usb" ? -1 : 1));
          for (const dev of refreshedAvailable) {
            try {
              const attached = await this.attachAndAuthorize(dev, { allowLocalPair: false });
              usedSerials.add(dev.serial);
              if (!this.activeDeviceId) {
                this.activeDeviceId = attached.deviceId;
              }
            } catch {
              // Ignore.
            }
          }
        }
      }
    }

    this.ensureActiveDeviceSelection();
    const anyReady = [...this.slots.values()].some((s) => s.state === "ready");
    const stillConnecting = [...this.slots.values()].some(
      (s) => !s.manualDisconnected && s.state === "connecting"
    );

    this.emitState();

    if (this.started) {
      if (stillConnecting) {
        const delay = Math.min(this.reconnectMaxMs, this.reconnectBaseMs * Math.pow(2, this.reconnectAttempt));
        this.reconnectAttempt = Math.min(this.reconnectAttempt + 1, 6);
        this.scheduleNextTick(delay);
      } else if (anyReady) {
        this.reconnectAttempt = 0;
        this.scheduleNextTick(this.healthIntervalMs);
      } else {
        this.scheduleNextTick(3500);
      }
    }
    return anyReady;
  }

  private async attachLanDirect(
    host: string,
    port: number,
    options: { pairingCode?: string; expectedDeviceId?: string } = {}
  ): Promise<DeviceConnectionSlot> {
    const client = this.createClientFn(
      port,
      null,
      async () => {
        await this.probeAndConnectOnce();
        const owner = [...this.slots.values()].find((s) => s.bridgeHost === host && s.state === "ready");
        return owner?.bridgePort ?? port;
      },
      host
    );

    let health: PhoneHealth;
    let rttMs: number;
    try {
      const ping = await client.pingWithHealth(2500);
      health = ping.health;
      rttMs = ping.rttMs;
    } catch {
      client.close();
      throw new BridgeHttpError(
        503,
        "lan_bridge_unreachable",
        `无法直连手机局域网服务 ${host}:${port}（请确认手机 dsh-Go 已打开且在同一 Wi-Fi）`,
        true
      );
    }

    if (options.expectedDeviceId && health.bridgeInstanceId !== options.expectedDeviceId) {
      client.close();
      throw new BridgeHttpError(409, "device_mismatch", "局域网目标设备与已配对记录不匹配", false);
    }

    const existingSlot = this.slots.get(health.bridgeInstanceId);
    const explicitResume = this.explicitResumeIds.has(health.bridgeInstanceId);
    if (existingSlot?.manualDisconnected && !options.pairingCode && !explicitResume) {
      client.close();
      throw new BridgeHttpError(503, "manual_disconnected", "Device manually disconnected", false);
    }

    if (health.pausedByPhone && !options.pairingCode && !explicitResume) {
      client.close();
      await this.handleSlotPhoneDisconnected(health.bridgeInstanceId);
      throw new BridgeHttpError(503, "paused_by_phone", "手机端已主动暂停连接", false);
    }

    let stored = this.vault.get(health.bridgeInstanceId);
    if (options.pairingCode) {
      let pairRes;
      try {
        pairRes = await client.pair(options.pairingCode, this.clientName, process.platform, "lan");
      } catch (err) {
        client.close();
        throw err;
      }
      const entry: StoredVaultEntry = {
        bridgeInstanceId: pairRes.bridgeInstanceId,
        deviceName: pairRes.deviceName || health.deviceName || "Android Phone",
        clientId: pairRes.clientId,
        clientToken: pairRes.clientToken,
        createdAt: pairRes.createdAt,
        expiresAt: pairRes.expiresAt,
        lastUsedAt: Date.now(),
        lastWlanIp: host,
        lastBridgeHost: host,
        lastBridgePort: port,
        ...(health.selfCheck?.adbStatus?.port
          ? { lastWirelessEndpoint: `${host}:${health.selfCheck.adbStatus.port}` }
          : {}),
        pinTcpipPort: this.autoPinTcpipPort === false ? undefined : this.autoPinTcpipPort,
      };
      this.vault.set(entry);
      stored = entry;
      health = await client.getHealth(3500);
    } else if (stored) {
      client.setToken(stored.clientToken);
      if (explicitResume && health.pausedByPhone) {
        try {
          await client.resumeBridge?.();
        } catch {
          // Best-effort resume.
        }
      }
      try {
        await client.listTools();
      } catch (err) {
        client.close();
        if (err instanceof BridgeHttpError && err.status === 401) {
          this.handleSlotRevoked(health.bridgeInstanceId);
        } else if (err instanceof BridgeHttpError && err.code === "paused_by_phone") {
          await this.handleSlotPhoneDisconnected(health.bridgeInstanceId);
        }
        throw err;
      }
      this.explicitResumeIds.delete(health.bridgeInstanceId);
    } else {
      client.close();
      throw new BridgeHttpError(401, "unpaired_device", "设备尚未配对", false);
    }

    const cleanName = (raw?: string | null): string | null => {
      const s = typeof raw === "string" ? raw.trim() : "";
      if (!s) return null;
      if (/^(localhost|android|unknown|127\.0\.0\.1)$/i.test(s)) return null;
      return s;
    };
    const resolvedDeviceName = cleanName(health.deviceName) || cleanName(stored.deviceName) || "Android Phone";

    this.vault.updateMetadata(health.bridgeInstanceId, {
      deviceName: resolvedDeviceName,
      androidId: health.selfCheck?.androidId ?? stored.androidId,
      roSerial: health.selfCheck?.roSerial ?? stored.roSerial,
      lastWlanIp: host,
      lastBridgeHost: host,
      lastBridgePort: port,
      ...(health.selfCheck?.adbStatus?.port
        ? { lastWirelessEndpoint: `${host}:${health.selfCheck.adbStatus.port}` }
        : {}),
    });

    this.syncSlotsFromVault();
    const slot = this.slots.get(health.bridgeInstanceId)!;
    if (slot.client && slot.client !== client) {
      await this.teardownSlotLink(slot, false);
    }

    slot.deviceName = resolvedDeviceName;
    slot.transport = "lan";
    slot.bridgeHost = host;
    slot.bridgePort = port;
    slot.forward = null;
    slot.client = client;
    slot.health = health;
    if (health.selfCheck?.adbStatus) {
      slot.phoneAdbStatus = {
        ...health.selfCheck.adbStatus,
        endpoint: health.selfCheck.adbStatus.port
          ? `${host}:${health.selfCheck.adbStatus.port}`
          : health.selfCheck.adbStatus.endpoint,
      };
    }
    slot.rttMs = rttMs;
    slot.errorMessage = null;
    slot.statusDetail = null;
    slot.manualDisconnected = false;
    slot.state = "ready";
    if (!slot.serial) {
      slot.screenState = "off";
    }

    this.bindClientEvents(slot, client);
    this.ensureActiveDeviceSelection();
    this.resolveSlotWaiters(slot, client);
    this.emit("ready", { deviceId: slot.deviceId, serial: slot.serial, transport: "lan", client, health });
    this.emitState();
    return slot;
  }

  private bindClientEvents(slot: DeviceConnectionSlot, client: BridgeClient): void {
    const deviceId = slot.deviceId;
    const beaconTarget = this.getBeaconTargetFn?.();
    if (beaconTarget && beaconTarget.hosts.length > 0 && beaconTarget.port > 0) {
      void client.registerPcBeaconTarget(beaconTarget).catch(() => {
        // Older phone plugins may not expose /bridge/v1/pc-beacon-target yet.
      });
    }

    client.on("revoked", () => {
      this.handleSlotRevoked(deviceId);
    });
    client.on("phone-disconnected", () => {
      void this.handleSlotPhoneDisconnected(deviceId);
    });
    client.on("tools-changed", (msg) => {
      this.emit("tools-changed", { deviceId, ...msg });
    });
    client.on("skills-changed", (msg) => {
      this.emit("skills-changed", { deviceId, ...msg });
    });
    client.on("handoff", (msg) => {
      this.emit("handoff", { deviceId, ...msg });
    });
    client.on("adb-status-changed", (msg: { adbStatus?: PhoneAdbStatus; lanIps?: string[] }) => {
      const cur = this.slots.get(deviceId);
      if (!cur || !msg?.adbStatus) return;
      const localLanIps = getLocalLanIpv4Addresses();
      const bestIp = this.resolvePreferredAdbHost(cur, this.vault.get(deviceId), msg.lanIps);
      const ep =
        buildOrderedAdbEndpoints(bestIp, msg.adbStatus.endpoint, msg.adbStatus.port, localLanIps)[0] ?? null;
      const normalizedStatus: PhoneAdbStatus = {
        ...msg.adbStatus,
        endpoint: ep ?? msg.adbStatus.endpoint,
      };
      cur.phoneAdbStatus = normalizedStatus;
      if (bestIp || ep) {
        this.vault.updateMetadata(deviceId, {
          ...(bestIp ? { lastWlanIp: bestIp } : {}),
          ...(ep ? { lastWirelessEndpoint: ep } : {}),
        });
      }
      this.emit("adb-status-changed", { deviceId, adbStatus: normalizedStatus, endpoint: ep });
      this.emitState();
    });
    client.on("events-close", () => {
      const cur = this.slots.get(deviceId);
      if (cur && cur.client === client && cur.state === "ready" && this.started) {
        void this.probeAndConnectOnce();
      }
    });
    client.connectEvents();
  }

  private async attachAndAuthorize(
    dev: AdbDeviceInfo,
    options: { allowLocalPair: boolean; fallbackCode?: string }
  ): Promise<DeviceConnectionSlot> {
    const forward = await this.adb.forwardPort(dev.serial, this.remoteBridgePort);
    const client = this.createClientFn(forward.localPort, null, async () => {
      await this.probeAndConnectOnce();
      const owner = [...this.slots.values()].find((s) => s.serial === dev.serial && s.state === "ready");
      return owner?.forward?.localPort ?? null;
    });

    let health: PhoneHealth;
    let rttMs: number;
    try {
      const ping = await client.pingWithHealth(4500);
      health = ping.health;
      rttMs = ping.rttMs;
    } catch {
      client.close();
      throw new BridgeHttpError(
        503,
        "phone_bridge_unreachable",
        `已通过 ADB 连接设备 ${dev.model || dev.serial}，但未检测到手机端 dsh-Go 桥接服务`,
        true,
        "请确认手机已打开 dsh-Go 且已安装 dsh-plugin-go-bridge-phone 插件"
      );
    }

    const existingSlot = this.slots.get(health.bridgeInstanceId);
    const explicitResume = this.explicitResumeIds.has(health.bridgeInstanceId);
    if (existingSlot?.manualDisconnected && !options.allowLocalPair && !explicitResume) {
      client.close();
      throw new BridgeHttpError(503, "manual_disconnected", "Device manually disconnected", false);
    }

    if (health.pausedByPhone && !options.allowLocalPair && !explicitResume) {
      client.close();
      await this.handleSlotPhoneDisconnected(health.bridgeInstanceId);
      throw new BridgeHttpError(503, "paused_by_phone", "手机端已主动暂停连接", false);
    }

    let stored = this.vault.findByFingerprint({
      bridgeInstanceId: health.bridgeInstanceId,
      androidId: dev.androidId ?? health.selfCheck?.androidId,
      roSerial: dev.roSerial ?? health.selfCheck?.roSerial,
      serial: dev.serial,
    });

    if (stored && stored.bridgeInstanceId !== health.bridgeInstanceId) {
      stored = undefined;
    }

    if (stored) {
      client.setToken(stored.clientToken);
      if (explicitResume && health.pausedByPhone) {
        try {
          await client.resumeBridge?.();
        } catch {
          // Best-effort resume on older phone plugins.
        }
      }
      try {
        await client.listTools();
      } catch (err) {
        client.close();
        if (err instanceof BridgeHttpError && err.status === 401) {
          this.handleSlotRevoked(health.bridgeInstanceId);
        } else if (err instanceof BridgeHttpError && err.code === "paused_by_phone") {
          await this.handleSlotPhoneDisconnected(health.bridgeInstanceId);
        }
        throw err;
      }
      this.explicitResumeIds.delete(health.bridgeInstanceId);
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
        lastWlanIp:
          dev.wlanIp ?? pickBestLanHost(health.selfCheck?.lanIps ?? [], getLocalLanIpv4Addresses()),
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

    const cleanName = (raw?: string | null): string | null => {
      const s = typeof raw === "string" ? raw.trim() : "";
      if (!s) return null;
      if (/^(localhost|android|unknown|127\.0\.0\.1)$/i.test(s)) return null;
      return s;
    };
    const resolvedDeviceName =
      cleanName(health.deviceName) || cleanName(dev.model) || cleanName(stored.deviceName) || "Android Phone";

    const bestAttachedLanIp =
      dev.wlanIp ?? pickBestLanHost(health.selfCheck?.lanIps ?? [], getLocalLanIpv4Addresses());
    this.vault.updateMetadata(health.bridgeInstanceId, {
      deviceName: resolvedDeviceName,
      androidId: dev.androidId ?? health.selfCheck?.androidId,
      roSerial: dev.roSerial ?? health.selfCheck?.roSerial,
      lastSerial: dev.serial,
      ...(bestAttachedLanIp ? { lastWlanIp: bestAttachedLanIp, lastBridgeHost: bestAttachedLanIp } : {}),
      ...(dev.transport === "wireless" ? { lastWirelessEndpoint: dev.serial } : {}),
      lastBridgePort: health.bridgePort ?? this.remoteBridgePort,
    });

    this.syncSlotsFromVault();
    const slot = this.slots.get(health.bridgeInstanceId)!;
    // Close any prior link on this slot (e.g. USB replacing wireless for the same deviceId)
    if (slot.client && slot.client !== client) {
      await this.teardownSlotLink(slot, false);
    }

    slot.deviceName = resolvedDeviceName;
    slot.serial = dev.serial;
    slot.transport = dev.transport;
    slot.bridgeHost = "127.0.0.1";
    slot.bridgePort = forward.localPort;
    slot.forward = forward;
    slot.client = client;
    slot.health = health;
    if (health.selfCheck?.adbStatus) {
      slot.phoneAdbStatus = {
        ...health.selfCheck.adbStatus,
        endpoint:
          bestAttachedLanIp && health.selfCheck.adbStatus.port
            ? `${bestAttachedLanIp}:${health.selfCheck.adbStatus.port}`
            : health.selfCheck.adbStatus.endpoint,
      };
    }
    slot.rttMs = rttMs;
    slot.errorMessage = null;
    slot.statusDetail = null;
    slot.manualDisconnected = false;
    slot.state = "ready";
    slot.screenState = "ready";

    this.bindClientEvents(slot, client);

    this.ensureActiveDeviceSelection();
    this.resolveSlotWaiters(slot, client);
    this.emit("ready", { deviceId: slot.deviceId, serial: dev.serial, transport: dev.transport, client, health });
    this.emitState();
    return slot;
  }

  private async handleSlotPhoneDisconnected(deviceId: string): Promise<void> {
    const slot = this.slots.get(deviceId);
    if (!slot) return;
    this.explicitResumeIds.delete(deviceId);
    slot.manualDisconnected = true;
    this.rejectSlotWaiters(
      slot,
      new BridgeHttpError(503, "paused_by_phone", `手机「${slot.deviceName}」已主动断开连接`, false)
    );
    await this.teardownSlotLink(slot, true);
    slot.health = null;
    slot.rttMs = null;
    slot.errorMessage = null;
    slot.state = "disconnected";
    slot.statusDetail = "手机端已主动断开连接（配对已保留，点击「连接」可恢复）";
    if (this.activeDeviceId === deviceId) {
      const nextReady = [...this.slots.values()].find(
        (s) => s.deviceId !== deviceId && s.state === "ready"
      );
      if (nextReady) {
        this.activeDeviceId = nextReady.deviceId;
        this.emit("active-device-changed", { prevDeviceId: deviceId, deviceId: nextReady.deviceId });
      }
    }
    this.emitState();
  }

  private handleSlotRevoked(deviceId: string): void {
    const slot = this.slots.get(deviceId);
    this.vault.remove(deviceId);
    if (slot) {
      void this.teardownSlotLink(slot, false);
      this.rejectSlotWaiters(slot, new BridgeHttpError(401, "token_revoked", "手机端已撤销授权，请重新配对", false));
      this.slots.delete(deviceId);
    }
    if (this.activeDeviceId === deviceId) {
      this.activeDeviceId = null;
    }
    this.revokedMode = this.vault.list().length === 0;
    this.lastError = "手机端已撤销授权，请重新配对";
    this.lastDetail = "手机端已撤销授权";
    this.ensureActiveDeviceSelection();
    this.emit("revoked", { deviceId, bridgeInstanceId: deviceId });
    this.emitState();
  }

  private async teardownSlotLink(slot: DeviceConnectionSlot, emitDisconnect: boolean): Promise<void> {
    const prevClient = slot.client;
    const prevSerial = slot.serial;
    slot.client = null;
    slot.serial = null;
    slot.transport = null;
    slot.bridgeHost = null;
    slot.bridgePort = null;
    slot.forward = null;
    slot.screenState = "off";

    if (prevClient) {
      prevClient.removeAllListeners();
      prevClient.close();
    }
    if (prevSerial) {
      // Only remove adb forward if no other ready slot shares that serial
      const stillUsed = [...this.slots.values()].some((s) => s !== slot && s.serial === prevSerial);
      if (!stillUsed) {
        await this.adb.removeForward(prevSerial, this.remoteBridgePort);
      }
    }
    if (emitDisconnect && (prevSerial || prevClient)) {
      this.emit("disconnected", { deviceId: slot.deviceId, serial: prevSerial });
    }
  }

  private syncSlotsFromVault(): void {
    const entries = this.vault.list();
    const presentIds = new Set(entries.map((e) => e.bridgeInstanceId));

    for (const [id, slot] of this.slots.entries()) {
      if (!presentIds.has(id)) {
        void this.teardownSlotLink(slot, false);
        this.slots.delete(id);
      }
    }

    for (const entry of entries) {
      if (!this.slots.has(entry.bridgeInstanceId)) {
        this.slots.set(entry.bridgeInstanceId, {
          deviceId: entry.bridgeInstanceId,
          deviceName: entry.deviceName,
          state: "connecting",
          screenState: "off",
          serial: null,
          transport: null,
          bridgeHost: null,
          bridgePort: null,
          forward: null,
          client: null,
          health: null,
          rttMs: null,
          statusDetail: "等待自动连接…",
          errorMessage: null,
          manualDisconnected: false,
          phoneAdbStatus: null,
          readyWaiters: new Set(),
        });
      }
    }
  }

  private ensureActiveDeviceSelection(): void {
    if (this.activeDeviceId && this.slots.has(this.activeDeviceId)) {
      return;
    }
    const readySlot = [...this.slots.values()].find((s) => s.state === "ready");
    if (readySlot) {
      this.activeDeviceId = readySlot.deviceId;
      return;
    }
    const firstSlot = this.slots.values().next().value as DeviceConnectionSlot | undefined;
    this.activeDeviceId = firstSlot?.deviceId ?? null;
  }

  private getActiveSlot(): DeviceConnectionSlot | null {
    this.ensureActiveDeviceSelection();
    if (!this.activeDeviceId) return null;
    return this.slots.get(this.activeDeviceId) ?? null;
  }

  private toSlotSnapshot(slot: DeviceConnectionSlot): DeviceSlotSnapshot {
    return {
      deviceId: slot.deviceId,
      deviceName: slot.deviceName,
      state: slot.state,
      controlState: slot.state,
      screenState: slot.screenState,
      serial: slot.serial,
      transport: slot.transport,
      localBridgePort: slot.forward?.localPort ?? slot.bridgePort ?? null,
      health: slot.health,
      rttMs: slot.rttMs,
      statusDetail: slot.statusDetail,
      errorMessage: slot.errorMessage,
      manualDisconnected: slot.manualDisconnected,
      phoneAdbStatus: slot.phoneAdbStatus,
    };
  }

  private resolveSlotWaiters(slot: DeviceConnectionSlot, client: BridgeClient): void {
    for (const waiter of [...slot.readyWaiters]) {
      clearTimeout(waiter.timer);
      slot.readyWaiters.delete(waiter);
      waiter.resolve(client);
    }
  }

  private rejectSlotWaiters(slot: DeviceConnectionSlot, err: Error): void {
    for (const waiter of [...slot.readyWaiters]) {
      clearTimeout(waiter.timer);
      slot.readyWaiters.delete(waiter);
      waiter.reject(err);
    }
  }

  private scheduleNextTick(delayMs: number): void {
    if (this.tickTimer) clearTimeout(this.tickTimer);
    this.tickTimer = setTimeout(() => {
      this.tickTimer = null;
      if (!this.started) return;
      void this.probeAndConnectOnce();
    }, delayMs);
    this.tickTimer.unref?.();
  }

  private clearTimer(): void {
    if (this.tickTimer) {
      clearTimeout(this.tickTimer);
      this.tickTimer = null;
    }
  }

  private emitState(): void {
    this.emit("snapshot", this.getSnapshot());
  }
}
