import { createHash } from "node:crypto";
import { EventEmitter } from "node:events";
import { createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import tls from "node:tls";
import {
  AdbManager,
  AuthVault,
  BridgeClient,
  ConnectionSupervisor,
  SCRCPY_QUALITY_PROFILES,
  ScrcpyEngine,
  detectImageMimeAndSize,
  normalizeAudioOutputMode,
  normalizeQualityPreset,
  type AdbDeviceInfo,
  type AudioOutputMode,
  type AudioStreamState,
  type ControlMode,
  type DisplayInfo,
  type PhoneHealth,
  type PhoneLlmModelInfo,
  type PhoneLlmStreamChunk,
  type PhoneSkillDocument,
  type PhoneSkillResourceDoc,
  type PhoneSkillSummary,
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
  sanitizeLosslessJson,
  type BridgeToolHost,
  type SyncedProxyToolInfo,
} from "./reliable-tool-bus.js";

const SCRCPY_VERSION = "3.2";
const SCRCPY_DOWNLOAD_URL = `https://github.com/Genymobile/scrcpy/releases/download/v${SCRCPY_VERSION}/scrcpy-server-v${SCRCPY_VERSION}`;
const SCRCPY_EXPECTED_SHA256 = "627804f320545668fb9f4074887e857517a5e8f814536f333a22e354516607d2";
const SCRCPY_FIRST_FRAME_TIMEOUT_MS = 8000;
const SNAPSHOT_FALLBACK_INTERVAL_MS = 850;

function getProxyUrlFromEnv(): string {
  return process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY || process.env.http_proxy || "";
}

async function downloadFileWithOptionalProxy(urlStr: string, destPath: string, timeoutMs = 12_000, redirects = 5): Promise<void> {
  const proxyRaw = getProxyUrlFromEnv();
  if (!proxyRaw) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error("下载超时")), timeoutMs);
    timer.unref?.();
    try {
      const res = await fetch(urlStr, { redirect: "follow", signal: controller.signal });
      if (!res.ok || !res.body) {
        throw new Error(`HTTP ${res.status}`);
      }
      await pipeline(res.body as unknown as NodeJS.ReadableStream, createWriteStream(destPath));
    } finally {
      clearTimeout(timer);
    }
    return;
  }

  const target = new URL(urlStr);
  const proxy = new URL(proxyRaw);

  await new Promise<void>((resolveDone, rejectDone) => {
    const timer = setTimeout(() => {
      rejectDone(new Error("代理下载超时"));
    }, timeoutMs);
    timer.unref?.();

    const finishOk = () => {
      clearTimeout(timer);
      resolveDone();
    };
    const finishErr = (err: Error) => {
      clearTimeout(timer);
      rejectDone(err);
    };

    const connectReq = http.request({
      host: proxy.hostname,
      port: Number(proxy.port) || 8080,
      method: "CONNECT",
      path: `${target.hostname}:${target.port || 443}`,
      headers: { Host: `${target.hostname}:${target.port || 443}` },
    });

    connectReq.on("connect", (res, socket) => {
      if (res.statusCode !== 200) {
        socket.destroy();
        finishErr(new Error(`Proxy CONNECT HTTP ${res.statusCode}`));
        return;
      }
      const req = https.request(
        {
          host: target.hostname,
          port: Number(target.port) || 443,
          path: target.pathname + target.search,
          method: "GET",
          agent: false,
          createConnection: () => tls.connect({ socket, servername: target.hostname }),
          headers: {
            Host: target.host,
            "User-Agent": "dsh-go-bridge/2.0",
          },
        },
        (incoming) => {
          const status = incoming.statusCode || 0;
          if (status >= 300 && status < 400 && incoming.headers.location && redirects > 0) {
            incoming.resume();
            const nextUrl = new URL(incoming.headers.location, urlStr).toString();
            clearTimeout(timer);
            downloadFileWithOptionalProxy(nextUrl, destPath, timeoutMs, redirects - 1).then(resolveDone, rejectDone);
            return;
          }
          if (status < 200 || status >= 300) {
            incoming.resume();
            finishErr(new Error(`HTTP ${status}`));
            return;
          }
          pipeline(incoming, createWriteStream(destPath)).then(finishOk, finishErr);
        }
      );
      req.on("error", finishErr);
      req.end();
    });
    connectReq.on("error", finishErr);
    connectReq.end();
  });
}

export interface PcBridgeConfig {
  adbPath?: string;
  bridgeRemotePort?: number;
  defaultToolScope?: ToolScopeMode;
  defaultControlMode?: ControlMode;
  defaultQuality?: QualityPreset;
  defaultAudioMode?: AudioOutputMode;
  /** Legacy alias supported for smooth config migration. */
  defaultQualityMode?: string;
  toolPrefix?: string;
  toolInclude?: string[];
  toolExclude?: string[];
  autoConnect?: boolean;
  autoDownloadScrcpy?: boolean;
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
  audioMode: AudioOutputMode;
  audioState: AudioStreamState;
  audioError: string | null;
  rttMs: number | null;
  syncedTools: SyncedProxyToolInfo[];
  phoneLlmModels: PhoneLlmModelInfo[];
  handoffAlert: { reason: string; at: number } | null;
  displayFallbackAlert: { reason: string; at: number } | null;
  scrcpyAvailable: boolean;
  scrcpyServerPath: string;
  scrcpyAvailableReason: string | null;
  screenStarted: boolean;
  screenError: string | null;
  pairedDevices: PairedDeviceSummary[];
}

interface BridgePrefsFile {
  v: 2;
  toolScope: ToolScopeMode;
  qualityPreset?: QualityPreset;
  audioMode?: AudioOutputMode;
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
  private scrcpyServerPath: string;
  private readonly prefsPath: string;

  private scrcpyEngine: ScrcpyEngine | null = null;
  private scrcpyAvailableReason: string | null = null;
  private screenStarted = false;
  private screenError: string | null = null;
  private firstFrameTimer: ReturnType<typeof setTimeout> | null = null;
  private snapshotFallbackTimer: ReturnType<typeof setTimeout> | null = null;
  private snapshotFallbackActive = false;
  private snapshotFallbackSeq = 0;
  private lastSnapshotFrame: Extract<VideoFramePacket, { kind: "snapshot" }> | null = null;
  private scrcpyDownloadPromise: Promise<boolean> | null = null;
  private displays: DisplayInfo[] = [];
  private activeDisplayId = 0;
  private toolScope: ToolScopeMode;
  private controlMode: ControlMode;
  private qualityPreset: QualityPreset;
  private audioMode: AudioOutputMode;
  private audioState: AudioStreamState = "off";
  private audioError: string | null = null;
  private latestPhoneTools: PhoneToolDefinition[] = [];
  private latestPhoneSkills: PhoneSkillSummary[] = [];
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
    const userCacheJar = join(homedir(), ".dsh-go-bridge", `scrcpy-server-v${SCRCPY_VERSION}.jar`);
    const candidates = config.scrcpyServerPath
      ? [config.scrcpyServerPath]
      : [
          join(pkgRoot, "resources", "scrcpy", "scrcpy-server.jar"),
          resolve(import.meta.dirname, "..", "resources", "scrcpy", "scrcpy-server.jar"),
          resolve(import.meta.dirname, "..", "..", "resources", "scrcpy", "scrcpy-server.jar"),
          userCacheJar,
        ];
    this.scrcpyServerPath = candidates.find((p) => existsSync(p)) ?? candidates[0];
    if (!existsSync(this.scrcpyServerPath)) {
      this.scrcpyAvailableReason = `缺少 scrcpy-server.jar（预期路径：${this.scrcpyServerPath}）`;
    }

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
    this.audioMode = normalizeAudioOutputMode(
      loadedPrefs?.audioMode ?? config.defaultAudioMode,
      "phone-only"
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
      this.latestPhoneSkills = [];
      this.phoneLlmModels = [];
      void this.stopScrcpy();
      this.emit("tools-updated", this.latestPhoneTools);
      this.emit("skills-updated", this.latestPhoneSkills);
      this.emit("llm-updated", this.phoneLlmModels);
      this.emitState();
    });
    this.supervisor.on("tools-changed", () => {
      void this.syncPhoneCapabilities();
    });
    this.supervisor.on("skills-changed", () => {
      void this.syncPhoneSkills();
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
        ...(raw?.audioMode ? { audioMode: normalizeAudioOutputMode(raw.audioMode) } : {}),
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
        audioMode: this.audioMode,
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

  getPhoneSkills(): PhoneSkillSummary[] {
    return this.latestPhoneSkills.map((s) => ({
      ...s,
      ...(s.resourceFiles ? { resourceFiles: [...s.resourceFiles] } : {}),
    }));
  }

  async getPhoneSkillDocument(name: string): Promise<PhoneSkillDocument | null> {
    const client = this.supervisor.client;
    if (!client) return null;
    try {
      return await client.getSkill(name);
    } catch {
      return null;
    }
  }

  async readPhoneSkillResource(skillName: string, relPath: string): Promise<PhoneSkillResourceDoc> {
    const client = await this.waitUntilReady(8000);
    return client.readSkillResource(skillName, relPath);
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

  getAudioMode(): AudioOutputMode {
    return this.audioMode;
  }

  async setAudioMode(mode: AudioOutputMode): Promise<AudioOutputMode> {
    const normalized = normalizeAudioOutputMode(mode, this.audioMode);
    this.audioMode = normalized;
    this.savePrefs();
    if (this.scrcpyEngine) {
      await this.scrcpyEngine.setAudioMode(normalized);
      const cur = this.scrcpyEngine.currentAudioState;
      this.audioState = cur.state;
      this.audioError = cur.error;
    } else {
      this.audioState = "off";
      this.audioError = null;
    }
    this.emitState();
    return this.audioMode;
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
    snapshot: Extract<VideoFramePacket, { kind: "snapshot" }> | null;
  } {
    return {
      config: this.scrcpyEngine?.getCachedConfig() ?? null,
      keyframe: this.scrcpyEngine?.getCachedKeyframe() ?? null,
      snapshot: this.snapshotFallbackActive ? this.lastSnapshotFrame : null,
    };
  }

  async retryScreenStream(): Promise<BridgeSnapshotState> {
    const serial = this.supervisor.serial;
    if (!serial) {
      return this.triggerReconnect();
    }
    await this.startScrcpy(serial);
    return this.getState();
  }

  async endPhoneRun(options: { sessionId?: string; runId?: string; completion?: string } = {}): Promise<{
    ok: boolean;
    ended?: boolean;
    reason?: string;
  }> {
    const client = this.supervisor.client;
    if (!client) {
      return { ok: true, ended: false, reason: "not_connected" };
    }
    try {
      return await client.endPhoneRun(options);
    } catch (err) {
      return { ok: false, ended: false, reason: err instanceof Error ? err.message : String(err) };
    }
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

  async connect(): Promise<BridgeSnapshotState> {
    await this.supervisor.refreshDiscovery();
    await this.supervisor.connect();
    if (this.supervisor.serial) {
      await this.refreshDisplays();
    }
    return this.getState();
  }

  async disconnect(): Promise<BridgeSnapshotState> {
    await this.endPhoneRun({ completion: "other" }).catch(() => undefined);
    await this.stopScrcpy();
    await this.supervisor.disconnect();
    this.emitState();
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
      this.latestPhoneSkills = [];
      this.phoneLlmModels = [];
      this.displays = [];
      this.activeDisplayId = 0;
      this.emit("tools-updated", this.latestPhoneTools);
      this.emit("skills-updated", this.latestPhoneSkills);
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
    if (this.scrcpyEngine) {
      return this.scrcpyEngine.sendHumanControl(command);
    }
    if (this.snapshotFallbackActive) {
      if (this.controlMode !== "takeover") {
        return { ok: false, code: "view_only", message: "当前为仅查看模式，请先开启「接管」(Ctrl+Shift+T)" };
      }
      const serial = this.supervisor.serial;
      if (!serial) {
        return { ok: false, code: "not_connected", message: "当前未连接手机设备" };
      }
      if (command.type === "touch-up") {
        await this.adb.runInputCommand(serial, "tap", { x: command.x, y: command.y }, this.activeDisplayId);
        return { ok: true };
      }
      if (command.type === "key") {
        await this.adb.runInputCommand(serial, "keyevent", { keyCode: command.keyCode }, this.activeDisplayId);
        return { ok: true };
      }
      if (command.type === "text") {
        await this.adb.runInputCommand(serial, "text", { text: command.text }, this.activeDisplayId);
        return { ok: true };
      }
      return { ok: true };
    }
    return { ok: false, code: "no_screen_session", message: "当前没有活跃的手机投屏会话" };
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
    options: { signal?: AbortSignal; idempotent?: boolean; sessionId?: string; runId?: string } = {}
  ) {
    const client = await this.waitUntilReady(8000);
    return client.executeTool(name, args, {
      signal: options.signal,
      idempotent: options.idempotent,
      sessionId: options.sessionId,
      runId: options.runId,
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

    const scrcpyAvailable = existsSync(this.scrcpyServerPath);
    const activeScreenTransport: ScreenTransportKind | null = this.scrcpyEngine
      ? "adb-scrcpy"
      : this.snapshotFallbackActive
        ? "adb-snapshot"
        : null;

    return sanitizeLosslessJson<BridgeSnapshotState>({
      state: snap.state,
      errorMessage: snap.errorMessage,
      statusDetail: this.screenError && snap.state === "ready" ? this.screenError : snap.statusDetail,
      activeSerial: snap.activeSerial,
      activeLinkTransport: snap.activeTransport,
      activeScreenTransport,
      localBridgePort: snap.localBridgePort,
      devices: snap.devices,
      health: snap.health,
      displays: this.displays,
      activeDisplayId: this.activeDisplayId,
      toolScope: this.toolScope,
      controlMode: this.controlMode,
      qualityPreset: this.qualityPreset,
      qualityProfile: SCRCPY_QUALITY_PROFILES[this.qualityPreset],
      audioMode: this.audioMode,
      audioState: this.audioState,
      audioError: this.audioError,
      rttMs: snap.lastRttMs,
      syncedTools,
      phoneLlmModels: this.isAuthorized() ? this.getPhoneLlmModels() : [],
      handoffAlert: this.handoffAlert,
      displayFallbackAlert: this.displayFallbackAlert,
      scrcpyAvailable,
      scrcpyServerPath: this.scrcpyServerPath,
      scrcpyAvailableReason: scrcpyAvailable ? null : this.scrcpyAvailableReason || `缺少 scrcpy-server.jar（${this.scrcpyServerPath}）`,
      screenStarted: this.screenStarted,
      screenError: this.screenError,
      pairedDevices,
    });
  }

  getStateSummary(): Record<string, unknown> {
    const s = this.getState();
    return sanitizeLosslessJson({
      state: s.state,
      activeSerial: s.activeSerial,
      activeLinkTransport: s.activeLinkTransport,
      activeScreenTransport: s.activeScreenTransport,
      deviceName: s.health?.deviceName ?? null,
      toolScope: s.toolScope,
      controlMode: s.controlMode,
      qualityPreset: s.qualityPreset,
      audioMode: s.audioMode,
      audioState: s.audioState,
      audioError: s.audioError,
      rttMs: s.rttMs,
      activeDisplayId: s.activeDisplayId,
      displays: s.displays,
      scrcpyAvailable: s.scrcpyAvailable,
      scrcpyServerPath: s.scrcpyServerPath,
      scrcpyAvailableReason: s.scrcpyAvailableReason,
      screenStarted: s.screenStarted,
      screenError: s.screenError,
      syncedPhoneToolsCount: s.syncedTools.length,
      syncedPhoneTools: s.syncedTools.map((t) => t.proxyName),
      syncedPhoneSkillsCount: this.latestPhoneSkills.length,
      syncedPhoneSkills: this.latestPhoneSkills.map((sk) => sk.name),
      phoneLlmModelsCount: s.phoneLlmModels.length,
    });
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

  private async syncPhoneSkills(client = this.supervisor.client): Promise<void> {
    if (!client) return;
    try {
      const { skills } = await client.listSkills();
      this.latestPhoneSkills = Array.isArray(skills) ? skills : [];
      this.emit("skills-updated", this.latestPhoneSkills);
    } catch {
      // Older phone plugin without /bridge/v1/skills -> gracefully keep empty list.
    }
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

    await this.syncPhoneSkills(client);

    try {
      const models = await client.listPhoneLlmModels();
      this.phoneLlmModels = models.length > 0 ? models : [DEFAULT_PHONE_LLM_MODEL];
    } catch {
      this.phoneLlmModels = [DEFAULT_PHONE_LLM_MODEL];
    }
    this.emit("llm-updated", this.phoneLlmModels);
    this.emitState();
  }

  private async ensureScrcpyServerJar(): Promise<boolean> {
    if (existsSync(this.scrcpyServerPath)) {
      this.scrcpyAvailableReason = null;
      return true;
    }

    const userCacheJar = join(homedir(), ".dsh-go-bridge", `scrcpy-server-v${SCRCPY_VERSION}.jar`);
    if (!this.config.scrcpyServerPath && existsSync(userCacheJar)) {
      this.scrcpyServerPath = userCacheJar;
      this.scrcpyAvailableReason = null;
      return true;
    }

    if (this.config.autoDownloadScrcpy === false) {
      this.scrcpyAvailableReason = `缺少内置 scrcpy-server.jar（预期路径：${this.scrcpyServerPath}），且已禁用自动下载`;
      return false;
    }

    if (this.scrcpyDownloadPromise) {
      return this.scrcpyDownloadPromise;
    }

    this.scrcpyDownloadPromise = (async () => {
      const targetPath = userCacheJar;
      const tmpPath = `${targetPath}.${process.pid}.tmp`;
      try {
        mkdirSync(dirname(targetPath), { recursive: true });
        await downloadFileWithOptionalProxy(SCRCPY_DOWNLOAD_URL, tmpPath, 12_000);
        const hash = createHash("sha256").update(readFileSync(tmpPath)).digest("hex");
        if (hash !== SCRCPY_EXPECTED_SHA256) {
          throw new Error(`SHA-256 校验不匹配（${hash.slice(0, 12)}）`);
        }
        renameSync(tmpPath, targetPath);
        this.scrcpyServerPath = targetPath;
        this.scrcpyAvailableReason = null;
        return true;
      } catch (err) {
        rmSync(tmpPath, { force: true });
        const detail = err instanceof Error ? err.message : String(err);
        this.scrcpyAvailableReason = `缺少 scrcpy-server.jar（${this.scrcpyServerPath}），自动下载失败：${detail}`;
        return false;
      } finally {
        this.scrcpyDownloadPromise = null;
      }
    })();

    return this.scrcpyDownloadPromise;
  }

  private clearFirstFrameTimer(): void {
    if (this.firstFrameTimer) {
      clearTimeout(this.firstFrameTimer);
      this.firstFrameTimer = null;
    }
  }

  private stopSnapshotFallback(): void {
    this.snapshotFallbackActive = false;
    this.snapshotFallbackSeq += 1;
    this.lastSnapshotFrame = null;
    if (this.snapshotFallbackTimer) {
      clearTimeout(this.snapshotFallbackTimer);
      this.snapshotFallbackTimer = null;
    }
  }

  private startSnapshotFallback(serial: string, reason: string): void {
    this.stopSnapshotFallback();
    this.snapshotFallbackActive = true;
    this.screenError = reason;
    const seq = ++this.snapshotFallbackSeq;

    const tick = async () => {
      if (!this.snapshotFallbackActive || seq !== this.snapshotFallbackSeq) return;
      if (this.supervisor.serial !== serial) {
        this.stopSnapshotFallback();
        return;
      }
      try {
        const imgBuf = await this.adb.captureScreenshotPng(serial, this.activeDisplayId);
        if (!this.snapshotFallbackActive || seq !== this.snapshotFallbackSeq) return;
        const info = detectImageMimeAndSize(imgBuf);
        const pkt: Extract<VideoFramePacket, { kind: "snapshot" }> = {
          kind: "snapshot",
          mimeType: (info.mimeType === "image/jpeg" || info.mimeType === "image/webp" ? info.mimeType : "image/png"),
          width: info.width,
          height: info.height,
          displayId: this.activeDisplayId,
          data: new Uint8Array(imgBuf.buffer, imgBuf.byteOffset, imgBuf.byteLength),
        };
        this.lastSnapshotFrame = pkt;
        if (!this.screenStarted) {
          this.screenStarted = true;
          this.emitState();
        }
        this.emit("frame", pkt);
      } catch {
        // Keep trying while fallback is active.
      } finally {
        if (this.snapshotFallbackActive && seq === this.snapshotFallbackSeq) {
          this.snapshotFallbackTimer = setTimeout(() => void tick(), SNAPSHOT_FALLBACK_INTERVAL_MS);
          this.snapshotFallbackTimer.unref?.();
        }
      }
    };

    this.emitState();
    void tick();
  }

  private async startScrcpy(serial: string): Promise<void> {
    await this.stopScrcpy();
    this.screenStarted = false;
    this.screenError = null;

    const jarReady = await this.ensureScrcpyServerJar();
    if (!jarReady) {
      const reason =
        this.scrcpyAvailableReason ||
        `缺少 scrcpy-server.jar（预期路径：${this.scrcpyServerPath}），已降级为 ADB 静帧模式`;
      this.startSnapshotFallback(serial, reason);
      return;
    }

    const engine = new ScrcpyEngine({
      adbManager: this.adb,
      serial,
      scrcpyServerPath: this.scrcpyServerPath,
      displayId: this.activeDisplayId,
      initialControlMode: this.controlMode,
      initialQuality: this.qualityPreset,
      initialAudioMode: this.audioMode,
    });
    this.scrcpyEngine = engine;

    engine.on("frame", (pkt: VideoFramePacket) => {
      if (pkt.kind === "scrcpy-config" || pkt.kind === "scrcpy-frame") {
        this.clearFirstFrameTimer();
        if (this.snapshotFallbackActive) {
          this.stopSnapshotFallback();
        }
        if (!this.screenStarted || this.screenError !== null) {
          this.screenStarted = true;
          this.screenError = null;
          this.emitState();
        }
      }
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
    engine.on("audio-change", (evt: { mode: AudioOutputMode; state: AudioStreamState; error: string | null }) => {
      this.audioMode = evt.mode;
      this.audioState = evt.state;
      this.audioError = evt.error;
      this.emitState();
    });
    engine.on("error", (err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err);
      this.screenError = `硬件投屏异常：${msg}`;
      this.emitState();
    });

    this.clearFirstFrameTimer();
    this.firstFrameTimer = setTimeout(() => {
      this.firstFrameTimer = null;
      if (this.scrcpyEngine === engine && !this.screenStarted) {
        const reason = "硬件投屏启动超时（8 秒内未收到 H.264 视频帧），已切换为显式 ADB 静帧模式，可随时点击「重试硬件投屏」";
        void this.stopScrcpy().then(() => {
          if (this.supervisor.serial === serial) {
            this.startSnapshotFallback(serial, reason);
          }
        });
      }
    }, SCRCPY_FIRST_FRAME_TIMEOUT_MS);
    this.firstFrameTimer.unref?.();

    try {
      await engine.start();
      this.emitState();
    } catch (err) {
      this.clearFirstFrameTimer();
      const msg = err instanceof Error ? err.message : String(err);
      if (this.scrcpyEngine === engine) {
        this.scrcpyEngine = null;
      }
      engine.removeAllListeners();
      await engine.stop().catch(() => undefined);
      this.startSnapshotFallback(serial, `硬件投屏启动失败：${msg}（已切换为显式 ADB 静帧模式）`);
    }
  }

  private async stopScrcpy(): Promise<void> {
    this.clearFirstFrameTimer();
    this.stopSnapshotFallback();
    this.screenStarted = false;
    this.audioState = "off";
    this.audioError = null;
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
