import { randomUUID } from "node:crypto";
import type { MirrorContentBlock, MirrorStreamEvent } from "@dsh-go-bridge/core";
import type { MirrorSessionBinding } from "./pc-bridge-service.js";
import { persistImageToBlock, sanitizeLosslessJson, type DshAttachmentsLike } from "./reliable-tool-bus.js";

export const name = "dsh-go-preset-mirror";

export interface MirrorControllerLike {
  getActiveDeviceId(): string | null;
  resolveDeviceId(selector?: string): string | null;
  getConnectedDevices(): Array<{
    deviceId: string;
    deviceName: string;
    deviceSlug: string;
    state: string;
  }>;
  getMirrorBinding(pcSessionId: string): MirrorSessionBinding | null;
  setMirrorBinding(pcSessionId: string, patch: { deviceId: string; phoneSessionId?: string }): MirrorSessionBinding;
  streamPhoneMirrorTurn(
    deviceSelector: string | undefined,
    req: {
      pcSessionId: string;
      phoneSessionId?: string;
      content: MirrorContentBlock[];
      source?: "mirror-preset" | "subagent";
      title?: string;
      signal?: AbortSignal;
    }
  ): AsyncIterable<MirrorStreamEvent>;
  abortPhoneMirrorTurn(deviceSelector: string | undefined, phoneSessionId: string): Promise<void>;
}

interface MirrorAttachmentsLike extends DshAttachmentsLike {
  readImage?: (ref: Record<string, unknown>) => Promise<{ data?: Uint8Array | Buffer; mediaType?: string } | Uint8Array | Buffer>;
}

interface AgentSessionLike {
  id: string;
  seq?: number;
  append: (type: string, data: unknown, intent?: Record<string, unknown>) => { seq?: number } | undefined;
}

interface AgentLike {
  id: string;
  session: AgentSessionLike;
  dispatch?: {
    emit?: (event: string, payload: unknown) => void;
  };
  ctx?: {
    on?: (
      event: string,
      listener: (payload: Record<string, unknown>, next: () => Promise<Record<string, unknown>>) => Promise<Record<string, unknown>>,
      opts?: { prepend?: boolean }
    ) => () => void;
  };
}

export interface MirrorPresetContext {
  inject?: (deps: string[], cb: (scoped: Record<string, unknown>) => void) => void;
  get?: (name: string) => unknown;
  effect?: (cb: () => () => void, label?: string) => void;
  on?: (event: string, listener: (...args: unknown[]) => void, opts?: { prepend?: boolean }) => () => void;
  systemPrompt?: {
    section?: (opts: { name: string; order: number; text: string | (() => string); interpolate?: boolean }) => () => void;
  };
}

function isRealUserMessage(msg: Record<string, unknown>): boolean {
  if (!msg || typeof msg !== "object") return false;
  if (msg.role !== "user") return false;
  const src = msg.source as { kind?: string } | undefined;
  return src?.kind !== "runtime-context";
}

async function convertPcBlocksToMirrorBlocks(
  messages: Array<Record<string, unknown>>,
  attachments: MirrorAttachmentsLike | undefined
): Promise<MirrorContentBlock[]> {
  const out: MirrorContentBlock[] = [];
  for (const msg of messages) {
    const content = msg.content;
    if (typeof content === "string") {
      if (content) out.push({ type: "text", text: content });
      continue;
    }
    if (!Array.isArray(content)) continue;
    for (const block of content) {
      if (!block || typeof block !== "object") continue;
      const b = block as Record<string, unknown>;
      if (b.type === "text" && typeof b.text === "string" && b.text.length > 0) {
        out.push({ type: "text", text: b.text });
        continue;
      }
      if (b.type === "image") {
        if (b.attachment && typeof b.attachment === "object" && attachments?.readImage) {
          try {
            const att = b.attachment as Record<string, unknown>;
            const loaded = await attachments.readImage(att);
            const rawData =
              loaded && typeof loaded === "object" && "data" in loaded && loaded.data
                ? loaded.data
                : (loaded as Uint8Array | Buffer);
            if (rawData && rawData.byteLength > 0) {
              const buf = Buffer.from(rawData.buffer, rawData.byteOffset, rawData.byteLength);
              const mediaType =
                (loaded && typeof loaded === "object" && "mediaType" in loaded && typeof loaded.mediaType === "string"
                  ? loaded.mediaType
                  : typeof att.mediaType === "string"
                    ? att.mediaType
                    : "image/png");
              out.push({
                type: "image",
                mediaType,
                base64: buf.toString("base64"),
                ...(typeof att.name === "string" ? { name: att.name } : {}),
              });
              continue;
            }
          } catch {
            // Fall through cleanly.
          }
        }
        if (typeof b.data === "string" && b.data.length > 0) {
          out.push({
            type: "image",
            mediaType: typeof b.mediaType === "string" ? b.mediaType : typeof b.mimeType === "string" ? b.mimeType : "image/png",
            base64: b.data,
          });
        }
      }
    }
  }
  if (out.length === 0) {
    out.push({ type: "text", text: "" });
  }
  return out;
}

/**
 * Mounts the PC-to-Phone 1:1 session mirror driver inside `preset-dsh-go-mirror`.
 * Intercepts `agent/pre-step` before any local PC LLM call runs, mirrors user messages +
 * image attachments to the bound phone `dsh-Go` session, and streams all reasoning, text,
 * tool calls, tool results (with images re-persisted via PC `ctx.attachments`), and step
 * boundaries back into the PC DSH session with zero inline base64 and zero local LLM usage.
 */
export function mountMirrorPresetForController(
  ctx: MirrorPresetContext,
  controller: MirrorControllerLike
): { dispose: () => void } {
  const disposers: Array<() => void> = [];
  let attemptCounter = 0;

  const getAttachments = (): MirrorAttachmentsLike | undefined =>
    ctx.get?.("attachments") as MirrorAttachmentsLike | undefined;

  if (typeof ctx.on === "function") {
    const disposePreStep = ctx.on(
      "agent/pre-step",
      async (rawPayload: unknown, rawNext: unknown) => {
        const payload = (rawPayload && typeof rawPayload === "object" ? rawPayload : {}) as Record<string, unknown>;
        const next = typeof rawNext === "function" ? (rawNext as () => Promise<Record<string, unknown>>) : undefined;
        const agent = payload.agent as AgentLike | undefined;
        if (!agent?.session || typeof agent.session.append !== "function") {
          return next ? next() : { kind: "enter", messages: [] };
        }

        const rawMessages = Array.isArray(payload.messages) ? (payload.messages as Array<Record<string, unknown>>) : [];
        const userMessages = rawMessages.filter(isRealUserMessage);
        if (userMessages.length === 0) {
          return next ? next() : { kind: "enter", messages: [] };
        }

        const signal = payload.signal as AbortSignal | undefined;
        const turn = typeof payload.turn === "number" ? payload.turn : 1;
        const baseStep = typeof payload.step === "number" ? payload.step : 1;
        const pcSessionId = agent.session.id;

        const existingBinding = controller.getMirrorBinding(pcSessionId);
        const targetDeviceId =
          (existingBinding?.deviceId ? controller.resolveDeviceId(existingBinding.deviceId) : null) ||
          controller.getActiveDeviceId();

        if (!targetDeviceId) {
          throw new Error("当前没有已连接的手机，请先在右侧「手机屏幕」面板配对并连接至少一台 Android 手机");
        }

        controller.setMirrorBinding(pcSessionId, {
          deviceId: targetDeviceId,
          ...(existingBinding?.phoneSessionId ? { phoneSessionId: existingBinding.phoneSessionId } : {}),
        });

        // Commit incoming PC user messages onto the PC session log before starting remote turn
        for (const msg of userMessages) {
          agent.session.append("user/message", msg, { surfaceOp: "append" });
        }

        const attachments = getAttachments();
        const mirrorContent = await convertPcBlocksToMirrorBlocks(userMessages, attachments);

        let localStep = Math.max(1, baseStep) - 1;
        let stepOpen = false;
        let currentPhoneSessionId = existingBinding?.phoneSessionId || "";
        const callSeqByCallId = new Map<string, number | undefined>();

        // Rewrite remote attemptIds into unique PC-local attemptIds with monotonic revision
        const attemptMap = new Map<string, { localAttemptId: string; revision: number; ended: boolean }>();
        const mapFrame = (rawFrame: Record<string, unknown>): Record<string, unknown> => {
          const remoteId = typeof rawFrame.attemptId === "string" ? rawFrame.attemptId : "default";
          let mapped = attemptMap.get(remoteId);
          if (!mapped) {
            attemptCounter += 1;
            mapped = {
              localAttemptId: `${pcSessionId}:mirror-${attemptCounter}`,
              revision: 0,
              ended: false,
            };
            attemptMap.set(remoteId, mapped);
          }
          mapped.revision += 1;
          if (rawFrame.type === "end") mapped.ended = true;
          return {
            ...rawFrame,
            attemptId: mapped.localAttemptId,
            revision: mapped.revision,
            turn,
            step: Math.max(1, localStep),
          };
        };

        const openStepIfNeeded = (explicitStep?: number) => {
          if (stepOpen) return;
          localStep = typeof explicitStep === "number" && explicitStep > localStep ? explicitStep : localStep + 1;
          agent.session.append("step/start", { turn, step: localStep });
          stepOpen = true;
        };

        const closeStepIfOpen = () => {
          if (!stepOpen) return;
          agent.session.append("step/end", { turn, step: localStep });
          stepOpen = false;
        };

        try {
          for await (const ev of controller.streamPhoneMirrorTurn(targetDeviceId, {
            pcSessionId,
            phoneSessionId: existingBinding?.phoneSessionId,
            content: mirrorContent,
            source: "mirror-preset",
            signal,
          })) {
            signal?.throwIfAborted();

            if (ev.type === "session") {
              currentPhoneSessionId = ev.phoneSessionId;
              controller.setMirrorBinding(pcSessionId, {
                deviceId: targetDeviceId,
                phoneSessionId: ev.phoneSessionId,
              });
              continue;
            }

            if (ev.type === "step-start") {
              closeStepIfOpen();
              openStepIfNeeded(baseStep + Math.max(0, (ev.step || 1) - 1));
              continue;
            }

            if (ev.type === "assistant-stream") {
              openStepIfNeeded();
              agent.dispatch?.emit?.("agent/assistant-stream", { frame: mapFrame(ev.frame) });
              continue;
            }

            if (ev.type === "assistant-message") {
              openStepIfNeeded();
              const rawMsg = (ev.message && typeof ev.message === "object" ? ev.message : {}) as Record<string, unknown>;
              const contentBlocks = Array.isArray(rawMsg.content) ? rawMsg.content : [];
              const source =
                rawMsg.source && typeof rawMsg.source === "object"
                  ? { ...(rawMsg.source as Record<string, unknown>), kind: "model" }
                  : { kind: "model", provider: "dsh-go-mirror", model: "phone-native" };
              const message = sanitizeLosslessJson({
                ...rawMsg,
                id: typeof rawMsg.id === "string" && rawMsg.id ? rawMsg.id : randomUUID(),
                role: "assistant",
                content: contentBlocks,
                source,
              });
              agent.session.append(
                "assistant/message",
                sanitizeLosslessJson({
                  turn,
                  step: localStep,
                  message,
                  ...(ev.usage !== undefined ? { usage: ev.usage } : {}),
                  ...(ev.stream !== undefined ? { stream: ev.stream } : {}),
                  ...(ev.interrupted ? { interrupted: true } : {}),
                }),
                { surfaceOp: "append" }
              );
              continue;
            }

            if (ev.type === "tool-call") {
              openStepIfNeeded();
              const appended = agent.session.append("tool/call", {
                turn,
                step: localStep,
                callId: ev.callId,
                name: ev.name,
                arguments: ev.arguments,
              });
              callSeqByCallId.set(ev.callId, appended?.seq);
              continue;
            }

            if (ev.type === "tool-result") {
              openStepIfNeeded();
              const pcBlocks: Array<Record<string, unknown>> = [];
              let imgIdx = 0;
              for (const b of ev.content || []) {
                if (b.type === "image" && b.base64) {
                  imgIdx += 1;
                  const persisted = await persistImageToBlock(
                    attachments,
                    b.base64,
                    b.mediaType,
                    `mirror-${ev.callId || "tool"}-${imgIdx}`
                  );
                  pcBlocks.push(persisted);
                } else if (b.type === "text") {
                  pcBlocks.push({ type: "text", text: b.text });
                }
              }
              const sourceSeq = callSeqByCallId.get(ev.callId);
              agent.session.append(
                "tool/result",
                sanitizeLosslessJson({
                  turn,
                  step: localStep,
                  message: {
                    id: randomUUID(),
                    role: "tool",
                    source: { kind: "tool", callId: ev.callId },
                    toolCallId: ev.callId,
                    content: pcBlocks.length > 0 ? pcBlocks : [{ type: "text", text: "" }],
                    isError: Boolean(ev.isError),
                  },
                  ...(ev.error ? { error: ev.error } : {}),
                  ...(ev.meta !== undefined ? { meta: ev.meta } : {}),
                }),
                {
                  surfaceOp: "append",
                  ...(sourceSeq !== undefined ? { sourceEventSeqs: [sourceSeq] } : {}),
                }
              );
              continue;
            }

            if (ev.type === "step-end") {
              closeStepIfOpen();
              continue;
            }

            if (ev.type === "error") {
              throw new Error(ev.message || "手机端会话执行失败");
            }

            if (ev.type === "turn-end") {
              closeStepIfOpen();
              const reasonKind = (ev.reason as { kind?: string } | undefined)?.kind;
              if (reasonKind === "error") {
                const failure = (ev.reason as { error?: { message?: string } }).error;
                throw new Error(failure?.message || "手机端会话执行出错");
              }
              break;
            }
          }
        } catch (err) {
          closeStepIfOpen();
          for (const mapped of attemptMap.values()) {
            if (!mapped.ended) {
              mapped.revision += 1;
              agent.dispatch?.emit?.("agent/assistant-stream", {
                frame: {
                  type: "end",
                  attemptId: mapped.localAttemptId,
                  revision: mapped.revision,
                  index: 0,
                  outcome: { kind: "abandoned" },
                },
              });
            }
          }
          if (signal?.aborted && currentPhoneSessionId) {
            void controller.abortPhoneMirrorTurn(targetDeviceId, currentPhoneSessionId);
          }
          throw err;
        }

        closeStepIfOpen();
        // Return empty messages so ReactLoopAgent concludes the turn cleanly with zero local PC LLM calls
        return { kind: "enter", messages: [] };
      },
      { prepend: true }
    );

    if (typeof disposePreStep === "function") {
      disposers.push(disposePreStep);
    }
  }

  let disposePromptSection: (() => void) | null = null;
  const registerPromptSection = (sp: MirrorPresetContext["systemPrompt"] | undefined) => {
    if (!sp || typeof sp.section !== "function") return;
    if (disposePromptSection) {
      try {
        disposePromptSection();
      } catch {
        // Ignore.
      }
      disposePromptSection = null;
    }
    const disposeSec = sp.section({
      name: "plugin:dsh-go-mirror",
      order: 10150,
      text: () => {
        const devs = controller.getConnectedDevices().filter((d) => d.state === "ready");
        const active = devs.find((d) => d.deviceId === controller.getActiveDeviceId()) ?? devs[0];
        return active
          ? `[DSH Go · 手机直连模式] 当前会话已直接镜像至手机「${active.deviceName}」(${active.deviceSlug}) 的原生 dsh-Go 会话执行。`
          : "[DSH Go · 手机直连模式] 当前尚未连接就绪的手机，发送消息前请先在右侧面板连接手机。";
      },
      interpolate: false,
    });
    disposePromptSection = disposeSec;
  };

  if (typeof ctx.inject === "function") {
    ctx.inject(["systemPrompt"], (scoped) => {
      registerPromptSection(scoped.systemPrompt as MirrorPresetContext["systemPrompt"] | undefined);
    });
  } else {
    registerPromptSection(ctx.get?.("systemPrompt") as MirrorPresetContext["systemPrompt"] | undefined);
  }

  const dispose = () => {
    if (disposePromptSection) {
      try {
        disposePromptSection();
      } catch {
        // Ignore.
      }
      disposePromptSection = null;
    }
    for (const d of disposers) {
      try {
        d();
      } catch {
        // Ignore.
      }
    }
    disposers.length = 0;
  };

  ctx.effect?.(() => dispose, "dsh-go-preset-mirror: scoped");
  return { dispose };
}

export function apply(ctx: MirrorPresetContext) {
  let activeDispose: (() => void) | null = null;
  let mounted = false;

  const mountWith = (scopedCtx: MirrorPresetContext, controller: MirrorControllerLike) => {
    if (activeDispose) {
      activeDispose();
      activeDispose = null;
    }
    mounted = true;
    const handle = mountMirrorPresetForController(scopedCtx, controller);
    activeDispose = handle.dispose;
  };

  const existing = ctx.get?.("dshGoBridge") as MirrorControllerLike | undefined;
  if (typeof ctx.inject === "function") {
    ctx.inject(["dshGoBridge"], (scoped) => {
      const scopedGet = typeof scoped.get === "function" ? (scoped.get as (name: string) => unknown) : undefined;
      const ctrl = (scoped.dshGoBridge ?? scopedGet?.("dshGoBridge") ?? ctx.get?.("dshGoBridge")) as
        | MirrorControllerLike
        | undefined;
      if (ctrl) mountWith(scoped as MirrorPresetContext, ctrl);
    });
  } else if (!mounted && existing) {
    mountWith(ctx, existing);
  }

  ctx.effect?.(() => () => {
    if (activeDispose) {
      activeDispose();
      activeDispose = null;
    }
  }, "dsh-go-preset-mirror: root");
}

export default { name, apply };
