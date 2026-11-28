import { randomUUID } from "node:crypto";
import { PhoneRunController } from "./phone-run-controller.js";

const SELF_PREFIX = "dshgo_bridge_";
const IMAGE_COMPRESS_THRESHOLD_BYTES = 3 * 1024 * 1024;

function isPlainObject(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function enrichToolHints(name, args, value, blocks) {
  const combinedText = [
    ...blocks.filter((b) => b.type === "text" && typeof b.text === "string").map((b) => b.text),
    typeof value === "string" ? value : "",
  ].join("\n");

  const hints = [];

  if (name === "mcp__phone__diagnostics" && /diagnostics_caller_required/i.test(combinedText)) {
    hints.push(
      "提示：手机端 diagnostics 工具需要有效的 phoneCaller 上下文。请确认手机端 dsh-go-bridge 插件已更新至最新版本并重启 dsh-Go。"
    );
  }

  if (
    name === "mcp__phone__android_shell" &&
    ((isPlainObject(value) && value.errorCode === "disabled") || /"errorCode"\s*:\s*"disabled"|\bdisabled\b/i.test(combinedText))
  ) {
    hints.push(
      "提示：Android Shell 当前处于关闭状态。如需使用 shell 命令，请在手机端 dsh-Go「手机操控 → 更多设置 → Android Shell」中开启 Shizuku 或自连 ADB 权限（注意：投屏与常规点击/滑屏/截屏工具无需 Shizuku）。"
    );
  }

  if (name === "mcp__phone__apps") {
    const query = typeof args?.query === "string" ? args.query : "";
    const emptyLike = /"\s*apps\s*"\s*:\s*\[\s*\]|^\s*\[\s*\]\s*$|未找到|0\s*个/i.test(combinedText);
    if (emptyLike || /dsh/i.test(query)) {
      hints.push(
        "提示：部分系统或自身应用（如 DSH Go）可能不出现在 apps 搜索结果中，但可直接调用 open({ app: \"DSH Go\" }) 打开。"
      );
    }
  }

  if (
    (name === "mcp__phone__tap" || name === "mcp__phone__tap_xy") &&
    /文本没变|界面没变|屏幕没变|未变化|unchanged|no change/i.test(combinedText)
  ) {
    hints.push(
      "提示：点击后界面文本未变化，目标位置可能被引导浮层、系统弹窗或悬浮控制条遮挡，建议调用 dshgo_screenshot 截屏核实实际画面。"
    );
  }

  if (hints.length === 0) return blocks;
  return [...blocks, { type: "text", text: hints.join("\n") }];
}

export function normalizeSchema(def) {
  if (isPlainObject(def.parameters)) {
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

/**
 * Light schema-guided argument coercion for LLM tool calls (e.g., `"540"` -> `540`, `"true"` -> `true`).
 */
export function coerceArgsBySchema(rawArgs, schema) {
  if (!isPlainObject(rawArgs)) return {};
  const properties = isPlainObject(schema?.properties) ? schema.properties : null;
  if (!properties) return { ...rawArgs };

  const out = { ...rawArgs };
  for (const [key, propSchema] of Object.entries(properties)) {
    if (!(key in out) || !isPlainObject(propSchema)) continue;
    const val = out[key];
    const targetType = Array.isArray(propSchema.type) ? propSchema.type.find((t) => t !== "null") : propSchema.type;

    if ((targetType === "number" || targetType === "integer") && typeof val === "string") {
      const trimmed = val.trim();
      if (trimmed !== "" && /^-?\d+(?:\.\d+)?$/.test(trimmed)) {
        const parsed = Number(trimmed);
        if (Number.isFinite(parsed)) {
          out[key] = targetType === "integer" ? Math.round(parsed) : parsed;
        }
      }
    } else if (targetType === "boolean" && typeof val === "string") {
      const lower = val.trim().toLowerCase();
      if (lower === "true" || lower === "1") out[key] = true;
      else if (lower === "false" || lower === "0") out[key] = false;
    } else if (targetType === "string" && (typeof val === "number" || typeof val === "boolean")) {
      out[key] = String(val);
    } else if ((targetType === "object" || targetType === "array") && typeof val === "string") {
      const trimmed = val.trim();
      if (
        (targetType === "object" && trimmed.startsWith("{") && trimmed.endsWith("}")) ||
        (targetType === "array" && trimmed.startsWith("[") && trimmed.endsWith("]"))
      ) {
        try {
          const parsed = JSON.parse(trimmed);
          if (targetType === "array" ? Array.isArray(parsed) : isPlainObject(parsed)) {
            out[key] = parsed;
          }
        } catch {
          // Keep original string if invalid JSON.
        }
      }
    }
  }
  return out;
}

let cachedSharp = undefined;
async function tryLoadSharp() {
  if (cachedSharp !== undefined) return cachedSharp;
  try {
    const mod = await import("sharp");
    cachedSharp = mod?.default ?? mod;
  } catch {
    cachedSharp = null;
  }
  return cachedSharp;
}

/**
 * Automatically compress oversized images (e.g. > 3MB raw PNG screenshots) to WebP/JPEG
 * when `sharp` is available in the host runtime, preventing 413 payload errors and speeding up transfers.
 */
async function maybeCompressImageBlock(block) {
  if (!block || block.type !== "image" || typeof block.data !== "string") return block;
  const approxBytes = Math.floor((block.data.length * 3) / 4);
  if (approxBytes <= IMAGE_COMPRESS_THRESHOLD_BYTES) return block;

  const sharp = await tryLoadSharp();
  if (!sharp) return block;

  try {
    const inputBuf = Buffer.from(block.data, "base64");
    const webpBuf = await sharp(inputBuf)
      .resize({ width: 1440, height: 1440, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
    if (webpBuf.byteLength > 0 && webpBuf.byteLength < inputBuf.byteLength) {
      return {
        type: "image",
        mimeType: "image/webp",
        data: webpBuf.toString("base64"),
      };
    }
  } catch {
    // Fall back to original bytes if sharp fails.
  }
  return block;
}

function classifyToolSource(name) {
  if (name.startsWith("mcp__phone__")) return "phone-control";
  if (name.startsWith("mcp__")) return "mcp";
  if (/^(bash|pwsh|terminal|read|write|edit|str_replace|fs_|glob|grep)/i.test(name)) return "runtime";
  return "plugin";
}

/**
 * Hardened phone tool proxy:
 * - Light schema-guided argument coercion (`"540"` -> `540`)
 * - Oversized screenshot auto-compression
 * - Consistent structured errors `{ ok: false, error: { code, message, retryable, hint } }`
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
    this.phoneRunController =
      options.phoneRunController ||
      new PhoneRunController(ctx, {
        idleEndMs: options.phoneRunIdleEndMs,
        relayDispatcher: options.relayDispatcher,
      });
  }

  async endPhoneRun(options = {}) {
    return this.phoneRunController.endRun(options);
  }

  dispose() {
    this.phoneRunController?.dispose?.();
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

  async executeTool(name, rawArgs, options = {}) {
    const toolsSvc = this.getToolsService();
    if (!toolsSvc) {
      return {
        ok: false,
        error: {
          code: "tools_unavailable",
          message: "手机端 dsh-Go 工具服务未就绪",
          retryable: true,
          hint: "请等待手机端 dsh-Go 启动完成后重试",
        },
      };
    }
    const defs = this.listDefinitions();
    const def = defs.find((d) => d.name === name);
    if (!def) {
      return {
        ok: false,
        error: {
          code: "tool_not_found",
          message: `手机端未找到工具：${name}`,
          retryable: false,
          hint: "检查手机端插件或 MCP 服务是否已启用",
        },
      };
    }

    const schema = normalizeSchema(def);
    const args = coerceArgsBySchema(rawArgs, schema);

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

    const phoneCaller = this.phoneRunController.beginCall(name, {
      sessionId: options.sessionId,
      runId: options.runId,
    });

    const execContext = {
      callId: options.callId || `pc_call_${randomUUID()}`,
      caller: options.caller || "dsh-go-bridge",
      signal: controller.signal,
      ctx: this.ctx,
      ...(phoneCaller ? { phoneCaller } : {}),
    };

    try {
      let value;
      if (typeof def.execute === "function") {
        value = await def.execute(args, execContext);
      } else {
        return {
          ok: false,
          error: {
            code: "tool_not_executable",
            message: `工具 ${name} 缺少 execute 方法`,
            retryable: false,
          },
        };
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
      // Prefer raw MCP `value.content` so raw image data is preserved for PC `ctx.attachments` persistence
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

      blocks = await Promise.all(blocks.map((b) => maybeCompressImageBlock(b)));
      blocks = enrichToolHints(name, args, value, blocks);

      return { ok: true, value, blocks };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isAborted = controller.signal.aborted;
      const isTransient = /ECONNRESET|ETIMEDOUT|EPIPE|temporarily|busy|timeout/i.test(msg);
      return {
        ok: false,
        error: {
          code: isAborted ? "aborted" : isTransient ? "transient_error" : "execution_failed",
          message: msg,
          retryable: !isAborted && isTransient,
          ...(isTransient ? { hint: "手机端工具暂时繁忙或超时，可重试" } : {}),
        },
      };
    } finally {
      this.phoneRunController.finishCall(name);
    }
  }
}
