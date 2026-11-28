import type { PhoneToolDefinition, ToolScopeMode } from "@dsh-go-bridge/core";
import { RemoteToolRegistrar, type BridgeToolHost } from "./remote-tool-registrar.js";

export const name = "dsh-go-preset-tools";

export interface PresetBridgeControllerLike extends BridgeToolHost {
  isAuthorized(): boolean;
  getPhoneTools(): PhoneToolDefinition[];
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
  root?: { emit?: (event: string, ...args: unknown[]) => void };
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
 * Mounts DSH Go phone tools and dynamic `phone-only` <-> `collaborate` PC tool
 * overlays STRICTLY inside the `preset-dsh-go` Cordis scope.
 */
export function mountPresetToolsForController(
  ctx: PresetPluginContext,
  controller: PresetBridgeControllerLike
): { registrar: RemoteToolRegistrar; syncNow: () => Promise<void>; dispose: () => void } {
  const toolOpts = controller.getToolOptions?.() ?? { prefix: "dshgo__" };
  const registrar = new RemoteToolRegistrar(ctx, controller, toolOpts);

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
    const authorized = controller.isAuthorized();
    const tools = authorized ? controller.getPhoneTools() : [];
    const sig = `${authorized ? "1" : "0"}:${tools.map((t) => `${t.name}:${t.description}`).join("|")}`;
    const promptKey = `${controller.getToolScope()}:${controller.getControlMode()}`;
    if (sig !== lastToolSig) {
      lastToolSig = sig;
      lastPromptKey = promptKey;
      registrar.syncPhoneTools(tools, authorized);
    } else if (promptKey !== lastPromptKey) {
      lastPromptKey = promptKey;
      registrar.refreshSystemPrompt();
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

    // desired === "collaborate"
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

  registrar.attach(() => {
    lastToolSig = "";
    void enqueueSync();
  });

  controller.on("tool-scope-change", onSyncEvent);
  controller.on("tools-updated", onSyncEvent);
  controller.on("state", onSyncEvent);
  void enqueueSync();

  const dispose = () => {
    disposed = true;
    syncSeq++;
    controller.off("tool-scope-change", onSyncEvent);
    controller.off("tools-updated", onSyncEvent);
    controller.off("state", onSyncEvent);
    disposeCollaboration();
    registrar.dispose();
  };

  ctx.effect?.(() => dispose, "dsh-go-preset-tools: scoped registrar");
  return { registrar, syncNow: enqueueSync, dispose };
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
  }
  if (!mounted && existing) {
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
