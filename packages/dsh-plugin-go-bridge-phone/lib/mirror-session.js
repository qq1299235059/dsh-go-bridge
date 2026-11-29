import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

/**
 * Manages 1:1 mirrored native sessions inside phone `dsh-Go`.
 * - Maps PC `pcSessionId` <-> Phone `phoneSessionId` persistently on disk.
 * - Creates or resumes a real native phone `ReactLoopAgent` via `ctx.get("agents")`
 *   using the phone's own model, system prompt, skills, memory, and tools.
 * - Subscribes to live `agent/assistant-stream` and `session/event` updates and streams
 *   every thinking delta, text delta, tool call, tool result (including screenshots as
 *   base64 for PC attachment persistence), step boundary, and turn completion as NDJSON.
 */
export class PhoneMirrorSessionManager {
  constructor({ ctx, authStore, sendPromptFallback, onDispose }) {
    this.ctx = ctx;
    this.authStore = authStore;
    this.sendPromptFallback = sendPromptFallback;
    this.onDispose = onDispose;

    const baseDir = dirname(authStore?.filePath || join(process.cwd(), "auth.json"));
    this.mappingPath = join(baseDir, "mirror-sessions.json");
    this.mappings = new Map();
    this.activeAgents = new Map(); // phoneSessionId -> { agent, dispose? }
    this.loadMappings();
  }

  loadMappings() {
    if (!existsSync(this.mappingPath)) return;
    try {
      const raw = JSON.parse(readFileSync(this.mappingPath, "utf8"));
      if (raw && typeof raw === "object" && raw.sessions && typeof raw.sessions === "object") {
        for (const [pcSessionId, entry] of Object.entries(raw.sessions)) {
          if (entry && typeof entry.phoneSessionId === "string" && entry.phoneSessionId) {
            this.mappings.set(pcSessionId, {
              pcSessionId,
              phoneSessionId: entry.phoneSessionId,
              updatedAt: typeof entry.updatedAt === "number" ? entry.updatedAt : Date.now(),
            });
          }
        }
      }
    } catch {
      // Ignore corrupt cache; fresh sessions will repopulate it.
    }
  }

  saveMappings() {
    try {
      mkdirSync(dirname(this.mappingPath), { recursive: true });
      const sessions = {};
      for (const [k, v] of this.mappings.entries()) {
        sessions[k] = v;
      }
      const tmp = `${this.mappingPath}.${process.pid}.${Date.now()}.tmp`;
      writeFileSync(tmp, JSON.stringify({ v: 1, sessions }, null, 2) + "\n", "utf8");
      renameSync(tmp, this.mappingPath);
    } catch {
      // Best-effort persistence.
    }
  }

  listSessions() {
    return [...this.mappings.values()].sort((a, b) => b.updatedAt - a.updatedAt);
  }

  async resolveDefaultAgentOptions() {
    try {
      const defModel = this.ctx?.get?.("agentDefaultModel");
      const cur = defModel?.currentSelection?.();
      if (cur?.provider && cur?.model) {
        return {
          provider: cur.provider,
          model: cur.model,
          ...(cur.reasoningEffort !== undefined ? { reasoningEffort: cur.reasoningEffort } : {}),
        };
      }
    } catch {
      // Ignore.
    }

    try {
      const llm = this.ctx?.get?.("llm");
      const providers = (await Promise.resolve(llm?.listProviders?.())) || [];
      for (const p of providers) {
        if (!p?.id) continue;
        const models = (await Promise.resolve(llm?.listModels?.(p.id))) || [];
        const first = models.find((m) => m && typeof m.id === "string");
        if (first) {
          return { provider: p.id, model: first.id };
        }
      }
    } catch {
      // Ignore.
    }

    return {};
  }

  resolveDefaultCwd() {
    try {
      const wd = this.ctx?.get?.("workingDirectory");
      if (typeof wd?.defaultDirectory === "string" && wd.defaultDirectory.trim()) {
        return wd.defaultDirectory.trim();
      }
    } catch {
      // Ignore.
    }
    try {
      const workspaces = this.ctx?.get?.("workspaceRegistry")?.list?.();
      if (Array.isArray(workspaces) && workspaces.length > 0 && typeof workspaces[0]?.path === "string" && workspaces[0].path.trim()) {
        return workspaces[0].path.trim();
      }
    } catch {
      // Ignore.
    }
    return process.cwd();
  }

  resolveDefaultWorkspaceId() {
    try {
      const workspaces = this.ctx?.get?.("workspaceRegistry")?.list?.();
      if (Array.isArray(workspaces) && workspaces.length > 0 && typeof workspaces[0]?.id === "string" && workspaces[0].id.trim()) {
        return workspaces[0].id.trim();
      }
    } catch {
      // Ignore.
    }
    return undefined;
  }

  async resolveDefaultPresetSetup() {
    try {
      const presets = this.ctx?.get?.("agentPresets");
      if (presets && typeof presets.resolve === "function" && typeof presets.mount === "function") {
        const resolved = await presets.resolve(undefined);
        if (resolved?.id && !resolved.broken) {
          return {
            agentPreset: resolved.id,
            setup: async (agentCtx) => {
              await presets.mount(agentCtx, resolved.id);
            },
          };
        }
      }
    } catch {
      // Ignore.
    }
    return {};
  }

  async getOrCreatePhoneAgent(phoneSessionId, isExistingSession, title) {
    const agents = this.ctx?.get?.("agents");
    const sessionController = this.ctx?.get?.("sessionController");

    // 1. Preferred official path: use DSH's own SessionController so the mirrored session has
    //    valid header.cwd, default agentPreset composition, workspace attachment, and full
    //    live-sync compatibility when opened on the phone in dsh-Go.
    if (sessionController) {
      if (isExistingSession && typeof sessionController.resolveAgent === "function") {
        try {
          const resolved = await sessionController.resolveAgent(phoneSessionId);
          if (resolved && !resolved.error && resolved.agent && resolved.agent.session?.header?.cwd) {
            return { agent: resolved.agent, phoneSessionId: resolved.agent.session?.id || phoneSessionId };
          }
        } catch {
          // Fall through to creating a clean syncable session (also self-heals legacy sessions missing header.cwd).
        }
      }

      if (typeof sessionController.create === "function") {
        try {
          const workspaceId = this.resolveDefaultWorkspaceId();
          const createReq = workspaceId
            ? { ...(isExistingSession ? {} : { sessionId: phoneSessionId }), workspaceId }
            : { ...(isExistingSession ? {} : { sessionId: phoneSessionId }), cwd: this.resolveDefaultCwd() };
          const created = await sessionController.create(createReq);
          const createdId = created?.sessionId || phoneSessionId;
          const live = agents?.get?.(createdId);
          if (live) {
            return { agent: live, phoneSessionId: createdId };
          }
          if (typeof sessionController.resolveAgent === "function") {
            const resolved = await sessionController.resolveAgent(createdId);
            if (resolved && !resolved.error && resolved.agent) {
              return { agent: resolved.agent, phoneSessionId: createdId };
            }
          }
        } catch {
          // Fall back to direct agents.create with valid cwd + preset below.
        }
      }
    }

    if (!agents || typeof agents.get !== "function") {
      return { agent: null, phoneSessionId };
    }

    const existing = agents.get(phoneSessionId);
    if (existing && (existing.session?.header?.cwd || !sessionController)) {
      return { agent: existing, phoneSessionId };
    }

    const agentOptions = await this.resolveDefaultAgentOptions();
    const { agentPreset, setup } = await this.resolveDefaultPresetSetup();
    const cwd = this.resolveDefaultCwd();

    if (isExistingSession && typeof agents.resume === "function") {
      try {
        const handle = await agents.resume({
          resumeSessionId: phoneSessionId,
          agentOptions,
          ...(setup ? { setup } : {}),
        });
        if (handle?.agent) {
          this.activeAgents.set(phoneSessionId, handle);
          return { agent: handle.agent, phoneSessionId };
        }
      } catch {
        // Fall through to fresh creation if persisted log is absent.
      }
    }

    if (typeof agents.create === "function") {
      const meta = {
        cwd,
        ...(agentPreset ? { agentPreset } : {}),
        ...(title ? { title } : {}),
      };
      try {
        // Prefer standard DSH ReactLoop factory `(ownerCtx?, options)` or `(id, options, meta)`
        const handleOrAgent =
          agents.create.length <= 1
            ? await agents.create({
                sessionId: phoneSessionId,
                agentOptions,
                meta,
                ...(setup ? { setup } : {}),
              })
            : await agents.create(phoneSessionId, agentOptions, meta);
        const agent = handleOrAgent?.agent ?? handleOrAgent;
        if (agent) {
          this.activeAgents.set(phoneSessionId, handleOrAgent?.dispose ? handleOrAgent : { agent });
          return { agent, phoneSessionId: agent.session?.id || phoneSessionId };
        }
      } catch (err) {
        // Try alternate signature before falling back
        try {
          const alt = await agents.create({
            sessionId: phoneSessionId,
            agentOptions,
            meta,
            ...(setup ? { setup } : {}),
          });
          const agent = alt?.agent ?? alt;
          if (agent) {
            this.activeAgents.set(phoneSessionId, alt?.dispose ? alt : { agent });
            return { agent, phoneSessionId: agent.session?.id || phoneSessionId };
          }
        } catch {
          throw err;
        }
      }
    }

    return { agent: null, phoneSessionId };
  }

  async convertIncomingContentToPhoneBlocks(rawContent) {
    const list = Array.isArray(rawContent) ? rawContent : [];
    const attachments = this.ctx?.get?.("attachments");
    const out = [];

    for (const block of list) {
      if (!block || typeof block !== "object") continue;
      if (block.type === "text" && typeof block.text === "string" && block.text.length > 0) {
        out.push({ type: "text", text: block.text });
        continue;
      }
      if (block.type === "image" && typeof block.base64 === "string" && block.base64.length > 0) {
        const mediaType = typeof block.mediaType === "string" ? block.mediaType : "image/png";
        const name = typeof block.name === "string" ? block.name : `pc-upload-${Date.now()}.png`;
        if (attachments && typeof attachments.saveImage === "function") {
          try {
            const ref = await attachments.saveImage({
              data: Buffer.from(block.base64, "base64"),
              mediaType,
              name,
            });
            out.push({ type: "image", attachment: ref });
            continue;
          } catch {
            // Degrade cleanly if phone attachment service rejects this image.
          }
        }
        out.push({ type: "text", text: `[来自 PC 端的图片附件：${name} (${mediaType})，手机端未能写入附件库]` });
      }
    }

    if (out.length === 0) {
      out.push({ type: "text", text: "" });
    }
    return out;
  }

  async serializeToolResultBlocks(rawBlocks) {
    const blocks = Array.isArray(rawBlocks) ? rawBlocks : [];
    const attachments = this.ctx?.get?.("attachments");
    const out = [];

    for (const block of blocks) {
      if (!block || typeof block !== "object") continue;
      if (block.type === "text" && typeof block.text === "string") {
        out.push({ type: "text", text: block.text });
        continue;
      }
      if (block.type === "image") {
        if (block.attachment && attachments && typeof attachments.readImage === "function") {
          try {
            const loaded = await attachments.readImage(block.attachment);
            const dataBuf = loaded?.data ? Buffer.from(loaded.data) : Buffer.isBuffer(loaded) ? loaded : null;
            if (dataBuf && dataBuf.byteLength > 0) {
              out.push({
                type: "image",
                mediaType: loaded?.mediaType || block.attachment.mediaType || "image/png",
                base64: dataBuf.toString("base64"),
                ...(block.attachment.name ? { name: block.attachment.name } : {}),
              });
              continue;
            }
          } catch {
            // Fall through.
          }
        }
        if (typeof block.data === "string" && block.data.length > 0) {
          out.push({
            type: "image",
            mediaType: block.mimeType || block.mediaType || "image/png",
            base64: block.data,
          });
          continue;
        }
        out.push({ type: "text", text: "[手机端工具返回了一张图片]" });
        continue;
      }
      out.push({ type: "text", text: JSON.stringify(block) });
    }

    return out;
  }

  async runMirrorTurn({ req, res, body = {} }) {
    res.writeHead(200, {
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    });

    let ended = false;
    let writeChain = Promise.resolve();
    const enqueueLine = (obj) => {
      writeChain = writeChain.then(() => {
        if (ended || res.writableEnded) return;
        res.write(`${JSON.stringify(obj)}\n`);
      });
      return writeChain;
    };
    const finishRes = async () => {
      await writeChain.catch(() => {});
      if (ended || res.writableEnded) return;
      ended = true;
      res.end();
    };

    const pcSessionId = typeof body.pcSessionId === "string" && body.pcSessionId.trim()
      ? body.pcSessionId.trim()
      : `pc_${randomUUID()}`;
    const existingMapping = this.mappings.get(pcSessionId);
    const explicitPhoneId = typeof body.phoneSessionId === "string" && body.phoneSessionId.trim()
      ? body.phoneSessionId.trim()
      : null;
    const isExisting = Boolean(explicitPhoneId || existingMapping?.phoneSessionId);
    let phoneSessionId = explicitPhoneId || existingMapping?.phoneSessionId || `session-${randomUUID()}`;

    this.mappings.set(pcSessionId, {
      pcSessionId,
      phoneSessionId,
      updatedAt: Date.now(),
    });
    this.saveMappings();

    let unsubStream = null;
    let unsubEvent = null;
    let activeAgent = null;
    let turnCompleted = false;

    const cleanupListeners = () => {
      try { unsubStream?.(); } catch {}
      try { unsubEvent?.(); } catch {}
      unsubStream = null;
      unsubEvent = null;
    };

    const onDisconnect = () => {
      if (!turnCompleted && !ended) {
        try {
          activeAgent?.cancel?.({ kind: "user" });
        } catch {
          // Ignore.
        }
        cleanupListeners();
      }
    };
    if (typeof res.once === "function") res.once("close", onDisconnect);
    else if (typeof req.once === "function") req.once("close", onDisconnect);

    try {
      const acquired = await this.getOrCreatePhoneAgent(phoneSessionId, isExisting, body.title);
      activeAgent = acquired?.agent ?? null;
      if (acquired?.phoneSessionId && acquired.phoneSessionId !== phoneSessionId) {
        phoneSessionId = acquired.phoneSessionId;
        this.mappings.set(pcSessionId, {
          pcSessionId,
          phoneSessionId,
          updatedAt: Date.now(),
        });
        this.saveMappings();
      }
      const selection = activeAgent?.model?.current?.() ?? activeAgent?.options ?? {};

      await enqueueLine({
        type: "session",
        phoneSessionId,
        deviceName: this.authStore?.state?.deviceName || "Android Phone",
        ...(selection.provider ? { provider: selection.provider } : {}),
        ...(selection.model ? { model: selection.model } : {}),
      });

      const phoneBlocks = await this.convertIncomingContentToPhoneBlocks(body.content);

      if (activeAgent && typeof activeAgent.followup === "function" && typeof this.ctx?.on === "function") {
        let localStep = 0;

        await new Promise((resolveTurn, rejectTurn) => {
          const settleTurn = (fn) => {
            if (turnCompleted) return;
            turnCompleted = true;
            cleanupListeners();
            fn();
          };

          unsubStream = this.ctx.on("agent/assistant-stream", (payload) => {
            const frame = payload?.frame;
            if (!frame || typeof frame.attemptId !== "string") return;
            if (!frame.attemptId.startsWith(`${phoneSessionId}:`)) return;
            void enqueueLine({ type: "assistant-stream", frame });
          });

          unsubEvent = this.ctx.on("session/event", (session, event) => {
            if (!session || session.id !== phoneSessionId || !event) return;

            if (event.type === "step/start") {
              localStep = typeof event.data?.step === "number" ? event.data.step : localStep + 1;
              void enqueueLine({ type: "step-start", step: localStep });
              return;
            }

            if (event.type === "assistant/message") {
              void enqueueLine({
                type: "assistant-message",
                step: typeof event.data?.step === "number" ? event.data.step : localStep,
                message: event.data?.message || {},
                ...(event.data?.usage !== undefined ? { usage: event.data.usage } : {}),
                ...(event.data?.stream !== undefined ? { stream: event.data.stream } : {}),
                ...(event.data?.interrupted ? { interrupted: true } : {}),
              });
              return;
            }

            if (event.type === "tool/call") {
              void enqueueLine({
                type: "tool-call",
                step: typeof event.data?.step === "number" ? event.data.step : localStep,
                callId: event.data?.callId || `call_${Date.now()}`,
                name: event.data?.name || "tool",
                arguments: typeof event.data?.arguments === "string"
                  ? event.data.arguments
                  : JSON.stringify(event.data?.arguments ?? {}),
              });
              return;
            }

            if (event.type === "tool/result") {
              // Serialize async attachment reads strictly inside writeChain so ordering stays deterministic
              writeChain = writeChain.then(async () => {
                if (ended || res.writableEnded) return;
                const blocks = await this.serializeToolResultBlocks(event.data?.message?.content);
                if (ended || res.writableEnded) return;
                res.write(
                  `${JSON.stringify({
                    type: "tool-result",
                    step: typeof event.data?.step === "number" ? event.data.step : localStep,
                    callId: event.data?.message?.toolCallId || event.data?.message?.source?.callId || "",
                    content: blocks,
                    isError: Boolean(event.data?.message?.isError),
                    ...(event.data?.error ? { error: event.data.error } : {}),
                    ...(event.data?.meta !== undefined ? { meta: event.data.meta } : {}),
                  })}\n`
                );
              });
              return;
            }

            if (event.type === "step/end") {
              void enqueueLine({
                type: "step-end",
                step: typeof event.data?.step === "number" ? event.data.step : localStep,
              });
              return;
            }

            if (event.type === "turn/end") {
              void enqueueLine({
                type: "turn-end",
                reason: event.data?.reason || { kind: "completed" },
              }).then(() => settleTurn(resolveTurn), (err) => settleTurn(() => rejectTurn(err)));
            }
          });

          try {
            activeAgent.followup({
              id: randomUUID(),
              role: "user",
              content: phoneBlocks,
              source: { kind: "user" },
            });
          } catch (err) {
            settleTurn(() => rejectTurn(err));
          }
        });

        await finishRes();
        return;
      }

      // Clean fallback for minimal standalone hosts without local ReactLoopAgent service
      const promptText = phoneBlocks
        .filter((b) => b.type === "text" && typeof b.text === "string")
        .map((b) => b.text)
        .join("\n")
        .trim();

      if (typeof this.sendPromptFallback === "function") {
        await enqueueLine({ type: "step-start", step: 1 });
        const out = await this.sendPromptFallback({
          sessionId: phoneSessionId,
          prompt: promptText || "(empty)",
          waitForReply: true,
        });
        const finalId = out?.sessionId || phoneSessionId;
        this.mappings.set(pcSessionId, {
          pcSessionId,
          phoneSessionId: finalId,
          updatedAt: Date.now(),
        });
        this.saveMappings();
        const text = extractFallbackReplyText(out?.response);
        const attemptId = `${finalId}:1`;
        await enqueueLine({
          type: "assistant-stream",
          frame: { type: "start", attemptId, revision: 1, turn: 1, step: 1 },
        });
        if (text) {
          await enqueueLine({
            type: "assistant-stream",
            frame: {
              type: "chunk",
              attemptId,
              revision: 2,
              index: 0,
              time: Date.now(),
              chunk: { type: "block-start", index: 0, blockType: "text" },
            },
          });
          await enqueueLine({
            type: "assistant-stream",
            frame: {
              type: "chunk",
              attemptId,
              revision: 3,
              index: 1,
              time: Date.now(),
              chunk: { type: "text-delta", index: 0, text },
            },
          });
          await enqueueLine({
            type: "assistant-stream",
            frame: {
              type: "chunk",
              attemptId,
              revision: 4,
              index: 2,
              time: Date.now(),
              chunk: { type: "block-end", index: 0, block: { type: "text", text } },
            },
          });
        }
        await enqueueLine({
          type: "assistant-stream",
          frame: { type: "end", attemptId, revision: 5, index: 3, outcome: { kind: "abandoned" } },
        });
        await enqueueLine({
          type: "assistant-message",
          step: 1,
          message: {
            role: "assistant",
            content: text ? [{ type: "text", text }] : [],
            source: { kind: "model", provider: "dsh-go", model: "phone-native" },
          },
        });
        await enqueueLine({ type: "step-end", step: 1 });
        await enqueueLine({ type: "turn-end", reason: { kind: "completed" } });
        turnCompleted = true;
        await finishRes();
        return;
      }

      throw new Error("手机端 dsh-Go 会话运行时未就绪");
    } catch (err) {
      cleanupListeners();
      await enqueueLine({
        type: "error",
        message: err instanceof Error ? err.message : String(err),
        code: err?.code || "MIRROR_TURN_FAILED",
      });
      await finishRes();
    }
  }

  abortTurn(phoneSessionId) {
    if (!phoneSessionId) return { ok: true, aborted: false };
    const agents = this.ctx?.get?.("agents");
    const live = agents?.get?.(phoneSessionId) || this.activeAgents.get(phoneSessionId)?.agent;
    if (live && typeof live.cancel === "function") {
      try {
        live.cancel({ kind: "user" });
        return { ok: true, aborted: true };
      } catch {
        // Ignore.
      }
    }
    return { ok: true, aborted: false };
  }

  async dispose() {
    for (const handle of this.activeAgents.values()) {
      try {
        await handle?.dispose?.();
      } catch {
        // Ignore.
      }
    }
    this.activeAgents.clear();
    this.onDispose?.();
  }
}

function extractFallbackReplyText(response) {
  if (typeof response === "string") return response;
  if (response && typeof response === "object") {
    if (typeof response.text === "string") return response.text;
    if (typeof response.content === "string") return response.content;
    if (Array.isArray(response.content)) {
      return response.content
        .filter((b) => b && b.type === "text" && typeof b.text === "string")
        .map((b) => b.text)
        .join("");
    }
    return JSON.stringify(response);
  }
  return "";
}
