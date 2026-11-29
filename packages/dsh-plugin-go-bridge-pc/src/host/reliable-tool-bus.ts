import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  detectImageMimeAndSize,
  type BridgeStructuredError,
  type ControlMode,
  type PhoneSkillResourceDoc,
  type PhoneSkillSummary,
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

/**
 * Recursively convert any value into strict lossless JSON:
 * - Strips `undefined`, functions, and symbols from plain objects
 * - Converts `NaN`/`Infinity` to `null` and `BigInt` to decimal string
 * - Prevents DSH `value is not lossless JSON` tool-output validation crashes
 */
export function sanitizeLosslessJson<T = unknown>(value: T): T {
  if (value === null || value === undefined) return null as T;
  const t = typeof value;
  if (t === "string" || t === "boolean") return value;
  if (t === "number") return (Number.isFinite(value as number) ? value : null) as T;
  if (t === "bigint") return (value as bigint).toString() as T;
  if (t === "function" || t === "symbol") return null as T;
  if (value instanceof Date) return value.toISOString() as T;
  if (value instanceof Uint8Array) return Buffer.from(value).toString("base64") as T;
  if (Array.isArray(value)) {
    return value.map((item) =>
      item === undefined || typeof item === "function" || typeof item === "symbol"
        ? null
        : sanitizeLosslessJson(item)
    ) as T;
  }
  if (t === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === undefined || typeof v === "function" || typeof v === "symbol") continue;
      out[k] = sanitizeLosslessJson(v);
    }
    return out as T;
  }
  return null as T;
}

export interface DeviceToolBucketLike {
  deviceId: string;
  deviceName: string;
  deviceSlug: string;
  tools: PhoneToolDefinition[];
}

export interface BridgeToolHost {
  getStateSummary(): Record<string, unknown>;
  getSupervisorState(): SupervisorState;
  getToolScope(): ToolScopeMode;
  getControlMode(): ControlMode;
  getPhoneTools?: (deviceId?: string) => PhoneToolDefinition[];
  getAllDeviceTools?: () => DeviceToolBucketLike[];
  getPhoneSkills?: (deviceId?: string) => PhoneSkillSummary[];
  getAllDeviceSkills?: () => Array<{ deviceId: string; deviceName: string; deviceSlug: string; skills: PhoneSkillSummary[] }>;
  readPhoneSkillResource?: (skillName: string, relPath: string, deviceSelector?: string) => Promise<PhoneSkillResourceDoc>;
  waitUntilReady(timeoutMs?: number, deviceSelector?: string): Promise<unknown>;
  executePhoneTool(
    name: string,
    args: Record<string, unknown>,
    options?: { device?: string; signal?: AbortSignal; idempotent?: boolean; sessionId?: string; runId?: string }
  ): Promise<{
    ok: boolean;
    value?: unknown;
    blocks?: Array<{ type: string; text?: string; mimeType?: string; data?: string }>;
    error?: BridgeStructuredError | { code: string; message: string };
  }>;
  endPhoneRun?: (options?: {
    device?: string;
    sessionId?: string;
    runId?: string;
    completion?: string;
  }) => Promise<{ ok: boolean; ended?: boolean; reason?: string }>;
  capturePhoneScreenshot(displayId?: number, deviceSelector?: string): Promise<{
    base64Png: string;
    base64Data?: string;
    mimeType?: string;
    width: number;
    height: number;
    displayId: number;
  }>;
  runAdbAction(
    action: "tap" | "swipe" | "text" | "keyevent" | "launch",
    params: Record<string, unknown>,
    deviceSelector?: string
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
  deviceId?: string;
  deviceName?: string;
  deviceSlug?: string;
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
    on?: (event: string, listener: (...args: unknown[]) => void) => (() => void) | unknown;
    root?: {
      on?: (event: string, listener: (...args: unknown[]) => void) => (() => void) | unknown;
    };
  };
  private readonly host: BridgeToolHost;
  private readonly prefix: string;
  private readonly include: string[] | null;
  private readonly exclude: Set<string>;
  private readonly waitReadyTimeoutMs: number;
  private readonly phoneRunIdleEndMs: number;

  private toolsService: DshToolsLike | null = null;
  private attachmentsService: DshAttachmentsLike | null = null;
  private systemPromptService: DshSystemPromptLike | null = null;
  private staticDisposers: Array<() => void> = [];
  private dynamicDisposers: Array<() => void> = [];
  private lifecycleDisposers: Array<() => void> = [];
  private watchedEventTargets = new WeakSet<object>();
  private promptDisposer: (() => void) | null = null;
  private synced: SyncedProxyToolInfo[] = [];
  private writeQueue: Promise<unknown> = Promise.resolve();
  private phoneInFlight = 0;
  private phoneControlActive = false;
  private activePhoneRun: { sessionId: string; runId: string } | null = null;
  private readonly touchedDevices = new Set<string>();
  private phoneRunIdleTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    ctx: {
      inject?: (deps: string[], cb: (scoped: Record<string, unknown>) => void) => void;
      get?: (name: string) => unknown;
      on?: (event: string, listener: (...args: unknown[]) => void) => (() => void) | unknown;
      root?: {
        on?: (event: string, listener: (...args: unknown[]) => void) => (() => void) | unknown;
      };
    },
    host: BridgeToolHost,
    options: { prefix?: string; include?: string[]; exclude?: string[]; waitReadyTimeoutMs?: number; phoneRunIdleEndMs?: number } = {}
  ) {
    this.ctx = ctx;
    this.host = host;
    this.prefix = options.prefix ?? "dshgo__";
    this.include = Array.isArray(options.include) && options.include.length > 0 ? options.include : null;
    this.exclude = new Set(Array.isArray(options.exclude) ? options.exclude : []);
    this.waitReadyTimeoutMs = options.waitReadyTimeoutMs ?? 8000;
    // Disabled by default (0): NEVER cut off an active multi-step Agent turn while the LLM is thinking.
    // Turn-end listeners (`turn/end`, `agent/status: idle`, final `assistant/message`) close the overlay immediately.
    this.phoneRunIdleEndMs = typeof options.phoneRunIdleEndMs === "number" ? options.phoneRunIdleEndMs : 0;
  }

  private clearPhoneRunIdleTimer(): void {
    if (this.phoneRunIdleTimer) {
      clearTimeout(this.phoneRunIdleTimer);
      this.phoneRunIdleTimer = null;
    }
  }

  private schedulePhoneRunIdleEnd(): void {
    this.clearPhoneRunIdleTimer();
    if (!this.phoneControlActive || this.phoneInFlight > 0 || this.phoneRunIdleEndMs <= 0) return;
    this.phoneRunIdleTimer = setTimeout(() => {
      this.phoneRunIdleTimer = null;
      if (this.phoneControlActive && this.phoneInFlight === 0) {
        void this.endActivePhoneControl("other");
      }
    }, this.phoneRunIdleEndMs);
    this.phoneRunIdleTimer.unref?.();
  }

  async endActivePhoneControl(completion = "other"): Promise<{ ok: boolean; ended: boolean; reason?: string }> {
    this.clearPhoneRunIdleTimer();
    const target = this.activePhoneRun;
    const devices = [...this.touchedDevices];
    this.phoneControlActive = false;
    this.activePhoneRun = null;
    this.touchedDevices.clear();
    if (!this.host.endPhoneRun) {
      return { ok: true, ended: false, reason: "unsupported" };
    }
    try {
      if (devices.length === 0) {
        const res = await this.host.endPhoneRun({
          ...(target ? { sessionId: target.sessionId, runId: target.runId } : {}),
          completion,
        });
        return { ok: Boolean(res?.ok), ended: Boolean(res?.ended), ...(res?.reason ? { reason: res.reason } : {}) };
      }
      const results = await Promise.all(
        devices.map((devId) =>
          this.host.endPhoneRun!({
            device: devId,
            ...(target ? { sessionId: target.sessionId, runId: target.runId } : {}),
            completion,
          })
        )
      );
      return {
        ok: results.every((r) => Boolean(r?.ok)),
        ended: results.some((r) => Boolean(r?.ended)),
      };
    } catch (err) {
      return { ok: false, ended: false, reason: err instanceof Error ? err.message : String(err) };
    }
  }

  private attachEventTarget(target: { on?: (event: string, listener: (...args: unknown[]) => void) => unknown } | undefined): void {
    if (!target || typeof target !== "object" || typeof target.on !== "function") return;
    if (this.watchedEventTargets.has(target)) return;
    this.watchedEventTargets.add(target);

    const onSessionEvent = (...args: unknown[]) => {
      if (!this.phoneControlActive || this.phoneInFlight > 0) return;
      const evt = (args.length > 1 ? args[1] : args[0]) as Record<string, unknown> | undefined;
      if (!evt || typeof evt !== "object") return;
      const type = typeof evt.type === "string" ? evt.type : "";
      if (type === "turn/end" || type === "run/end" || type === "agent/idle" || type === "session/idle") {
        void this.endActivePhoneControl("other");
        return;
      }
      if (type === "assistant/message" || type === "message/assistant") {
        const dataObj = evt.data as Record<string, unknown> | undefined;
        const msgObj = (dataObj?.message ?? evt.message) as Record<string, unknown> | undefined;
        const blocks = Array.isArray(evt.blocks)
          ? evt.blocks
          : Array.isArray(msgObj?.content)
            ? (msgObj.content as unknown[])
            : [];
        const hasToolCall = blocks.some(
          (b) =>
            b &&
            typeof b === "object" &&
            ((b as Record<string, unknown>).type === "tool-call" || (b as Record<string, unknown>).type === "tool_use")
        );
        if (!hasToolCall) {
          void this.endActivePhoneControl("other");
        }
      }
    };

    const onAgentStatus = (...args: unknown[]) => {
      if (!this.phoneControlActive || this.phoneInFlight > 0) return;
      const payload = (args.length > 1 ? args[1] : args[0]) as Record<string, unknown> | undefined;
      if (payload && typeof payload === "object" && payload.status === "idle") {
        void this.endActivePhoneControl("other");
      }
    };

    const onAgentCreated = (payload: unknown) => {
      const agent = (payload as { agent?: { ctx?: { on?: (event: string, listener: (...args: unknown[]) => void) => unknown } } } | undefined)?.agent;
      if (agent?.ctx) {
        this.attachEventTarget(agent.ctx);
      }
    };

    const register = (ev: string, fn: (...args: unknown[]) => void) => {
      try {
        const d = target.on!(ev, fn);
        if (typeof d === "function") this.lifecycleDisposers.push(d as () => void);
      } catch {
        // Ignore unsupported host event names.
      }
    };

    register("session/event", onSessionEvent);
    register("agent/status", onAgentStatus);
    register("agent/idle", () => {
      if (this.phoneControlActive && this.phoneInFlight === 0) {
        void this.endActivePhoneControl("other");
      }
    });
    register("agent/created", onAgentCreated);
  }

  private installTurnEndListeners(): void {
    this.attachEventTarget(this.ctx);
    if (this.ctx.root && this.ctx.root !== this.ctx) {
      this.attachEventTarget(this.ctx.root);
    }
    try {
      const agentsSvc = this.ctx.get?.("agents") as { list?: () => Array<{ ctx?: { on?: (event: string, listener: (...args: unknown[]) => void) => unknown } }> } | undefined;
      if (agentsSvc && typeof agentsSvc.list === "function") {
        for (const agent of agentsSvc.list()) {
          if (agent?.ctx) this.attachEventTarget(agent.ctx);
        }
      }
    } catch {
      // Ignore if host has no agents registry.
    }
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
    this.installTurnEndListeners();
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
   * Sync dynamic proxy registrations for all connected phones.
   * - Single connected phone: uses `<prefix><toolName>` (e.g. `dshgo__mcp__phone__tap`) bound to that deviceId.
   * - Multi-phone: isolates each device strictly under `<prefix><deviceSlug>__<toolName>` bound to its exact deviceId.
   */
  syncPhoneTools(toolsOrBuckets: PhoneToolDefinition[] | DeviceToolBucketLike[]): SyncedProxyToolInfo[] {
    this.clearDynamicTools();
    if (!this.toolsService) {
      this.refreshSystemPrompt();
      return [];
    }

    const buckets: DeviceToolBucketLike[] = Array.isArray(toolsOrBuckets) && toolsOrBuckets.length > 0 && "tools" in toolsOrBuckets[0]
      ? (toolsOrBuckets as DeviceToolBucketLike[])
      : [
          {
            deviceId: "__active__",
            deviceName: "手机",
            deviceSlug: "phone",
            tools: toolsOrBuckets as PhoneToolDefinition[],
          },
        ];

    const multiDevice = buckets.length > 1;
    const mounted: SyncedProxyToolInfo[] = [];

    for (const bucket of buckets) {
      const effectivePrefix = multiDevice ? `${this.prefix}${bucket.deviceSlug}__` : this.prefix;
      const targetDevice = bucket.deviceId === "__active__" ? undefined : bucket.deviceId;
      const projected = filterAndProjectPhoneTools(bucket.tools, {
        prefix: effectivePrefix,
        include: this.include ?? undefined,
        exclude: [...this.exclude],
      });

      for (const { def, info } of projected) {
        const enrichedInfo: SyncedProxyToolInfo = {
          ...info,
          ...(targetDevice ? { deviceId: targetDevice, deviceName: bucket.deviceName, deviceSlug: bucket.deviceSlug } : {}),
        };
        const parameters =
          def.parameters && typeof def.parameters === "object"
            ? def.parameters
            : { type: "object", properties: {} };

        const runInvocation = async (
          args: Record<string, unknown>,
          exec?: {
            signal?: AbortSignal;
            sessionId?: string;
            runId?: string;
            session?: { id?: string };
            agent?: { session?: { id?: string }; ctx?: { on?: (event: string, listener: (...args: unknown[]) => void) => unknown } };
          }
        ) => {
          if (exec?.agent?.ctx) {
            this.attachEventTarget(exec.agent.ctx);
          }
          const isPhoneControl = def.name.startsWith("mcp__phone__");
          if (isPhoneControl) {
            this.clearPhoneRunIdleTimer();
            this.phoneInFlight += 1;
            this.phoneControlActive = true;
            if (targetDevice) this.touchedDevices.add(targetDevice);
            const sidCandidate =
              (typeof exec?.sessionId === "string" && exec.sessionId.trim()) ||
              (typeof exec?.session?.id === "string" && exec.session.id.trim()) ||
              (typeof exec?.agent?.session?.id === "string" && exec.agent.session.id.trim()) ||
              "";
            const sid = sidCandidate || this.activePhoneRun?.sessionId || `pc_bridge_${randomUUID().slice(0, 8)}`;
            const rid =
              (typeof exec?.runId === "string" && exec.runId.trim()) ||
              this.activePhoneRun?.runId ||
              `run_${randomUUID().slice(0, 8)}`;
            this.activePhoneRun = { sessionId: sid, runId: rid };
          }

          try {
            try {
              await this.host.waitUntilReady(this.waitReadyTimeoutMs, targetDevice);
            } catch (err) {
              const msg = err instanceof Error ? err.message : String(err);
              return sanitizeLosslessJson({
                ok: false,
                error: {
                  code: "phone_reconnecting",
                  message: msg,
                  retryable: true,
                },
                renderedBlocks: [
                  {
                    type: "text",
                    text: `手机工具 ${def.name}${multiDevice ? ` (${bucket.deviceName})` : ""} 暂不可用：${msg}`,
                  },
                ] satisfies PersistedOutputBlock[],
              });
            }

            const res = await this.host.executePhoneTool(def.name, args || {}, {
              device: targetDevice,
              signal: exec?.signal,
              idempotent: info.readOnly,
              ...(this.activePhoneRun && isPhoneControl
                ? { sessionId: this.activePhoneRun.sessionId, runId: this.activePhoneRun.runId }
                : {}),
            });

            if (res?.ok === false) {
              const errMsg = res.error?.message || "unknown error";
              const hint = (res.error as BridgeStructuredError | undefined)?.hint;
              return sanitizeLosslessJson({
                ok: false,
                error: res.error ?? { code: "execution_failed", message: errMsg },
                renderedBlocks: [
                  {
                    type: "text",
                    text: `手机工具 ${def.name} 执行失败：${errMsg}${hint ? `（提示：${hint}）` : ""}`,
                  },
                ] satisfies PersistedOutputBlock[],
              });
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
                    `${bucket.deviceSlug}-${def.name}-${imgIdx}`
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

            return sanitizeLosslessJson({
              ok: true,
              value: res?.value ?? null,
              renderedBlocks: persistedBlocks,
            });
          } finally {
            if (isPhoneControl) {
              this.phoneInFlight = Math.max(0, this.phoneInFlight - 1);
              if (this.phoneInFlight === 0) {
                this.schedulePhoneRunIdleEnd();
              }
            }
          }
        };

        try {
          const deviceTag = multiDevice ? `设备: ${bucket.deviceName} (${bucket.deviceSlug}) · ` : "";
          const dispose = this.toolsService.register({
            name: enrichedInfo.proxyName,
            description: `[${deviceTag}手机 dsh-Go 工具 · ${info.source}] ${def.description}`,
            parameters,
            output: {
              schema: { type: "object", additionalProperties: true },
              render: (_args: unknown, value: unknown) => {
                const v = value as { renderedBlocks?: PersistedOutputBlock[] } | null;
                return renderPersistedBlocks(v?.renderedBlocks, value);
              },
            },
            isConcurrencySafe: () => info.readOnly,
            execute: async (args: Record<string, unknown>, exec?: { signal?: AbortSignal; sessionId?: string; runId?: string }) => {
              if (info.readOnly) {
                return runInvocation(args, exec);
              }
              return this.enqueueWrite(() => runInvocation(args, exec));
            },
          });
          this.dynamicDisposers.push(dispose);
          mounted.push(enrichedInfo);
        } catch {
          // Skip duplicate or invalid tool definition gracefully.
        }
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
    const summary = sanitizeLosslessJson(this.host.getStateSummary());
    const deviceName = typeof summary?.deviceName === "string" && summary.deviceName ? summary.deviceName : null;

    const effectiveSynced =
      this.synced.length > 0
        ? this.synced
        : supState === "ready" && typeof this.host.getPhoneTools === "function"
          ? filterAndProjectPhoneTools(this.host.getPhoneTools(), {
              prefix: this.prefix,
              include: this.include ?? undefined,
              exclude: [...this.exclude],
            }).map((item) => item.info)
          : [];

    const lines = [
      "## DSH Go 手机桥接能力 (v2)",
      `- 当前连接状态：**${supState}**${deviceName ? `（设备：${deviceName}）` : ""}（统一 ADB 隧道承载 60fps 投屏与工具调用）。`,
      `- 当前工具协作范围：**${toolScope === "collaborate" ? "跨端协作 (collaborate：同时开放手机工具与 PC 本地工具)" : "仅控制手机 (phone-only：仅挂载手机端工具，隔离 PC 本地工具)"}**。`,
      `- 人工面板接管状态：${ctrl === "takeover" ? "用户正在接管操控面板" : "面板处于仅查看模式"}（注意：仅查看模式只限制用户在右侧面板的鼠标点击，不影响你正常调用手机工具）。`,
    ];
    if (effectiveSynced.length > 0) {
      const sample = effectiveSynced
        .slice(0, 12)
        .map((t) => `\`${t.proxyName}\``)
        .join("、");
      lines.push(
        `- 已同步 ${effectiveSynced.length} 个手机 dsh-Go 工具（前缀 \`${this.prefix}\`）：${sample}${effectiveSynced.length > 12 ? " 等" : ""}。截屏可使用 \`dshgo_screenshot\` 或 \`${this.prefix}mcp__phone__screen\`。`,
        `- 常用操作提示：打开 DSH Go 或系统应用可直接调用 \`${this.prefix}mcp__phone__open({ app: "DSH Go" })\`（无需先在 apps 列表中查到）；若 \`tap\` 返回界面文本未变化，请调用 \`dshgo_screenshot\` 核实是否有浮层/弹窗遮挡；仅 \`android_shell\` 需手机端开启 Shizuku 或自连 ADB。`,
        `- 手机控制悬浮条自动管理：整轮对话结束时会自动通知手机端 \`dsh-Go\` 关闭控制悬浮条且保持当前目标应用在前台，也可调用 \`dshgo_end_phone_control\` 立即关闭。`
      );
    } else if (supState === "ready") {
      lines.push("- 手机已连接，正在同步手机端 dsh-Go 工具列表，可先调用 `dshgo_bridge_status` 或 `dshgo_screenshot`。");
    } else if (supState === "disconnected") {
      lines.push("- 当前已手动断开手机连接（配对授权已保留），请提示用户在右侧手机屏幕面板或设置页点击「连接手机」恢复连接。");
    } else if (supState === "connecting") {
      lines.push("- 正在自动重连手机，已挂载的手机工具在重连窗口内会自动等待并恢复。");
    } else {
      lines.push("- 手机端尚未配对，请提示用户在右侧手机屏幕面板完成首次一键配对。");
    }

    const phoneSkills = typeof this.host.getPhoneSkills === "function" ? this.host.getPhoneSkills() : [];
    const skillNames = ["dsh-go-phone-control-guide", ...phoneSkills.map((s) => s.name).filter((n) => n !== "dsh-go-phone-control-guide")];
    const skillSample = skillNames.slice(0, 10).map((n) => `\`${n}\``).join("、");
    lines.push(
      `- 专属指南与手机端 Skills（仅在 DSH Go 模式启用）：已挂载 ${skillNames.length} 项（${skillSample}${skillNames.length > 10 ? " 等" : ""}）。可通过 \`skill\` 工具查阅完整操作规范与手机端指南；若手机技能附带子文档（如 \`zh-04-phone-control.md\`），可调用 \`dshgo_read_phone_skill_doc({ skillName, path })\` 直接读取。`
    );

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
      execute: async () => sanitizeLosslessJson(this.host.getStateSummary()),
    });

    reg({
      name: "dshgo_end_phone_control",
      description: "主动结束手机端 dsh-Go 当前操控状态并关闭手机屏幕上的控制悬浮条，同时保持当前目标应用在前台（默认在整轮对话结束时自动关闭，也可手动立即关闭）。",
      parameters: {
        type: "object",
        properties: {
          completion: { type: "string", description: "可选：结束原因，默认 other（关闭悬浮条且不切回 DSH Go 前台）" },
        },
      },
      output: {
        schema: { type: "object", additionalProperties: true },
        render: (_a: unknown, v: unknown) => [{ type: "text", text: JSON.stringify(v, null, 2) }],
      },
      isConcurrencySafe: () => true,
      execute: async (args: { completion?: string }) =>
        sanitizeLosslessJson(
          await this.endActivePhoneControl(
            typeof args?.completion === "string" && args.completion.trim() ? args.completion.trim() : "other"
          )
        ),
    });

    reg({
      name: "dshgo_read_phone_skill_doc",
      description: "读取手机端 dsh-Go 某个已同步 Skill 目录下的附带参考文档（如 dsh-go-guide 的 zh-04-phone-control.md）。支持传入 device 区分多台手机。",
      parameters: {
        type: "object",
        properties: {
          skillName: { type: "string", description: "手机端 Skill 名称，例如 dsh-go-guide" },
          path: { type: "string", description: "该 Skill 目录内的相对文件路径，例如 zh-04-phone-control.md" },
          device: { type: "string", description: "可选：目标手机的 deviceId、deviceSlug 或设备名，默认当前活动手机" },
        },
        required: ["skillName", "path"],
      },
      output: {
        schema: { type: "object", additionalProperties: true },
        render: (_a: unknown, v: unknown) => {
          const val = v as { ok?: boolean; skillName?: string; path?: string; content?: string; error?: string } | null;
          if (val?.ok && typeof val.content === "string") {
            return [{ type: "text", text: `# ${val.skillName}/${val.path}\n\n${val.content}` }];
          }
          return [{ type: "text", text: JSON.stringify(v, null, 2) }];
        },
      },
      isConcurrencySafe: () => true,
      execute: async (args: { skillName: string; path: string; device?: string }) => {
        if (typeof this.host.readPhoneSkillResource !== "function") {
          return sanitizeLosslessJson({ ok: false, error: "当前宿主不支持读取手机端 Skill 文档" });
        }
        await this.host.waitUntilReady(this.waitReadyTimeoutMs, args?.device);
        const doc = await this.host.readPhoneSkillResource(
          String(args.skillName || "").trim(),
          String(args.path || "").trim(),
          args?.device
        );
        return sanitizeLosslessJson(doc);
      },
    });

    reg({
      name: "dshgo_screenshot",
      description: "通过 ADB 截取指定手机（默认当前投屏手机）的物理主屏 (displayId=0) 或指定屏幕画面，并持久化为标准 DSH 图片附件。",
      parameters: {
        type: "object",
        properties: {
          displayId: { type: "integer", description: "可选：显示屏 ID，默认 0（物理主屏）" },
          device: { type: "string", description: "可选：目标手机的 deviceId、deviceSlug 或设备名，默认当前投屏手机" },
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
      execute: async (args: { displayId?: number; device?: string }) => {
        await this.host.waitUntilReady(this.waitReadyTimeoutMs, args?.device);
        const shot = await this.host.capturePhoneScreenshot(args?.displayId, args?.device);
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
        return sanitizeLosslessJson({
          ok: true,
          displayId: shot.displayId,
          width: shot.width,
          height: shot.height,
          ...(imageBlock.type === "image" ? { attachment: imageBlock.attachment } : {}),
          renderedBlocks,
        });
      },
    });

    reg({
      name: "dshgo_adb_action",
      description: "通过 ADB 向指定手机发送点击、滑动、输入、按键或启动应用指令（写入操作自动串行排队执行）。",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["tap", "swipe", "text", "keyevent", "launch"] },
          params: {
            type: "object",
            description: "动作参数，如 {x,y} / {x1,y1,x2,y2,durationMs} / {text} / {keyCode} / {packageName}",
          },
          device: { type: "string", description: "可选：目标手机的 deviceId、deviceSlug 或设备名，默认当前投屏手机" },
        },
        required: ["action"],
      },
      output: {
        schema: { type: "object", additionalProperties: true },
        render: (_a: unknown, v: unknown) => [{ type: "text", text: JSON.stringify(v, null, 2) }],
      },
      isConcurrencySafe: () => false,
      execute: async (args: { action: "tap" | "swipe" | "text" | "keyevent" | "launch"; params?: Record<string, unknown>; device?: string }) =>
        this.enqueueWrite(async () => {
          await this.host.waitUntilReady(this.waitReadyTimeoutMs, args?.device);
          return sanitizeLosslessJson(await this.host.runAdbAction(args.action, args.params || {}, args?.device));
        }),
    });
  }

  dispose(): void {
    this.clearPhoneRunIdleTimer();
    if (this.phoneControlActive) {
      void this.endActivePhoneControl("disposed");
    }
    for (const d of this.lifecycleDisposers) {
      try {
        d();
      } catch {
        // Ignore.
      }
    }
    this.lifecycleDisposers = [];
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
