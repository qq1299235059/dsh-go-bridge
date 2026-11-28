import { EventEmitter } from "node:events";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import {
  AdbManager,
  BridgeHttpError,
  LanDiscoveryListener,
  PhoneBridgeClient,
  ScreenStreamSession,
  TokenVault,
  detectImageMimeAndSize,
  normalizePairingCode,
  parsePairUri,
  type AdbDeviceInfo,
  type AdaptiveStreamState,
  type ControlMode,
  type DisplayInfo,
  type LanDiscoveredPhone,
  type PhoneHealth,
  type PhoneLlmModelInfo,
  type PhoneLlmStreamChunk,
  type PhoneToolDefinition,
  type QualityMode,
  type ScreenControlCommand,
  type ScreenTransportKind,
  type ToolScopeMode,
  type VideoFramePacket,
} from "@dsh-go-bridge/core";
import { DEFAULT_PHONE_LLM_MODEL, PHONE_LLM_PROVIDER_ID, type PhoneLlmHost } from "./phone-llm-adapter.js";
import {
  filterAndProjectPhoneTools,
  type BridgeToolHost,
  type SyncedProxyToolInfo,
} from "./remote-tool-registrar.js";

export type ConnectionPhase =
  | "idle"
  | "connecting"
  | "plugin-missing"
  | "needs-pairing"
  | "authorized"
  | "revoked"
  | "error";

export interface PcBridgeConfig {
  adbPath?: string;
  bridgeRemotePort?: number;
  defaultToolScope?: ToolScopeMode;
  defaultControlMode?: ControlMode;
  defaultQualityMode?: QualityMode;
  toolPrefix?: string;
  toolInclude?: string[];
  toolExclude?: string[];
  autoConnect?: boolean;
  vaultPath?: string;
  prefsPath?: string;
  scrcpyServerPath?: string;
}

export interface PairedDeviceSummary {
  bridgeInstanceId: string;
  deviceName: string;
  lastUsedAt: number;
  lastSerial?: string;
  lastHost?: string;
  lastBridgePort?: number;
  lastAdbEndpoint?: string;
}

export interface BridgeSnapshotState {
  phase: ConnectionPhase;
  errorMessage: string | null;
  activeSerial: string | null;
  activeHost: string | null;
  activeBridgePort: number | null;
  activeTransport: ScreenTransportKind | null;
  devices: AdbDeviceInfo[];
  lanPhones: LanDiscoveredPhone[];
  health: PhoneHealth | null;
  displays: DisplayInfo[];
  activeDisplayId: number;
  toolScope: ToolScopeMode;
  controlMode: ControlMode;
  streamState: AdaptiveStreamState;
  syncedTools: SyncedProxyToolInfo[];
  phoneLlmModels: PhoneLlmModelInfo[];
  handoffAlert: { reason: string; at: number } | null;
  scrcpyAvailable: boolean;
  statusBanner: { level: "info" | "warn" | "error"; message: string } | null;
  pairedDevices: PairedDeviceSummary[];
}

interface BridgePrefsFile {
  v: 1;
  toolScope: ToolScopeMode;
}

function parseHostPort(raw: string, defaultPort: number): { host: string; port: number; explicitPort: boolean } {
  const trimmed = raw.trim();
  if (trimmed.startsWith("[")) {
    const closeIdx = trimmed.indexOf("]");
    if (closeIdx > 0) {
      const host = trimmed.slice(1, closeIdx);
      const rest = trimmed.slice(closeIdx + 1);
      if (rest.startsWith(":")) {
        const port = Number(rest.slice(1));
        if (Number.isInteger(port) && port > 0 && port <= 65535) {
          return { host, port, explicitPort: true };
        }
      }
      return { host, port: defaultPort, explicitPort: false };
    }
  }
  const colonIdx = trimmed.lastIndexOf(":");
  if (colonIdx > 0 && !trimmed.slice(0, colonIdx).includes(":")) {
    const port = Number(trimmed.slice(colonIdx + 1));
    if (Number.isInteger(port) && port > 0 && port <= 65535) {
      return { host: trimmed.slice(0, colonIdx), port, explicitPort: true };
    }
  }
  return { host: trimmed, port: defaultPort, explicitPort: false };
}

/**
 * Central PC-side bridge orchestrator connecting direct phone host:port / ADB,
 * persistent vault authorization, phone LLM adapter, and unified Shizuku/scrcpy screen streaming.
 */
export class PcBridgeController extends EventEmitter implements BridgeToolHost, PhoneLlmHost {
  readonly adb: AdbManager;
  readonly vault: TokenVault;
  readonly lanDiscovery: LanDiscoveryListener;

  private readonly config: PcBridgeConfig;
  private readonly scrcpyServerPath: string;
  private readonly prefsPath: string;

  private phase: ConnectionPhase = "idle";
  private errorMessage: string | null = null;
  private activeSerial: string | null = null;
  private activeHost: string | null = null;
  private activeBridgePort: number | null = null;
  private activeTransport: ScreenTransportKind | null = null;
  private phoneClient: PhoneBridgeClient | null = null;
  private screenSession: ScreenStreamSession | null = null;
  private health: PhoneHealth | null = null;
  private displays: DisplayInfo[] = [];
  private activeDisplayId = 0;
  private toolScope: ToolScopeMode;
  private controlMode: ControlMode;
  private qualityMode: QualityMode;
  private latestPhoneTools: PhoneToolDefinition[] = [];
  private phoneLlmModels: PhoneLlmModelInfo[] = [];
  private handoffAlert: { reason: string; at: number } | null = null;
  private statusBanner: { level: "info" | "warn" | "error"; message: string } | null = null;
  private rttTimer: NodeJS.Timeout | null = null;
  private autoReconnectInFlight = false;
  private lastStreamState: AdaptiveStreamState = {
    mode: "auto",
    activePreset: "balanced",
    profile: {
      id: "balanced",
      label: "均衡 30fps",
      shortLabel: "均衡",
      transport: "scrcpy",
      maxSize: 720,
      maxFps: 30,
      bitRate: 2_500_000,
    },
    lastRttMs: null,
    reason: null,
    changedAt: Date.now(),
  };

  constructor(
    _ctx: { inject?: (deps: string[], cb: (scoped: Record<string, unknown>) => void) => void; get?: (name: string) => unknown },
    config: PcBridgeConfig = {}
  ) {
    super();
    this.config = config;
    const pkgRoot = existsSync(join(import.meta.dirname, "..", "package.json"))
      ? resolve(import.meta.dirname, "..")
      : resolve(import.meta.dirname, "../..");
    const candidates = [
      config.scrcpyServerPath,
      join(pkgRoot, "resources", "scrcpy", "scrcpy-server.jar"),
      resolve(import.meta.dirname, "..", "resources", "scrcpy", "scrcpy-server.jar"),
      resolve(import.meta.dirname, "..", "..", "resources", "scrcpy", "scrcpy-server.jar"),
    ].filter((p): p is string => Boolean(p));
    this.scrcpyServerPath = candidates.find((p) => existsSync(p)) ?? candidates[0];

    this.adb = new AdbManager({ adbPath: config.adbPath });
    this.vault = new TokenVault({ filePath: config.vaultPath });
    this.prefsPath = config.prefsPath ?? join(dirname(this.vault.filePath), "prefs.json");

    this.toolScope = this.loadToolScopePref() ?? config.defaultToolScope ?? "phone-only";
    this.controlMode = config.defaultControlMode ?? "view-only";
    this.qualityMode = config.defaultQualityMode ?? "auto";

    this.lanDiscovery = new LanDiscoveryListener();

    this.adb.on("devices", (devices: AdbDeviceInfo[]) => {
      this.emitState();
      if (this.config.autoConnect !== false && !this.activeSerial && !this.activeHost && !this.autoReconnectInFlight) {
        const ready = devices.find((d) => d.state === "device");
        if (ready) void this.connectDevice(ready.serial);
      }
      if (this.activeSerial && !devices.some((d) => d.serial === this.activeSerial && d.state === "device")) {
        void this.disconnectCurrent("设备已离线，等待重新连接…");
      }
    });

    this.lanDiscovery.on("change", (phones: LanDiscoveredPhone[]) => {
      this.emitState();
      if (
        this.config.autoConnect !== false &&
        !this.activeSerial &&
        !this.activeHost &&
        !this.phoneClient &&
        !this.autoReconnectInFlight
      ) {
        const matched = phones.find((p) => Boolean(this.vault.get(p.bridgeInstanceId)));
        if (matched) {
          void this.trySilentConnectDirect(matched.lanIp, matched.bridgePort);
        }
      }
    });
  }

  private loadToolScopePref(): ToolScopeMode | null {
    if (!existsSync(this.prefsPath)) return null;
    try {
      const raw = JSON.parse(readFileSync(this.prefsPath, "utf8")) as Partial<BridgePrefsFile>;
      if (raw?.toolScope === "collaborate" || raw?.toolScope === "phone-only") {
        return raw.toolScope;
      }
    } catch {
      // Ignore corrupt prefs file.
    }
    return null;
  }

  private saveToolScopePref(): void {
    try {
      mkdirSync(dirname(this.prefsPath), { recursive: true });
      const tmp = `${this.prefsPath}.${process.pid}.${Date.now()}.tmp`;
      const payload: BridgePrefsFile = { v: 1, toolScope: this.toolScope };
      writeFileSync(tmp, JSON.stringify(payload, null, 2) + "\n", "utf8");
      renameSync(tmp, this.prefsPath);
    } catch {
      // Best-effort persistence.
    }
  }

  start(): void {
    this.adb.startTracking(3500);
    this.lanDiscovery.start();
    if (this.config.autoConnect !== false) {
      void this.attemptAutoReconnect();
    }
  }

  async stop(): Promise<void> {
    this.adb.stopTracking();
    this.lanDiscovery.stop();
    await this.disconnectCurrent();
    await this.adb.cleanupAllTunnels();
  }

  isAuthorized(): boolean {
    return this.phase === "authorized" && this.phoneClient !== null;
  }

  getToolOptions(): { prefix?: string; include?: string[]; exclude?: string[] } {
    return {
      prefix: this.config.toolPrefix ?? "dshgo__",
      include: this.config.toolInclude,
      exclude: this.config.toolExclude,
    };
  }

  getPhoneTools(): PhoneToolDefinition[] {
    return [...this.latestPhoneTools];
  }

  getPhoneLlmModels(): PhoneLlmModelInfo[] {
    return this.phoneLlmModels.map((m) => ({ ...m }));
  }

  getToolScope(): ToolScopeMode {
    return this.toolScope;
  }

  setToolScope(scope: ToolScopeMode): ToolScopeMode {
    if (this.toolScope === scope) return this.toolScope;
    this.toolScope = scope;
    this.saveToolScopePref();
    this.emit("tool-scope-change", scope);
    this.emitState();
    return this.toolScope;
  }

  getControlMode(): ControlMode {
    return this.controlMode;
  }

  /** Silky 0ms zero-flicker toggle between `view-only` and `takeover`. */
  setControlMode(mode: ControlMode): ControlMode {
    this.controlMode = mode;
    if (mode === "takeover") {
      this.handoffAlert = null;
    }
    if (this.screenSession) {
      this.screenSession.setControlMode(mode);
    }
    this.emitState();
    return this.controlMode;
  }

  setQualityMode(mode: QualityMode): AdaptiveStreamState {
    this.qualityMode = mode;
    if (this.screenSession) {
      this.lastStreamState = this.screenSession.setQualityMode(mode);
    } else {
      this.lastStreamState = { ...this.lastStreamState, mode };
    }
    this.emitState();
    return this.lastStreamState;
  }

  async setActiveDisplay(displayId: number): Promise<void> {
    this.activeDisplayId = displayId;
    if (this.screenSession) {
      await this.screenSession.setDisplayId(displayId);
    }
    this.emitState();
  }

  async refreshDisplays(): Promise<DisplayInfo[]> {
    if (!this.activeSerial) return [];
    this.displays = await this.adb.listDisplays(this.activeSerial);
    this.emitState();
    return this.displays;
  }

  getState(): BridgeSnapshotState {
    const syncedTools = this.isAuthorized()
      ? filterAndProjectPhoneTools(this.latestPhoneTools, this.getToolOptions()).map((x) => x.info)
      : [];
    const pairedDevices: PairedDeviceSummary[] = this.vault.list().map((entry) => ({
      bridgeInstanceId: entry.bridgeInstanceId,
      deviceName: entry.deviceName,
      lastUsedAt: entry.lastUsedAt,
      ...(entry.lastSerial ? { lastSerial: entry.lastSerial } : {}),
      ...(entry.lastHost ? { lastHost: entry.lastHost } : {}),
      ...(entry.lastBridgePort ? { lastBridgePort: entry.lastBridgePort } : {}),
      ...(entry.lastAdbEndpoint ? { lastAdbEndpoint: entry.lastAdbEndpoint } : {}),
    }));

    return {
      phase: this.phase,
      errorMessage: this.errorMessage,
      activeSerial: this.activeSerial,
      activeHost: this.activeHost,
      activeBridgePort: this.activeBridgePort,
      activeTransport: this.activeTransport,
      devices: this.adb.getCachedDevices(),
      lanPhones: this.lanDiscovery.list(),
      health: this.health,
      displays: this.displays,
      activeDisplayId: this.activeDisplayId,
      toolScope: this.toolScope,
      controlMode: this.controlMode,
      streamState: this.screenSession ? this.screenSession.adaptive.getState() : this.lastStreamState,
      syncedTools,
      phoneLlmModels: this.isAuthorized() ? this.getPhoneLlmModels() : [],
      handoffAlert: this.handoffAlert,
      scrcpyAvailable: existsSync(this.scrcpyServerPath),
      statusBanner: this.statusBanner,
      pairedDevices,
    };
  }

  getStateSummary(): Record<string, unknown> {
    const s = this.getState();
    return {
      phase: s.phase,
      activeSerial: s.activeSerial,
      activeHost: s.activeHost,
      activeBridgePort: s.activeBridgePort,
      activeTransport: s.activeTransport,
      deviceName: s.health?.deviceName ?? null,
      toolScope: s.toolScope,
      controlMode: s.controlMode,
      qualityPreset: s.streamState.activePreset,
      rttMs: s.streamState.lastRttMs,
      activeDisplayId: s.activeDisplayId,
      displays: s.displays,
      syncedPhoneToolsCount: s.syncedTools.length,
      syncedPhoneTools: s.syncedTools.map((t) => t.proxyName),
      phoneLlmModelsCount: s.phoneLlmModels.length,
      selfCheck: s.health?.selfCheck ?? null,
    };
  }

  /**
   * Direct TCP connection to phone `host:bridgePort` (`3089`) with zero PC ADB required.
   * Reuses saved `TokenVault` authorization or consumes `pairingCode` if supplied.
   */
  async connectDirect(
    host: string,
    bridgePort = this.config.bridgeRemotePort ?? 3089,
    pairingCode?: string
  ): Promise<BridgeSnapshotState> {
    const cleanHost = host.trim();
    if (!cleanHost) throw new Error("请输入手机 IP 或主机名");

    await this.disconnectCurrent();
    this.activeHost = cleanHost;
    this.activeBridgePort = bridgePort;
    this.activeSerial = null;
    this.phase = "connecting";
    this.errorMessage = null;
    this.statusBanner = null;
    this.emitState();

    try {
      const client = new PhoneBridgeClient(bridgePort, null, cleanHost);
      this.phoneClient = client;

      let health: PhoneHealth;
      try {
        health = await client.getHealth(5000);
      } catch {
        this.phase = "plugin-missing";
        this.errorMessage = `无法连接手机桥接服务 ${cleanHost}:${bridgePort}（请确认手机 dsh-Go 已运行且允许直连）`;
        this.emitState();
        return this.getState();
      }

      this.health = health;

      if (pairingCode && pairingCode.trim()) {
        const res = await client.pair(pairingCode.trim(), `${hostname()} (DSH PC)`, process.platform);
        this.vault.set({
          bridgeInstanceId: res.bridgeInstanceId,
          deviceName: res.deviceName,
          clientId: res.clientId,
          clientToken: res.clientToken,
          createdAt: res.createdAt,
          expiresAt: res.expiresAt,
          lastUsedAt: Date.now(),
          lastHost: cleanHost,
          lastBridgePort: bridgePort,
        });
        const refreshed = await client.getHealth(5000);
        this.health = refreshed;
        await this.completeAuthorizedAttach({ host: cleanHost, bridgePort }, refreshed, client);
        return this.getState();
      }

      const stored = this.vault.get(health.bridgeInstanceId);
      if (stored) {
        client.setToken(stored.clientToken);
        try {
          await this.completeAuthorizedAttach({ host: cleanHost, bridgePort }, health, client);
          this.vault.updateConnectionHint(health.bridgeInstanceId, {
            lastHost: cleanHost,
            lastBridgePort: bridgePort,
          });
          return this.getState();
        } catch (err) {
          if (err instanceof BridgeHttpError && err.status === 401) {
            this.vault.remove(health.bridgeInstanceId);
            this.phase = "revoked";
            this.errorMessage = "手机端已撤销该电脑授权，请输入新的一次性配对码重新授权";
            this.emitState();
            return this.getState();
          }
          throw err;
        }
      }

      this.phase = "needs-pairing";
      this.emitState();
      return this.getState();
    } catch (err) {
      this.phase = "error";
      this.errorMessage = err instanceof Error ? err.message : String(err);
      this.emitState();
      return this.getState();
    }
  }

  /** Connect to an ADB device, forward phone bridge port, and auto-auth if a persistent token exists. */
  async connectDevice(serial: string, remoteBridgePort = this.config.bridgeRemotePort ?? 3089): Promise<BridgeSnapshotState> {
    await this.disconnectCurrent();
    this.activeSerial = serial;
    this.activeHost = null;
    this.activeBridgePort = remoteBridgePort;
    this.phase = "connecting";
    this.errorMessage = null;
    this.statusBanner = null;
    this.emitState();

    try {
      const fwd = await this.adb.forwardPort(serial, remoteBridgePort);
      const client = new PhoneBridgeClient(fwd.localPort);
      this.phoneClient = client;

      let health: PhoneHealth;
      try {
        health = await client.getHealth(5000);
      } catch {
        this.phase = "plugin-missing";
        this.errorMessage = "未检测到手机端 dsh-plugin-go-bridge-phone 插件（请先启动手机 dsh-Go 并安装桥接插件）";
        await this.startScreenForSession({ serial });
        this.emitState();
        return this.getState();
      }

      this.health = health;
      const stored = this.vault.get(health.bridgeInstanceId);
      if (stored) {
        client.setToken(stored.clientToken);
        try {
          await this.completeAuthorizedAttach({ serial }, health, client);
          this.vault.updateConnectionHint(health.bridgeInstanceId, {
            lastSerial: serial,
            ...(health.selfCheck?.lanIps?.[0] ? { lastHost: health.selfCheck.lanIps[0] } : {}),
            lastBridgePort: health.bridgePort ?? remoteBridgePort,
            ...(serial.includes(":") ? { lastAdbEndpoint: serial } : {}),
          });
          return this.getState();
        } catch (err) {
          if (err instanceof BridgeHttpError && err.status === 401) {
            this.vault.remove(health.bridgeInstanceId);
            this.phase = "revoked";
            this.errorMessage = "手机端已撤销该电脑授权，请输入新的一次性配对码重新授权";
            await this.startScreenForSession({ serial });
            this.emitState();
            return this.getState();
          }
          throw err;
        }
      }

      this.phase = "needs-pairing";
      await this.startScreenForSession({ serial });
      this.emitState();
      return this.getState();
    } catch (err) {
      this.phase = "error";
      this.errorMessage = err instanceof Error ? err.message : String(err);
      this.emitState();
      return this.getState();
    }
  }

  /**
   * Zero-friction quick connect:
   * - `dshbridge://pair?...` with `hosts`: tries direct host:port FIRST (zero wireless ADB!), falls back to ADB.
   * - Bare 8-char pairing code: pairs active connection, or matches LAN-discovered phone, or falls back to ADB.
   * - `ip:3089` (non-5555): direct connect; `ip:5555` / `ip`: tries ADB with auto-fallback to direct `:3089`.
   */
  async quickConnect(input: string, preferredSerial?: string): Promise<BridgeSnapshotState> {
    const trimmed = input.trim();
    const parsed = parsePairUri(trimmed);

    if (parsed) {
      const bridgePort = parsed.bridgePort ?? this.config.bridgeRemotePort ?? 3089;

      // 1. If URI includes hosts, try direct :3089 first (works with zero PC ADB / cross-network!)
      if (parsed.hosts.length > 0) {
        for (const host of parsed.hosts) {
          try {
            const st = await this.connectDirect(host, bridgePort, parsed.code);
            if (st.phase === "authorized") return st;
          } catch {
            // Try next candidate host or fall back to ADB.
          }
        }
      }

      // 2. If bare 8-char code and already connected, pair immediately
      if (parsed.hosts.length === 0 && this.phoneClient && (this.activeSerial || this.activeHost)) {
        return this.pairWithCode(parsed.code);
      }

      // 3. Bare 8-char code with LAN-discovered phone -> direct connect & pair without ADB
      if (parsed.hosts.length === 0) {
        const lanPhones = this.lanDiscovery.list();
        for (const phone of lanPhones) {
          const candidates = [phone.lanIp, ...phone.vpnIps].filter(Boolean);
          for (const host of candidates) {
            try {
              const st = await this.connectDirect(host, phone.bridgePort || bridgePort, parsed.code);
              if (st.phase === "authorized") return st;
            } catch {
              // Try next host.
            }
          }
        }
      }

      // 4. Fallback to ADB (USB or wireless ADB if hosts provided)
      let serial = preferredSerial || this.activeSerial;
      if (!serial && parsed.hosts.length > 0) {
        const adbPort = parsed.adbPort ?? 5555;
        for (const host of parsed.hosts) {
          try {
            const target = `${host}:${adbPort}`;
            await this.adb.connectEndpoint(target);
            serial = target;
            break;
          } catch {
            // Try next host.
          }
        }
      }
      if (!serial) {
        try {
          const devs = await this.adb.listDevices(false);
          serial = devs.find((d) => d.state === "device")?.serial ?? null;
        } catch {
          serial = null;
        }
      }
      if (!serial) {
        throw new Error("未连接到手机：请输入完整连接口令 (dshbridge://...)、手机 IP:3089，或确保手机与电脑在同一局域网并开启 dsh-Go。");
      }
      if (serial !== this.activeSerial || !this.phoneClient) {
        await this.connectDevice(serial, bridgePort);
      }
      return this.pairWithCode(parsed.code);
    }

    const bareCode = normalizePairingCode(trimmed);
    if (bareCode) {
      return this.quickConnect(bareCode, preferredSerial);
    }

    // Direct host:port or ADB endpoint
    const { host, port, explicitPort } = parseHostPort(trimmed, this.config.bridgeRemotePort ?? 3089);
    if (explicitPort && port !== 5555) {
      return this.connectDirect(host, port);
    }

    // Try ADB endpoint (`ip:5555` or `ip`), and auto-fallback to direct `:3089` if ADB fails
    try {
      const out = await this.adb.connectEndpoint(trimmed);
      const target = explicitPort ? trimmed : `${host}:5555`;
      this.statusBanner = { level: "info", message: out || `已连接 ${target}` };
      await this.adb.listDevices(true);
      return this.connectDevice(target);
    } catch {
      return this.connectDirect(host, this.config.bridgeRemotePort ?? 3089);
    }
  }

  /** Consume a one-time pairing code and persist the reusable token indexed by `bridgeInstanceId`. */
  async pairWithCode(rawCode: string, clientName = `${hostname()} (DSH PC)`): Promise<BridgeSnapshotState> {
    if (!this.phoneClient || (!this.activeSerial && !this.activeHost)) {
      throw new Error("请先选择并连接一部 Android 设备");
    }
    const res = await this.phoneClient.pair(rawCode, clientName, process.platform);
    const health = await this.phoneClient.getHealth(5000);
    this.health = health;
    const hintHost = this.activeHost ?? health.selfCheck?.lanIps?.[0];
    const hintPort = this.activeBridgePort ?? health.bridgePort ?? (this.config.bridgeRemotePort ?? 3089);
    this.vault.set({
      bridgeInstanceId: res.bridgeInstanceId,
      deviceName: res.deviceName,
      clientId: res.clientId,
      clientToken: res.clientToken,
      createdAt: res.createdAt,
      expiresAt: res.expiresAt,
      lastUsedAt: Date.now(),
      ...(this.activeSerial ? { lastSerial: this.activeSerial } : {}),
      ...(hintHost ? { lastHost: hintHost } : {}),
      ...(hintPort ? { lastBridgePort: hintPort } : {}),
      ...(this.activeSerial?.includes(":") ? { lastAdbEndpoint: this.activeSerial } : {}),
    });
    await this.completeAuthorizedAttach(
      this.activeSerial ? { serial: this.activeSerial } : { host: this.activeHost!, bridgePort: hintPort },
      health,
      this.phoneClient
    );
    return this.getState();
  }

  /** Locally unpair and optionally revoke on the phone. */
  async unpairCurrent(revokeOnPhone = true, targetBridgeInstanceId?: string): Promise<BridgeSnapshotState> {
    const activeId = this.health?.bridgeInstanceId;
    const id = targetBridgeInstanceId || activeId;
    if (id && id !== activeId) {
      this.vault.remove(id);
      this.emitState();
      return this.getState();
    }

    if (id) {
      const entry = this.vault.get(id);
      if (revokeOnPhone && entry && this.phoneClient) {
        try {
          await this.phoneClient.revokeClient(entry.clientId);
        } catch {
          // Best-effort remote revoke.
        }
      }
      this.vault.remove(id);
    }

    this.latestPhoneTools = [];
    this.phoneLlmModels = [];
    this.emit("tools-updated", this.latestPhoneTools);
    this.emit("llm-updated", this.phoneLlmModels);

    if (!this.activeSerial && this.screenSession) {
      await this.screenSession.stop();
      this.screenSession = null;
      this.activeTransport = null;
    }

    this.phase = "needs-pairing";
    this.errorMessage = null;
    this.emitState();
    return this.getState();
  }

  async triggerPhoneShizukuWirelessAdb(port = 5555): Promise<{ ok: boolean; message: string }> {
    if (!this.phoneClient || this.phase !== "authorized") {
      throw new Error("需先授权连接手机端插件");
    }
    const res = await this.phoneClient.enableWirelessAdbViaShizuku(port);
    this.health = await this.phoneClient.getHealth(5000);
    this.emitState();
    return res;
  }

  async sendScreenControl(command: ScreenControlCommand): Promise<{ ok: boolean; code?: string; message?: string }> {
    if (!this.screenSession) {
      return { ok: false, code: "no_screen_session", message: "当前没有活跃的手机屏幕会话" };
    }
    return this.screenSession.sendControl(command);
  }

  async executePhoneTool(name: string, args: Record<string, unknown>, signal?: AbortSignal) {
    if (!this.phoneClient || this.phase !== "authorized") {
      return { ok: false, error: { code: "not_connected", message: "未连接到已授权的手机 dsh-Go" } };
    }
    return this.phoneClient.executeTool(name, args, { signal });
  }

  streamPhoneLlm(req: {
    provider?: string;
    model?: string;
    messages: Array<Record<string, unknown>>;
    system?: string;
    tools?: Array<Record<string, unknown>>;
    reasoningEffort?: string;
    maxTokens?: number;
    temperature?: number;
    signal?: AbortSignal;
  }): AsyncIterable<PhoneLlmStreamChunk> {
    if (!this.phoneClient || this.phase !== "authorized") {
      throw new Error("未连接到已授权的手机 dsh-Go");
    }
    const matched = req.model ? this.phoneLlmModels.find((m) => m.id === req.model) : undefined;
    return this.phoneClient.streamPhoneLlm({
      ...req,
      ...(matched?.provider && matched.provider !== "dsh-go-phone" && !req.provider ? { provider: matched.provider } : {}),
      ...(matched?.modelId ? { model: matched.modelId } : {}),
    });
  }

  async capturePhoneScreenshot(displayId?: number) {
    const targetDisplay = displayId ?? this.activeDisplayId;
    let imgBuf: Buffer;
    if (this.activeSerial) {
      imgBuf = await this.adb.captureScreenshotPng(this.activeSerial, targetDisplay);
    } else if (this.phoneClient && this.phase === "authorized") {
      imgBuf = await this.phoneClient.fetchBridgeScreenshotPng(targetDisplay);
    } else {
      throw new Error("未连接任何 Android 设备");
    }
    const info = detectImageMimeAndSize(imgBuf);
    const b64 = imgBuf.toString("base64");
    return {
      base64Png: b64,
      base64Data: b64,
      mimeType: info.mimeType,
      width: info.width,
      height: info.height,
      displayId: targetDisplay,
    };
  }

  async refreshPhoneSelfCheck(): Promise<void> {
    if (!this.phoneClient || this.phase !== "authorized") return;
    try {
      const res = await this.phoneClient.triggerSelfCheck(8000);
      const nextSelfCheck = (res as { selfCheck?: PhoneHealth["selfCheck"] })?.selfCheck;
      if (this.health && nextSelfCheck) {
        this.health = { ...this.health, selfCheck: nextSelfCheck };
      } else {
        this.health = await this.phoneClient.getHealth(5000);
      }
      this.emitState();
    } catch {
      // Non-fatal; keep latest health.
    }
  }

  async runAdbAction(action: "tap" | "swipe" | "text" | "keyevent" | "launch", params: Record<string, unknown>) {
    if (!this.activeSerial && (!this.phoneClient || this.phase !== "authorized")) {
      return { ok: false, code: "no_device", message: "未连接任何 Android 设备" };
    }
    return this.sendScreenControl({ type: "adb-action", action, params });
  }

  private async attemptAutoReconnect(): Promise<void> {
    if (this.autoReconnectInFlight || this.activeSerial || this.activeHost || this.phoneClient) return;
    this.autoReconnectInFlight = true;
    try {
      // 1. Prefer connected USB / active ADB devices
      try {
        const devs = await this.adb.listDevices(false);
        const ready = devs.find((d) => d.state === "device");
        if (ready) {
          await this.connectDevice(ready.serial);
          return;
        }
      } catch {
        // ADB binary absent or unavailable — proceed cleanly to direct reconnect.
      }

      // 2. Try saved TokenVault entries with remembered host:port silently
      const saved = this.vault.list();
      for (const entry of saved) {
        if (!entry.lastHost) continue;
        const ok = await this.trySilentConnectDirect(entry.lastHost, entry.lastBridgePort ?? 3089);
        if (ok) return;
      }

      // 3. Check any already-discovered LAN phones matching a saved vault entry
      const lanPhones = this.lanDiscovery.list();
      for (const phone of lanPhones) {
        if (!this.vault.get(phone.bridgeInstanceId)) continue;
        const ok = await this.trySilentConnectDirect(phone.lanIp, phone.bridgePort || 3089);
        if (ok) return;
      }
    } finally {
      this.autoReconnectInFlight = false;
    }
  }

  private async trySilentConnectDirect(host: string, port: number): Promise<boolean> {
    if (this.activeSerial || this.activeHost || this.phoneClient) return false;
    try {
      const probe = new PhoneBridgeClient(port, null, host);
      const health = await probe.getHealth(2000);
      const stored = this.vault.get(health.bridgeInstanceId);
      if (!stored) return false;
      const st = await this.connectDirect(host, port);
      return st.phase === "authorized";
    } catch {
      return false;
    }
  }

  private async completeAuthorizedAttach(
    target: { serial?: string; host?: string; bridgePort?: number },
    health: PhoneHealth,
    client: PhoneBridgeClient
  ): Promise<void> {
    await this.syncPhoneTools(client);
    await this.syncPhoneLlmModels(client);

    this.phase = "authorized";
    this.errorMessage = null;

    client.removeAllListeners("revoked");
    client.removeAllListeners("tools-changed");
    client.removeAllListeners("handoff");

    client.on("revoked", () => {
      if (this.health?.bridgeInstanceId) {
        this.vault.remove(this.health.bridgeInstanceId);
      }
      this.latestPhoneTools = [];
      this.phoneLlmModels = [];
      this.emit("tools-updated", this.latestPhoneTools);
      this.emit("llm-updated", this.phoneLlmModels);
      if (!this.activeSerial && this.screenSession) {
        void this.screenSession.stop();
        this.screenSession = null;
        this.activeTransport = null;
      }
      this.phase = "revoked";
      this.errorMessage = "手机端已撤销本机授权，连接已立即终止";
      this.statusBanner = { level: "warn", message: "手机端已撤销授权，请重新生成一次性配对码" };
      this.emitState();
    });

    client.on("tools-changed", () => {
      if (this.phase === "authorized" && this.phoneClient === client) {
        void this.syncPhoneTools(client).then(() => this.emitState());
      }
    });

    client.on("handoff", (msg: { reason?: string; at?: number }) => {
      this.handoffAlert = {
        reason: typeof msg.reason === "string" ? msg.reason : "手机端 AI 请求人工接管操作",
        at: typeof msg.at === "number" ? msg.at : Date.now(),
      };
      this.emitState();
    });

    client.connectEvents();
    await this.startScreenForSession(target);

    if (target.host && health.bridgeInstanceId) {
      this.vault.updateConnectionHint(health.bridgeInstanceId, {
        lastHost: target.host,
        lastBridgePort: target.bridgePort ?? health.bridgePort ?? 3089,
      });
    }

    this.startRttMonitor();
    this.emitState();
  }

  private async syncPhoneTools(client: PhoneBridgeClient): Promise<void> {
    const payload = await client.listTools();
    this.latestPhoneTools = Array.isArray(payload.tools) ? payload.tools : [];
    this.emit("tools-updated", this.latestPhoneTools);
  }

  private async syncPhoneLlmModels(client: PhoneBridgeClient): Promise<void> {
    try {
      const models = await client.listPhoneLlmModels();
      const normalized = (Array.isArray(models) ? models : [])
        .filter((m) => m && typeof m.id === "string" && m.id.length > 0)
        .map((m) => ({
          ...m,
          provider: m.provider || PHONE_LLM_PROVIDER_ID,
          name: m.name || m.id,
        }));
      this.phoneLlmModels = normalized.length > 0 ? normalized : [DEFAULT_PHONE_LLM_MODEL];
    } catch {
      this.phoneLlmModels = [DEFAULT_PHONE_LLM_MODEL];
    }
    this.emit("llm-updated", this.phoneLlmModels);
  }

  private findMatchingAdbSerial(host?: string): string | undefined {
    if (!existsSync(this.scrcpyServerPath)) return undefined;
    const cached = this.adb.getCachedDevices();
    if (cached.length === 0) {
      void this.adb.listDevices(false).catch(() => {});
    }
    const online = cached.filter((d) => d.state === "device");
    if (online.length === 0) return undefined;

    if (host) {
      const exact = online.find((d) => d.wlanIp === host || d.serial.startsWith(`${host}:`));
      if (exact) return exact.serial;

      const lanIps = this.health?.selfCheck?.lanIps ?? [];
      if (online.length === 1 && lanIps.includes(host)) {
        return online[0].serial;
      }
    }
    return undefined;
  }

  private async startScreenForSession(target: { serial?: string; host?: string; bridgePort?: number }): Promise<void> {
    const resolvedSerial = target.serial ?? this.findMatchingAdbSerial(target.host);
    if (resolvedSerial && this.screenSession && this.screenSession.serial === resolvedSerial) return;
    if (this.screenSession) {
      await this.screenSession.stop();
      this.screenSession = null;
    }

    if (resolvedSerial) {
      try {
        this.displays = await this.adb.listDisplays(resolvedSerial);
      } catch {
        this.displays = [];
      }
    } else {
      this.displays = [
        {
          id: 0,
          name: "主屏",
          width: 1080,
          height: 2400,
          isVirtual: false,
          isDshBackground: false,
        },
      ];
    }

    const session = new ScreenStreamSession({
      ...(resolvedSerial ? { adbManager: this.adb, serial: resolvedSerial } : {}),
      ...(this.phoneClient ? { phoneClient: this.phoneClient } : {}),
      preferShizuku: !resolvedSerial,
      shizukuStreamReady: this.health?.selfCheck?.shizukuStreamReady,
      scrcpyServerPath: this.scrcpyServerPath,
      displayId: this.activeDisplayId,
      initialControlMode: this.controlMode,
      initialQualityMode: this.qualityMode,
    });

    if (resolvedSerial) {
      const dev = this.adb.getCachedDevices().find((d) => d.serial === resolvedSerial);
      if (dev) session.adaptive.hintTransport(dev.transport);
    }

    this.activeTransport = session.activeTransport;

    session.on("frame", (pkt: VideoFramePacket) => {
      if ((pkt.kind === "snapshot" || pkt.kind === "scrcpy-config") && pkt.width > 0 && pkt.height > 0) {
        const primary = this.displays.find((d) => d.id === pkt.displayId);
        if (primary && (primary.width !== pkt.width || primary.height !== pkt.height)) {
          primary.width = pkt.width;
          primary.height = pkt.height;
        }
      }
      this.emit("frame", pkt);
    });
    session.on("transport-change", (transport: ScreenTransportKind | null) => {
      this.activeTransport = transport;
      this.emitState();
    });
    session.on("quality-change", (st: AdaptiveStreamState) => {
      this.lastStreamState = st;
      this.emitState();
    });
    session.on("control-mode-change", (m: ControlMode) => {
      this.controlMode = m;
      this.emitState();
    });
    session.on("status", (banner: { level: "info" | "warn" | "error"; message: string }) => {
      this.statusBanner = banner;
      this.emitState();
    });

    this.screenSession = session;
    await session.start();
    this.activeTransport = session.activeTransport;
  }

  private startRttMonitor(): void {
    if (this.rttTimer) clearInterval(this.rttTimer);
    this.rttTimer = setInterval(async () => {
      if (!this.phoneClient || !this.screenSession) return;
      try {
        const { rttMs, health } = await this.phoneClient.pingWithHealth(3000);
        const prevChecked = this.health?.selfCheck?.checkedAt ?? 0;
        const nextChecked = health?.selfCheck?.checkedAt ?? 0;
        if (health && (nextChecked !== prevChecked || !this.health)) {
          this.health = health;
          this.emitState();
        }
        this.screenSession.adaptive.recordTelemetry({ rttMs });
      } catch {
        this.screenSession?.adaptive.recordTelemetry({ rttMs: 350 });
      }
    }, 4000);
    this.rttTimer.unref?.();
  }

  async disconnectCurrent(reason?: string): Promise<void> {
    if (this.rttTimer) {
      clearInterval(this.rttTimer);
      this.rttTimer = null;
    }
    this.latestPhoneTools = [];
    this.phoneLlmModels = [];
    this.emit("tools-updated", this.latestPhoneTools);
    this.emit("llm-updated", this.phoneLlmModels);

    if (this.phoneClient) {
      this.phoneClient.close();
      this.phoneClient = null;
    }
    if (this.screenSession) {
      await this.screenSession.stop();
      this.screenSession = null;
    }
    this.activeSerial = null;
    this.activeHost = null;
    this.activeBridgePort = null;
    this.activeTransport = null;
    this.health = null;
    this.displays = [];
    this.handoffAlert = null;
    this.phase = "idle";
    this.errorMessage = reason ?? null;
    this.emitState();
  }

  private emitState(): void {
    this.emit("state", this.getState());
  }
}
