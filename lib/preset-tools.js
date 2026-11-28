// src/host/remote-tool-registrar.ts
function filterAndProjectPhoneTools(tools, options = {}) {
  const prefix = options.prefix ?? "dshgo__";
  const include = Array.isArray(options.include) && options.include.length > 0 ? options.include : null;
  const exclude = new Set(Array.isArray(options.exclude) ? options.exclude : []);
  const result = [];
  for (const def of tools) {
    if (exclude.has(def.name)) continue;
    if (include && !include.some((pat) => pat.endsWith("*") ? def.name.startsWith(pat.slice(0, -1)) : def.name === pat)) {
      continue;
    }
    const proxyName = `${prefix}${def.name}`.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 64);
    result.push({
      def,
      info: {
        originalName: def.name,
        proxyName,
        source: def.source || "phone",
        description: def.description
      }
    });
  }
  return result;
}
var RemoteToolRegistrar = class {
  ctx;
  host;
  prefix;
  include;
  exclude;
  toolsService = null;
  systemPromptService = null;
  staticDisposers = [];
  dynamicDisposers = [];
  promptDisposer = null;
  synced = [];
  constructor(ctx, host, options = {}) {
    this.ctx = ctx;
    this.host = host;
    this.prefix = options.prefix ?? "dshgo__";
    this.include = Array.isArray(options.include) && options.include.length > 0 ? options.include : null;
    this.exclude = new Set(Array.isArray(options.exclude) ? options.exclude : []);
  }
  getSyncedTools() {
    return [...this.synced];
  }
  attach(onReady) {
    const mountTools = (tools) => {
      this.toolsService = tools;
      this.registerStaticTools();
      onReady?.();
    };
    const mountPrompt = (sp) => {
      this.systemPromptService = sp;
      this.refreshSystemPrompt();
    };
    if (typeof this.ctx.inject === "function") {
      this.ctx.inject(["tools"], (scoped) => {
        if (scoped.tools) mountTools(scoped.tools);
      });
      this.ctx.inject(["systemPrompt"], (scoped) => {
        if (scoped.systemPrompt) mountPrompt(scoped.systemPrompt);
      });
    } else {
      const t = this.ctx.get?.("tools");
      if (t) mountTools(t);
      const sp = this.ctx.get?.("systemPrompt");
      if (sp) mountPrompt(sp);
    }
  }
  /** Sync dynamic proxy registrations for all phone dsh-Go tools inside this preset scope. */
  syncPhoneTools(tools, active = true) {
    this.clearDynamicTools();
    if (!active || !this.toolsService) {
      this.refreshSystemPrompt();
      return [];
    }
    const projected = filterAndProjectPhoneTools(tools, {
      prefix: this.prefix,
      include: this.include ?? void 0,
      exclude: [...this.exclude]
    });
    const mounted = [];
    for (const { def, info } of projected) {
      const parameters = def.parameters && typeof def.parameters === "object" ? def.parameters : { type: "object", properties: {} };
      try {
        const dispose = this.toolsService.register({
          name: info.proxyName,
          description: `[\u624B\u673A dsh-Go \u5DE5\u5177 \xB7 ${info.source}] ${def.description}`,
          parameters,
          output: {
            schema: { type: "object", additionalProperties: true },
            render: (_args, value) => {
              const res = value;
              if (res?.ok === false) {
                return [{ type: "text", text: `\u624B\u673A\u5DE5\u5177 ${def.name} \u6267\u884C\u5931\u8D25\uFF1A${res.error?.message || "unknown error"}` }];
              }
              if (Array.isArray(res?.blocks) && res.blocks.length > 0) {
                return res.blocks.map(
                  (b) => b.type === "image" && b.data ? { type: "image", mimeType: b.mimeType || "image/png", data: b.data } : { type: "text", text: b.text ?? JSON.stringify(b) }
                );
              }
              return [{ type: "text", text: JSON.stringify(res ?? null, null, 2) }];
            }
          },
          isConcurrencySafe: () => Boolean(def.isConcurrencySafe),
          execute: async (args, exec) => {
            return this.host.executePhoneTool(def.name, args || {}, exec?.signal);
          }
        });
        this.dynamicDisposers.push(dispose);
        mounted.push(info);
      } catch {
      }
    }
    this.synced = mounted;
    this.refreshSystemPrompt();
    return mounted;
  }
  clearDynamicTools() {
    for (const d of this.dynamicDisposers) {
      try {
        d();
      } catch {
      }
    }
    this.dynamicDisposers = [];
    this.synced = [];
  }
  refreshSystemPrompt() {
    if (this.promptDisposer) {
      try {
        this.promptDisposer();
      } catch {
      }
      this.promptDisposer = null;
    }
    if (!this.systemPromptService) return;
    const toolScope = this.host.getToolScope();
    const ctrl = this.host.getControlMode();
    const lines = [
      "## DSH Go \u624B\u673A\u6865\u63A5\u80FD\u529B",
      `- \u5F53\u524D\u5DE5\u5177\u534F\u4F5C\u8303\u56F4\uFF1A**${toolScope === "collaborate" ? "\u8DE8\u7AEF\u534F\u4F5C (collaborate\uFF1A\u540C\u65F6\u5F00\u653E\u624B\u673A\u5DE5\u5177\u4E0E PC \u672C\u5730\u6587\u4EF6/\u7EC8\u7AEF/\u8054\u7F51\u5DE5\u5177)" : "\u4EC5\u63A7\u5236\u624B\u673A (phone-only\uFF1A\u4EC5\u6302\u8F7D\u624B\u673A\u7AEF\u5DE5\u5177\uFF0C\u9694\u79BB PC \u672C\u5730\u5DE5\u5177)"}**\u3002`,
      `- \u5F53\u524D\u5C4F\u5E55\u64CD\u63A7\u6A21\u5F0F\uFF1A**${ctrl === "takeover" ? "\u63A5\u7BA1\u64CD\u4F5C (takeover)" : "\u4EC5\u67E5\u770B (view-only\uFF0C\u5DF2\u62E6\u622A\u5199\u5165\u578B\u5C4F\u5E55\u64CD\u63A7\uFF0C\u4EC5\u5141\u8BB8\u770B\u5C4F\u4E0E\u53EA\u8BFB\u67E5\u8BE2)"}**\u3002`
    ];
    if (this.synced.length > 0) {
      const sample = this.synced.slice(0, 12).map((t) => `\`${t.proxyName}\``).join("\u3001");
      lines.push(
        `- \u5DF2\u540C\u6B65 ${this.synced.length} \u4E2A\u624B\u673A dsh-Go \u5DE5\u5177\uFF08\u524D\u7F00 \`${this.prefix}\`\uFF09\uFF1A${sample}${this.synced.length > 12 ? " \u7B49" : ""}\u3002\u64CD\u63A7\u624B\u673A\u4F18\u5148\u4F7F\u7528 \`${this.prefix}mcp__phone__*\` \u5DE5\u5177\uFF0C\u5B83\u4EEC\u4FDD\u7559\u624B\u673A\u7AEF\u539F\u751F SafetyGate \u4E0E\u540E\u53F0\u865A\u62DF\u5C4F\u3002`
      );
    } else {
      lines.push("- \u624B\u673A\u7AEF\u5C1A\u672A\u6388\u6743\u6216\u5C1A\u672A\u540C\u6B65\u5DE5\u5177\uFF0C\u8BF7\u5148\u5728\u300C\u8BBE\u7F6E -> \u63D2\u4EF6 -> DSH Go\u300D\u6216\u53F3\u4FA7\u624B\u673A\u5C4F\u5E55\u9762\u677F\u5B8C\u6210\u4E00\u6B21\u6027\u914D\u5BF9\u3002");
    }
    try {
      this.promptDisposer = this.systemPromptService.section({
        name: "plugin:dsh-go-bridge-preset",
        order: 10160,
        text: lines.join("\n"),
        interpolate: false
      });
    } catch {
    }
  }
  registerStaticTools() {
    for (const d of this.staticDisposers) {
      try {
        d();
      } catch {
      }
    }
    this.staticDisposers = [];
    if (!this.toolsService) return;
    const reg = (def) => {
      try {
        this.staticDisposers.push(this.toolsService.register(def));
      } catch {
      }
    };
    reg({
      name: "dshgo_bridge_status",
      description: "\u67E5\u770B\u5F53\u524D\u8FDE\u63A5\u7684\u624B\u673A\u8BBE\u5907\u3001Shizuku/ADB \u4F20\u8F93\u901A\u9053\u3001\u5DF2\u540C\u6B65\u5DE5\u5177\u6570\u91CF\u3001\u534F\u4F5C\u8303\u56F4(phone-only/collaborate)\u4E0E\u5C4F\u5E55\u6A21\u5F0F(view-only/takeover)\u3002",
      parameters: { type: "object", properties: {} },
      output: {
        schema: { type: "object", additionalProperties: true },
        render: (_a, v) => [{ type: "text", text: JSON.stringify(v, null, 2) }]
      },
      isConcurrencySafe: () => true,
      execute: async () => this.host.getStateSummary()
    });
    reg({
      name: "dshgo_screen_snapshot",
      description: "\u622A\u53D6\u5F53\u524D\u624B\u673A\u4E3B\u5C4F\u6216 dsh-Go \u540E\u53F0\u865A\u62DF\u5C4F\u753B\u9762\uFF08\u652F\u6301 ADB \u6216 Shizuku \u6865\u63A5\u76F4\u8FDE\uFF0C\u53EA\u8BFB\u64CD\u4F5C\uFF0C\u4EC5\u67E5\u770B\u6A21\u5F0F\u4E5F\u53EF\u7528\uFF09\u3002",
      parameters: {
        type: "object",
        properties: {
          displayId: { type: "integer", description: "\u53EF\u9009\uFF1A\u663E\u793A\u5C4F ID\uFF0C\u9ED8\u8BA4 0\uFF08\u4E3B\u5C4F\uFF09\u6216\u5F53\u524D\u9009\u4E2D\u7684\u5C4F\u5E55" }
        }
      },
      output: {
        schema: { type: "object", additionalProperties: true },
        render: (_a, v) => {
          const shot = v;
          const data = shot.base64Data || shot.base64Png;
          const mimeType = shot.mimeType || "image/png";
          const blocks = [
            { type: "text", text: `\u624B\u673A\u5C4F\u5E55\u622A\u56FE (displayId=${shot.displayId ?? 0}, ${shot.width}x${shot.height}, ${mimeType})` }
          ];
          if (data) {
            blocks.push({ type: "image", mimeType, data });
          }
          return blocks;
        }
      },
      isConcurrencySafe: () => true,
      execute: async (args) => this.host.capturePhoneScreenshot(args?.displayId)
    });
    reg({
      name: "dshgo_adb_action",
      description: "\u5411\u624B\u673A\u53D1\u9001\u70B9\u51FB\u3001\u6ED1\u52A8\u3001\u8F93\u5165\u3001\u6309\u952E\u6216\u542F\u52A8\u5E94\u7528\u6307\u4EE4\uFF08\u652F\u6301 ADB \u4E0E Shizuku \u6865\u63A5\uFF09\u3002\u4EC5\u5728\u300C\u63A5\u7BA1\u64CD\u4F5C (takeover)\u300D\u6A21\u5F0F\u4E0B\u5141\u8BB8\u6267\u884C\uFF0C\u5904\u4E8E\u300C\u4EC5\u67E5\u770B\u300D\u6A21\u5F0F\u65F6\u5C06\u88AB\u5B89\u5168\u95E8\u62E6\u622A\u3002",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["tap", "swipe", "text", "keyevent", "launch"] },
          params: { type: "object", description: "\u52A8\u4F5C\u53C2\u6570\uFF0C\u5982 {x,y} / {x1,y1,x2,y2,durationMs} / {text} / {keyCode} / {packageName}" }
        },
        required: ["action"]
      },
      output: {
        schema: { type: "object", additionalProperties: true },
        render: (_a, v) => [{ type: "text", text: JSON.stringify(v, null, 2) }]
      },
      isConcurrencySafe: () => false,
      execute: async (args) => this.host.runAdbAction(args.action, args.params || {})
    });
  }
  dispose() {
    this.clearDynamicTools();
    for (const d of this.staticDisposers) {
      try {
        d();
      } catch {
      }
    }
    this.staticDisposers = [];
    if (this.promptDisposer) {
      try {
        this.promptDisposer();
      } catch {
      }
      this.promptDisposer = null;
    }
  }
};

// src/host/preset-tools.ts
var name = "dsh-go-preset-tools";
function getCollaborationPlugins() {
  return [
    { pkg: "@deepseek-ai/dsh-tool-fs", config: { applyPatch: false } },
    { pkg: "@deepseek-ai/dsh-tool-fs-search", config: { sampleOverCapGlobResults: false } },
    {
      pkg: process.platform === "win32" ? "@deepseek-ai/dsh-tool-pwsh" : "@deepseek-ai/dsh-tool-bash",
      config: {}
    },
    { pkg: "@deepseek-ai/dsh-tool-web", config: { fetch: true, searchTimeoutMs: 6e4 } }
  ];
}
function disposeHandle(handle) {
  if (!handle) return;
  if (typeof handle === "function") {
    handle();
  } else if (typeof handle.dispose === "function") {
    handle.dispose();
  }
}
function mountPresetToolsForController(ctx, controller) {
  const toolOpts = controller.getToolOptions?.() ?? { prefix: "dshgo__" };
  const registrar = new RemoteToolRegistrar(ctx, controller, toolOpts);
  let disposed = false;
  let lastToolSig = "";
  let lastPromptKey = "";
  let mountedScope = null;
  let syncSeq = 0;
  let collabHandles = [];
  const emitToolsChange = () => {
    try {
      ctx.root?.emit?.("tools/change");
    } catch {
    }
    try {
      ctx.emit?.("tools/change");
    } catch {
    }
  };
  const disposeCollaboration = () => {
    if (collabHandles.length === 0) return;
    for (const h of collabHandles) {
      try {
        disposeHandle(h);
      } catch {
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
    mountedScope = "collaborate";
    const loader = ctx.loader ?? ctx.get?.("loader");
    if (!loader || typeof loader.import !== "function" || typeof ctx.plugin !== "function") {
      return;
    }
    const loaded = [];
    for (const spec of getCollaborationPlugins()) {
      try {
        const mod = await loader.import(spec.pkg);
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
  let syncChain = Promise.resolve();
  const enqueueSync = () => {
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
function apply(ctx) {
  let activeDispose = null;
  let mounted = false;
  const mountWith = (scopedCtx, controller) => {
    if (activeDispose) {
      activeDispose();
      activeDispose = null;
    }
    mounted = true;
    const handle = mountPresetToolsForController(scopedCtx, controller);
    activeDispose = handle.dispose;
  };
  const existing = ctx.get?.("dshGoBridge");
  if (typeof ctx.inject === "function") {
    ctx.inject(["dshGoBridge"], (scoped) => {
      const scopedGet = typeof scoped.get === "function" ? scoped.get : void 0;
      const ctrl = scoped.dshGoBridge ?? scopedGet?.("dshGoBridge") ?? ctx.get?.("dshGoBridge");
      if (ctrl) mountWith(scoped, ctrl);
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
var preset_tools_default = { name, apply };
export {
  apply,
  preset_tools_default as default,
  mountPresetToolsForController,
  name
};
