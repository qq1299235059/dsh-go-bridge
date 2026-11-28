import { EventEmitter } from "node:events";
import { existsSync } from "node:fs";
import { hostname } from "node:os";
import { join, resolve } from "node:path";
import {
  AdbManager,
  BridgeHttpError,
  LanDiscoveryListener,
  PhoneBridgeClient,
  ScreenStreamSession,
  TokenVault,
  parsePairUri,
  type AdbDeviceInfo,
  type AdaptiveStreamState,
  type ControlMode,
  type DisplayInfo,
  type EndpointMode,
  type LanDiscoveredPhone,
  type PhoneHealth,
  type QualityMode,
  type ScreenControlCommand,
  type VideoFramePacket,
} from "@dsh-go-bridge/core";
import { RemoteToolRegistrar, type BridgeToolHost, type SyncedProxyToolInfo } from "./remote-tool-registrar.js";
import { ReverseApiRelay, type ReverseApiRelayStatus } from "./reverse-api-relay.js";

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
  defaultEndpointMode?: EndpointMode;
  defaultControlMode?: ControlMode;
  defaultQualityMode?: QualityMode;
  toolPrefix?: string;
  toolInclude?: string[];
  toolExclude?: string[];
  enableReverseApiRelay?: boolean;
  autoConnect?: boolean;
  vaultPath?: string;
  scrcpyServerPath?: string;
  phonePluginTgzPath?: string;
}

export interface BridgeSnapshotState {
  phase: ConnectionPhase;
  errorMessage: string | null;
  activeSerial: string | null;
  devices: AdbDeviceInfo[];
  lanPhones: LanDiscoveredPhone[];
  health: PhoneHealth | null;
  displays: DisplayInfo[];
  activeDisplayId: number;
  endpointMode: EndpointMode;
  controlMode: ControlMode;
  streamState: AdaptiveStreamState;
  syncedTools: SyncedProxyToolInfo[];
  reverseRelay: ReverseApiRelayStatus;
  handoffAlert: { reason: string; at: number } | null;
  forwardedDshPort: number | null;
  forwardedBridgePort: number | null;
  scrcpyAvailable: boolean;
  phonePluginBundleAvailable: boolean;
  statusBanner: { level: "info" | "warn" | "error"; message: string } | null;
}

/**
 * Central PC-side bridge orchestrator connecting ADB, phone plugin authorization,
 * dual API endpoint switching (`pc` vs `phone`), reverse API relay, and adaptive screen streaming.
 */
export class PcBridgeController extends EventEmitter implements BridgeToolHost {
  readonly adb: AdbManager;
  readonly vault: TokenVault;
  readonly lanDiscovery: LanDiscoveryListener;
  readonly reverseRelay: ReverseApiRelay;
  readonly toolRegistrar: RemoteToolRegistrar;

  private readonly config: PcBridgeConfig;
  private readonly scrcpyServerPath: string;
  private readonly phonePluginTgzPath: string;

  private phase: ConnectionPhase = "idle";
  private errorMessage: string | null = null;
  private activeSerial: string | null = null;
  private phoneClient: PhoneBridgeClient | null = null;
  private screenSession: ScreenStreamSession | null = null;
  private health: PhoneHealth | null = null;
  private displays: DisplayInfo[] = [];
  private activeDisplayId = 0;
  private endpointMode: EndpointMode;
  private controlMode: ControlMode;
  private qualityMode: QualityMode;
  private forwardedBridgePort: number | null = null;
  private forwardedDshPort: number | null = null;
  private handoffAlert: { reason: string; at: number } | null = null;
  private statusBanner: { level: "info" | "warn" | "error"; message: string } | null = null;
  private rttTimer: NodeJS.Timeout | null = null;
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
    ctx: { inject?: (deps: string[], cb: (scoped: Record<string, unknown>) => void) => void; get?: (name: string) => unknown },
    config: PcBridgeConfig = {}
  ) {
    super();
    this.config = config;
    const pkgRoot = existsSync(join(import.meta.dirname, "..", "package.json"))
      ? resolve(import.meta.dirname, "..")
      : resolve(import.meta.dirname, "../..");
    this.scrcpyServerPath = config.scrcpyServerPath ?? join(pkgRoot, "resources", "scrcpy", "scrcpy-server.jar");
    this.phonePluginTgzPath = config.phonePluginTgzPath ?? join(pkgRoot, "resources", "phone-plugin", "dsh-plugin-go-bridge-phone.tgz");

    this.endpointMode = config.defaultEndpointMode ?? "pc";
    this.controlMode = config.defaultControlMode ?? "view-only";
    this.qualityMode = config.defaultQualityMode ?? "auto";

    this.adb = new AdbManager({ adbPath: config.adbPath });
    this.vault = new TokenVault({ filePath: config.vaultPath });
    this.lanDiscovery = new LanDiscoveryListener();
    this.reverseRelay = new ReverseApiRelay(ctx, 3091);
    this.toolRegistrar = new RemoteToolRegistrar(ctx, this, {
      prefix: config.toolPrefix ?? "dshgo__",
      include: config.toolInclude,
      exclude: config.toolExclude,
    });

    this.adb.on("devices", (devices: AdbDeviceInfo[]) => {
      this.emitState();
      if (this.config.autoConnect !== false && !this.activeSerial) {
        const ready = devices.find((d) => d.state === "device");
        if (ready) void this.connectDevice(ready.serial);
      }
      if (this.activeSerial && !devices.some((d) => d.serial === this.activeSerial && d.state === "device")) {
        void this.disconnectCurrent("设备已离线，等待重新连接…");
      }
    });

    this.lanDiscovery.on("change", () => this.emitState());
  }

  start(): void {
    this.toolRegistrar.attach();
    this.adb.startTracking(3500);
    this.lanDiscovery.start();
  }

  async stop(): Promise<void> {
    this.adb.stopTracking();
    this.lanDiscovery.stop();
    await this.disconnectCurrent();
    await this.reverseRelay.stop();
    this.toolRegistrar.dispose();
    await this.adb.cleanupAllTunnels();
  }

  getState(): BridgeSnapshotState {
    return {
      phase: this.phase,
      errorMessage: this.errorMessage,
      activeSerial: this.activeSerial,
      devices: this.adb.getCachedDevices(),
      lanPhones: this.lanDiscovery.list(),
      health: this.health,
      displays: this.displays,
      activeDisplayId: this.activeDisplayId,
      endpointMode: this.endpointMode,
      controlMode: this.controlMode,
      streamState: this.screenSession ? this.screenSession.adaptive.getState() : this.lastStreamState,
      syncedTools: this.toolRegistrar.getSyncedTools(),
      reverseRelay: this.reverseRelay.getStatus(),
      handoffAlert: this.handoffAlert,
      forwardedDshPort: this.forwardedDshPort,
      forwardedBridgePort: this.forwardedBridgePort,
      scrcpyAvailable: existsSync(this.scrcpyServerPath),
      phonePluginBundleAvailable: existsSync(this.phonePluginTgzPath),
      statusBanner: this.statusBanner,
    };
  }

  getStateSummary(): Record<string, unknown> {
    const s = this.getState();
    return {
      phase: s.phase,
      activeSerial: s.activeSerial,
      deviceName: s.health?.deviceName ?? null,
      endpointMode: s.endpointMode,
      controlMode: s.controlMode,
      qualityPreset: s.streamState.activePreset,
      rttMs: s.streamState.lastRttMs,
      activeDisplayId: s.activeDisplayId,
      displays: s.displays,
      syncedPhoneToolsCount: s.syncedTools.length,
      syncedPhoneTools: s.syncedTools.map((t) => t.proxyName),
      reverseRelayActive: s.reverseRelay.active,
      selfCheck: s.health?.selfCheck ?? null,
    };
  }

  getEndpointMode(): EndpointMode {
    return this.endpointMode;
  }

  async setEndpointMode(mode: EndpointMode): Promise<Record<string, unknown>> {
    this.endpointMode = mode;
    if (this.phase === "authorized" && this.phoneClient) {
      await this.syncToolsForCurrentMode();
    } else {
      this.toolRegistrar.clearDynamicTools();
      this.toolRegistrar.refreshSystemPrompt();
    }
    this.emitState();
    return {
      ok: true,
      endpointMode: this.endpointMode,
      syncedToolsCount: this.toolRegistrar.getSyncedTools().length,
    };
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
    this.toolRegistrar.refreshSystemPrompt();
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

  /** Connect to an ADB device, forward phone bridge port, and auto-auth if a persistent token exists. */
  async connectDevice(serial: string, remoteBridgePort = this.config.bridgeRemotePort ?? 3089): Promise<BridgeSnapshotState> {
    await this.disconnectCurrent();
    this.activeSerial = serial;
    this.phase = "connecting";
    this.errorMessage = null;
    this.statusBanner = null;
    this.emitState();

    try {
      const fwd = await this.adb.forwardPort(serial, remoteBridgePort);
      this.forwardedBridgePort = fwd.localPort;
      const client = new PhoneBridgeClient(fwd.localPort);
      this.phoneClient = client;

      let health: PhoneHealth;
      try {
        health = await client.getHealth(5000);
      } catch {
        this.phase = "plugin-missing";
        this.errorMessage = "未检测到手机端 dsh-plugin-go-bridge-phone 插件（请先启动手机 dsh-Go 并安装桥接插件）";
        await this.startScreenForDevice(serial);
        this.emitState();
        return this.getState();
      }

      this.health = health;
      const stored = this.vault.get(health.bridgeInstanceId);
      if (stored) {
        client.setToken(stored.clientToken);
        try {
          await this.completeAuthorizedAttach(serial, health, client);
          this.vault.markUsed(health.bridgeInstanceId, serial);
          return this.getState();
        } catch (err) {
          if (err instanceof BridgeHttpError && err.status === 401) {
            this.vault.remove(health.bridgeInstanceId);
            this.phase = "revoked";
            this.errorMessage = "手机端已撤销该电脑授权，请输入新的一次性配对码重新授权";
            await this.startScreenForDevice(serial);
            this.emitState();
            return this.getState();
          }
          throw err;
        }
      }

      this.phase = "needs-pairing";
      await this.startScreenForDevice(serial);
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
   * Zero-friction quick connect: accepts `dshbridge://pair?...`, a bare 8-char code,
   * or a remote/wireless `ip:port` endpoint.
   */
  async quickConnect(input: string, preferredSerial?: string): Promise<BridgeSnapshotState> {
    const parsed = parsePairUri(input);
    if (parsed) {
      let serial = preferredSerial || this.activeSerial;
      // If URI carries wireless/VPN hosts & no USB device selected, connect ADB over TCP automatically.
      if (!serial && parsed.hosts.length > 0) {
        const port = parsed.adbPort ?? 5555;
        for (const host of parsed.hosts) {
          try {
            const target = `${host}:${port}`;
            await this.adb.connectEndpoint(target);
            serial = target;
            break;
          } catch {
            // Try next host candidate (LAN -> Tailscale/VPN).
          }
        }
      }
      if (!serial) {
        const devs = await this.adb.listDevices(false);
        serial = devs.find((d) => d.state === "device")?.serial ?? null;
      }
      if (!serial) {
        throw new Error("未找到可用的 ADB 设备。请先插入 USB、连接同一 Wi-Fi 并用 Shizuku 开启无线 ADB，或输入远端 ADB 地址。");
      }
      if (serial !== this.activeSerial || !this.phoneClient) {
        await this.connectDevice(serial, parsed.bridgePort ?? this.config.bridgeRemotePort ?? 3089);
      }
      return this.pairWithCode(parsed.code);
    }

    // Otherwise treat as wireless/cross-network ADB endpoint (`ip:port`)
    const out = await this.adb.connectEndpoint(input);
    const target = input.includes(":") ? input.trim() : `${input.trim()}:5555`;
    this.statusBanner = { level: "info", message: out || `已连接 ${target}` };
    await this.adb.listDevices(true);
    return this.connectDevice(target);
  }

  /** Consume a one-time pairing code and persist the reusable token indexed by `bridgeInstanceId`. */
  async pairWithCode(rawCode: string, clientName = `${hostname()} (DSH PC)`): Promise<BridgeSnapshotState> {
    if (!this.activeSerial || !this.phoneClient) {
      throw new Error("请先选择并连接一部 Android 设备");
    }
    const res = await this.phoneClient.pair(rawCode, clientName, process.platform);
    this.vault.set({
      bridgeInstanceId: res.bridgeInstanceId,
      deviceName: res.deviceName,
      clientId: res.clientId,
      clientToken: res.clientToken,
      createdAt: res.createdAt,
      expiresAt: res.expiresAt,
      lastUsedAt: Date.now(),
      lastSerial: this.activeSerial,
    });
    const health = await this.phoneClient.getHealth(5000);
    this.health = health;
    await this.completeAuthorizedAttach(this.activeSerial, health, this.phoneClient);
    return this.getState();
  }

  /** Locally unpair and optionally revoke on the phone. */
  async unpairCurrent(revokeOnPhone = true): Promise<BridgeSnapshotState> {
    const id = this.health?.bridgeInstanceId;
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
    this.toolRegistrar.clearDynamicTools();
    await this.setReverseApiRelayEnabled(false);
    this.phase = "needs-pairing";
    this.errorMessage = null;
    this.emitState();
    return this.getState();
  }

  async setReverseApiRelayEnabled(enabled: boolean): Promise<ReverseApiRelayStatus> {
    if (!enabled) {
      await this.reverseRelay.stop();
      if (this.activeSerial) {
        await this.adb.removeReverse(this.activeSerial, 3091);
      }
      this.emitState();
      return this.reverseRelay.getStatus();
    }
    if (!this.activeSerial || this.phase !== "authorized") {
      throw new Error("请先完成手机授权配对后再开启反向 PC API 共享");
    }
    const started = await this.reverseRelay.start();
    await this.adb.reversePort(this.activeSerial, started.remotePort, started.localPort);
    this.statusBanner = {
      level: "info",
      message: `已通过 adb reverse 向手机共享 PC 模型接入点（手机端填写 http://127.0.0.1:${started.remotePort}/v1，撤销授权即失效）`,
    };
    this.emitState();
    return this.reverseRelay.getStatus();
  }

  async pushPhonePluginToDevice(serial = this.activeSerial): Promise<{ remotePath: string; installCommand: string }> {
    if (!serial) throw new Error("请先连接一部 Android 设备");
    if (!existsSync(this.phonePluginTgzPath)) {
      throw new Error("尚未生成手机端插件包，请先在项目根目录运行 `pnpm pack:plugins`");
    }
    const remotePath = "/sdcard/Download/dsh-plugin-go-bridge-phone.tgz";
    await this.adb.pushFile(serial, this.phonePluginTgzPath, remotePath);
    return {
      remotePath,
      installCommand: `dsh plugin add ${remotePath}`,
    };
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

  async sendPhoneChat(input: { sessionId?: string; prompt: string }) {
    if (!this.phoneClient || this.phase !== "authorized") {
      throw new Error("未连接到已授权的手机 dsh-Go");
    }
    return this.phoneClient.sendPhonePrompt(input);
  }

  async listPhoneSessions() {
    if (!this.phoneClient || this.phase !== "authorized") return [];
    const res = await this.phoneClient.listPhoneSessions();
    return res.sessions;
  }

  async capturePhoneScreenshot(displayId?: number) {
    if (!this.activeSerial) throw new Error("未连接任何 Android 设备");
    const targetDisplay = displayId ?? this.activeDisplayId;
    const png = await this.adb.captureScreenshotPng(this.activeSerial, targetDisplay);
    const width = png.byteLength >= 24 ? png.readUInt32BE(16) : 0;
    const height = png.byteLength >= 24 ? png.readUInt32BE(20) : 0;
    return {
      base64Png: png.toString("base64"),
      width,
      height,
      displayId: targetDisplay,
    };
  }

  async runAdbAction(action: "tap" | "swipe" | "text" | "keyevent" | "launch", params: Record<string, unknown>) {
    if (!this.activeSerial) {
      return { ok: false, code: "no_device", message: "未连接任何 Android 设备" };
    }
    const res = await this.sendScreenControl({ type: "adb-action", action, params });
    return res;
  }

  private async completeAuthorizedAttach(serial: string, health: PhoneHealth, client: PhoneBridgeClient): Promise<void> {
    if (health.dshPort) {
      const dshFwd = await this.adb.forwardPort(serial, health.dshPort);
      this.forwardedDshPort = dshFwd.localPort;
    }

    // Verify persistent token is genuinely accepted before marking authorized
    await this.syncToolsForCurrentMode();
    this.phase = "authorized";
    this.errorMessage = null;

    client.removeAllListeners("revoked");
    client.removeAllListeners("tools-changed");
    client.removeAllListeners("handoff");

    client.on("revoked", () => {
      if (this.health?.bridgeInstanceId) {
        this.vault.remove(this.health.bridgeInstanceId);
      }
      this.toolRegistrar.clearDynamicTools();
      void this.setReverseApiRelayEnabled(false);
      this.phase = "revoked";
      this.errorMessage = "手机端已撤销本机授权，连接已立即终止";
      this.statusBanner = { level: "warn", message: "手机端已撤销授权，请重新生成一次性配对码" };
      this.emitState();
    });

    client.on("tools-changed", () => {
      if (this.phase === "authorized") {
        void this.syncToolsForCurrentMode().then(() => this.emitState());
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
    await this.startScreenForDevice(serial);

    if (this.config.enableReverseApiRelay) {
      try {
        await this.setReverseApiRelayEnabled(true);
      } catch {
        // Optional feature; keep primary flow running.
      }
    }

    this.startRttMonitor();
    this.emitState();
  }

  private async syncToolsForCurrentMode(): Promise<void> {
    if (!this.phoneClient) {
      this.toolRegistrar.clearDynamicTools();
      return;
    }
    if (this.endpointMode === "pc") {
      const payload = await this.phoneClient.listTools();
      this.toolRegistrar.syncPhoneTools(payload.tools, true);
    } else {
      // Still verify token via listTools/clients when attaching in phone mode
      await this.phoneClient.listClients();
      this.toolRegistrar.syncPhoneTools([], false);
    }
  }

  private async startScreenForDevice(serial: string): Promise<void> {
    if (this.screenSession && this.screenSession.serial === serial) return;
    if (this.screenSession) {
      await this.screenSession.stop();
      this.screenSession = null;
    }

    try {
      this.displays = await this.adb.listDisplays(serial);
    } catch {
      this.displays = [];
    }

    const session = new ScreenStreamSession({
      adbManager: this.adb,
      serial,
      scrcpyServerPath: this.scrcpyServerPath,
      displayId: this.activeDisplayId,
      initialControlMode: this.controlMode,
      initialQualityMode: this.qualityMode,
    });

    const dev = this.adb.getCachedDevices().find((d) => d.serial === serial);
    if (dev) session.adaptive.hintTransport(dev.transport);

    session.on("frame", (pkt: VideoFramePacket) => this.emit("frame", pkt));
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
  }

  private startRttMonitor(): void {
    if (this.rttTimer) clearInterval(this.rttTimer);
    this.rttTimer = setInterval(async () => {
      if (!this.phoneClient || !this.screenSession) return;
      try {
        const rtt = await this.phoneClient.pingRttMs(2500);
        this.screenSession.adaptive.recordTelemetry({ rttMs: rtt });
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
    this.toolRegistrar.clearDynamicTools();
    if (this.phoneClient) {
      this.phoneClient.close();
      this.phoneClient = null;
    }
    if (this.screenSession) {
      await this.screenSession.stop();
      this.screenSession = null;
    }
    if (this.activeSerial) {
      await this.adb.removeReverse(this.activeSerial, 3091);
    }
    this.activeSerial = null;
    this.health = null;
    this.displays = [];
    this.forwardedBridgePort = null;
    this.forwardedDshPort = null;
    this.handoffAlert = null;
    this.phase = "idle";
    this.errorMessage = reason ?? null;
    this.emitState();
  }

  private emitState(): void {
    this.emit("state", this.getState());
  }
}
