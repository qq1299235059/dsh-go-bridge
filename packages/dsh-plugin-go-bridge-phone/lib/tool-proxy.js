import { randomUUID } from "node:crypto";

const SELF_PREFIX = "dshgo_bridge_";

function isPlainObject(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function normalizeSchema(def) {
  if (isPlainObject(def.parameters)) {
    // Handle both raw JSON Schema (`{ type: 'object', properties: ... }`)
    // and DSH author shorthand (`{ propName: { type: 'string', required: true } }`).
    if (def.parameters.type === "object" && isPlainObject(def.parameters.properties)) {
      return def.parameters;
    }
    const properties = {};
    const required = [];
    for (const [k, v] of Object.entries(def.parameters)) {
      if (!isPlainObject(v)) continue;
      const copy = { ...v };
      if (copy.required === true) {
        required.push(k);
        delete copy.required;
      }
      properties[k] = copy;
    }
    return {
      type: "object",
      properties,
      ...(required.length > 0 ? { required } : {}),
    };
  }
  return { type: "object", properties: {} };
}

function classifyToolSource(name) {
  if (name.startsWith("mcp__phone__")) return "phone-control";
  if (name.startsWith("mcp__")) return "mcp";
  if (/^(bash|pwsh|terminal|read|write|edit|str_replace|fs_|glob|grep)/i.test(name)) return "runtime";
  return "plugin";
}

/**
 * Exposes all agent tools registered inside phone `dsh-Go` (`ctx.tools`) over the
 * authenticated bridge so PC-side DSH can invoke them using PC's own API endpoint.
 */
export class PhoneToolProxy {
  constructor(ctx, options = {}) {
    this.ctx = ctx;
    this.exposeAllTools = options.exposeAllTools !== false;
    this.include = Array.isArray(options.toolInclude) ? options.toolInclude : null;
    this.exclude = new Set(Array.isArray(options.toolExclude) ? options.toolExclude : []);
    this.rev = 1;
    this.onToolsChanged = typeof options.onToolsChanged === "function" ? options.onToolsChanged : null;
    this.onHandoff = typeof options.onHandoff === "function" ? options.onHandoff : null;
  }

  bumpRevision() {
    this.rev++;
    this.onToolsChanged?.(String(this.rev));
  }

  getToolsService() {
    try {
      return this.ctx?.get?.("tools");
    } catch {
      return undefined;
    }
  }

  listDefinitions() {
    const toolsSvc = this.getToolsService();
    if (!toolsSvc) return [];
    let rawDefs = [];
    if (typeof toolsSvc.definitions === "function") {
      rawDefs = [...toolsSvc.definitions()];
    } else if (typeof toolsSvc.list === "function") {
      rawDefs = [...toolsSvc.list()];
    }
    return rawDefs.filter((def) => {
      if (!def || typeof def.name !== "string" || !def.name) return false;
      if (def.name.startsWith(SELF_PREFIX) || def.name === "run_code") return false;
      if (this.exclude.has(def.name)) return false;
      if (this.include && this.include.length > 0) {
        return this.include.some((pat) => (pat.endsWith("*") ? def.name.startsWith(pat.slice(0, -1)) : def.name === pat));
      }
      if (!this.exposeAllTools) {
        return def.name.startsWith("mcp__phone__");
      }
      return true;
    });
  }

  listToolsPayload() {
    const defs = this.listDefinitions();
    return {
      rev: String(this.rev),
      tools: defs.map((def) => ({
        name: def.name,
        description: typeof def.description === "string" ? def.description : `Phone dsh-Go tool: ${def.name}`,
        parameters: normalizeSchema(def),
        source: classifyToolSource(def.name),
        isConcurrencySafe: typeof def.isConcurrencySafe === "function" ? Boolean(def.isConcurrencySafe()) : false,
      })),
    };
  }

  async executeTool(name, args, options = {}) {
    const toolsSvc = this.getToolsService();
    if (!toolsSvc) {
      return { ok: false, error: { code: "tools_unavailable", message: "手机端 dsh-Go 工具服务未就绪" } };
    }
    const defs = this.listDefinitions();
    const def = defs.find((d) => d.name === name);
    if (!def) {
      return { ok: false, error: { code: "tool_not_found", message: `手机端未找到工具：${name}` } };
    }

    // Notify PC side if phone AI/tool requests manual user handoff (e.g. CAPTCHA/payment/login).
    if (name === "mcp__phone__handoff") {
      this.onHandoff?.({
        tool: name,
        reason: typeof args?.reason === "string" ? args.reason : "手机端请求人工接管",
        at: Date.now(),
      });
    }

    const controller = new AbortController();
    if (options.signal) {
      if (options.signal.aborted) controller.abort(options.signal.reason);
      else options.signal.addEventListener("abort", () => controller.abort(options.signal.reason), { once: true });
    }

    const execContext = {
      callId: options.callId || `pc_call_${randomUUID()}`,
      caller: options.caller || "dsh-go-bridge",
      signal: controller.signal,
      ctx: this.ctx,
    };

    try {
      let value;
      if (typeof def.execute === "function") {
        value = await def.execute(isPlainObject(args) ? args : {}, execContext);
      } else {
        return { ok: false, error: { code: "tool_not_executable", message: `工具 ${name} 缺少 execute 方法` } };
      }

      const normalizeBlock = (b) => {
        if (!isPlainObject(b)) return null;
        if (b.type === "text" && typeof b.text === "string") return { type: "text", text: b.text };
        if (b.type === "image" && typeof b.data === "string" && b.data.length > 0) {
          return { type: "image", mimeType: b.mimeType || b.mediaType || "image/png", data: b.data };
        }
        if (b.type === "image" && isPlainObject(b.source) && typeof b.source.data === "string" && b.source.data.length > 0) {
          return { type: "image", mimeType: b.source.media_type || b.source.mimeType || "image/png", data: b.source.data };
        }
        return null;
      };

      let blocks = [];
      // Prefer raw MCP `value.content` directly because `@deepseek-ai/dsh-mcp-client`'s
      // `output.render()` replaces image blocks with `[image unavailable: ...]` text placeholders.
      if (isPlainObject(value) && Array.isArray(value.content)) {
        const extracted = value.content.map(normalizeBlock).filter(Boolean);
        if (extracted.some((b) => b.type === "image") || extracted.length > 0) {
          blocks = extracted;
        }
      }

      if (blocks.length === 0 && def.output && typeof def.output.render === "function") {
        try {
          const rendered = def.output.render(args, value);
          if (Array.isArray(rendered)) {
            blocks = rendered
              .map((b) => normalizeBlock(b) ?? (isPlainObject(b) ? { type: "text", text: JSON.stringify(b) } : null))
              .filter(Boolean);
          }
        } catch {
          // Fall back to JSON stringification below.
        }
      }
      if (blocks.length === 0) {
        blocks = [
          {
            type: "text",
            text: typeof value === "string" ? value : JSON.stringify(value ?? null, null, 2),
          },
        ];
      }
      return { ok: true, value, blocks };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return {
        ok: false,
        error: {
          code: controller.signal.aborted ? "aborted" : "execution_failed",
          message: msg,
        },
      };
    }
  }
}
