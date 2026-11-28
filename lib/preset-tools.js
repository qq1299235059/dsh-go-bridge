// src/host/reliable-tool-bus.ts
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// ../bridge-core/dist/connection/adb-manager.js
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { Adb, AdbServerClient } from "@yume-chan/adb";
import { AdbServerNodeTcpConnector } from "@yume-chan/adb-server-node-tcp";
var execFileAsync = promisify(execFile);

// ../bridge-core/dist/transport/bridge-client.js
import WebSocket from "ws";

// ../bridge-core/dist/screen/video-frame.js
function detectImageMimeAndSize(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input.buffer, input.byteOffset, input.byteLength);
  if (buf.byteLength >= 24 && buf[0] === 137 && buf[1] === 80 && buf[2] === 78 && buf[3] === 71) {
    return {
      mimeType: "image/png",
      width: buf.readUInt32BE(16),
      height: buf.readUInt32BE(20)
    };
  }
  if (buf.byteLength >= 4 && buf[0] === 255 && buf[1] === 216) {
    let offset = 2;
    let width = 0;
    let height = 0;
    while (offset + 4 <= buf.byteLength) {
      if (buf[offset] !== 255) {
        offset++;
        continue;
      }
      while (offset < buf.byteLength && buf[offset] === 255)
        offset++;
      if (offset >= buf.byteLength)
        break;
      const marker = buf[offset++];
      if (marker === 216 || marker === 217 || marker === 1 || marker >= 208 && marker <= 215) {
        continue;
      }
      if (offset + 2 > buf.byteLength)
        break;
      const segLen = buf.readUInt16BE(offset);
      if (segLen < 2 || offset + segLen > buf.byteLength)
        break;
      const isSof = marker >= 192 && marker <= 195 || marker >= 197 && marker <= 199 || marker >= 201 && marker <= 203 || marker >= 205 && marker <= 207;
      if (isSof && segLen >= 7) {
        height = buf.readUInt16BE(offset + 3);
        width = buf.readUInt16BE(offset + 5);
        break;
      }
      offset += segLen;
    }
    return { mimeType: "image/jpeg", width, height };
  }
  if (buf.byteLength >= 16 && buf[0] === 82 && buf[1] === 73 && buf[2] === 70 && buf[3] === 70 && buf[8] === 87 && buf[9] === 69 && buf[10] === 66 && buf[11] === 80) {
    const chunkTag = buf.toString("ascii", 12, 16);
    if (chunkTag === "VP8X" && buf.byteLength >= 30) {
      const width = 1 + (buf[24] | buf[25] << 8 | buf[26] << 16);
      const height = 1 + (buf[27] | buf[28] << 8 | buf[29] << 16);
      return { mimeType: "image/webp", width, height };
    }
    if (chunkTag === "VP8 " && buf.byteLength >= 30 && buf[23] === 157 && buf[24] === 1 && buf[25] === 42) {
      const width = buf.readUInt16LE(26) & 16383;
      const height = buf.readUInt16LE(28) & 16383;
      return { mimeType: "image/webp", width, height };
    }
    if (chunkTag === "VP8L" && buf.byteLength >= 25 && buf[20] === 47) {
      const b0 = buf[21];
      const b1 = buf[22];
      const b2 = buf[23];
      const b3 = buf[24];
      const width = 1 + ((b1 & 63) << 8 | b0);
      const height = 1 + ((b3 & 15) << 10 | b2 << 2 | (b1 & 192) >> 6);
      return { mimeType: "image/webp", width, height };
    }
    return { mimeType: "image/webp", width: 0, height: 0 };
  }
  if (buf.byteLength >= 10 && buf[0] === 71 && buf[1] === 73 && buf[2] === 70 && buf[3] === 56) {
    return {
      mimeType: "image/gif",
      width: buf.readUInt16LE(6),
      height: buf.readUInt16LE(8)
    };
  }
  return { mimeType: null, width: 0, height: 0 };
}

// ../bridge-core/dist/screen/scrcpy-engine.js
import { AdbScrcpyClient, AdbScrcpyOptions3_2 } from "@yume-chan/adb-scrcpy";
import { AndroidKeyEventAction, AndroidMotionEventAction, AndroidMotionEventButton, AndroidScreenPowerMode, ScrcpyPointerId } from "@yume-chan/scrcpy";
import { ReadableStream } from "@yume-chan/stream-extra";

// src/host/reliable-tool-bus.ts
var SUPPORTED_IMAGE_MEDIA_TYPES = /* @__PURE__ */ new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
function sanitizeLosslessJson(value) {
  if (value === null || value === void 0) return null;
  const t = typeof value;
  if (t === "string" || t === "boolean") return value;
  if (t === "number") return Number.isFinite(value) ? value : null;
  if (t === "bigint") return value.toString();
  if (t === "function" || t === "symbol") return null;
  if (value instanceof Date) return value.toISOString();
  if (value instanceof Uint8Array) return Buffer.from(value).toString("base64");
  if (Array.isArray(value)) {
    return value.map(
      (item) => item === void 0 || typeof item === "function" || typeof item === "symbol" ? null : sanitizeLosslessJson(item)
    );
  }
  if (t === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (v === void 0 || typeof v === "function" || typeof v === "symbol") continue;
      out[k] = sanitizeLosslessJson(v);
    }
    return out;
  }
  return null;
}
var READ_ONLY_TOOL_RE = /(screen|screenshot|ui|tree|list|get|status|info|read|query|inspect)/i;
function isReadOnlyPhoneTool(def) {
  return Boolean(def.isConcurrencySafe) || READ_ONLY_TOOL_RE.test(def.name);
}
function buildProxyToolName(originalName, prefix = "dshgo__") {
  const safePrefix = prefix.replace(/[^A-Za-z0-9_-]/g, "_");
  const safeBody = originalName.replace(/[^A-Za-z0-9_-]/g, "_");
  const full = `${safePrefix}${safeBody}`;
  if (full.length <= 64) return full;
  const hash = createHash("sha256").update(originalName, "utf8").digest("hex").slice(0, 8);
  const maxBodyLen = Math.max(1, 64 - safePrefix.length - 1 - hash.length);
  return `${safePrefix}${safeBody.slice(0, maxBodyLen)}_${hash}`;
}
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
    const proxyName = buildProxyToolName(def.name, prefix);
    result.push({
      def,
      info: {
        originalName: def.name,
        proxyName,
        source: def.source || "phone",
        description: def.description,
        readOnly: isReadOnlyPhoneTool(def)
      }
    });
  }
  return result;
}
function isValidImageAttachmentRef(ref) {
  if (!ref || typeof ref !== "object") return false;
  const r = ref;
  return typeof r.attachmentId === "string" && r.attachmentId.length > 0 && typeof r.mediaType === "string" && SUPPORTED_IMAGE_MEDIA_TYPES.has(r.mediaType) && typeof r.bytes === "number" && r.bytes > 0 && typeof r.width === "number" && r.width > 0 && typeof r.height === "number" && r.height > 0;
}
function extensionForMediaType(mediaType) {
  if (mediaType === "image/jpeg") return "jpg";
  if (mediaType === "image/webp") return "webp";
  if (mediaType === "image/gif") return "gif";
  return "png";
}
function saveFallbackTempImage(bytes, mediaType, label) {
  const dir = join(tmpdir(), "dsh-go-bridge-screenshots");
  mkdirSync(dir, { recursive: true });
  const safeLabel = label.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 32) || "screenshot";
  const ext = extensionForMediaType(mediaType);
  const filePath = join(dir, `${safeLabel}-${Date.now()}-${randomUUID().slice(0, 6)}.${ext}`);
  writeFileSync(filePath, bytes);
  return filePath;
}
async function persistImageToBlock(attachments, base64Data, declaredMimeType, displayName) {
  const cleanB64 = base64Data.replace(/^data:[^;]+;base64,/, "").trim();
  const buf = Buffer.from(cleanB64, "base64");
  if (buf.byteLength === 0) {
    return { type: "text", text: `\u622A\u56FE\u5185\u5BB9\u4E3A\u7A7A (${displayName})` };
  }
  const detected = detectImageMimeAndSize(buf);
  const resolvedMediaType = detected.mimeType ?? (declaredMimeType && SUPPORTED_IMAGE_MEDIA_TYPES.has(declaredMimeType) ? declaredMimeType : null);
  if (!resolvedMediaType || !SUPPORTED_IMAGE_MEDIA_TYPES.has(resolvedMediaType)) {
    const filePath = saveFallbackTempImage(buf, declaredMimeType ?? null, displayName);
    return {
      type: "text",
      text: `\u622A\u56FE\u5DF2\u4FDD\u5B58\u81F3 ${filePath}\uFF08\u4E0D\u652F\u6301\u7684\u56FE\u7247\u683C\u5F0F\uFF1A${declaredMimeType || "unknown"}\uFF0C\u672A\u5199\u5165\u9644\u4EF6\u670D\u52A1\uFF09`
    };
  }
  const saveFn = attachments?.saveImage?.bind(attachments) ?? attachments?.putImage?.bind(attachments) ?? attachments?.storeImage?.bind(attachments) ?? attachments?.put?.bind(attachments);
  if (!saveFn) {
    const filePath = saveFallbackTempImage(buf, resolvedMediaType, displayName);
    return {
      type: "text",
      text: `\u622A\u56FE\u5DF2\u4FDD\u5B58\u81F3 ${filePath}\uFF08\u5F53\u524D\u5BBF\u4E3B\u672A\u6302\u8F7D\u9644\u4EF6\u670D\u52A1\uFF09`
    };
  }
  try {
    const uint8 = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
    const ref = await saveFn({
      data: uint8,
      mediaType: resolvedMediaType,
      name: `${displayName}.${extensionForMediaType(resolvedMediaType)}`
    });
    if (!isValidImageAttachmentRef(ref)) {
      const filePath = saveFallbackTempImage(buf, resolvedMediaType, displayName);
      return {
        type: "text",
        text: `\u622A\u56FE\u5DF2\u4FDD\u5B58\u81F3 ${filePath}\uFF08\u9644\u4EF6\u670D\u52A1\u8FD4\u56DE\u4E86\u65E0\u6548\u5F15\u7528\uFF0C\u5DF2\u964D\u7EA7\u4E3A\u6587\u4EF6\u8DEF\u5F84\uFF09`
      };
    }
    return {
      type: "image",
      attachment: ref
    };
  } catch (err) {
    const filePath = saveFallbackTempImage(buf, resolvedMediaType, displayName);
    const detail = err instanceof Error ? err.message : String(err);
    return {
      type: "text",
      text: `\u622A\u56FE\u5DF2\u4FDD\u5B58\u81F3 ${filePath}\uFF08\u9644\u4EF6\u5165\u5E93\u5931\u8D25\uFF1A${detail}\uFF09`
    };
  }
}
function renderPersistedBlocks(blocks, fallbackValue) {
  if (Array.isArray(blocks) && blocks.length > 0) {
    const rendered = [];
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
var ReliableToolBus = class {
  ctx;
  host;
  prefix;
  include;
  exclude;
  waitReadyTimeoutMs;
  phoneRunIdleEndMs;
  toolsService = null;
  attachmentsService = null;
  systemPromptService = null;
  staticDisposers = [];
  dynamicDisposers = [];
  lifecycleDisposers = [];
  watchedEventTargets = /* @__PURE__ */ new WeakSet();
  promptDisposer = null;
  synced = [];
  writeQueue = Promise.resolve();
  phoneInFlight = 0;
  phoneControlActive = false;
  activePhoneRun = null;
  phoneRunIdleTimer = null;
  constructor(ctx, host, options = {}) {
    this.ctx = ctx;
    this.host = host;
    this.prefix = options.prefix ?? "dshgo__";
    this.include = Array.isArray(options.include) && options.include.length > 0 ? options.include : null;
    this.exclude = new Set(Array.isArray(options.exclude) ? options.exclude : []);
    this.waitReadyTimeoutMs = options.waitReadyTimeoutMs ?? 8e3;
    this.phoneRunIdleEndMs = typeof options.phoneRunIdleEndMs === "number" ? options.phoneRunIdleEndMs : 0;
  }
  clearPhoneRunIdleTimer() {
    if (this.phoneRunIdleTimer) {
      clearTimeout(this.phoneRunIdleTimer);
      this.phoneRunIdleTimer = null;
    }
  }
  schedulePhoneRunIdleEnd() {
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
  async endActivePhoneControl(completion = "other") {
    this.clearPhoneRunIdleTimer();
    const target = this.activePhoneRun;
    this.phoneControlActive = false;
    this.activePhoneRun = null;
    if (!this.host.endPhoneRun) {
      return { ok: true, ended: false, reason: "unsupported" };
    }
    try {
      const res = await this.host.endPhoneRun({
        ...target ? { sessionId: target.sessionId, runId: target.runId } : {},
        completion
      });
      return { ok: Boolean(res?.ok), ended: Boolean(res?.ended), ...res?.reason ? { reason: res.reason } : {} };
    } catch (err) {
      return { ok: false, ended: false, reason: err instanceof Error ? err.message : String(err) };
    }
  }
  attachEventTarget(target) {
    if (!target || typeof target !== "object" || typeof target.on !== "function") return;
    if (this.watchedEventTargets.has(target)) return;
    this.watchedEventTargets.add(target);
    const onSessionEvent = (...args) => {
      if (!this.phoneControlActive || this.phoneInFlight > 0) return;
      const evt = args.length > 1 ? args[1] : args[0];
      if (!evt || typeof evt !== "object") return;
      const type = typeof evt.type === "string" ? evt.type : "";
      if (type === "turn/end" || type === "run/end" || type === "agent/idle" || type === "session/idle") {
        void this.endActivePhoneControl("other");
        return;
      }
      if (type === "assistant/message" || type === "message/assistant") {
        const dataObj = evt.data;
        const msgObj = dataObj?.message ?? evt.message;
        const blocks = Array.isArray(evt.blocks) ? evt.blocks : Array.isArray(msgObj?.content) ? msgObj.content : [];
        const hasToolCall = blocks.some(
          (b) => b && typeof b === "object" && (b.type === "tool-call" || b.type === "tool_use")
        );
        if (!hasToolCall) {
          void this.endActivePhoneControl("other");
        }
      }
    };
    const onAgentStatus = (...args) => {
      if (!this.phoneControlActive || this.phoneInFlight > 0) return;
      const payload = args.length > 1 ? args[1] : args[0];
      if (payload && typeof payload === "object" && payload.status === "idle") {
        void this.endActivePhoneControl("other");
      }
    };
    const onAgentCreated = (payload) => {
      const agent = payload?.agent;
      if (agent?.ctx) {
        this.attachEventTarget(agent.ctx);
      }
    };
    const register = (ev, fn) => {
      try {
        const d = target.on(ev, fn);
        if (typeof d === "function") this.lifecycleDisposers.push(d);
      } catch {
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
  installTurnEndListeners() {
    this.attachEventTarget(this.ctx);
    if (this.ctx.root && this.ctx.root !== this.ctx) {
      this.attachEventTarget(this.ctx.root);
    }
    try {
      const agentsSvc = this.ctx.get?.("agents");
      if (agentsSvc && typeof agentsSvc.list === "function") {
        for (const agent of agentsSvc.list()) {
          if (agent?.ctx) this.attachEventTarget(agent.ctx);
        }
      }
    } catch {
    }
  }
  getSyncedTools() {
    return [...this.synced];
  }
  resolveAttachments() {
    if (this.attachmentsService) return this.attachmentsService;
    try {
      const found = this.ctx.get?.("attachments");
      if (found) {
        this.attachmentsService = found;
        return found;
      }
    } catch {
    }
    return null;
  }
  enqueueWrite(task) {
    const next = this.writeQueue.then(task, task);
    this.writeQueue = next.then(
      () => void 0,
      () => void 0
    );
    return next;
  }
  attach(onReady) {
    this.installTurnEndListeners();
    const mountTools = (tools) => {
      if (this.toolsService === tools) return;
      this.toolsService = tools;
      this.registerStaticTools();
      onReady?.();
    };
    const mountAttachments = (att) => {
      this.attachmentsService = att;
    };
    const mountPrompt = (sp) => {
      this.systemPromptService = sp;
      this.refreshSystemPrompt();
    };
    if (typeof this.ctx.inject === "function") {
      this.ctx.inject(["tools", "attachments"], (scoped) => {
        if (scoped.attachments) mountAttachments(scoped.attachments);
        if (scoped.tools) mountTools(scoped.tools);
      });
      this.ctx.inject(["tools"], (scoped) => {
        if (scoped.tools) mountTools(scoped.tools);
      });
      this.ctx.inject(["attachments"], (scoped) => {
        if (scoped.attachments) mountAttachments(scoped.attachments);
      });
      this.ctx.inject(["systemPrompt"], (scoped) => {
        if (scoped.systemPrompt) mountPrompt(scoped.systemPrompt);
      });
    } else {
      const att = this.ctx.get?.("attachments");
      if (att) mountAttachments(att);
      const t = this.ctx.get?.("tools");
      if (t) mountTools(t);
      const sp = this.ctx.get?.("systemPrompt");
      if (sp) mountPrompt(sp);
    }
  }
  /**
   * Sync dynamic proxy registrations for all phone dsh-Go tools.
   * Only called on initial ready or `tools_changed` — NEVER torn down on transient disconnects!
   */
  syncPhoneTools(tools) {
    this.clearDynamicTools();
    if (!this.toolsService) {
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
      const runInvocation = async (args, exec) => {
        if (exec?.agent?.ctx) {
          this.attachEventTarget(exec.agent.ctx);
        }
        const isPhoneControl = def.name.startsWith("mcp__phone__");
        if (isPhoneControl) {
          this.clearPhoneRunIdleTimer();
          this.phoneInFlight += 1;
          this.phoneControlActive = true;
          const sidCandidate = typeof exec?.sessionId === "string" && exec.sessionId.trim() || typeof exec?.session?.id === "string" && exec.session.id.trim() || typeof exec?.agent?.session?.id === "string" && exec.agent.session.id.trim() || "";
          const sid = sidCandidate || this.activePhoneRun?.sessionId || `pc_bridge_${randomUUID().slice(0, 8)}`;
          const rid = typeof exec?.runId === "string" && exec.runId.trim() || this.activePhoneRun?.runId || `run_${randomUUID().slice(0, 8)}`;
          this.activePhoneRun = { sessionId: sid, runId: rid };
        }
        try {
          try {
            await this.host.waitUntilReady(this.waitReadyTimeoutMs);
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            return sanitizeLosslessJson({
              ok: false,
              error: {
                code: "phone_reconnecting",
                message: msg,
                retryable: true
              },
              renderedBlocks: [{ type: "text", text: `\u624B\u673A\u5DE5\u5177 ${def.name} \u6682\u4E0D\u53EF\u7528\uFF1A${msg}` }]
            });
          }
          const res = await this.host.executePhoneTool(def.name, args || {}, {
            signal: exec?.signal,
            idempotent: info.readOnly,
            ...this.activePhoneRun && isPhoneControl ? { sessionId: this.activePhoneRun.sessionId, runId: this.activePhoneRun.runId } : {}
          });
          if (res?.ok === false) {
            const errMsg = res.error?.message || "unknown error";
            const hint = res.error?.hint;
            return sanitizeLosslessJson({
              ok: false,
              error: res.error ?? { code: "execution_failed", message: errMsg },
              renderedBlocks: [
                {
                  type: "text",
                  text: `\u624B\u673A\u5DE5\u5177 ${def.name} \u6267\u884C\u5931\u8D25\uFF1A${errMsg}${hint ? `\uFF08\u63D0\u793A\uFF1A${hint}\uFF09` : ""}`
                }
              ]
            });
          }
          const persistedBlocks = [];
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
              text: JSON.stringify(res?.value ?? res ?? null, null, 2)
            });
          }
          return sanitizeLosslessJson({
            ok: true,
            value: res?.value ?? null,
            renderedBlocks: persistedBlocks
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
        const dispose = this.toolsService.register({
          name: info.proxyName,
          description: `[\u624B\u673A dsh-Go \u5DE5\u5177 \xB7 ${info.source}] ${def.description}`,
          parameters,
          output: {
            schema: { type: "object", additionalProperties: true },
            render: (_args, value) => {
              const v = value;
              return renderPersistedBlocks(v?.renderedBlocks, value);
            }
          },
          isConcurrencySafe: () => info.readOnly,
          execute: async (args, exec) => {
            if (info.readOnly) {
              return runInvocation(args, exec);
            }
            return this.enqueueWrite(() => runInvocation(args, exec));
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
    const supState = this.host.getSupervisorState();
    const summary = sanitizeLosslessJson(this.host.getStateSummary());
    const deviceName = typeof summary?.deviceName === "string" && summary.deviceName ? summary.deviceName : null;
    const effectiveSynced = this.synced.length > 0 ? this.synced : supState === "ready" && typeof this.host.getPhoneTools === "function" ? filterAndProjectPhoneTools(this.host.getPhoneTools(), {
      prefix: this.prefix,
      include: this.include ?? void 0,
      exclude: [...this.exclude]
    }).map((item) => item.info) : [];
    const lines = [
      "## DSH Go \u624B\u673A\u6865\u63A5\u80FD\u529B (v2)",
      `- \u5F53\u524D\u8FDE\u63A5\u72B6\u6001\uFF1A**${supState}**${deviceName ? `\uFF08\u8BBE\u5907\uFF1A${deviceName}\uFF09` : ""}\uFF08\u7EDF\u4E00 ADB \u96A7\u9053\u627F\u8F7D 60fps \u6295\u5C4F\u4E0E\u5DE5\u5177\u8C03\u7528\uFF09\u3002`,
      `- \u5F53\u524D\u5DE5\u5177\u534F\u4F5C\u8303\u56F4\uFF1A**${toolScope === "collaborate" ? "\u8DE8\u7AEF\u534F\u4F5C (collaborate\uFF1A\u540C\u65F6\u5F00\u653E\u624B\u673A\u5DE5\u5177\u4E0E PC \u672C\u5730\u5DE5\u5177)" : "\u4EC5\u63A7\u5236\u624B\u673A (phone-only\uFF1A\u4EC5\u6302\u8F7D\u624B\u673A\u7AEF\u5DE5\u5177\uFF0C\u9694\u79BB PC \u672C\u5730\u5DE5\u5177)"}**\u3002`,
      `- \u4EBA\u5DE5\u9762\u677F\u63A5\u7BA1\u72B6\u6001\uFF1A${ctrl === "takeover" ? "\u7528\u6237\u6B63\u5728\u63A5\u7BA1\u64CD\u63A7\u9762\u677F" : "\u9762\u677F\u5904\u4E8E\u4EC5\u67E5\u770B\u6A21\u5F0F"}\uFF08\u6CE8\u610F\uFF1A\u4EC5\u67E5\u770B\u6A21\u5F0F\u53EA\u9650\u5236\u7528\u6237\u5728\u53F3\u4FA7\u9762\u677F\u7684\u9F20\u6807\u70B9\u51FB\uFF0C\u4E0D\u5F71\u54CD\u4F60\u6B63\u5E38\u8C03\u7528\u624B\u673A\u5DE5\u5177\uFF09\u3002`
    ];
    if (effectiveSynced.length > 0) {
      const sample = effectiveSynced.slice(0, 12).map((t) => `\`${t.proxyName}\``).join("\u3001");
      lines.push(
        `- \u5DF2\u540C\u6B65 ${effectiveSynced.length} \u4E2A\u624B\u673A dsh-Go \u5DE5\u5177\uFF08\u524D\u7F00 \`${this.prefix}\`\uFF09\uFF1A${sample}${effectiveSynced.length > 12 ? " \u7B49" : ""}\u3002\u622A\u5C4F\u53EF\u4F7F\u7528 \`dshgo_screenshot\` \u6216 \`${this.prefix}mcp__phone__screen\`\u3002`,
        `- \u5E38\u7528\u64CD\u4F5C\u63D0\u793A\uFF1A\u6253\u5F00 DSH Go \u6216\u7CFB\u7EDF\u5E94\u7528\u53EF\u76F4\u63A5\u8C03\u7528 \`${this.prefix}mcp__phone__open({ app: "DSH Go" })\`\uFF08\u65E0\u9700\u5148\u5728 apps \u5217\u8868\u4E2D\u67E5\u5230\uFF09\uFF1B\u82E5 \`tap\` \u8FD4\u56DE\u754C\u9762\u6587\u672C\u672A\u53D8\u5316\uFF0C\u8BF7\u8C03\u7528 \`dshgo_screenshot\` \u6838\u5B9E\u662F\u5426\u6709\u6D6E\u5C42/\u5F39\u7A97\u906E\u6321\uFF1B\u4EC5 \`android_shell\` \u9700\u624B\u673A\u7AEF\u5F00\u542F Shizuku \u6216\u81EA\u8FDE ADB\u3002`,
        `- \u624B\u673A\u63A7\u5236\u60AC\u6D6E\u6761\u81EA\u52A8\u7BA1\u7406\uFF1A\u624B\u673A\u64CD\u63A7\u5DE5\u5177\u7ED3\u675F\u540E\u4F1A\u81EA\u52A8\u901A\u77E5\u624B\u673A\u7AEF \`dsh-Go\` \u5173\u95ED\u63A7\u5236\u60AC\u6D6E\u6761\uFF0C\u4E5F\u53EF\u8C03\u7528 \`dshgo_end_phone_control\` \u7ACB\u5373\u5173\u95ED\u3002`
      );
    } else if (supState === "ready") {
      lines.push("- \u624B\u673A\u5DF2\u8FDE\u63A5\uFF0C\u6B63\u5728\u540C\u6B65\u624B\u673A\u7AEF dsh-Go \u5DE5\u5177\u5217\u8868\uFF0C\u53EF\u5148\u8C03\u7528 `dshgo_bridge_status` \u6216 `dshgo_screenshot`\u3002");
    } else if (supState === "connecting") {
      lines.push("- \u6B63\u5728\u81EA\u52A8\u91CD\u8FDE\u624B\u673A\uFF0C\u5DF2\u6302\u8F7D\u7684\u624B\u673A\u5DE5\u5177\u5728\u91CD\u8FDE\u7A97\u53E3\u5185\u4F1A\u81EA\u52A8\u7B49\u5F85\u5E76\u6062\u590D\u3002");
    } else {
      lines.push("- \u624B\u673A\u7AEF\u5C1A\u672A\u914D\u5BF9\uFF0C\u8BF7\u63D0\u793A\u7528\u6237\u5728\u53F3\u4FA7\u624B\u673A\u5C4F\u5E55\u9762\u677F\u5B8C\u6210\u9996\u6B21\u4E00\u952E\u914D\u5BF9\u3002");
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
      description: "\u67E5\u770B\u5F53\u524D\u8FDE\u63A5\u7684\u624B\u673A\u8BBE\u5907\u3001ADB \u4F20\u8F93\u901A\u9053\u3001\u6295\u5C4F\u72B6\u6001\u3001\u5DF2\u540C\u6B65\u5DE5\u5177\u6570\u91CF\u4E0E\u534F\u4F5C\u8303\u56F4\u3002",
      parameters: { type: "object", properties: {} },
      output: {
        schema: { type: "object", additionalProperties: true },
        render: (_a, v) => [{ type: "text", text: JSON.stringify(v, null, 2) }]
      },
      isConcurrencySafe: () => true,
      execute: async () => sanitizeLosslessJson(this.host.getStateSummary())
    });
    reg({
      name: "dshgo_end_phone_control",
      description: "\u4E3B\u52A8\u7ED3\u675F\u624B\u673A\u7AEF dsh-Go \u5F53\u524D\u64CD\u63A7\u72B6\u6001\u5E76\u5173\u95ED\u624B\u673A\u5C4F\u5E55\u4E0A\u7684\u63A7\u5236\u60AC\u6D6E\u6761\uFF0C\u540C\u65F6\u4FDD\u6301\u5F53\u524D\u76EE\u6807\u5E94\u7528\u5728\u524D\u53F0\uFF08\u9ED8\u8BA4\u5728\u6574\u8F6E\u5BF9\u8BDD\u7ED3\u675F\u65F6\u81EA\u52A8\u5173\u95ED\uFF0C\u4E5F\u53EF\u624B\u52A8\u7ACB\u5373\u5173\u95ED\uFF09\u3002",
      parameters: {
        type: "object",
        properties: {
          completion: { type: "string", description: "\u53EF\u9009\uFF1A\u7ED3\u675F\u539F\u56E0\uFF0C\u9ED8\u8BA4 other\uFF08\u5173\u95ED\u60AC\u6D6E\u6761\u4E14\u4E0D\u5207\u56DE DSH Go \u524D\u53F0\uFF09" }
        }
      },
      output: {
        schema: { type: "object", additionalProperties: true },
        render: (_a, v) => [{ type: "text", text: JSON.stringify(v, null, 2) }]
      },
      isConcurrencySafe: () => true,
      execute: async (args) => sanitizeLosslessJson(
        await this.endActivePhoneControl(
          typeof args?.completion === "string" && args.completion.trim() ? args.completion.trim() : "other"
        )
      )
    });
    reg({
      name: "dshgo_screenshot",
      description: "\u901A\u8FC7 ADB \u622A\u53D6\u5F53\u524D\u624B\u673A\u7269\u7406\u4E3B\u5C4F (displayId=0) \u6216\u6307\u5B9A\u5C4F\u5E55\u753B\u9762\uFF0C\u5E76\u6301\u4E45\u5316\u4E3A\u6807\u51C6 DSH \u56FE\u7247\u9644\u4EF6\u3002",
      parameters: {
        type: "object",
        properties: {
          displayId: { type: "integer", description: "\u53EF\u9009\uFF1A\u663E\u793A\u5C4F ID\uFF0C\u9ED8\u8BA4 0\uFF08\u7269\u7406\u4E3B\u5C4F\uFF09" }
        }
      },
      output: {
        schema: { type: "object", additionalProperties: true },
        render: (_a, v) => {
          const val = v;
          return renderPersistedBlocks(val?.renderedBlocks, v);
        }
      },
      isConcurrencySafe: () => true,
      execute: async (args) => {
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
        const renderedBlocks = [
          {
            type: "text",
            text: `\u624B\u673A\u5C4F\u5E55\u622A\u56FE (displayId=${shot.displayId}, ${shot.width}x${shot.height})`
          },
          imageBlock
        ];
        return sanitizeLosslessJson({
          ok: true,
          displayId: shot.displayId,
          width: shot.width,
          height: shot.height,
          ...imageBlock.type === "image" ? { attachment: imageBlock.attachment } : {},
          renderedBlocks
        });
      }
    });
    reg({
      name: "dshgo_adb_action",
      description: "\u901A\u8FC7 ADB \u5411\u624B\u673A\u53D1\u9001\u70B9\u51FB\u3001\u6ED1\u52A8\u3001\u8F93\u5165\u3001\u6309\u952E\u6216\u542F\u52A8\u5E94\u7528\u6307\u4EE4\uFF08\u5199\u5165\u64CD\u4F5C\u81EA\u52A8\u4E32\u884C\u6392\u961F\u6267\u884C\uFF09\u3002",
      parameters: {
        type: "object",
        properties: {
          action: { type: "string", enum: ["tap", "swipe", "text", "keyevent", "launch"] },
          params: {
            type: "object",
            description: "\u52A8\u4F5C\u53C2\u6570\uFF0C\u5982 {x,y} / {x1,y1,x2,y2,durationMs} / {text} / {keyCode} / {packageName}"
          }
        },
        required: ["action"]
      },
      output: {
        schema: { type: "object", additionalProperties: true },
        render: (_a, v) => [{ type: "text", text: JSON.stringify(v, null, 2) }]
      },
      isConcurrencySafe: () => false,
      execute: async (args) => this.enqueueWrite(async () => {
        await this.host.waitUntilReady(this.waitReadyTimeoutMs);
        return sanitizeLosslessJson(await this.host.runAdbAction(args.action, args.params || {}));
      })
    });
  }
  dispose() {
    this.clearPhoneRunIdleTimer();
    if (this.phoneControlActive) {
      void this.endActivePhoneControl("disposed");
    }
    for (const d of this.lifecycleDisposers) {
      try {
        d();
      } catch {
      }
    }
    this.lifecycleDisposers = [];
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
  const toolBus = new ReliableToolBus(ctx, controller, toolOpts);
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
    const supState = controller.getSupervisorState();
    const tools = supState === "ready" ? controller.getPhoneTools() : [];
    const summary = controller.getStateSummary();
    const deviceName = typeof summary?.deviceName === "string" ? summary.deviceName : "";
    const promptKey = `${supState}:${controller.getToolScope()}:${controller.getControlMode()}:${tools.length}:${deviceName}`;
    if (supState === "unpaired" || supState === "revoked") {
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
    if (supState === "connecting") {
      if (promptKey !== lastPromptKey) {
        lastPromptKey = promptKey;
        toolBus.refreshSystemPrompt();
      }
      return;
    }
    const sig = `READY:${tools.map((t) => `${t.name}:${t.description}`).join("|")}`;
    if (sig !== lastToolSig) {
      lastToolSig = sig;
      lastPromptKey = promptKey;
      toolBus.syncPhoneTools(tools);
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
  toolBus.attach(() => {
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
    toolBus.dispose();
  };
  ctx.effect?.(() => dispose, "dsh-go-preset-tools: scoped tool bus");
  return { registrar: toolBus, toolBus, syncNow: enqueueSync, dispose };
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
