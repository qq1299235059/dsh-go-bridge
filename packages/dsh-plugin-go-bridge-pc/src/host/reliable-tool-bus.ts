import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  detectImageMimeAndSize,
  type BridgeStructuredError,
  type ControlMode,
  type PhoneToolDefinition,
  type SupervisorState,
  type ToolScopeMode,
} from "@dsh-go-bridge/core";

export type SupportedImageMediaType = "image/png" | "image/jpeg" | "image/webp" | "image/gif";

const SUPPORTED_IMAGE_MEDIA_TYPES = new Set<string>(["image/png", "image/jpeg", "image/webp", "image/gif"]);

/** Official `@deepseek-ai/dsh-attachment` `ImageAttachmentRef` shape. */
export interface DshImageAttachmentRef {
  attachmentId: string;
  mediaType: SupportedImageMediaType;
  bytes: number;
  width: number;
  height: number;
  name?: string;
  originalDimensions?: { width: number; height: number };
}

export interface DshAttachmentsLike {
  saveImage?: (input: { data: Uint8Array; mediaType: SupportedImageMediaType; name?: string }) => Promise<DshImageAttachmentRef>;
  putImage?: (input: { data: Uint8Array; mediaType: SupportedImageMediaType; name?: string }) => Promise<DshImageAttachmentRef>;
  storeImage?: (input: { data: Uint8Array; mediaType: SupportedImageMediaType; name?: string }) => Promise<DshImageAttachmentRef>;
  put?: (input: { data: Uint8Array; mediaType: SupportedImageMediaType; name?: string }) => Promise<DshImageAttachmentRef>;
}

export interface DshToolsLike {
  register: (definition: Record<string, unknown>) => () => void;
}

export interface DshSystemPromptLike {
  section: (opts: { name: string; order: number; text: string; interpolate?: boolean }) => () => void;
}

export type PersistedOutputBlock =
  | { type: "text"; text: string }
  | { type: "image"; attachment: DshImageAttachmentRef };

export interface BridgeToolHost {
  getStateSummary(): Record<string, unknown>;
  getSupervisorState(): SupervisorState;
  getToolScope(): ToolScopeMode;
  getControlMode(): ControlMode;
  waitUntilReady(timeoutMs?: number): Promise<unknown>;
  executePhoneTool(
    name: string,
    args: Record<string, unknown>,
    options?: { signal?: AbortSignal; idempotent?: boolean }
  ): Promise<{
    ok: boolean;
    value?: unknown;
    blocks?: Array<{ type: string; text?: string; mimeType?: string; data?: string }>;
    error?: BridgeStructuredError | { code: string; message: string };
  }>;
  capturePhoneScreenshot(displayId?: number): Promise<{
    base64Png: string;
    base64Data?: string;
    mimeType?: string;
    width: number;
    height: number;
    displayId: number;
  }>;
  runAdbAction(
    action: "tap" | "swipe" | "text" | "keyevent" | "launch",
    params: Record<string, unknown>
  ): Promise<{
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
  readOnly: boolean;
}

const READ_ONLY_TOOL_RE = /(screen|screenshot|ui|tree|list|get|status|info|read|query|inspect)/i;

export function isReadOnlyPhoneTool(def: Pick<PhoneToolDefinition, "name" | "isConcurrencySafe">): boolean {
  return Boolean(def.isConcurrencySafe) || READ_ONLY_TOOL_RE.test(def.name);
}

/**
 * Collision-proof proxy tool naming capped strictly at 64 chars.
 * When `prefix + sanitized` exceeds 64 chars, truncates the body and appends `_<8-char sha256>`.
 * With default prefix `dshgo__` (7 chars): `7 + 48 + 1 + 8 = 64` chars exact.
 */
export function buildProxyToolName(originalName: string, prefix = "dshgo__"): string {
  const safePrefix = prefix.replace(/[^A-Za-z0-9_-]/g, "_");
  const safeBody = originalName.replace(/[^A-Za-z0-9_-]/g, "_");
  const full = `${safePrefix}${safeBody}`;
  if (full.length <= 64) return full;

  const hash = createHash("sha256").update(originalName, "utf8").digest("hex").slice(0, 8);
  const maxBodyLen = Math.max(1, 64 - safePrefix.length - 1 - hash.length);
  return `${safePrefix}${safeBody.slice(0, maxBodyLen)}_${hash}`;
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
    const proxyName = buildProxyToolName(def.name, prefix);
    result.push({
      def,
      info: {
        originalName: def.name,
        proxyName,
        source: def.source || "phone",
        description: def.description,
        readOnly: isReadOnlyPhoneTool(def),
      },
    });
  }
  return result;
}

function isValidImageAttachmentRef(ref: unknown): ref is DshImageAttachmentRef {
  if (!ref || typeof ref !== "object") return false;
  const r = ref as Record<string, unknown>;
  return (
    typeof r.attachmentId === "string" &&
    r.attachmentId.length > 0 &&
    typeof r.mediaType === "string" &&
    SUPPORTED_IMAGE_MEDIA_TYPES.has(r.mediaType) &&
    typeof r.bytes === "number" &&
    r.bytes > 0 &&
    typeof r.width === "number" &&
    r.width > 0 &&
    typeof r.height === "number" &&
    r.height > 0
  );
}

function extensionForMediaType(mediaType: string | null): string {
  if (mediaType === "image/jpeg") return "jpg";
  if (mediaType === "image/webp") return "webp";
  if (mediaType === "image/gif") return "gif";
  return "png";
}

function saveFallbackTempImage(bytes: Uint8Array, mediaType: string | null, label: string): string {
  const dir = join(tmpdir(), "dsh-go-bridge-screenshots");
  mkdirSync(dir, { recursive: true });
  const safeLabel = label.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 32) || "screenshot";
  const ext = extensionForMediaType(mediaType);
  const filePath = join(dir, `${safeLabel}-${Date.now()}-${randomUUID().slice(0, 6)}.${ext}`);
  writeFileSync(filePath, bytes);
  return filePath;
}

/**
 * Persist raw image bytes through the host `ctx.attachments` store into a canonical
 * `{ type: "image", attachment: ImageAttachmentRef }` block.
 *
 * CRITICAL INVARIANT (prevents `Cannot read properties of undefined (reading 'attachmentId')`):
 * NEVER returns inline base64 `{ type: "image", mimeType, data }`.
 * If `attachments` is absent, rejects the image, or the bytes are not a valid raster format,
 * saves the bytes to a temp file and degrades safely to a `{ type: "text", text }` block.
 */
export async function persistImageToBlock(
  attachments: DshAttachmentsLike | null | undefined,
  base64Data: string,
  declaredMimeType: string | undefined,
  displayName: string
): Promise<PersistedOutputBlock> {
  const cleanB64 = base64Data.replace(/^data:[^;]+;base64,/, "").trim();
  const buf = Buffer.from(cleanB64, "base64");
  if (buf.byteLength === 0) {
    return { type: "text", text: `截图内容为空 (${displayName})` };
  }

  const detected = detectImageMimeAndSize(buf);
  const resolvedMediaType = detected.mimeType ?? (declaredMimeType && SUPPORTED_IMAGE_MEDIA_TYPES.has(declaredMimeType) ? (declaredMimeType as SupportedImageMediaType) : null);

  if (!resolvedMediaType || !SUPPORTED_IMAGE_MEDIA_TYPES.has(resolvedMediaType)) {
    const filePath = saveFallbackTempImage(buf, declaredMimeType ?? null, displayName);
    return {
      type: "text",
      text: `截图已保存至 ${filePath}（不支持的图片格式：${declaredMimeType || "unknown"}，未写入附件服务）`,
    };
  }

  const saveFn =
    attachments?.saveImage?.bind(attachments) ??
    attachments?.putImage?.bind(attachments) ??
    attachments?.storeImage?.bind(attachments) ??
    attachments?.put?.bind(attachments);

  if (!saveFn) {
    const filePath = saveFallbackTempImage(buf, resolvedMediaType, displayName);
    return {
      type: "text",
      text: `截图已保存至 ${filePath}（当前宿主未挂载附件服务）`,
    };
  }

  try {
    const uint8 = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
    const ref = await saveFn({
      data: uint8,
      mediaType: resolvedMediaType,
      name: `${displayName}.${extensionForMediaType(resolvedMediaType)}`,
    });
    if (!isValidImageAttachmentRef(ref)) {
      const filePath = saveFallbackTempImage(buf, resolvedMediaType, displayName);
      return {
        type: "text",
        text: `截图已保存至 ${filePath}（附件服务返回了无效引用，已降级为文件路径）`,
      };
    }
    return {
      type: "image",
      attachment: ref,
    };
  } catch (err) {
    const filePath = saveFallbackTempImage(buf, resolvedMediaType, displayName);
    const detail = err instanceof Error ? err.message : String(err);
    return {
      type: "text",
      text: `截图已保存至 ${filePath}（附件入库失败：${detail}）`,
    };
  }
}

/**
 * Pure synchronous renderer for persisted tool blocks.
 * Strictly guarantees every emitted `image` block carries a valid `attachment.attachmentId`.
 */
export function renderPersistedBlocks(blocks: PersistedOutputBlock[] | undefined, fallbackValue: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(blocks) && blocks.length > 0) {
    const rendered: Array<Record<string, unknown>> = [];
    for (const b of blocks) {
      if (b.type === "image" && isValidImageAttachmentRef(b.attachment)) {
        rendered.push({ type: "image", attachment: b.attachment });
      } else if (b.type === "text" && typeof b.text === "string") {
        rendered.push({ type: "text", text: b.text });
      } else {
        rendered.push({ type: "text", text: JSON.stringify(b) });
      }
    }
    if (rendered.length > 0) return rendered;
  }
  return [{ type: "text", text: JSON.stringify(fallbackValue ?? null, null, 2) }];
}

/**
 * High-reliability DSH tool bus (`ReliableToolBus`):
 * - Persists all phone screenshots/images via `ctx.attachments.saveImage()` inside `execute()`
 *   so `output.render()` strictly outputs `{ type: "image", attachment: ImageAttachmentRef }`.
 * - Retains registered tool handles across transient reconnects (`waitUntilReady(8000)`).
 * - Retries read-only tools automatically on tunnel drops; serializes mutating writes via FIFO queue.
 * - Keeps human `InputGate` strictly separate from Agent tool execution.
 */
export class ReliableToolBus {
  private readonly ctx: {
    inject?: (deps: string[], cb: (scoped: Record<string, unknown>) => void) => void;
    get?: (name: string) => unknown;
  };
  private readonly host: BridgeToolHost;
  private readonly prefix: string;
  private readonly include: string[] | null;
  private readonly exclude: Set<string>;
  private readonly waitReadyTimeoutMs: number;

  private toolsService: DshToolsLike | null = null;
  private attachmentsService: DshAttachmentsLike | null = null;
  private systemPromptService: DshSystemPromptLike | null = null;
  private staticDisposers: Array<() => void> = [];
  private dynamicDisposers: Array<() => void> = [];
  private promptDisposer: (() => void) | null = null;
  private synced: SyncedProxyToolInfo[] = [];
  private writeQueue: Promise<unknown> = Promise.resolve();

  constructor(
    ctx: { inject?: (deps: string[], cb: (scoped: Record<string, unknown>) => void) => void; get?: (name: string) => unknown },
    host: BridgeToolHost,
    options: { prefix?: string; include?: string[]; exclude?: string[]; waitReadyTimeoutMs?: number } = {}
  ) {
    this.ctx = ctx;
    this.host = host;
    this.prefix = options.prefix ?? "dshgo__";
    this.include = Array.isArray(options.include) && options.include.length > 0 ? options.include : null;
    this.exclude = new Set(Array.isArray(options.exclude) ? options.exclude : []);
    this.waitReadyTimeoutMs = options.waitReadyTimeoutMs ?? 8000;
  }

  getSyncedTools(): SyncedProxyToolInfo[] {
    return [...this.synced];
  }

  private resolveAttachments(): DshAttachmentsLike | null {
    if (this.attachmentsService) return this.attachmentsService;
    try {
      const found = this.ctx.get?.("attachments") as DshAttachmentsLike | undefined;
      if (found) {
        this.attachmentsService = found;
        return found;
      }
    } catch {
      // Ignore if host lacks attachments service.
    }
    return null;
  }

  private enqueueWrite<T>(task: () => Promise<T>): Promise<T> {
    const next = this.writeQueue.then(task, task);
    this.writeQueue = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

  attach(onReady?: () => void): void {
    const mountTools = (tools: DshToolsLike) => {
      if (this.toolsService === tools) return;
      this.toolsService = tools;
      this.registerStaticTools();
      onReady?.();
    };
    const mountAttachments = (att: DshAttachmentsLike) => {
      this.attachmentsService = att;
    };
    const mountPrompt = (sp: DshSystemPromptLike) => {
      this.systemPromptService = sp;
      this.refreshSystemPrompt();
    };

    if (typeof this.ctx.inject === "function") {
      this.ctx.inject(["tools", "attachments"], (scoped) => {
        if (scoped.attachments) mountAttachments(scoped.attachments as DshAttachmentsLike);
        if (scoped.tools) mountTools(scoped.tools as DshToolsLike);
      });
      this.ctx.inject(["tools"], (scoped) => {
        if (scoped.tools) mountTools(scoped.tools as DshToolsLike);
      });
      this.ctx.inject(["attachments"], (scoped) => {
        if (scoped.attachments) mountAttachments(scoped.attachments as DshAttachmentsLike);
      });
      this.ctx.inject(["systemPrompt"], (scoped) => {
        if (scoped.systemPrompt) mountPrompt(scoped.systemPrompt as DshSystemPromptLike);
      });
    } else {
      const att = this.ctx.get?.("attachments") as DshAttachmentsLike | undefined;
      if (att) mountAttachments(att);
      const t = this.ctx.get?.("tools") as DshToolsLike | undefined;
      if (t) mountTools(t);
      const sp = this.ctx.get?.("systemPrompt") as DshSystemPromptLike | undefined;
      if (sp) mountPrompt(sp);
    }
  }

  /**
   * Sync dynamic proxy registrations for all phone dsh-Go tools.
   * Only called on initial ready or `tools_changed` — NEVER torn down on transient disconnects!
   */
  syncPhoneTools(tools: PhoneToolDefinition[]): SyncedProxyToolInfo[] {
    this.clearDynamicTools();
    if (!this.toolsService) {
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

      const runInvocation = async (args: Record<string, unknown>, signal?: AbortSignal) => {
        try {
          await this.host.waitUntilReady(this.waitReadyTimeoutMs);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          return {
            ok: false,
            error: {
              code: "phone_reconnecting",
              message: msg,
              retryable: true,
            },
            renderedBlocks: [{ type: "text", text: `手机工具 ${def.name} 暂不可用：${msg}` }] satisfies PersistedOutputBlock[],
          };
        }

        const res = await this.host.executePhoneTool(def.name, args || {}, {
          signal,
          idempotent: info.readOnly,
        });

        if (res?.ok === false) {
          const errMsg = res.error?.message || "unknown error";
          const hint = (res.error as BridgeStructuredError | undefined)?.hint;
          return {
            ok: false,
            error: res.error,
            renderedBlocks: [
              {
                type: "text",
                text: `手机工具 ${def.name} 执行失败：${errMsg}${hint ? `（提示：${hint}）` : ""}`,
              },
            ] satisfies PersistedOutputBlock[],
          };
        }

        const persistedBlocks: PersistedOutputBlock[] = [];
        if (Array.isArray(res?.blocks) && res.blocks.length > 0) {
          let imgIdx = 0;
          for (const b of res.blocks) {
            if (b.type === "image" && typeof b.data === "string" && b.data.length > 0) {
              imgIdx += 1;
              const block = await persistImageToBlock(
                this.resolveAttachments(),
                b.data,
                b.mimeType,
                `${def.name}-${imgIdx}`
              );
              persistedBlocks.push(block);
            } else if (b.type === "text" && typeof b.text === "string") {
              persistedBlocks.push({ type: "text", text: b.text });
            } else {
              persistedBlocks.push({ type: "text", text: JSON.stringify(b) });
            }
          }
        } else {
          persistedBlocks.push({
            type: "text",
            text: JSON.stringify(res?.value ?? res ?? null, null, 2),
          });
        }

        return {
          ok: true,
          value: res?.value,
          renderedBlocks: persistedBlocks,
        };
      };

      try {
        const dispose = this.toolsService.register({
          name: info.proxyName,
          description: `[手机 dsh-Go 工具 · ${info.source}] ${def.description}`,
          parameters,
          output: {
            schema: { type: "object", additionalProperties: true },
            render: (_args: unknown, value: unknown) => {
              const v = value as { renderedBlocks?: PersistedOutputBlock[] } | null;
              return renderPersistedBlocks(v?.renderedBlocks, value);
            },
          },
          isConcurrencySafe: () => info.readOnly,
          execute: async (args: Record<string, unknown>, exec?: { signal?: AbortSignal }) => {
            if (info.readOnly) {
              return runInvocation(args, exec?.signal);
            }
            return this.enqueueWrite(() => runInvocation(args, exec?.signal));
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
    const supState = this.host.getSupervisorState();
    const lines = [
      "## DSH Go 手机桥接能力 (v2)",
      `- 当前连接状态：**${supState}**（统一 ADB 隧道承载 60fps 投屏与工具调用）。`,
      `- 当前工具协作范围：**${toolScope === "collaborate" ? "跨端协作 (collaborate：同时开放手机工具与 PC 本地工具)" : "仅控制手机 (phone-only：仅挂载手机端工具，隔离 PC 本地工具)"}**。`,
      `- 人工面板接管状态：${ctrl === "takeover" ? "用户正在接管操控面板" : "面板处于仅查看模式"}（注意：仅查看模式只限制用户在右侧面板的鼠标点击，不影响你正常调用手机工具）。`,
    ];
    if (this.synced.length > 0) {
      const sample = this.synced
        .slice(0, 12)
        .map((t) => `\`${t.proxyName}\``)
        .join("、");
      lines.push(
        `- 已同步 ${this.synced.length} 个手机 dsh-Go 工具（前缀 \`${this.prefix}\`）：${sample}${this.synced.length > 12 ? " 等" : ""}。截屏可使用 \`dshgo_screenshot\` 或 \`${this.prefix}mcp__phone__screen\`。`
      );
    } else {
      lines.push("- 手机端尚未配对，请提示用户在右侧手机屏幕面板完成首次一键配对。");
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
      description: "查看当前连接的手机设备、ADB 传输通道、投屏状态、已同步工具数量与协作范围。",
      parameters: { type: "object", properties: {} },
      output: {
        schema: { type: "object", additionalProperties: true },
        render: (_a: unknown, v: unknown) => [{ type: "text", text: JSON.stringify(v, null, 2) }],
      },
      isConcurrencySafe: () => true,
      execute: async () => this.host.getStateSummary(),
    });

    reg({
      name: "dshgo_screenshot",
      description: "通过 ADB 截取当前手机物理主屏 (displayId=0) 或指定屏幕画面，并持久化为标准 DSH 图片附件。",
      parameters: {
        type: "object",
        properties: {
          displayId: { type: "integer", description: "可选：显示屏 ID，默认 0（物理主屏）" },
        },
      },
      output: {
        schema: { type: "object", additionalProperties: true },
        render: (_a: unknown, v: unknown) => {
          const val = v as { renderedBlocks?: PersistedOutputBlock[] } | null;
          return renderPersistedBlocks(val?.renderedBlocks, v);
        },
      },
      isConcurrencySafe: () => true,
      execute: async (args: { displayId?: number }) => {
        await this.host.waitUntilReady(this.waitReadyTimeoutMs);
        const shot = await this.host.capturePhoneScreenshot(args?.displayId);
        const data = shot.base64Data || shot.base64Png;
        const mimeType = shot.mimeType || "image/png";
        const imageBlock = await persistImageToBlock(
          this.resolveAttachments(),
          data,
          mimeType,
          `dshgo_screenshot_d${shot.displayId}`
        );
        const renderedBlocks: PersistedOutputBlock[] = [
          {
            type: "text",
            text: `手机屏幕截图 (displayId=${shot.displayId}, ${shot.width}x${shot.height})`,
          },
          imageBlock,
        ];
        return {
          ok: true,
          displayId: shot.displayId,
          width: shot.width,
          height: shot.height,
          ...(imageBlock.type === "image" ? { attachment: imageBlock.attachment } : {}),
          renderedBlocks,
        };
      },
    });

    reg({
      name: "dshgo_adb_action",
      description: "通过 ADB 向手机发送点击、滑动、输入、按键或启动应用指令（写入操作自动串行排队执行）。",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["tap", "swipe", "text", "keyevent", "launch"] },
          params: {
            type: "object",
            description: "动作参数，如 {x,y} / {x1,y1,x2,y2,durationMs} / {text} / {keyCode} / {packageName}",
          },
        },
        required: ["action"],
      },
      output: {
        schema: { type: "object", additionalProperties: true },
        render: (_a: unknown, v: unknown) => [{ type: "text", text: JSON.stringify(v, null, 2) }],
      },
      isConcurrencySafe: () => false,
      execute: async (args: { action: "tap" | "swipe" | "text" | "keyevent" | "launch"; params?: Record<string, unknown> }) =>
        this.enqueueWrite(async () => {
          await this.host.waitUntilReady(this.waitReadyTimeoutMs);
          return this.host.runAdbAction(args.action, args.params || {});
        }),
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

export { ReliableToolBus as RemoteToolRegistrar };
