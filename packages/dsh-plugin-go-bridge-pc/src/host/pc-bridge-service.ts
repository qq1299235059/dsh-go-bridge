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
  LanScreenEngine,
  MultiDeviceManager,
  PhoneBeaconReceiver,
  SCRCPY_QUALITY_PROFILES,
  ScrcpyEngine,
  detectImageMimeAndSize,
  getLocalLanIpv4Addresses,
  normalizeAudioOutputMode,
  normalizeQualityPreset,
  slugifyDeviceName,
  type AdbDeviceInfo,
  type AudioOutputMode,
  type AudioStreamState,
  type ConnectedDeviceSummary,
  type ControlMode,
  type ControlTransportKind,
  type DisplayInfo,
  type EnsureAdbReadyResult,
  type MirrorContentBlock,
  type MirrorStreamEvent,
  type PhoneAdbStatus,
  type PhoneHealth,
  type PhoneSkillDocument,
  type PhoneSkillResourceDoc,
  type PhoneSkillSummary,
  type PhoneToolDefinition,
  type QualityPreset,
  type QualityProfile,
  type ReceivedBeaconEvent,
  type ScreenControlCommand,
  type ScreenLinkState,
  type ScreenTransportKind,
  type SupervisorState,
  type ToolScopeMode,
  type VideoFramePacket,
} from "@dsh-go-bridge/core";
import {
  filterAndProjectPhoneTools,
  sanitizeLosslessJson,
  type BridgeToolHost,
  type SyncedProxyToolInfo,
} from "./reliable-tool-bus.js";

const SCRCPY_VERSION = "3.3.3";
const SCRCPY_DOWNLOAD_URL = `https://github.com/Genymobile/scrcpy/releases/download/v${SCRCPY_VERSION}/scrcpy-server-v${SCRCPY_VERSION}`;
const SCRCPY_EXPECTED_SHA256 = "7e70323ba7f259649dd4acce97ac4fefbae8102b2c6d91e2e7be613fd5354be0";
const SCRCPY_FIRST_FRAME_TIMEOUT_MS = 10000;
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
  beaconPort?: number;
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

export interface MirrorSessionBinding {
  pcSessionId: string;
  deviceId: string;
  phoneSessionId?: string;
  updatedAt: number;
}

export interface DeviceToolBucket {
  deviceId: string;
  deviceName: string;
  deviceSlug: string;
  tools: PhoneToolDefinition[];
}

export interface DeviceSkillBucket {
  deviceId: string;
  deviceName: string;
  deviceSlug: string;
  skills: PhoneSkillSummary[];
}

export interface BridgeSnapshotState {
  state: SupervisorState;
  controlState: SupervisorState;
  screenState: ScreenLinkState;
  activeDeviceId: string | null;
  connectedDevices: ConnectedDeviceSummary[];
  errorMessage: string | null;
  statusDetail: string | null;
  activeSerial: string | null;
  activeLinkTransport: ControlTransportKind | null;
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
 * Multi-device v2 PC bridge service orchestrating:
 * - `MultiDeviceManager`: concurrent ADB forward tunnels + BridgeClients for 1..N paired phones
 * - `ScrcpyEngine`: pure H.264 scrcpy v3.2 + 4-mode PCM audio for the currently active screen device
 * - Strictly device-isolated tools, skills, Subagents, and 1:1 mirrored phone sessions
 */
export class PcBridgeService extends EventEmitter implements BridgeToolHost {
  readonly adb: AdbManager;
  readonly vault: AuthVault;
  readonly manager: MultiDeviceManager;
  /** Back-compat alias pointing to `manager`. */
  readonly supervisor: MultiDeviceManager;

  private readonly config: PcBridgeConfig;
  private scrcpyServerPath: string;
  private bridgeDexJarPath: string;
  private readonly prefsPath: string;
  private readonly mirrorBindingsPath: string;
  private readonly beaconReceiver: PhoneBeaconReceiver;

  private scrcpyEngine: ScrcpyEngine | LanScreenEngine | null = null;
  private activeScreenKind: "phone-lan-scrcpy" | "adb-scrcpy" | null = null;
  private scrcpyDeviceId: string | null = null;
  private scrcpySerial: string | null = null;
  private scrcpyAvailableReason: string | null = null;
  private screenStarted = false;
  private screenError: string | null = null;
  private firstFrameTimer: ReturnType<typeof setTimeout> | null = null;
  private snapshotFallbackTimer: ReturnType<typeof setTimeout> | null = null;
  private snapshotFallbackActive = false;
  private snapshotFallbackSeq = 0;
  private lastSnapshotFrame: Extract<VideoFramePacket, { kind: "snapshot" }> | null = null;
  private scrcpyDownloadPromise: Promise<boolean> | null = null;

  // Per-device state buckets keyed by `deviceId` (`bridgeInstanceId`)
  private readonly deviceTools = new Map<string, PhoneToolDefinition[]>();
  private readonly deviceSkills = new Map<string, PhoneSkillSummary[]>();
  private readonly deviceDisplays = new Map<string, DisplayInfo[]>();
  private readonly deviceActiveDisplayId = new Map<string, number>();
  private readonly deviceHandoffAlerts = new Map<string, { reason: string; at: number }>();
  private readonly mirrorBindings = new Map<string, MirrorSessionBinding>();
  private readonly screenWantedDevices = new Set<string>();
  private readonly startScreenInFlight = new Map<
    string,
    Promise<{ state: BridgeSnapshotState; adbResult: EnsureAdbReadyResult }>
  >();

  private toolScope: ToolScopeMode;
  private controlMode: ControlMode;
  private qualityPreset: QualityPreset;
  private audioMode: AudioOutputMode;
  private audioState: AudioStreamState = "off";
  private audioError: string | null = null;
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
    const bridgeDexCandidates = [
      join(pkgRoot, "resources", "scrcpy", "dsh-scrcpy-tcp-bridge.jar"),
      resolve(import.meta.dirname, "..", "resources", "scrcpy", "dsh-scrcpy-tcp-bridge.jar"),
      resolve(import.meta.dirname, "..", "..", "resources", "scrcpy", "dsh-scrcpy-tcp-bridge.jar"),
    ];
    this.bridgeDexJarPath = bridgeDexCandidates.find((p) => existsSync(p)) ?? bridgeDexCandidates[0];
    if (!existsSync(this.scrcpyServerPath)) {
      this.scrcpyAvailableReason = `缺少 scrcpy-server.jar（预期路径：${this.scrcpyServerPath}）`;
    }

    this.adb = new AdbManager({ adbPath: config.adbPath });
    this.vault = new AuthVault({ filePath: config.vaultPath });
    this.prefsPath = config.prefsPath ?? join(dirname(this.vault.filePath), "prefs.json");
    this.mirrorBindingsPath = join(dirname(this.prefsPath), "mirror-bindings.json");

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
    this.loadMirrorBindings();

    this.beaconReceiver = new PhoneBeaconReceiver({ preferredPort: config.beaconPort ?? 3091 });
    this.manager = new MultiDeviceManager({
      adb: this.adb,
      vault: this.vault,
      remoteBridgePort: config.bridgeRemotePort ?? 3089,
      getBeaconTarget: () => {
        const port = this.beaconReceiver.port;
        if (!port) return null;
        const hosts = getLocalLanIpv4Addresses();
        return hosts.length > 0 ? { hosts, port } : null;
      },
    });
    this.supervisor = this.manager;

    this.beaconReceiver.on("beacon", ({ beacon, remoteAddress }: ReceivedBeaconEvent) => {
      void this.manager.handlePhoneBeacon(beacon, remoteAddress).catch(() => {
        // Ignore transient beacon errors.
      });
    });

    this.manager.on("snapshot", () => this.emitState());
    this.manager.on(
      "ready",
      ({
        deviceId,
        serial,
        transport,
        client,
      }: {
        deviceId: string;
        serial: string | null;
        transport: ControlTransportKind;
        client: BridgeClient;
      }) => {
        void this.onDeviceReady(deviceId, serial, transport, client);
      }
    );
    this.manager.on(
      "adb-status-changed",
      ({ deviceId, adbStatus }: { deviceId: string; adbStatus: PhoneAdbStatus }) => {
        if (
          deviceId === this.manager.getActiveDeviceId() &&
          adbStatus?.wirelessEnabled &&
          adbStatus.port &&
          !this.screenStarted
        ) {
          const slot = this.manager.getSlot(deviceId);
          if (this.screenWantedDevices.has(deviceId) || slot?.screenState === "adb-required") {
            void this.startScreen(deviceId, { allowUiFallback: false }).catch(() => {});
          }
        }
      }
    );
    this.manager.on("disconnected", ({ deviceId }: { deviceId: string }) => {
      if (this.scrcpyDeviceId === deviceId) {
        void this.stopScrcpy();
      }
      this.emitState();
    });
    this.manager.on("revoked", ({ deviceId }: { deviceId: string }) => {
      this.deviceTools.delete(deviceId);
      this.deviceSkills.delete(deviceId);
      this.deviceDisplays.delete(deviceId);
      this.deviceActiveDisplayId.delete(deviceId);
      this.deviceHandoffAlerts.delete(deviceId);
      if (this.scrcpyDeviceId === deviceId) {
        void this.stopScrcpy();
      }
      this.emit("tools-updated", this.getPhoneTools());
      this.emit("skills-updated", this.getPhoneSkills());
      this.emit("device-revoked", { deviceId });
      this.emitState();
    });
    this.manager.on("tools-changed", ({ deviceId }: { deviceId: string }) => {
      const client = this.manager.getClient(deviceId);
      if (client) void this.syncDeviceTools(deviceId, client);
    });
    this.manager.on("skills-changed", ({ deviceId }: { deviceId: string }) => {
      const client = this.manager.getClient(deviceId);
      if (client) void this.syncDeviceSkills(deviceId, client);
    });
    this.manager.on("handoff", ({ deviceId, reason, at }: { deviceId: string; reason?: string; at?: number }) => {
      this.deviceHandoffAlerts.set(deviceId, {
        reason: typeof reason === "string" ? reason : "手机端请求人工接管",
        at: typeof at === "number" ? at : Date.now(),
      });
      this.emitState();
    });
    this.manager.on("active-device-changed", ({ deviceId }: { deviceId: string }) => {
      void this.onActiveDeviceSwitched(deviceId);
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

  private loadMirrorBindings(): void {
    if (!existsSync(this.mirrorBindingsPath)) return;
    try {
      const raw = JSON.parse(readFileSync(this.mirrorBindingsPath, "utf8")) as {
        bindings?: Record<string, MirrorSessionBinding>;
      };
      if (raw?.bindings && typeof raw.bindings === "object") {
        for (const [k, v] of Object.entries(raw.bindings)) {
          if (v && typeof v.deviceId === "string" && v.deviceId) {
            this.mirrorBindings.set(k, {
              pcSessionId: k,
              deviceId: v.deviceId,
              ...(typeof v.phoneSessionId === "string" ? { phoneSessionId: v.phoneSessionId } : {}),
              updatedAt: typeof v.updatedAt === "number" ? v.updatedAt : Date.now(),
            });
          }
        }
      }
    } catch {
      // Ignore corrupt cache.
    }
  }

  private saveMirrorBindings(): void {
    try {
      mkdirSync(dirname(this.mirrorBindingsPath), { recursive: true });
      const bindings: Record<string, MirrorSessionBinding> = {};
      for (const [k, v] of this.mirrorBindings.entries()) {
        bindings[k] = v;
      }
      const tmp = `${this.mirrorBindingsPath}.${process.pid}.${Date.now()}.tmp`;
      writeFileSync(tmp, JSON.stringify({ v: 1, bindings }, null, 2) + "\n", "utf8");
      renameSync(tmp, this.mirrorBindingsPath);
    } catch {
      // Best-effort persistence.
    }
  }

  start(): void {
    void this.beaconReceiver
      .start()
      .then((port) => {
        const hosts = getLocalLanIpv4Addresses();
        if (hosts.length > 0 && port > 0) {
          for (const slot of this.manager.listSlots()) {
            const client = this.manager.getClient(slot.deviceId);
            if (client) {
              void client.registerPcBeaconTarget({ hosts, port }).catch(() => {});
            }
          }
        }
      })
      .catch(() => {
        // Non-fatal if UDP bind is blocked; PC-side dynamic port scan still works.
      });
    if (this.config.autoConnect !== false) {
      this.manager.start();
    }
  }

  async stop(): Promise<void> {
    this.beaconReceiver.stop();
    await this.stopScrcpy();
    await this.manager.stop();
  }

  getActiveDeviceId(): string | null {
    return this.manager.getActiveDeviceId();
  }

  getSupervisorState(): SupervisorState {
    return this.manager.state;
  }

  isAuthorized(deviceSelector?: string): boolean {
    const id = this.resolveDeviceId(deviceSelector);
    if (!id) return false;
    return this.manager.getClient(id) !== null;
  }

  resolveDeviceId(selector?: string): string | null {
    if (!selector || !selector.trim()) {
      return this.manager.getActiveDeviceId();
    }
    const clean = selector.trim();
    const list = this.computeConnectedDeviceSummaries();
    const exactId = list.find((d) => d.deviceId === clean);
    if (exactId) return exactId.deviceId;
    const bySlug = list.find((d) => d.deviceSlug.toLowerCase() === clean.toLowerCase());
    if (bySlug) return bySlug.deviceId;
    const byName = list.find((d) => d.deviceName.toLowerCase() === clean.toLowerCase());
    if (byName) return byName.deviceId;
    const bySerial = list.find((d) => d.serial === clean);
    if (bySerial) return bySerial.deviceId;
    return clean;
  }

  waitUntilReady(timeoutMs = 8000, deviceSelector?: string): Promise<BridgeClient> {
    const id = this.resolveDeviceId(deviceSelector) ?? undefined;
    return this.manager.waitUntilReady(id, timeoutMs);
  }

  getToolOptions(): { prefix?: string; include?: string[]; exclude?: string[] } {
    return {
      prefix: this.config.toolPrefix ?? "dshgo__",
      include: this.config.toolInclude,
      exclude: this.config.toolExclude,
    };
  }

  getDeviceSlugs(): Map<string, string> {
    const used = new Set<string>();
    const map = new Map<string, string>();
    const slots = this.manager.listSlots().sort((a, b) => a.deviceId.localeCompare(b.deviceId));
    for (const slot of slots) {
      map.set(slot.deviceId, slugifyDeviceName(slot.deviceName, slot.deviceId, used));
    }
    return map;
  }

  getConnectedDevices(): ConnectedDeviceSummary[] {
    return this.computeConnectedDeviceSummaries();
  }

  private computeConnectedDeviceSummaries(): ConnectedDeviceSummary[] {
    const snap = this.manager.getSnapshot();
    const used = new Set<string>();
    // Sort deterministically by deviceId so slugs stay stable across reconnects
    const sorted = [...snap.slots].sort((a, b) => a.deviceId.localeCompare(b.deviceId));
    const slugMap = new Map<string, string>();
    for (const slot of sorted) {
      slugMap.set(slot.deviceId, slugifyDeviceName(slot.deviceName, slot.deviceId, used));
    }
    return snap.slots.map((slot) => ({
      deviceId: slot.deviceId,
      deviceName: slot.deviceName,
      deviceSlug: slugMap.get(slot.deviceId) || slugifyDeviceName(slot.deviceName, slot.deviceId),
      state: slot.state,
      controlState: slot.controlState,
      screenState:
        slot.deviceId === this.scrcpyDeviceId && this.screenStarted
          ? "ready"
          : slot.screenState,
      serial: slot.serial,
      transport: slot.transport,
      localBridgePort: slot.localBridgePort,
      health: slot.health,
      rttMs: slot.rttMs,
      statusDetail: slot.statusDetail,
      errorMessage: slot.errorMessage,
      syncedToolsCount: (this.deviceTools.get(slot.deviceId) ?? []).length,
      syncedSkillsCount: (this.deviceSkills.get(slot.deviceId) ?? []).length,
      isActive: slot.deviceId === snap.activeDeviceId,
      manualDisconnected: slot.manualDisconnected,
      phoneAdbStatus: slot.phoneAdbStatus,
    }));
  }

  getPhoneTools(deviceId?: string): PhoneToolDefinition[] {
    const targetId = this.resolveDeviceId(deviceId);
    if (!targetId) return [];
    return [...(this.deviceTools.get(targetId) ?? [])];
  }

  getAllDeviceTools(): DeviceToolBucket[] {
    const devices = this.computeConnectedDeviceSummaries();
    const out: DeviceToolBucket[] = [];
    for (const dev of devices) {
      if (dev.state !== "ready") continue;
      out.push({
        deviceId: dev.deviceId,
        deviceName: dev.deviceName,
        deviceSlug: dev.deviceSlug,
        tools: [...(this.deviceTools.get(dev.deviceId) ?? [])],
      });
    }
    return out;
  }

  getPhoneSkills(deviceId?: string): PhoneSkillSummary[] {
    const targetId = this.resolveDeviceId(deviceId);
    if (!targetId) return [];
    return (this.deviceSkills.get(targetId) ?? []).map((s) => ({
      ...s,
      ...(s.resourceFiles ? { resourceFiles: [...s.resourceFiles] } : {}),
    }));
  }

  getAllDeviceSkills(): DeviceSkillBucket[] {
    const devices = this.computeConnectedDeviceSummaries();
    const out: DeviceSkillBucket[] = [];
    for (const dev of devices) {
      if (dev.state !== "ready") continue;
      out.push({
        deviceId: dev.deviceId,
        deviceName: dev.deviceName,
        deviceSlug: dev.deviceSlug,
        skills: (this.deviceSkills.get(dev.deviceId) ?? []).map((s) => ({
          ...s,
          ...(s.resourceFiles ? { resourceFiles: [...s.resourceFiles] } : {}),
        })),
      });
    }
    return out;
  }

  async getPhoneSkillDocument(name: string, deviceSelector?: string): Promise<PhoneSkillDocument | null> {
    const id = this.resolveDeviceId(deviceSelector);
    const client = id ? this.manager.getClient(id) : null;
    if (!client) return null;
    try {
      return await client.getSkill(name);
    } catch {
      return null;
    }
  }

  async readPhoneSkillResource(
    skillName: string,
    relPath: string,
    deviceSelector?: string
  ): Promise<PhoneSkillResourceDoc> {
    const client = await this.waitUntilReady(8000, deviceSelector);
    return client.readSkillResource(skillName, relPath);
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
    const activeId = this.manager.getActiveDeviceId();
    if (mode === "takeover" && activeId) {
      this.deviceHandoffAlerts.delete(activeId);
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

  async setActiveDevice(deviceSelector: string): Promise<BridgeSnapshotState> {
    const targetId = this.resolveDeviceId(deviceSelector);
    if (!targetId) {
      throw new Error("当前没有已配对的手机设备");
    }
    this.manager.setActiveDevice(targetId);
    await this.onActiveDeviceSwitched(targetId);
    return this.getState();
  }

  async setActiveDisplay(displayId: number): Promise<void> {
    const target = Number.isInteger(displayId) && displayId >= 0 ? displayId : 0;
    const activeId = this.manager.getActiveDeviceId();
    if (activeId) {
      this.deviceActiveDisplayId.set(activeId, target);
    }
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
    const activeId = this.manager.getActiveDeviceId();
    const slot = activeId ? this.manager.getSlot(activeId) : null;
    if (!activeId) {
      return this.triggerReconnect();
    }
    if (!slot?.serial || this.activeScreenKind === "phone-lan-scrcpy") {
      const out = await this.startScreen(activeId);
      return out.state;
    }
    await this.startScrcpy(activeId, slot.serial);
    return this.getState();
  }

  /** Pure LAN direct first-time pairing (ZERO ADB required). */
  async pairLanDirect(hostOrHostPort: string, pairingCode: string): Promise<BridgeSnapshotState> {
    const prevActive = this.manager.getActiveDeviceId();
    await this.manager.pairLanDirect(hostOrHostPort, pairingCode);
    const nextActive = this.manager.getActiveDeviceId();
    if (nextActive && nextActive !== prevActive) {
      await this.onActiveDeviceSwitched(nextActive);
    }
    return this.getState();
  }

  /**
   * On-demand media plane startup: orchestrates wireless ADB activation over the live control plane,
   * auto-pins random wireless ports to `:5555`, and starts scrcpy without disturbing AI tools.
   */
  async startScreen(
    deviceSelector?: string,
    options: { allowUiFallback?: boolean; pinPort?: number | false } = {}
  ): Promise<{ state: BridgeSnapshotState; adbResult: EnsureAdbReadyResult }> {
    const targetId = this.resolveDeviceId(deviceSelector) ?? this.manager.getActiveDeviceId();
    if (!targetId) {
      return {
        state: this.getState(),
        adbResult: { ok: false, serial: null, message: "当前没有已配对设备" },
      };
    }

    const existingFlight = this.startScreenInFlight.get(targetId);
    if (existingFlight) return existingFlight;

    const run = (async (): Promise<{ state: BridgeSnapshotState; adbResult: EnsureAdbReadyResult }> => {
      this.screenWantedDevices.add(targetId);
      this.screenError = null;
      this.manager.setSlotScreenState(targetId, "connecting", "正在启动实时投屏通道…");
      try {
        const slot = this.manager.getSlot(targetId);
        const client = this.manager.getClient(targetId);

        // 1. Prefer phone-hosted direct LAN video stream (dedicated phone port :3092, ZERO PC ADB!)
        if (
          slot?.state === "ready" &&
          client &&
          slot.health &&
          (slot.health.screenStreamSupported || slot.health.screenStreamPort) &&
          slot.transport !== "usb"
        ) {
          this.manager.setSlotScreenState(
            targetId,
            "connecting",
            `正在连接手机独立视频端口 (:${slot.health.screenStreamPort || client.port}) 局域网直推…`
          );
          const lanRes = await this.tryStartPhoneLanStream(targetId, client, slot.health);
          if (lanRes.ok) {
            const detail = `投屏已就绪（手机独立端口 :${lanRes.port} 局域网直推，零 PC ADB）`;
            this.manager.setSlotScreenState(targetId, "ready", detail);
            return {
              state: this.getState(),
              adbResult: { ok: true, serial: null, message: detail },
            };
          }
          // Surface concise fallback reason before falling through to ADB scrcpy
          const fallbackHint =
            lanRes.code === "shell_unavailable"
              ? "手机未开启 Android Shell（Shizuku/自连 ADB），回退至 ADB 投屏…"
              : `手机直推暂不可用（${lanRes.message || lanRes.code}），回退至 ADB 投屏…`;
          this.manager.setSlotScreenState(targetId, "connecting", fallbackHint);
        }

        // 2. Fallback: on-demand ADB wireless activation + auto :5555 port pinning + scrcpy
        const adbResult = await this.manager.ensureAdbReadyForDevice(targetId, options);
        if (!adbResult.ok || !adbResult.serial) {
          this.screenError = adbResult.message ?? "未能建立 ADB 投屏通道";
          this.emitState();
          return { state: this.getState(), adbResult };
        }

        await this.refreshDisplays(targetId).catch(() => []);
        await this.startScrcpy(targetId, adbResult.serial);
        const screenHealthy = this.screenStarted || Boolean(this.scrcpyEngine) || this.snapshotFallbackActive;
        this.manager.setSlotScreenState(
          targetId,
          screenHealthy ? "ready" : "error",
          adbResult.pinnedEndpoint ? `投屏已就绪（已固化至 ${adbResult.pinnedEndpoint}）` : null
        );
        return { state: this.getState(), adbResult };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        this.screenError = `启动投屏失败：${msg}`;
        this.manager.setSlotScreenState(targetId, "error", this.screenError);
        this.emitState();
        return {
          state: this.getState(),
          adbResult: { ok: false, serial: null, message: this.screenError },
        };
      }
    })().finally(() => {
      this.startScreenInFlight.delete(targetId);
    });

    this.startScreenInFlight.set(targetId, run);
    return run;
  }

  /** Stop only the scrcpy media plane while keeping the LAN/ADB AI control plane alive. */
  async stopScreen(deviceSelector?: string): Promise<BridgeSnapshotState> {
    const targetId = this.resolveDeviceId(deviceSelector) ?? this.manager.getActiveDeviceId();
    if (targetId) {
      this.screenWantedDevices.delete(targetId);
      this.manager.setSlotScreenState(targetId, "off", null);
    }
    await this.stopScrcpy();
    this.screenError = null;
    this.emitState();
    return this.getState();
  }

  async endPhoneRun(options: { device?: string; sessionId?: string; runId?: string; completion?: string } = {}): Promise<{
    ok: boolean;
    ended?: boolean;
    reason?: string;
  }> {
    const targetId = this.resolveDeviceId(options.device);
    const client = targetId ? this.manager.getClient(targetId) : this.manager.client;
    if (!client) {
      return { ok: true, ended: false, reason: "not_connected" };
    }
    try {
      const res = await client.endPhoneRun({
        sessionId: options.sessionId,
        runId: options.runId,
        completion: options.completion ?? "other",
      });
      return { ok: Boolean(res?.ok), ended: true };
    } catch (err) {
      return {
        ok: false,
        ended: false,
        reason: err instanceof Error ? err.message : String(err),
      };
    }
  }

  async pairUsbDevice(serial?: string, enableWireless = true): Promise<BridgeSnapshotState> {
    const prevActive = this.manager.getActiveDeviceId();
    await this.manager.pairUsbDevice(serial, { enableWireless });
    const nextActive = this.manager.getActiveDeviceId();
    if (nextActive && nextActive !== prevActive) {
      await this.onActiveDeviceSwitched(nextActive);
    }
    return this.getState();
  }

  async pairWirelessOneStep(pairAddress: string, pairingCode: string, connectAddress?: string): Promise<BridgeSnapshotState> {
    const prevActive = this.manager.getActiveDeviceId();
    await this.manager.pairWirelessOneStep(pairAddress, pairingCode, { connectAddress });
    const nextActive = this.manager.getActiveDeviceId();
    if (nextActive && nextActive !== prevActive) {
      await this.onActiveDeviceSwitched(nextActive);
    }
    return this.getState();
  }

  async connect(deviceSelector?: string): Promise<BridgeSnapshotState> {
    const id = deviceSelector ? this.resolveDeviceId(deviceSelector) ?? undefined : undefined;
    await this.manager.connect(id);
    return this.getState();
  }

  async connectManualEndpoint(endpoint: string, deviceSelector?: string): Promise<BridgeSnapshotState> {
    const id = deviceSelector ? this.resolveDeviceId(deviceSelector) ?? undefined : undefined;
    await this.manager.connectManualEndpoint(endpoint, id);
    return this.getState();
  }

  async disconnect(deviceSelector?: string): Promise<BridgeSnapshotState> {
    const id = this.resolveDeviceId(deviceSelector);
    await this.manager.disconnect(id ?? undefined);
    if (!id || this.scrcpyDeviceId === id) {
      await this.stopScrcpy();
    }
    this.emitState();
    return this.getState();
  }

  async triggerReconnect(): Promise<BridgeSnapshotState> {
    await this.manager.triggerReconnect();
    const activeId = this.manager.getActiveDeviceId();
    const slot = activeId ? this.manager.getSlot(activeId) : null;
    if (activeId && slot?.state === "ready" && slot.serial) {
      await this.startScrcpy(activeId, slot.serial);
    }
    return this.getState();
  }

  async unpair(options: { revokeOnPhone?: boolean; bridgeInstanceId?: string; deviceId?: string } = {}): Promise<BridgeSnapshotState> {
    const rawTarget = options.deviceId || options.bridgeInstanceId;
    const targetId = rawTarget ? this.resolveDeviceId(rawTarget) ?? rawTarget : this.manager.getActiveDeviceId() ?? undefined;
    if (targetId && this.scrcpyDeviceId === targetId) {
      await this.stopScrcpy();
    }
    await this.manager.unpair({
      revokeOnPhone: options.revokeOnPhone,
      bridgeInstanceId: targetId,
    });
    if (targetId) {
      this.deviceTools.delete(targetId);
      this.deviceSkills.delete(targetId);
      this.deviceDisplays.delete(targetId);
      this.deviceActiveDisplayId.delete(targetId);
      this.deviceHandoffAlerts.delete(targetId);
      this.emit("tools-updated", this.getPhoneTools());
      this.emit("skills-updated", this.getPhoneSkills());
    }
    this.emitState();
    return this.getState();
  }

  async refreshDisplays(deviceSelector?: string): Promise<DisplayInfo[]> {
    const targetId = this.resolveDeviceId(deviceSelector);
    const slot = targetId ? this.manager.getSlot(targetId) : null;
    if (!targetId || !slot?.serial) return [];
    const list = await this.adb.listDisplays(slot.serial);
    this.deviceDisplays.set(targetId, list);
    this.emitState();
    return list;
  }

  async sendScreenControl(command: ScreenControlCommand): Promise<{ ok: boolean; code?: string; message?: string }> {
    if (this.scrcpyEngine) {
      return this.scrcpyEngine.sendHumanControl(command);
    }
    if (this.snapshotFallbackActive) {
      const slot = this.manager.getSlot();
      const serial = slot?.serial;
      if (!serial) {
        return { ok: false, code: "not_connected", message: "当前未连接手机设备" };
      }
      if (this.controlMode !== "takeover") {
        return { ok: false, code: "CONTROL_MODE_VIEW_ONLY", message: "当前处于「仅查看」模式，点击「接管」即可操作" };
      }
      const displayId = slot ? this.deviceActiveDisplayId.get(slot.deviceId) ?? 0 : 0;
      if (command.type === "touch-up") {
        await this.adb.runInputCommand(serial, "tap", { x: command.x, y: command.y }, displayId);
        return { ok: true };
      }
      if (command.type === "key") {
        await this.adb.runInputCommand(serial, "keyevent", { keyCode: command.keyCode }, displayId);
        return { ok: true };
      }
      if (command.type === "text") {
        await this.adb.runInputCommand(serial, "text", { text: command.text }, displayId);
        return { ok: true };
      }
      return { ok: true };
    }
    return { ok: false, code: "no_screen_session", message: "当前没有活跃的手机投屏会话" };
  }

  /** Agent ADB action: NEVER gated by human `view-only` panel mode. */
  async runAdbAction(
    action: "tap" | "swipe" | "text" | "keyevent" | "launch",
    params: Record<string, unknown>,
    deviceSelector?: string
  ): Promise<{ ok: boolean; code?: string; message?: string; output?: string }> {
    const targetId = this.resolveDeviceId(deviceSelector);
    const slot = targetId ? this.manager.getSlot(targetId) : null;
    if (!targetId || !slot?.serial) {
      return { ok: false, code: "not_connected", message: "当前未连接指定手机设备" };
    }
    const displayId = this.deviceActiveDisplayId.get(targetId) ?? 0;
    const output = await this.adb.runInputCommand(slot.serial, action, params, displayId);
    return { ok: true, output: output.trim() };
  }

  async executePhoneTool(
    name: string,
    args: Record<string, unknown>,
    options: { device?: string; signal?: AbortSignal; idempotent?: boolean; sessionId?: string; runId?: string } = {}
  ) {
    const client = await this.waitUntilReady(8000, options.device);
    return client.executeTool(name, args, {
      signal: options.signal,
      idempotent: options.idempotent,
      sessionId: options.sessionId,
      runId: options.runId,
    });
  }

  getMirrorBinding(pcSessionId: string): MirrorSessionBinding | null {
    return this.mirrorBindings.get(pcSessionId) ?? null;
  }

  listMirrorBindings(): MirrorSessionBinding[] {
    return [...this.mirrorBindings.values()].sort((a, b) => b.updatedAt - a.updatedAt);
  }

  setMirrorBinding(
    pcSessionId: string,
    patch: { deviceId: string; phoneSessionId?: string }
  ): MirrorSessionBinding {
    const prev = this.mirrorBindings.get(pcSessionId);
    const next: MirrorSessionBinding = {
      pcSessionId,
      deviceId: patch.deviceId,
      phoneSessionId: patch.phoneSessionId ?? prev?.phoneSessionId,
      updatedAt: Date.now(),
    };
    this.mirrorBindings.set(pcSessionId, next);
    this.saveMirrorBindings();
    return next;
  }

  async *streamPhoneMirrorTurn(
    deviceSelector: string | undefined,
    req: {
      pcSessionId: string;
      phoneSessionId?: string;
      content: MirrorContentBlock[];
      source?: "mirror-preset" | "subagent";
      title?: string;
      signal?: AbortSignal;
      timeoutMs?: number;
    }
  ): AsyncIterable<MirrorStreamEvent> {
    const targetId = this.resolveDeviceId(deviceSelector);
    if (!targetId) {
      throw new Error("当前没有已连接的手机设备，请先在右侧面板配对并连接 Android 手机");
    }
    const client = await this.waitUntilReady(8000, targetId);
    for await (const ev of client.streamMirrorTurn(req)) {
      if (ev.type === "session" && typeof ev.phoneSessionId === "string" && req.source !== "subagent") {
        this.setMirrorBinding(req.pcSessionId, {
          deviceId: targetId,
          phoneSessionId: ev.phoneSessionId,
        });
      }
      yield ev;
    }
  }

  async abortPhoneMirrorTurn(deviceSelector: string | undefined, phoneSessionId: string): Promise<void> {
    if (!phoneSessionId) return;
    const id = this.resolveDeviceId(deviceSelector);
    const client = id ? this.manager.getClient(id) : null;
    if (!client) return;
    await client.abortMirrorTurn(phoneSessionId).catch(() => {});
  }

  async capturePhoneScreenshot(displayId?: number, deviceSelector?: string) {
    const targetId = this.resolveDeviceId(deviceSelector);
    const slot = targetId ? this.manager.getSlot(targetId) : null;
    if (!targetId || !slot?.serial) {
      throw new Error("未连接指定的 Android 设备");
    }
    const targetDisplay = displayId ?? this.deviceActiveDisplayId.get(targetId) ?? 0;
    const imgBuf = await this.adb.captureScreenshotPng(slot.serial, targetDisplay);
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
    const snap = this.manager.getSnapshot();
    const activeId = snap.activeDeviceId;
    const connectedDevices = this.computeConnectedDeviceSummaries();
    const activeToolsRaw = activeId ? this.deviceTools.get(activeId) ?? [] : [];
    const activeSlot = activeId ? snap.slots.find((s) => s.deviceId === activeId) : undefined;
    const syncedTools =
      activeSlot && (activeSlot.state === "ready" || (activeSlot.state === "connecting" && activeToolsRaw.length > 0))
        ? filterAndProjectPhoneTools(activeToolsRaw, this.getToolOptions()).map((x) => x.info)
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
    const activeScreenTransport: ScreenTransportKind | null =
      this.activeScreenKind === "phone-lan-scrcpy" && this.scrcpyEngine
        ? "phone-lan-scrcpy"
        : this.scrcpyEngine
          ? "adb-scrcpy"
          : this.snapshotFallbackActive
            ? "adb-snapshot"
            : null;

    const activeScreenState: ScreenLinkState =
      snap.state !== "ready"
        ? "off"
        : this.screenStarted
          ? "ready"
          : activeSlot?.screenState === "connecting" || activeSlot?.screenState === "adb-required"
            ? activeSlot.screenState
            : this.screenError
              ? "error"
              : "off";

    return sanitizeLosslessJson<BridgeSnapshotState>({
      state: snap.state,
      controlState: snap.controlState,
      screenState: activeScreenState,
      activeDeviceId: activeId,
      connectedDevices,
      errorMessage: snap.errorMessage,
      statusDetail: this.screenError && snap.state === "ready" ? this.screenError : snap.statusDetail,
      activeSerial: snap.activeSerial,
      activeLinkTransport: snap.activeTransport,
      activeScreenTransport,
      localBridgePort: snap.localBridgePort,
      devices: snap.devices,
      health: snap.health,
      displays: activeId ? this.deviceDisplays.get(activeId) ?? [] : [],
      activeDisplayId: activeId ? this.deviceActiveDisplayId.get(activeId) ?? 0 : 0,
      toolScope: this.toolScope,
      controlMode: this.controlMode,
      qualityPreset: this.qualityPreset,
      qualityProfile: SCRCPY_QUALITY_PROFILES[this.qualityPreset],
      audioMode: this.audioMode,
      audioState: this.audioState,
      audioError: this.audioError,
      rttMs: snap.lastRttMs,
      syncedTools,
      handoffAlert: activeId ? this.deviceHandoffAlerts.get(activeId) ?? null : null,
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
    const activeSkills = this.getPhoneSkills();
    return sanitizeLosslessJson({
      state: s.state,
      activeDeviceId: s.activeDeviceId,
      connectedDevices: s.connectedDevices.map((d) => ({
        deviceId: d.deviceId,
        deviceSlug: d.deviceSlug,
        deviceName: d.deviceName,
        state: d.state,
        transport: d.transport,
        isActive: d.isActive,
        syncedToolsCount: d.syncedToolsCount,
        syncedSkillsCount: d.syncedSkillsCount,
      })),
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
      syncedPhoneSkillsCount: activeSkills.length,
      syncedPhoneSkills: activeSkills.map((sk) => sk.name),
    });
  }

  private async onDeviceReady(
    deviceId: string,
    serial: string | null,
    transport: ControlTransportKind,
    client: BridgeClient
  ): Promise<void> {
    await this.syncDeviceTools(deviceId, client);
    await this.syncDeviceSkills(deviceId, client);

    if (!this.deviceActiveDisplayId.has(deviceId)) {
      this.deviceActiveDisplayId.set(deviceId, 0);
    }

    if (!this.loadPrefs()?.qualityPreset) {
      this.qualityPreset = transport === "usb" ? "high" : "balanced";
    }

    if (serial) {
      await this.refreshDisplays(deviceId);
      if (this.manager.getActiveDeviceId() === deviceId) {
        await this.startScrcpy(deviceId, serial);
      }
    } else if (this.manager.getActiveDeviceId() === deviceId && this.screenWantedDevices.has(deviceId)) {
      void this.startScreen(deviceId, { allowUiFallback: false }).catch(() => {});
    }

    this.emit("device-ready", { deviceId, serial, transport });
    this.emitState();
  }

  private async onActiveDeviceSwitched(deviceId: string): Promise<void> {
    const slot = this.manager.getSlot(deviceId);
    if (!slot || slot.state !== "ready") {
      await this.stopScrcpy();
      this.emit("tools-updated", this.getPhoneTools());
      this.emit("skills-updated", this.getPhoneSkills());
      this.emitState();
      return;
    }
    if (!slot.serial) {
      await this.stopScrcpy();
      if (this.screenWantedDevices.has(deviceId)) {
        void this.startScreen(deviceId, { allowUiFallback: false }).catch(() => {});
      }
      this.emit("tools-updated", this.getPhoneTools());
      this.emit("skills-updated", this.getPhoneSkills());
      this.emitState();
      return;
    }
    if (this.scrcpyDeviceId !== deviceId || this.scrcpySerial !== slot.serial || !this.scrcpyEngine) {
      await this.startScrcpy(deviceId, slot.serial);
    }
    this.emit("tools-updated", this.getPhoneTools());
    this.emit("skills-updated", this.getPhoneSkills());
    this.emitState();
  }

  private async syncDeviceTools(deviceId: string, client: BridgeClient): Promise<void> {
    try {
      const { tools } = await client.listTools();
      this.deviceTools.set(deviceId, Array.isArray(tools) ? tools : []);
      this.emit("tools-updated", this.getPhoneTools());
      this.emitState();
    } catch {
      // Keep existing tools on transient error.
    }
  }

  private async syncDeviceSkills(deviceId: string, client: BridgeClient): Promise<void> {
    try {
      const { skills } = await client.listSkills();
      this.deviceSkills.set(deviceId, Array.isArray(skills) ? skills : []);
      this.emit("skills-updated", this.getPhoneSkills());
      this.emitState();
    } catch {
      // Older phone plugin without /bridge/v1/skills -> keep empty.
    }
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

  private startSnapshotFallback(deviceId: string, serial: string, reason: string): void {
    this.stopSnapshotFallback();
    this.snapshotFallbackActive = true;
    this.scrcpyDeviceId = deviceId;
    this.scrcpySerial = serial;
    this.screenError = reason;
    const seq = ++this.snapshotFallbackSeq;

    const tick = async () => {
      if (!this.snapshotFallbackActive || seq !== this.snapshotFallbackSeq) return;
      if (this.manager.getActiveDeviceId() !== deviceId) {
        this.stopSnapshotFallback();
        return;
      }
      const displayId = this.deviceActiveDisplayId.get(deviceId) ?? 0;
      try {
        const imgBuf = await this.adb.captureScreenshotPng(serial, displayId);
        if (!this.snapshotFallbackActive || seq !== this.snapshotFallbackSeq) return;
        const info = detectImageMimeAndSize(imgBuf);
        const pkt: Extract<VideoFramePacket, { kind: "snapshot" }> = {
          kind: "snapshot",
          mimeType: info.mimeType === "image/jpeg" || info.mimeType === "image/webp" ? info.mimeType : "image/png",
          width: info.width,
          height: info.height,
          displayId,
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

  /**
   * Attempt zero-PC-ADB 60fps H.264 direct LAN streaming from the phone plugin's dedicated
   * video port (`screenStreamPort`, default `:3092`). Automatically stages binaries to phone
   * if missing, and returns `{ ok: false }` cleanly so caller can fall back to PC ADB scrcpy.
   */
  private async tryStartPhoneLanStream(
    deviceId: string,
    client: BridgeClient,
    health: PhoneHealth
  ): Promise<{ ok: boolean; code?: string; message?: string; port?: number }> {
    const token = client.getToken();
    if (!token) {
      return { ok: false, code: "missing_token", message: "缺少设备鉴权令牌" };
    }

    try {
      const statusRes = await client.getScreenStreamStatus().catch(() => null);
      if (statusRes?.status && !statusRes.status.binariesReady) {
        const jarReady = await this.ensureScrcpyServerJar();
        const payload: { scrcpyJarBase64?: string; bridgeJarBase64?: string } = {};
        if (jarReady && existsSync(this.scrcpyServerPath)) {
          payload.scrcpyJarBase64 = readFileSync(this.scrcpyServerPath).toString("base64");
        }
        if (existsSync(this.bridgeDexJarPath)) {
          payload.bridgeJarBase64 = readFileSync(this.bridgeDexJarPath).toString("base64");
        }
        if (payload.scrcpyJarBase64 || payload.bridgeJarBase64) {
          await client.stageScreenBinaries(payload).catch(() => {});
        }
      }
    } catch {
      // Best-effort status/binary check.
    }

    const targetHost = client.host;
    const targetPort =
      targetHost !== "127.0.0.1" && typeof health.screenStreamPort === "number" && health.screenStreamPort > 0
        ? health.screenStreamPort
        : client.port;

    await this.stopScrcpy();
    this.screenStarted = false;
    this.screenError = null;
    this.scrcpyDeviceId = deviceId;
    this.scrcpySerial = null;
    this.activeScreenKind = "phone-lan-scrcpy";

    const activeDisplay = this.deviceActiveDisplayId.get(deviceId) ?? 0;
    const engine = new LanScreenEngine({
      host: targetHost,
      port: targetPort,
      token,
      displayId: activeDisplay,
      initialControlMode: this.controlMode,
      initialQuality: this.qualityPreset,
      initialAudioMode: this.audioMode,
    });
    this.scrcpyEngine = engine;

    engine.on("frame", (pkt: VideoFramePacket) => {
      if (this.scrcpyEngine !== engine) return;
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
      this.deviceActiveDisplayId.set(deviceId, id);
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
      this.screenError = `局域网直推投屏异常：${msg}`;
      this.emitState();
    });

    try {
      await engine.start();
      this.screenStarted = true;
      this.screenError = null;
      // Refresh display list asynchronously via phone local shell (zero PC ADB!)
      void client
        .getScreenDisplays()
        .then((res) => {
          if (Array.isArray(res?.displays) && res.displays.length > 0) {
            this.deviceDisplays.set(deviceId, res.displays);
            this.emitState();
          }
        })
        .catch(() => {});
      this.emitState();
      return { ok: true, port: targetPort };
    } catch (err) {
      const code = (err as { code?: string })?.code || "lan_stream_failed";
      const message = err instanceof Error ? err.message : String(err);
      if (this.scrcpyEngine === engine) {
        this.scrcpyEngine = null;
        this.activeScreenKind = null;
        this.scrcpyDeviceId = null;
      }
      engine.removeAllListeners();
      await engine.stop().catch(() => {});
      return { ok: false, code, message };
    }
  }

  private async startScrcpy(deviceId: string, serial: string): Promise<void> {
    await this.stopScrcpy();
    this.screenStarted = false;
    this.screenError = null;
    this.scrcpyDeviceId = deviceId;
    this.scrcpySerial = serial;
    this.activeScreenKind = "adb-scrcpy";

    const jarReady = await this.ensureScrcpyServerJar();
    if (!jarReady) {
      const reason =
        this.scrcpyAvailableReason ||
        `缺少 scrcpy-server.jar（预期路径：${this.scrcpyServerPath}），已降级为 ADB 静帧模式`;
      this.startSnapshotFallback(deviceId, serial, reason);
      return;
    }

    const activeDisplay = this.deviceActiveDisplayId.get(deviceId) ?? 0;
    const engine = new ScrcpyEngine({
      adbManager: this.adb,
      serial,
      scrcpyServerPath: this.scrcpyServerPath,
      displayId: activeDisplay,
      initialControlMode: this.controlMode,
      initialQuality: this.qualityPreset,
      initialAudioMode: this.audioMode,
    });
    this.scrcpyEngine = engine;

    engine.on("frame", (pkt: VideoFramePacket) => {
      if (this.scrcpyEngine !== engine) return;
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
      this.deviceActiveDisplayId.set(deviceId, id);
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
          if (this.manager.getActiveDeviceId() === deviceId) {
            this.startSnapshotFallback(deviceId, serial, reason);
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
      this.startSnapshotFallback(deviceId, serial, `硬件投屏启动失败：${msg}（已切换为显式 ADB 静帧模式）`);
    }
  }

  private async stopScrcpy(): Promise<void> {
    this.clearFirstFrameTimer();
    this.stopSnapshotFallback();
    this.screenStarted = false;
    this.scrcpyDeviceId = null;
    this.scrcpySerial = null;
    this.activeScreenKind = null;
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
