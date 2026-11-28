import type { ControlMode, EndpointMode, PhoneToolDefinition } from "@dsh-go-bridge/core";

export interface DshToolsLike {
  register: (definition: Record<string, unknown>) => () => void;
}

export interface DshSystemPromptLike {
  section: (opts: { name: string; order: number; text: string; interpolate?: boolean }) => () => void;
}

export interface BridgeToolHost {
  getStateSummary(): Record<string, unknown>;
  getEndpointMode(): EndpointMode;
  setEndpointMode(mode: EndpointMode): Promise<Record<string, unknown>>;
  getControlMode(): ControlMode;
  setControlMode(mode: ControlMode): ControlMode;
  executePhoneTool(name: string, args: Record<string, unknown>, signal?: AbortSignal): Promise<{
    ok: boolean;
    value?: unknown;
    blocks?: Array<{ type: string; text?: string; mimeType?: string; data?: string }>;
    error?: { code: string; message: string };
  }>;
  sendPhoneChat(input: { sessionId?: string; prompt: string }): Promise<Record<string, unknown>>;
  listPhoneSessions(): Promise<unknown[]>;
  capturePhoneScreenshot(displayId?: number): Promise<{ base64Png: string; width: number; height: number; displayId: number }>;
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

/**
 * Dynamically mounts & disposes phone `dsh-Go` agent tools inside PC DSH (`ctx.tools`)
 * when in `PC 接入点模式`, plus permanent bridge control tools across both modes.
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

  attach(): void {
    const mountTools = (tools: DshToolsLike) => {
      this.toolsService = tools;
      this.registerStaticTools();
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

  /** Sync dynamic proxy registrations for all phone dsh-Go tools (only active in `pc` endpoint mode). */
  syncPhoneTools(tools: PhoneToolDefinition[], active: boolean): SyncedProxyToolInfo[] {
    this.clearDynamicTools();
    if (!active || !this.toolsService) {
      this.refreshSystemPrompt();
      return [];
    }

    const mounted: SyncedProxyToolInfo[] = [];
    for (const def of tools) {
      if (this.exclude.has(def.name)) continue;
      if (
        this.include &&
        !this.include.some((pat) => (pat.endsWith("*") ? def.name.startsWith(pat.slice(0, -1)) : def.name === pat))
      ) {
        continue;
      }

      const proxyName = `${this.prefix}${def.name}`.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 64);
      const parameters =
        def.parameters && typeof def.parameters === "object"
          ? def.parameters
          : { type: "object", properties: {} };

      try {
        const dispose = this.toolsService.register({
          name: proxyName,
          description: `[手机 dsh-Go 工具 · ${def.source || "phone"}] ${def.description}`,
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
        mounted.push({
          originalName: def.name,
          proxyName,
          source: def.source || "phone",
          description: def.description,
        });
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

    const mode = this.host.getEndpointMode();
    const ctrl = this.host.getControlMode();
    const lines = [
      "## DSH Go 手机桥接能力",
      `- 当前接入点模式：**${mode === "pc" ? "PC 接入点（使用电脑 DSH 已配置的模型直接调用手机全部工具，手机无需配置 API）" : "手机 dsh-Go 接入点（任务可委托手机端 dsh-Go 自身模型与会话执行）"}**。`,
      `- 当前 ADB 屏幕控制模式：**${ctrl === "takeover" ? "接管操作 (takeover)" : "仅查看 (view-only，已拦截写入型 ADB 操控，仅允许看屏与只读查询)"}**。`,
    ];
    if (mode === "pc" && this.synced.length > 0) {
      const sample = this.synced
        .slice(0, 12)
        .map((t) => `\`${t.proxyName}\``)
        .join("、");
      lines.push(
        `- 已动态同步 ${this.synced.length} 个手机 dsh-Go 工具（前缀 \`${this.prefix}\`）：${sample}${this.synced.length > 12 ? " 等" : ""}。操控手机优先使用 \`${this.prefix}mcp__phone__*\` 工具，它们保留手机端原生 SafetyGate 与后台虚拟屏。`
      );
    } else if (mode === "phone") {
      lines.push("- 当前为手机接入点模式：请使用 `dshgo_phone_chat` 将任务委托给手机端 `dsh-Go` 的模型和会话执行，或调用 `dshgo_switch_endpoint` 切回 PC 接入点模式。");
    }

    try {
      this.promptDisposer = this.systemPromptService.section({
        name: "plugin:dsh-go-bridge-pc",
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
      description: "查看当前连接的手机设备、dsh-Go 引擎状态、已同步工具数量、接入点模式(pc/phone)与 ADB 屏幕模式(view-only/takeover)。",
      parameters: { type: "object", properties: {} },
      output: {
        schema: { type: "object", additionalProperties: true },
        render: (_a: unknown, v: unknown) => [{ type: "text", text: JSON.stringify(v, null, 2) }],
      },
      isConcurrencySafe: () => true,
      execute: async () => this.host.getStateSummary(),
    });

    reg({
      name: "dshgo_switch_endpoint",
      description: "切换 DSH Go 桥接的 API 接入点模式：'pc' 使用电脑 DSH 已配模型直接调用手机全部工具（手机免配 API）；'phone' 切换为使用手机 dsh-Go 自身的接入点与会话。",
      parameters: {
        type: "object",
        properties: {
          mode: { type: "string", enum: ["pc", "phone"], description: "目标接入点模式：pc 或 phone" },
        },
        required: ["mode"],
      },
      output: {
        schema: { type: "object", additionalProperties: true },
        render: (_a: unknown, v: unknown) => [{ type: "text", text: JSON.stringify(v, null, 2) }],
      },
      isConcurrencySafe: () => false,
      execute: async (args: { mode: EndpointMode }) => this.host.setEndpointMode(args.mode),
    });

    reg({
      name: "dshgo_phone_chat",
      description: "使用手机 dsh-Go 自身的接入点发送对话或查看手机历史会话（适合手机接入点模式，或希望复用手机端历史对话与记忆时）。",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["send", "list_sessions"], description: "send 发送消息，list_sessions 列出手机会话" },
          sessionId: { type: "string", description: "可选：继续已有手机会话的 ID；不填则新建会话" },
          prompt: { type: "string", description: "action=send 时要发给手机 dsh-Go 的消息内容" },
        },
        required: ["action"],
      },
      output: {
        schema: { type: "object", additionalProperties: true },
        render: (_a: unknown, v: unknown) => [{ type: "text", text: JSON.stringify(v, null, 2) }],
      },
      isConcurrencySafe: () => false,
      execute: async (args: { action: "send" | "list_sessions"; sessionId?: string; prompt?: string }) => {
        if (args.action === "list_sessions") {
          const sessions = await this.host.listPhoneSessions();
          return { ok: true, sessions };
        }
        return this.host.sendPhoneChat({ sessionId: args.sessionId, prompt: args.prompt || "" });
      },
    });

    reg({
      name: "dshgo_screen_snapshot",
      description: "通过 ADB 截取当前手机主屏或 dsh-Go 后台虚拟屏画面（只读操作，仅查看模式也可用）。",
      parameters: {
        type: "object",
        properties: {
          displayId: { type: "integer", description: "可选：显示屏 ID，默认 0（主屏）或当前选中的屏幕" },
        },
      },
      output: {
        schema: { type: "object", additionalProperties: true },
        render: (_a: unknown, v: unknown) => {
          const shot = v as { base64Png?: string; width?: number; height?: number; displayId?: number };
          const blocks: Array<Record<string, unknown>> = [
            { type: "text", text: `手机屏幕截图 (displayId=${shot.displayId ?? 0}, ${shot.width}x${shot.height})` },
          ];
          if (shot.base64Png) {
            blocks.push({ type: "image", mimeType: "image/png", data: shot.base64Png });
          }
          return blocks;
        },
      },
      isConcurrencySafe: () => true,
      execute: async (args: { displayId?: number }) => this.host.capturePhoneScreenshot(args?.displayId),
    });

    reg({
      name: "dshgo_adb_action",
      description: "通过 ADB 直接向手机发送点击、滑动、输入、按键或启动应用指令。注意：仅在「接管操作 (takeover)」模式下允许执行，处于「仅查看」模式时将被安全门拦截。",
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
