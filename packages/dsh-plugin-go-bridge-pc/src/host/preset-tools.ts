import type { PhoneSkillDocument, PhoneSkillResourceDoc, PhoneSkillSummary, PhoneToolDefinition, ToolScopeMode } from "@dsh-go-bridge/core";
import { mountScopedPhoneSkills } from "./phone-skill-bridge.js";
import { ReliableToolBus, type BridgeToolHost, type DeviceToolBucketLike } from "./reliable-tool-bus.js";

export const name = "dsh-go-preset-tools";

export interface PresetBridgeControllerLike extends BridgeToolHost {
  isAuthorized(deviceSelector?: string): boolean;
  getPhoneTools(deviceId?: string): PhoneToolDefinition[];
  getAllDeviceTools?: () => DeviceToolBucketLike[];
  getPhoneSkills?: (deviceId?: string) => PhoneSkillSummary[];
  getAllDeviceSkills?: () => Array<{ deviceId: string; deviceName: string; deviceSlug: string; skills: PhoneSkillSummary[] }>;
  getPhoneSkillDocument?: (name: string, deviceSelector?: string) => Promise<PhoneSkillDocument | null>;
  readPhoneSkillResource?: (skillName: string, relPath: string, deviceSelector?: string) => Promise<PhoneSkillResourceDoc>;
  getToolOptions?: () => { prefix?: string; include?: string[]; exclude?: string[] };
  on(event: string, listener: (...args: unknown[]) => void): unknown;
  off(event: string, listener: (...args: unknown[]) => void): unknown;
}

export interface PresetPluginContext {
  inject?: (deps: string[], cb: (scoped: Record<string, unknown>) => void) => void;
  get?: (name: string) => unknown;
  effect?: (cb: () => () => void, label?: string) => void;
  plugin?: (plugin: unknown, config?: Record<string, unknown>) => { dispose?: () => void } | (() => void);
  loader?: { import?: (name: string) => Promise<unknown> };
  emit?: (event: string, ...args: unknown[]) => void;
  on?: (event: string, listener: (...args: unknown[]) => void) => unknown;
  root?: {
    emit?: (event: string, ...args: unknown[]) => void;
    on?: (event: string, listener: (...args: unknown[]) => void) => unknown;
  };
  logger?: { warn?: (...args: unknown[]) => void };
}

interface CollabSpec {
  pkg: string;
  config: Record<string, unknown>;
}

function getCollaborationPlugins(): CollabSpec[] {
  return [
    { pkg: "@deepseek-ai/dsh-tool-fs", config: { applyPatch: false } },
    { pkg: "@deepseek-ai/dsh-tool-fs-search", config: { sampleOverCapGlobResults: false } },
    {
      pkg: process.platform === "win32" ? "@deepseek-ai/dsh-tool-pwsh" : "@deepseek-ai/dsh-tool-bash",
      config: {},
    },
    { pkg: "@deepseek-ai/dsh-tool-web", config: { fetch: true, searchTimeoutMs: 60000 } },
  ];
}

function disposeHandle(handle: unknown): void {
  if (!handle) return;
  if (typeof handle === "function") {
    handle();
  } else if (typeof (handle as { dispose?: () => void }).dispose === "function") {
    (handle as { dispose: () => void }).dispose();
  }
}

/**
 * Mounts DSH Go phone tools (`ReliableToolBus`) and dynamic `phone-only` <-> `collaborate`
 * PC tool overlays STRICTLY inside the `preset-dsh-go` Cordis scope.
 *
 * Crucially: NEVER clears dynamic tools during transient `connecting` / reconnect windows
 * so the Agent never hits `tool_not_found`. Tools are only cleared on `unpaired` / `revoked`.
 */
export function mountPresetToolsForController(
  ctx: PresetPluginContext,
  controller: PresetBridgeControllerLike
): { registrar: ReliableToolBus; toolBus: ReliableToolBus; syncNow: () => Promise<void>; dispose: () => void } {
  const toolOpts = controller.getToolOptions?.() ?? { prefix: "dshgo__" };
  const toolBus = new ReliableToolBus(ctx, controller, toolOpts);
  const scopedSkills = mountScopedPhoneSkills(ctx, {
    isAuthorized: (dev) => controller.isAuthorized(dev),
    getPhoneSkills: (dev) => controller.getPhoneSkills?.(dev) ?? [],
    ...(typeof controller.getAllDeviceSkills === "function"
      ? { getAllDeviceSkills: () => controller.getAllDeviceSkills!() }
      : {}),
    getPhoneSkillDocument: (skillName, dev) => controller.getPhoneSkillDocument?.(skillName, dev) ?? Promise.resolve(null),
    readPhoneSkillResource: (skillName, relPath, dev) => {
      if (typeof controller.readPhoneSkillResource === "function") {
        return controller.readPhoneSkillResource(skillName, relPath, dev);
      }
      return Promise.reject(new Error("readPhoneSkillResource is unavailable"));
    },
    on: (ev, fn) => controller.on(ev, fn),
    off: (ev, fn) => controller.off(ev, fn),
  });

  let disposed = false;
  let lastToolSig = "";
  let lastPromptKey = "";
  let mountedScope: ToolScopeMode | null = null;
  let syncSeq = 0;
  let collabHandles: unknown[] = [];

  const emitToolsChange = () => {
    try {
      ctx.root?.emit?.("tools/change");
    } catch {
      // Ignore.
    }
    try {
      ctx.emit?.("tools/change");
    } catch {
      // Ignore.
    }
  };

  const disposeCollaboration = () => {
    if (collabHandles.length === 0) return;
    for (const h of collabHandles) {
      try {
        disposeHandle(h);
      } catch {
        // Ignore.
      }
    }
    collabHandles = [];
    emitToolsChange();
  };

  const syncPhoneTools = () => {
    if (disposed) return;
    const supState = controller.getSupervisorState();
    const buckets =
      typeof controller.getAllDeviceTools === "function"
        ? controller.getAllDeviceTools()
        : [{ deviceId: "__active__", deviceName: "手机", deviceSlug: "phone", tools: supState === "ready" ? controller.getPhoneTools() : [] }];
    const hasAnyReady = buckets.some((b) => b.tools.length > 0) || supState === "ready";
    const totalTools = buckets.reduce((acc, b) => acc + b.tools.length, 0);
    const skillsCount = controller.getPhoneSkills?.().length ?? 0;
    const summary = controller.getStateSummary();
    const deviceName = typeof summary?.deviceName === "string" ? summary.deviceName : "";
    const promptKey = `${supState}:${buckets.map((b) => b.deviceId).join(",")}:${controller.getToolScope()}:${controller.getControlMode()}:${totalTools}:${skillsCount}:${deviceName}`;

    // Explicit unpair or revocation with zero remaining devices -> uninstall dynamic tools
    if (!hasAnyReady && (supState === "unpaired" || supState === "revoked")) {
      if (lastToolSig !== "CLEARED") {
        lastToolSig = "CLEARED";
        toolBus.clearDynamicTools();
        emitToolsChange();
      }
      if (promptKey !== lastPromptKey) {
        lastPromptKey = promptKey;
        toolBus.refreshSystemPrompt();
      }
      return;
    }

    // Transient reconnect (`connecting`) or manual pause (`disconnected`) when zero other devices -> retain mounted tool handles!
    if (!hasAnyReady && (supState === "connecting" || supState === "disconnected")) {
      if (promptKey !== lastPromptKey) {
        lastPromptKey = promptKey;
        toolBus.refreshSystemPrompt();
      }
      return;
    }

    // `ready` -> sync when per-device tool catalogs change
    const sig = `READY:${buckets.map((b) => `${b.deviceId}[${b.deviceSlug}]:${b.tools.map((t) => `${t.name}:${t.description}`).join(",")}`).join("|")}`;
    if (sig !== lastToolSig) {
      lastToolSig = sig;
      lastPromptKey = promptKey;
      toolBus.syncPhoneTools(buckets);
      emitToolsChange();
    } else if (promptKey !== lastPromptKey) {
      lastPromptKey = promptKey;
      toolBus.refreshSystemPrompt();
    }
  };

  const syncCollaboration = async () => {
    if (disposed) return;
    const desired = controller.getToolScope();
    if (desired === mountedScope) return;

    const mySeq = ++syncSeq;
    if (desired === "phone-only") {
      mountedScope = "phone-only";
      disposeCollaboration();
      return;
    }

    mountedScope = "collaborate";
    const loader = (ctx.loader ?? ctx.get?.("loader")) as { import?: (name: string) => Promise<unknown> } | undefined;
    if (!loader || typeof loader.import !== "function" || typeof ctx.plugin !== "function") {
      return;
    }

    const loaded: Array<{ plugin: unknown; config: Record<string, unknown> }> = [];
    for (const spec of getCollaborationPlugins()) {
      try {
        const mod = (await loader.import(spec.pkg)) as { default?: unknown } | undefined;
        if (disposed || mySeq !== syncSeq || controller.getToolScope() !== "collaborate") {
          return;
        }
        const plugin = mod?.default ?? mod;
        if (plugin) loaded.push({ plugin, config: spec.config });
      } catch (err) {
        ctx.logger?.warn?.(`dsh-go-preset-tools: unable to import ${spec.pkg}:`, err);
      }
    }

    if (disposed || mySeq !== syncSeq || controller.getToolScope() !== "collaborate") {
      return;
    }

    disposeCollaboration();
    for (const item of loaded) {
      try {
        const handle = ctx.plugin(item.plugin, item.config);
        if (handle) collabHandles.push(handle);
      } catch (err) {
        ctx.logger?.warn?.("dsh-go-preset-tools: unable to mount collaboration plugin:", err);
      }
    }
    emitToolsChange();
  };

  let syncChain: Promise<void> = Promise.resolve();
  const enqueueSync = (): Promise<void> => {
    syncChain = syncChain.then(async () => {
      syncPhoneTools();
      await syncCollaboration();
    });
    return syncChain;
  };

  const onSyncEvent = () => {
    void enqueueSync();
  };

  toolBus.attach(() => {
    lastToolSig = "";
    void enqueueSync();
  });

  controller.on("tool-scope-change", onSyncEvent);
  controller.on("tools-updated", onSyncEvent);
  controller.on("skills-updated", onSyncEvent);
  controller.on("state", onSyncEvent);
  void enqueueSync();

  const dispose = () => {
    disposed = true;
    syncSeq++;
    controller.off("tool-scope-change", onSyncEvent);
    controller.off("tools-updated", onSyncEvent);
    controller.off("skills-updated", onSyncEvent);
    controller.off("state", onSyncEvent);
    scopedSkills.dispose();
    disposeCollaboration();
    toolBus.dispose();
  };

  ctx.effect?.(() => dispose, "dsh-go-preset-tools: scoped tool bus");
  return { registrar: toolBus, toolBus, syncNow: enqueueSync, dispose };
}

export function apply(ctx: PresetPluginContext) {
  let activeDispose: (() => void) | null = null;
  let mounted = false;

  const mountWith = (scopedCtx: PresetPluginContext, controller: PresetBridgeControllerLike) => {
    if (activeDispose) {
      activeDispose();
      activeDispose = null;
    }
    mounted = true;
    const handle = mountPresetToolsForController(scopedCtx, controller);
    activeDispose = handle.dispose;
  };

  const existing = ctx.get?.("dshGoBridge") as PresetBridgeControllerLike | undefined;
  if (typeof ctx.inject === "function") {
    ctx.inject(["dshGoBridge"], (scoped) => {
      const scopedGet = typeof scoped.get === "function" ? (scoped.get as (name: string) => unknown) : undefined;
      const ctrl = (scoped.dshGoBridge ?? scopedGet?.("dshGoBridge") ?? ctx.get?.("dshGoBridge")) as
        | PresetBridgeControllerLike
        | undefined;
      if (ctrl) mountWith(scoped as PresetPluginContext, ctrl);
    });
  } else if (!mounted && existing) {
    mountWith(ctx, existing);
  }

  ctx.effect?.(() => () => {
    if (activeDispose) {
      activeDispose();
      activeDispose = null;
    }
  }, "dsh-go-preset-tools: root");
}

export default { name, apply };
