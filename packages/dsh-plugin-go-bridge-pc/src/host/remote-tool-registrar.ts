import type { ControlMode, PhoneToolDefinition, ToolScopeMode } from "@dsh-go-bridge/core";

export interface DshToolsLike {
  register: (definition: Record<string, unknown>) => () => void;
}

export interface DshSystemPromptLike {
  section: (opts: { name: string; order: number; text: string; interpolate?: boolean }) => () => void;
}

export interface BridgeToolHost {
  getStateSummary(): Record<string, unknown>;
  getToolScope(): ToolScopeMode;
  getControlMode(): ControlMode;
  executePhoneTool(name: string, args: Record<string, unknown>, signal?: AbortSignal): Promise<{
    ok: boolean;
    value?: unknown;
    blocks?: Array<{ type: string; text?: string; mimeType?: string; data?: string }>;
    error?: { code: string; message: string };
  }>;
  capturePhoneScreenshot(displayId?: number): Promise<{
    base64Png: string;
    base64Data?: string;
    mimeType?: string;
    width: number;
    height: number;
    displayId: number;
  }>;
  runAdbAction(action: "tap" | "swipe" | "text" | "keyevent" | "launch", params: Record<string, unknown>): Promise<{
    ok: boolean;
    code?: string;
    message?: string;
    output?: string;
  }>;
}

export interface SyncedProxyToolInfo {
  originalName: string;
  proxyName: string;
  source: string;
  description: string;
}

export function filterAndProjectPhoneTools(
  tools: PhoneToolDefinition[],
  options: { prefix?: string; include?: string[]; exclude?: string[] } = {}
): Array<{ def: PhoneToolDefinition; info: SyncedProxyToolInfo }> {
  const prefix = options.prefix ?? "dshgo__";
  const include = Array.isArray(options.include) && options.include.length > 0 ? options.include : null;
  const exclude = new Set(Array.isArray(options.exclude) ? options.exclude : []);

  const result: Array<{ def: PhoneToolDefinition; info: SyncedProxyToolInfo }> = [];
  for (const def of tools) {
    if (exclude.has(def.name)) continue;
    if (
      include &&
      !include.some((pat) => (pat.endsWith("*") ? def.name.startsWith(pat.slice(0, -1)) : def.name === pat))
    ) {
      continue;
    }
    const proxyName = `${prefix}${def.name}`.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 64);
    result.push({
      def,
      info: {
        originalName: def.name,
        proxyName,
        source: def.source || "phone",
        description: def.description,
      },
    });
  }
  return result;
}

/**
 * Dynamically mounts & disposes phone `dsh-Go` agent tools (`dshgo__*`) and
 * bridge control tools ONLY inside the `preset-dsh-go` scope (`ctx.tools` & `ctx.systemPrompt`).
 */
export class RemoteToolRegistrar {
  private readonly ctx: {
    inject?: (deps: string[], cb: (scoped: Record<string, unknown>) => void) => void;
    get?: (name: string) => unknown;
  };
  private readonly host: BridgeToolHost;
  private readonly prefix: string;
  private readonly include: string[] | null;
  private readonly exclude: Set<string>;

  private toolsService: DshToolsLike | null = null;
  private systemPromptService: DshSystemPromptLike | null = null;
  private staticDisposers: Array<() => void> = [];
  private dynamicDisposers: Array<() => void> = [];
  private promptDisposer: (() => void) | null = null;
  private synced: SyncedProxyToolInfo[] = [];

  constructor(
    ctx: { inject?: (deps: string[], cb: (scoped: Record<string, unknown>) => void) => void; get?: (name: string) => unknown },
    host: BridgeToolHost,
    options: { prefix?: string; include?: string[]; exclude?: string[] } = {}
  ) {
    this.ctx = ctx;
    this.host = host;
    this.prefix = options.prefix ?? "dshgo__";
    this.include = Array.isArray(options.include) && options.include.length > 0 ? options.include : null;
    this.exclude = new Set(Array.isArray(options.exclude) ? options.exclude : []);
  }

  getSyncedTools(): SyncedProxyToolInfo[] {
    return [...this.synced];
  }

  attach(onReady?: () => void): void {
    const mountTools = (tools: DshToolsLike) => {
      this.toolsService = tools;
      this.registerStaticTools();
      onReady?.();
    };
    const mountPrompt = (sp: DshSystemPromptLike) => {
      this.systemPromptService = sp;
      this.refreshSystemPrompt();
    };

    if (typeof this.ctx.inject === "function") {
      this.ctx.inject(["tools"], (scoped) => {
        if (scoped.tools) mountTools(scoped.tools as DshToolsLike);
      });
      this.ctx.inject(["systemPrompt"], (scoped) => {
        if (scoped.systemPrompt) mountPrompt(scoped.systemPrompt as DshSystemPromptLike);
      });
    } else {
      const t = this.ctx.get?.("tools") as DshToolsLike | undefined;
      if (t) mountTools(t);
      const sp = this.ctx.get?.("systemPrompt") as DshSystemPromptLike | undefined;
      if (sp) mountPrompt(sp);
    }
  }

  /** Sync dynamic proxy registrations for all phone dsh-Go tools inside this preset scope. */
  syncPhoneTools(tools: PhoneToolDefinition[], active = true): SyncedProxyToolInfo[] {
    this.clearDynamicTools();
    if (!active || !this.toolsService) {
      this.refreshSystemPrompt();
      return [];
    }

    const projected = filterAndProjectPhoneTools(tools, {
      prefix: this.prefix,
      include: this.include ?? undefined,
      exclude: [...this.exclude],
    });

    const mounted: SyncedProxyToolInfo[] = [];
    for (const { def, info } of projected) {
      const parameters =
        def.parameters && typeof def.parameters === "object"
          ? def.parameters
          : { type: "object", properties: {} };

      try {
        const dispose = this.toolsService.register({
          name: info.proxyName,
          description: `[手机 dsh-Go 工具 · ${info.source}] ${def.description}`,
          parameters,
          output: {
            schema: { type: "object", additionalProperties: true },
            render: (_args: unknown, value: unknown) => {
              const res = value as {
                ok?: boolean;
                blocks?: Array<{ type: string; text?: string; mimeType?: string; data?: string }>;
                error?: { message?: string };
              };
              if (res?.ok === false) {
                return [{ type: "text", text: `手机工具 ${def.name} 执行失败：${res.error?.message || "unknown error"}` }];
              }
              if (Array.isArray(res?.blocks) && res.blocks.length > 0) {
                return res.blocks.map((b) =>
                  b.type === "image" && b.data
                    ? { type: "image", mimeType: b.mimeType || "image/png", data: b.data }
                    : { type: "text", text: b.text ?? JSON.stringify(b) }
                );
              }
              return [{ type: "text", text: JSON.stringify(res ?? null, null, 2) }];
            },
          },
          isConcurrencySafe: () => Boolean(def.isConcurrencySafe),
          execute: async (args: Record<string, unknown>, exec?: { signal?: AbortSignal }) => {
            return this.host.executePhoneTool(def.name, args || {}, exec?.signal);
          },
        });
        this.dynamicDisposers.push(dispose);
        mounted.push(info);
      } catch {
        // Skip duplicate or invalid tool definition gracefully.
      }
    }

    this.synced = mounted;
    this.refreshSystemPrompt();
    return mounted;
  }

  clearDynamicTools(): void {
    for (const d of this.dynamicDisposers) {
      try {
        d();
      } catch {
        // Ignore.
      }
    }
    this.dynamicDisposers = [];
    this.synced = [];
  }

  refreshSystemPrompt(): void {
    if (this.promptDisposer) {
      try {
        this.promptDisposer();
      } catch {
        // Ignore.
      }
      this.promptDisposer = null;
    }
    if (!this.systemPromptService) return;

    const toolScope = this.host.getToolScope();
    const ctrl = this.host.getControlMode();
    const lines = [
      "## DSH Go 手机桥接能力",
      `- 当前工具协作范围：**${toolScope === "collaborate" ? "跨端协作 (collaborate：同时开放手机工具与 PC 本地文件/终端/联网工具)" : "仅控制手机 (phone-only：仅挂载手机端工具，隔离 PC 本地工具)"}**。`,
      `- 当前屏幕操控模式：**${ctrl === "takeover" ? "接管操作 (takeover)" : "仅查看 (view-only，已拦截写入型屏幕操控，仅允许看屏与只读查询)"}**。`,
    ];
    if (this.synced.length > 0) {
      const sample = this.synced
        .slice(0, 12)
        .map((t) => `\`${t.proxyName}\``)
        .join("、");
      lines.push(
        `- 已同步 ${this.synced.length} 个手机 dsh-Go 工具（前缀 \`${this.prefix}\`）：${sample}${this.synced.length > 12 ? " 等" : ""}。操控手机优先使用 \`${this.prefix}mcp__phone__*\` 工具，它们保留手机端原生 SafetyGate 与后台虚拟屏。`
      );
    } else {
      lines.push("- 手机端尚未授权或尚未同步工具，请先在「设置 -> 插件 -> DSH Go」或右侧手机屏幕面板完成一次性配对。");
    }

    try {
      this.promptDisposer = this.systemPromptService.section({
        name: "plugin:dsh-go-bridge-preset",
        order: 10160,
        text: lines.join("\n"),
        interpolate: false,
      });
    } catch {
      // Ignore if host prompt registry rejects.
    }
  }

  private registerStaticTools(): void {
    for (const d of this.staticDisposers) {
      try {
        d();
      } catch {
        // Ignore.
      }
    }
    this.staticDisposers = [];
    if (!this.toolsService) return;

    const reg = (def: Record<string, unknown>) => {
      try {
        this.staticDisposers.push(this.toolsService!.register(def));
      } catch {
        // Ignore duplicate.
      }
    };

    reg({
      name: "dshgo_bridge_status",
      description: "查看当前连接的手机设备、Shizuku/ADB 传输通道、已同步工具数量、协作范围(phone-only/collaborate)与屏幕模式(view-only/takeover)。",
      parameters: { type: "object", properties: {} },
      output: {
        schema: { type: "object", additionalProperties: true },
        render: (_a: unknown, v: unknown) => [{ type: "text", text: JSON.stringify(v, null, 2) }],
      },
      isConcurrencySafe: () => true,
      execute: async () => this.host.getStateSummary(),
    });

    reg({
      name: "dshgo_screen_snapshot",
      description: "截取当前手机主屏或 dsh-Go 后台虚拟屏画面（支持 ADB 或 Shizuku 桥接直连，只读操作，仅查看模式也可用）。",
      parameters: {
        type: "object",
        properties: {
          displayId: { type: "integer", description: "可选：显示屏 ID，默认 0（主屏）或当前选中的屏幕" },
        },
      },
      output: {
        schema: { type: "object", additionalProperties: true },
        render: (_a: unknown, v: unknown) => {
          const shot = v as {
            base64Data?: string;
            base64Png?: string;
            mimeType?: string;
            width?: number;
            height?: number;
            displayId?: number;
          };
          const data = shot.base64Data || shot.base64Png;
          const mimeType = shot.mimeType || "image/png";
          const blocks: Array<Record<string, unknown>> = [
            { type: "text", text: `手机屏幕截图 (displayId=${shot.displayId ?? 0}, ${shot.width}x${shot.height}, ${mimeType})` },
          ];
          if (data) {
            blocks.push({ type: "image", mimeType, data });
          }
          return blocks;
        },
      },
      isConcurrencySafe: () => true,
      execute: async (args: { displayId?: number }) => this.host.capturePhoneScreenshot(args?.displayId),
    });

    reg({
      name: "dshgo_adb_action",
      description: "向手机发送点击、滑动、输入、按键或启动应用指令（支持 ADB 与 Shizuku 桥接）。仅在「接管操作 (takeover)」模式下允许执行，处于「仅查看」模式时将被安全门拦截。",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["tap", "swipe", "text", "keyevent", "launch"] },
          params: { type: "object", description: "动作参数，如 {x,y} / {x1,y1,x2,y2,durationMs} / {text} / {keyCode} / {packageName}" },
        },
        required: ["action"],
      },
      output: {
        schema: { type: "object", additionalProperties: true },
        render: (_a: unknown, v: unknown) => [{ type: "text", text: JSON.stringify(v, null, 2) }],
      },
      isConcurrencySafe: () => false,
      execute: async (args: { action: "tap" | "swipe" | "text" | "keyevent" | "launch"; params?: Record<string, unknown> }) =>
        this.host.runAdbAction(args.action, args.params || {}),
    });
  }

  dispose(): void {
    this.clearDynamicTools();
    for (const d of this.staticDisposers) {
      try {
        d();
      } catch {
        // Ignore.
      }
    }
    this.staticDisposers = [];
    if (this.promptDisposer) {
      try {
        this.promptDisposer();
      } catch {
        // Ignore.
      }
      this.promptDisposer = null;
    }
  }
}
