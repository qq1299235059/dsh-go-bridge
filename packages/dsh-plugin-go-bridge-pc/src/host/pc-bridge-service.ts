import { EventEmitter } from "node:events";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import {
  AdbManager,
  AuthVault,
  BridgeClient,
  ConnectionSupervisor,
  SCRCPY_QUALITY_PROFILES,
  ScrcpyEngine,
  detectImageMimeAndSize,
  normalizeQualityPreset,
  type AdbDeviceInfo,
  type ControlMode,
  type DisplayInfo,
  type PhoneHealth,
  type PhoneLlmModelInfo,
  type PhoneLlmStreamChunk,
  type PhoneToolDefinition,
  type QualityPreset,
  type QualityProfile,
  type ScreenControlCommand,
  type ScreenTransportKind,
  type SupervisorState,
  type ToolScopeMode,
  type VideoFramePacket,
} from "@dsh-go-bridge/core";
import { DEFAULT_PHONE_LLM_MODEL, type PhoneLlmHost } from "./phone-llm-adapter.js";
import {
  filterAndProjectPhoneTools,
  type BridgeToolHost,
  type SyncedProxyToolInfo,
} from "./reliable-tool-bus.js";

export interface PcBridgeConfig {
  adbPath?: string;
  bridgeRemotePort?: number;
  defaultToolScope?: ToolScopeMode;
  defaultControlMode?: ControlMode;
  defaultQuality?: QualityPreset;
  /** Legacy alias supported for smooth config migration. */
  defaultQualityMode?: string;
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
  lastWlanIp?: string;
  lastWirelessEndpoint?: string;
}

export interface BridgeSnapshotState {
  state: SupervisorState;
  errorMessage: string | null;
  statusDetail: string | null;
  activeSerial: string | null;
  activeLinkTransport: "usb" | "wireless" | "remote" | null;
  activeScreenTransport: ScreenTransportKind | null;
  localBridgePort: number | null;
  devices: AdbDeviceInfo[];
  health: PhoneHealth | null;
  displays: DisplayInfo[];
  activeDisplayId: number;
  toolScope: ToolScopeMode;
  controlMode: ControlMode;
  qualityPreset: QualityPreset;
  qualityProfile: QualityProfile;
  rttMs: number | null;
  syncedTools: SyncedProxyToolInfo[];
  phoneLlmModels: PhoneLlmModelInfo[];
  handoffAlert: { reason: string; at: number } | null;
  displayFallbackAlert: { reason: string; at: number } | null;
  scrcpyAvailable: boolean;
  pairedDevices: PairedDeviceSummary[];
}

interface BridgePrefsFile {
  v: 2;
  toolScope: ToolScopeMode;
  qualityPreset?: QualityPreset;
}

/**
 * Clean v2 PC bridge service orchestrating:
 * - `ConnectionSupervisor` (single ADB + forward + mDNS state machine)
 * - `ScrcpyEngine` (pure H.264 scrcpy v3.2 over ADB, locked to physical main screen by default)
 * - `PhoneLlmHost` & `BridgeToolHost` interfaces for `ReliableToolBus` and `PhoneLlmAdapter`
 */
export class PcBridgeService extends EventEmitter implements BridgeToolHost, PhoneLlmHost {
  readonly adb: AdbManager;
  readonly vault: AuthVault;
  readonly supervisor: ConnectionSupervisor;

  private readonly config: PcBridgeConfig;
  private readonly scrcpyServerPath: string;
  private readonly prefsPath: string;

  private scrcpyEngine: ScrcpyEngine | null = null;
  private displays: DisplayInfo[] = [];
  private activeDisplayId = 0;
  private toolScope: ToolScopeMode;
  private controlMode: ControlMode;
  private qualityPreset: QualityPreset;
  private latestPhoneTools: PhoneToolDefinition[] = [];
  private phoneLlmModels: PhoneLlmModelInfo[] = [];
  private handoffAlert: { reason: string; at: number } | null = null;
  private displayFallbackAlert: { reason: string; at: number } | null = null;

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
    this.vault = new AuthVault({ filePath: config.vaultPath });
    this.prefsPath = config.prefsPath ?? join(dirname(this.vault.filePath), "prefs.json");

    const loadedPrefs = this.loadPrefs();
    this.toolScope = loadedPrefs?.toolScope ?? config.defaultToolScope ?? "phone-only";
    this.controlMode = config.defaultControlMode ?? "view-only";
    this.qualityPreset = normalizeQualityPreset(
      loadedPrefs?.qualityPreset ?? config.defaultQuality ?? config.defaultQualityMode,
      "balanced"
    );

    this.supervisor = new ConnectionSupervisor({
      adb: this.adb,
      vault: this.vault,
      remoteBridgePort: config.bridgeRemotePort ?? 3089,
    });

    this.supervisor.on("snapshot", () => this.emitState());
    this.supervisor.on("ready", ({ serial, transport, client }: { serial: string; transport: "usb" | "wireless" | "remote"; client: BridgeClient }) => {
      void this.onSupervisorReady(serial, transport, client);
    });
    this.supervisor.on("disconnected", () => {
      void this.stopScrcpy();
    });
    this.supervisor.on("revoked", () => {
      this.latestPhoneTools = [];
      this.phoneLlmModels = [];
      void this.stopScrcpy();
      this.emit("tools-updated", this.latestPhoneTools);
      this.emit("llm-updated", this.phoneLlmModels);
      this.emitState();
    });
    this.supervisor.on("tools-changed", () => {
      void this.syncPhoneCapabilities();
    });
    this.supervisor.on("handoff", (msg: { reason?: string; at?: number }) => {
      this.handoffAlert = {
        reason: typeof msg?.reason === "string" ? msg.reason : "手机端请求人工接管",
        at: typeof msg?.at === "number" ? msg.at : Date.now(),
      };
      this.emitState();
    });
  }

  private loadPrefs(): Partial<BridgePrefsFile> | null {
    if (!existsSync(this.prefsPath)) return null;
    try {
      const raw = JSON.parse(readFileSync(this.prefsPath, "utf8")) as Partial<BridgePrefsFile>;
      return {
        ...(raw?.toolScope === "collaborate" || raw?.toolScope === "phone-only" ? { toolScope: raw.toolScope } : {}),
        ...(raw?.qualityPreset ? { qualityPreset: normalizeQualityPreset(raw.qualityPreset) } : {}),
      };
    } catch {
      return null;
    }
  }

  private savePrefs(): void {
    try {
      mkdirSync(dirname(this.prefsPath), { recursive: true });
      const tmp = `${this.prefsPath}.${process.pid}.${Date.now()}.tmp`;
      const payload: BridgePrefsFile = {
        v: 2,
        toolScope: this.toolScope,
        qualityPreset: this.qualityPreset,
      };
      writeFileSync(tmp, JSON.stringify(payload, null, 2) + "\n", "utf8");
      renameSync(tmp, this.prefsPath);
    } catch {
      // Best-effort persistence.
    }
  }

  start(): void {
    if (this.config.autoConnect !== false) {
      this.supervisor.start();
    }
  }

  async stop(): Promise<void> {
    await this.stopScrcpy();
    await this.supervisor.stop();
  }

  getSupervisorState(): SupervisorState {
    return this.supervisor.state;
  }

  isAuthorized(): boolean {
    return this.supervisor.state === "ready" && this.supervisor.client !== null;
  }

  waitUntilReady(timeoutMs = 8000): Promise<BridgeClient> {
    return this.supervisor.waitUntilReady(timeoutMs);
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
    this.savePrefs();
    this.emit("tool-scope-change", scope);
    this.emitState();
    return this.toolScope;
  }

  getControlMode(): ControlMode {
    return this.controlMode;
  }

  setControlMode(mode: ControlMode): ControlMode {
    this.controlMode = mode;
    if (mode === "takeover") {
      this.handoffAlert = null;
    }
    this.scrcpyEngine?.setControlMode(mode);
    this.emitState();
    return this.controlMode;
  }

  async setQualityPreset(preset: QualityPreset): Promise<QualityProfile> {
    const normalized = normalizeQualityPreset(preset, this.qualityPreset);
    this.qualityPreset = normalized;
    this.savePrefs();
    if (this.scrcpyEngine) {
      await this.scrcpyEngine.setQuality(normalized);
    }
    this.emitState();
    return SCRCPY_QUALITY_PROFILES[this.qualityPreset];
  }

  async setActiveDisplay(displayId: number): Promise<void> {
    const target = Number.isInteger(displayId) && displayId >= 0 ? displayId : 0;
    this.activeDisplayId = target;
    this.displayFallbackAlert = null;
    if (this.scrcpyEngine) {
      await this.scrcpyEngine.setDisplayId(target);
    }
    this.emitState();
  }

  requestKeyframe(): void {
    this.scrcpyEngine?.requestKeyframe();
  }

  getCachedScrcpyFrames(): {
    config: Extract<VideoFramePacket, { kind: "scrcpy-config" }> | null;
    keyframe: Extract<VideoFramePacket, { kind: "scrcpy-frame" }> | null;
  } {
    return {
      config: this.scrcpyEngine?.getCachedConfig() ?? null,
      keyframe: this.scrcpyEngine?.getCachedKeyframe() ?? null,
    };
  }

  async pairUsbDevice(serial?: string, enableWireless = true): Promise<BridgeSnapshotState> {
    await this.supervisor.pairUsbDevice(serial, { enableWireless });
    return this.getState();
  }

  async pairWirelessOneStep(
    pairAddress: string,
    pairingCode: string,
    connectAddress?: string
  ): Promise<BridgeSnapshotState> {
    await this.supervisor.pairWirelessOneStep(pairAddress, pairingCode, { connectAddress });
    return this.getState();
  }

  async triggerReconnect(): Promise<BridgeSnapshotState> {
    await this.supervisor.refreshDiscovery();
    await this.supervisor.triggerReconnect();
    if (this.supervisor.serial) {
      await this.refreshDisplays();
    }
    return this.getState();
  }

  async unpair(options: { revokeOnPhone?: boolean; bridgeInstanceId?: string } = {}): Promise<BridgeSnapshotState> {
    await this.supervisor.unpair(options);
    if (this.supervisor.state === "unpaired") {
      this.latestPhoneTools = [];
      this.phoneLlmModels = [];
      this.displays = [];
      this.activeDisplayId = 0;
      this.emit("tools-updated", this.latestPhoneTools);
      this.emit("llm-updated", this.phoneLlmModels);
    }
    this.emitState();
    return this.getState();
  }

  async refreshDisplays(): Promise<DisplayInfo[]> {
    const serial = this.supervisor.serial;
    if (!serial) return [];
    try {
      this.displays = await this.adb.listDisplays(serial);
    } catch {
      this.displays = [];
    }
    this.emitState();
    return this.displays;
  }

  async sendScreenControl(command: ScreenControlCommand): Promise<{ ok: boolean; code?: string; message?: string }> {
    if (!this.scrcpyEngine) {
      return { ok: false, code: "no_screen_session", message: "当前没有活跃的手机投屏会话" };
    }
    return this.scrcpyEngine.sendHumanControl(command);
  }

  /** Agent ADB action: NEVER gated by human `view-only` panel mode. */
  async runAdbAction(
    action: "tap" | "swipe" | "text" | "keyevent" | "launch",
    params: Record<string, unknown>
  ): Promise<{ ok: boolean; code?: string; message?: string; output?: string }> {
    const serial = this.supervisor.serial;
    if (!serial) {
      return { ok: false, code: "not_connected", message: "当前未连接手机设备" };
    }
    const output = await this.adb.runInputCommand(serial, action, params, this.activeDisplayId);
    return { ok: true, output: output.trim() };
  }

  async executePhoneTool(
    name: string,
    args: Record<string, unknown>,
    options: { signal?: AbortSignal; idempotent?: boolean } = {}
  ) {
    const client = await this.waitUntilReady(8000);
    return client.executeTool(name, args, {
      signal: options.signal,
      idempotent: options.idempotent,
    });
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
    const client = this.supervisor.client;
    if (!client) {
      throw new Error("未连接到已授权的手机 dsh-Go");
    }
    const matched = req.model ? this.phoneLlmModels.find((m) => m.id === req.model) : undefined;
    return client.streamPhoneLlm({
      ...req,
      ...(matched?.provider && matched.provider !== "dsh-go-phone" && !req.provider ? { provider: matched.provider } : {}),
      ...(matched?.modelId ? { model: matched.modelId } : {}),
    });
  }

  async capturePhoneScreenshot(displayId?: number) {
    const serial = this.supervisor.serial;
    if (!serial) {
      throw new Error("未连接任何 Android 设备");
    }
    const targetDisplay = displayId ?? this.activeDisplayId;
    const imgBuf = await this.adb.captureScreenshotPng(serial, targetDisplay);
    const info = detectImageMimeAndSize(imgBuf);
    const b64 = imgBuf.toString("base64");
    return {
      base64Png: b64,
      base64Data: b64,
      mimeType: info.mimeType || "image/png",
      width: info.width,
      height: info.height,
      displayId: targetDisplay,
    };
  }

  getState(): BridgeSnapshotState {
    const snap = this.supervisor.getSnapshot();
    const syncedTools =
      snap.state === "ready" || (snap.state === "connecting" && this.latestPhoneTools.length > 0)
        ? filterAndProjectPhoneTools(this.latestPhoneTools, this.getToolOptions()).map((x) => x.info)
        : [];

    const pairedDevices: PairedDeviceSummary[] = snap.pairedDevices.map((entry) => ({
      bridgeInstanceId: entry.bridgeInstanceId,
      deviceName: entry.deviceName,
      lastUsedAt: entry.lastUsedAt,
      ...(entry.lastSerial ? { lastSerial: entry.lastSerial } : {}),
      ...(entry.lastWlanIp ? { lastWlanIp: entry.lastWlanIp } : {}),
      ...(entry.lastWirelessEndpoint ? { lastWirelessEndpoint: entry.lastWirelessEndpoint } : {}),
    }));

    return {
      state: snap.state,
      errorMessage: snap.errorMessage,
      statusDetail: snap.statusDetail,
      activeSerial: snap.activeSerial,
      activeLinkTransport: snap.activeTransport,
      activeScreenTransport: this.scrcpyEngine ? "adb-scrcpy" : null,
      localBridgePort: snap.localBridgePort,
      devices: snap.devices,
      health: snap.health,
      displays: this.displays,
      activeDisplayId: this.activeDisplayId,
      toolScope: this.toolScope,
      controlMode: this.controlMode,
      qualityPreset: this.qualityPreset,
      qualityProfile: SCRCPY_QUALITY_PROFILES[this.qualityPreset],
      rttMs: snap.lastRttMs,
      syncedTools,
      phoneLlmModels: this.isAuthorized() ? this.getPhoneLlmModels() : [],
      handoffAlert: this.handoffAlert,
      displayFallbackAlert: this.displayFallbackAlert,
      scrcpyAvailable: existsSync(this.scrcpyServerPath),
      pairedDevices,
    };
  }

  getStateSummary(): Record<string, unknown> {
    const s = this.getState();
    return {
      state: s.state,
      activeSerial: s.activeSerial,
      activeLinkTransport: s.activeLinkTransport,
      activeScreenTransport: s.activeScreenTransport,
      deviceName: s.health?.deviceName ?? null,
      toolScope: s.toolScope,
      controlMode: s.controlMode,
      qualityPreset: s.qualityPreset,
      rttMs: s.rttMs,
      activeDisplayId: s.activeDisplayId,
      displays: s.displays,
      syncedPhoneToolsCount: s.syncedTools.length,
      syncedPhoneTools: s.syncedTools.map((t) => t.proxyName),
      phoneLlmModelsCount: s.phoneLlmModels.length,
    };
  }

  private async onSupervisorReady(serial: string, transport: "usb" | "wireless" | "remote", client: BridgeClient): Promise<void> {
    await this.syncPhoneCapabilities(client);
    await this.refreshDisplays();

    // Default physical main display = 0
    this.activeDisplayId = 0;

    // Auto-select 60fps over USB if user never customized quality, or respect saved preset
    if (!this.loadPrefs()?.qualityPreset) {
      this.qualityPreset = transport === "usb" ? "high" : "balanced";
    }

    await this.startScrcpy(serial);
    this.emitState();
  }

  private async syncPhoneCapabilities(client = this.supervisor.client): Promise<void> {
    if (!client) return;
    try {
      const { tools } = await client.listTools();
      this.latestPhoneTools = Array.isArray(tools) ? tools : [];
      this.emit("tools-updated", this.latestPhoneTools);
    } catch {
      // Keep existing tools on transient error.
    }

    try {
      const models = await client.listPhoneLlmModels();
      this.phoneLlmModels = models.length > 0 ? models : [DEFAULT_PHONE_LLM_MODEL];
    } catch {
      this.phoneLlmModels = [DEFAULT_PHONE_LLM_MODEL];
    }
    this.emit("llm-updated", this.phoneLlmModels);
    this.emitState();
  }

  private async startScrcpy(serial: string): Promise<void> {
    await this.stopScrcpy();
    if (!existsSync(this.scrcpyServerPath)) {
      this.emitState();
      return;
    }

    const engine = new ScrcpyEngine({
      adbManager: this.adb,
      serial,
      scrcpyServerPath: this.scrcpyServerPath,
      displayId: this.activeDisplayId,
      initialControlMode: this.controlMode,
      initialQuality: this.qualityPreset,
    });
    this.scrcpyEngine = engine;

    engine.on("frame", (pkt: VideoFramePacket) => {
      this.emit("frame", pkt);
    });
    engine.on("display-change", (id: number) => {
      this.activeDisplayId = id;
      this.emitState();
    });
    engine.on("display-fallback", (evt: { reason: string }) => {
      this.displayFallbackAlert = { reason: evt.reason, at: Date.now() };
      this.emitState();
    });
    engine.on("control-mode-change", (mode: ControlMode) => {
      this.controlMode = mode;
      this.emitState();
    });

    await engine.start();
    this.emitState();
  }

  private async stopScrcpy(): Promise<void> {
    const cur = this.scrcpyEngine;
    this.scrcpyEngine = null;
    if (cur) {
      cur.removeAllListeners();
      await cur.stop();
    }
  }

  private emitState(): void {
    this.emit("state", this.getState());
  }
}

export { PcBridgeService as PcBridgeController };
