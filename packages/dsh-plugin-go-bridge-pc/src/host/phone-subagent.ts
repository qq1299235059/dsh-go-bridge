import { createHash, randomUUID } from "node:crypto";
import type { ConnectedDeviceSummary, MirrorContentBlock, MirrorStreamEvent } from "@dsh-go-bridge/core";
import { sanitizeLosslessJson } from "./reliable-tool-bus.js";

export interface PhoneSubagentControllerLike {
  getConnectedDevices(): ConnectedDeviceSummary[];
  resolveDeviceId(selector?: string): string | null;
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
  on(event: string, listener: (...args: unknown[]) => void): unknown;
  off(event: string, listener: (...args: unknown[]) => void): unknown;
}

interface SubagentStartRequestLike {
  prompt: Array<{ type: string; text?: string }>;
  parent?: unknown;
  label?: string;
  signal: AbortSignal;
}

interface SubagentsServiceLike {
  registerProvider?: (provider: {
    name: string;
    capabilities: {
      agentOptions: boolean;
      agentPreset: boolean;
      outputSchema: boolean;
      depthLimit: boolean;
    };
    inheritsParentContext: boolean;
    start?: (req: SubagentStartRequestLike) => Promise<{
      id: string;
      result: Promise<{ output: Array<{ type: "text"; text: string }>; stopReason: string; diagnostic?: string }>;
      dispose: () => Promise<void>;
    }>;
  }) => () => void;
  startActivation?: (spec: {
    provider: string;
    label: string;
    request: {
      prompt: Array<{ type: string; text: string }>;
      parent: unknown;
    };
    signal?: AbortSignal;
    delivery?: "parent" | "caller";
  }) => Promise<{ childId: string; result?: Promise<unknown> }>;
}

interface ToolsServiceLike {
  register?: (def: Record<string, unknown>) => () => void;
}

interface SystemPromptServiceLike {
  section?: (opts: {
    name: string;
    order: number;
    text: string | ((context: { agent?: { session?: { header?: Record<string, unknown> } } }) => string);
    interpolate?: boolean;
  }) => () => void;
}

export function buildPhoneSubagentToolName(deviceSlug: string): string {
  const safe = String(deviceSlug || "phone")
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "_")
    .replace(/^_+|_+$/g, "") || "phone";
  const full = `phone_agent_${safe}`;
  if (full.length <= 64) return full;
  const hash = createHash("sha256").update(safe, "utf8").digest("hex").slice(0, 8);
  return `phone_agent_${safe.slice(0, 64 - "phone_agent_".length - 1 - hash.length)}_${hash}`;
}

export function buildPhoneSubagentProviderName(deviceSlug: string): string {
  return `dsh-go-phone-${deviceSlug}`;
}

function renderSubagentOutput(
  deviceName: string,
  phoneSessionId: string,
  finalText: string,
  toolSteps: string[]
): string {
  const lines = [`[手机「${deviceName}」原生 dsh-Go 执行完成]`];
  if (phoneSessionId) {
    lines.push(`phoneSessionId: ${phoneSessionId}`);
  }
  if (toolSteps.length > 0) {
    lines.push(`执行动作摘要：${toolSteps.slice(0, 8).join(" -> ")}${toolSteps.length > 8 ? ` 等共 ${toolSteps.length} 步` : ""}`);
  }
  lines.push("");
  lines.push(finalText.trim() || "（手机端已结束执行，未返回额外文字内容）");
  return lines.join("\n");
}

function extractTextFromAssistantMessage(msg: Record<string, unknown>): string {
  const content = msg?.content;
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .filter((b): b is { type: string; text: string } => Boolean(b && typeof b === "object" && (b as Record<string, unknown>).type === "text" && typeof (b as Record<string, unknown>).text === "string"))
    .map((b) => b.text)
    .join("");
}

/**
 * Registers each connected Android phone as an independent, strictly scoped Subagent:
 * - External `SubagentProvider` (`dsh-go-phone-<slug>`) running inside the phone's native `dsh-Go` session
 * - Dedicated root tool `phone_agent_<slug>` carrying explicit device identity & strict anti-misuse guardrails
 * - Automatically appears on connect/ready and tears down cleanly when disconnected/revoked
 */
export function mountPhoneSubagents(
  ctx: {
    inject?: (deps: string[], cb: (scoped: Record<string, unknown>) => void) => void;
    get?: (name: string) => unknown;
    effect?: (cb: () => () => void, label?: string) => void;
  },
  controller: PhoneSubagentControllerLike
): { syncNow: () => void; dispose: () => void } {
  let subagentsSvc: SubagentsServiceLike | null = null;
  let toolsSvc: ToolsServiceLike | null = null;
  let systemPromptSvc: SystemPromptServiceLike | null = null;
  let disposed = false;
  let promptDisposer: (() => void) | null = null;

  // deviceId -> { signature, disposeProvider, disposeTool }
  const mountedByDevice = new Map<
    string,
    { signature: string; deviceName: string; deviceSlug: string; toolName: string; dispose: () => void }
  >();

  // Temporary carry-over from `phone_agent_<slug>` tool call -> provider `start()` for optional `phone_session_id`
  const pendingResumeSessionByPromptObj = new WeakMap<object, string>();

  const runPhoneMirrorOnce = async (opts: {
    deviceId: string;
    deviceName: string;
    runId: string;
    promptText: string;
    phoneSessionId?: string;
    title?: string;
    signal?: AbortSignal;
  }): Promise<{ phoneSessionId: string; text: string; stopReason: "completed" | "aborted" | "error"; diagnostic?: string }> => {
    let remoteSessionId = opts.phoneSessionId || "";
    let finalAssistantText = "";
    let streamedDeltaText = "";
    const toolSteps: string[] = [];

    try {
      for await (const ev of controller.streamPhoneMirrorTurn(opts.deviceId, {
        pcSessionId: opts.runId,
        ...(opts.phoneSessionId ? { phoneSessionId: opts.phoneSessionId } : {}),
        content: [{ type: "text", text: opts.promptText }],
        source: "subagent",
        title: opts.title,
        signal: opts.signal,
      })) {
        if (ev.type === "session" && ev.phoneSessionId) {
          remoteSessionId = ev.phoneSessionId;
        } else if (ev.type === "assistant-stream") {
          const frame = ev.frame as { type?: string; chunk?: { type?: string; text?: string } };
          if (frame?.type === "chunk" && frame.chunk?.type === "text-delta" && typeof frame.chunk.text === "string") {
            streamedDeltaText += frame.chunk.text;
          }
        } else if (ev.type === "tool-call") {
          toolSteps.push(ev.name);
        } else if (ev.type === "assistant-message") {
          const txt = extractTextFromAssistantMessage(ev.message);
          if (txt) finalAssistantText = txt;
        } else if (ev.type === "error") {
          return {
            phoneSessionId: remoteSessionId,
            text: renderSubagentOutput(opts.deviceName, remoteSessionId, finalAssistantText || streamedDeltaText, toolSteps),
            stopReason: "error",
            diagnostic: ev.message,
          };
        } else if (ev.type === "turn-end") {
          const kind = (ev.reason as { kind?: string } | undefined)?.kind;
          if (kind === "aborted" || kind === "interrupted") {
            return {
              phoneSessionId: remoteSessionId,
              text: renderSubagentOutput(opts.deviceName, remoteSessionId, finalAssistantText || streamedDeltaText, toolSteps),
              stopReason: "aborted",
            };
          }
          if (kind === "error") {
            const msg = (ev.reason as { error?: { message?: string } })?.error?.message || "手机端任务失败";
            return {
              phoneSessionId: remoteSessionId,
              text: renderSubagentOutput(opts.deviceName, remoteSessionId, finalAssistantText || streamedDeltaText, toolSteps),
              stopReason: "error",
              diagnostic: msg,
            };
          }
        }
      }

      return {
        phoneSessionId: remoteSessionId,
        text: renderSubagentOutput(opts.deviceName, remoteSessionId, finalAssistantText || streamedDeltaText, toolSteps),
        stopReason: "completed",
      };
    } catch (err) {
      if (opts.signal?.aborted) {
        if (remoteSessionId) {
          void controller.abortPhoneMirrorTurn(opts.deviceId, remoteSessionId);
        }
        return {
          phoneSessionId: remoteSessionId,
          text: renderSubagentOutput(opts.deviceName, remoteSessionId, finalAssistantText || streamedDeltaText, toolSteps),
          stopReason: "aborted",
        };
      }
      return {
        phoneSessionId: remoteSessionId,
        text: finalAssistantText || streamedDeltaText || "",
        stopReason: "error",
        diagnostic: err instanceof Error ? err.message : String(err),
      };
    }
  };

  const refreshSystemPromptSection = () => {
    if (promptDisposer) {
      try {
        promptDisposer();
      } catch {
        // Ignore.
      }
      promptDisposer = null;
    }
    if (!systemPromptSvc || typeof systemPromptSvc.section !== "function") return;

    const activeList = [...mountedByDevice.values()];
    promptDisposer = systemPromptSvc.section({
      name: "dsh-go-bridge:phone-subagents",
      order: 10170,
      text: (context) => {
        if (activeList.length === 0) return "";
        const preset = context?.agent?.session?.header?.agentPreset;
        // Never advertise phone subagents inside `dsh-go-mirror` to prevent recursive phone->phone delegation
        if (preset === "dsh-go-mirror") return "";
        const listLines = activeList.map(
          (item) => `- \`${item.toolName}\`：委托给已连接的 Android 手机「${item.deviceName}」(${item.deviceSlug}) 的原生 dsh-Go 智能体执行`
        );
        return [
          "## 可用的手机端专属 Subagent（仅在明确涉及手机任务时调用）",
          ...listLines,
          "- **防误调用约束**：严禁把纯 PC 任务（读写本地文件、执行本地脚本/命令、代码重构、通用网页搜索或纯文本问答）委派给 `phone_agent_*`；只有用户明确要求操作对应手机或查询手机内状态时才可调用，且多设备下请按设备名严格核对后再调用。",
        ].join("\n");
      },
      interpolate: false,
    });
  };

  const syncDevices = () => {
    if (disposed) return;
    const readyDevices = controller.getConnectedDevices().filter((d) => d.state === "ready");
    const readyIds = new Set(readyDevices.map((d) => d.deviceId));

    // 1. Dispose providers/tools for disconnected or revoked devices
    for (const [deviceId, entry] of mountedByDevice.entries()) {
      if (!readyIds.has(deviceId)) {
        entry.dispose();
        mountedByDevice.delete(deviceId);
      }
    }

    // 2. Mount / refresh per-device provider & dedicated tool for each ready phone
    for (const dev of readyDevices) {
      const providerName = buildPhoneSubagentProviderName(dev.deviceSlug);
      const toolName = buildPhoneSubagentToolName(dev.deviceSlug);
      const transportLabel = dev.transport === "usb" ? "USB" : "无线";
      const sig = `${dev.deviceName}|${dev.deviceSlug}|${transportLabel}|${Boolean(subagentsSvc?.registerProvider)}|${Boolean(toolsSvc?.register)}`;

      const existing = mountedByDevice.get(dev.deviceId);
      if (existing && existing.signature === sig) continue;
      if (existing) {
        existing.dispose();
        mountedByDevice.delete(dev.deviceId);
      }

      const localDisposers: Array<() => void> = [];

      if (subagentsSvc?.registerProvider) {
        try {
          const unregProvider = subagentsSvc.registerProvider({
            name: providerName,
            capabilities: {
              agentOptions: false,
              agentPreset: false,
              outputSchema: false,
              depthLimit: false,
            },
            inheritsParentContext: false,
            start: async (request) => {
              const runId = `phone-subagent-${dev.deviceSlug}-${randomUUID().slice(0, 8)}`;
              const abortCtrl = new AbortController();
              const onAbort = () => abortCtrl.abort(request.signal.reason);
              request.signal.addEventListener("abort", onAbort, { once: true });

              const promptText = (request.prompt || [])
                .map((p) => (typeof p?.text === "string" ? p.text : ""))
                .filter(Boolean)
                .join("\n");
              const carriedSessionId = pendingResumeSessionByPromptObj.get(request.prompt);

              let currentPhoneSessionId = carriedSessionId || "";
              const resultPromise = (async () => {
                const outcome = await runPhoneMirrorOnce({
                  deviceId: dev.deviceId,
                  deviceName: dev.deviceName,
                  runId,
                  promptText,
                  phoneSessionId: carriedSessionId,
                  title: request.label,
                  signal: abortCtrl.signal,
                });
                if (outcome.phoneSessionId) currentPhoneSessionId = outcome.phoneSessionId;
                return {
                  output: [{ type: "text" as const, text: outcome.text }],
                  stopReason: outcome.stopReason,
                  ...(outcome.diagnostic ? { diagnostic: outcome.diagnostic } : {}),
                };
              })().finally(() => {
                request.signal.removeEventListener("abort", onAbort);
              });

              return {
                id: runId,
                result: resultPromise,
                dispose: async () => {
                  abortCtrl.abort(new Error("subagent_disposed"));
                  if (currentPhoneSessionId) {
                    await controller.abortPhoneMirrorTurn(dev.deviceId, currentPhoneSessionId);
                  }
                  await resultPromise.catch(() => {});
                },
              };
            },
          });
          if (typeof unregProvider === "function") localDisposers.push(unregProvider);
        } catch {
          // Ignore duplicate provider registration.
        }
      }

      if (toolsSvc?.register) {
        try {
          const description = [
            `将移动端任务完整委派给已连接的 Android 手机「${dev.deviceName}」(slug: ${dev.deviceSlug}, ${transportLabel} 已就绪) 内的原生 dsh-Go Agent。`,
            `该手机会创建一个完整的独立原生会话，使用手机端自己的模型、Skills、记忆和手机操控工具独立执行任务，最后将结论与 phoneSessionId 返回给你。`,
            `【何时调用】仅当用户明确要求操控手机「${dev.deviceName}」、查看该手机上的应用/消息/屏幕/文件，或需要手机端独立完成多步移动操作时使用。若同时连接了多台手机，调用前必须核对设备名称「${dev.deviceName}」避免误控另一台手机。`,
            `【严禁误调用 / DO NOT USE】绝对不要用于纯 PC 端任务（如编写/修改本地代码、读写 PC 文件、执行 PowerShell/Bash 命令、联网检索、普通知识问答）；常规 PC 子任务请使用标准 \`subagent\` 工具。`,
          ].join(" ");

          const unregTool = toolsSvc.register({
            name: toolName,
            description,
            parameters: {
              type: "object",
              properties: {
                description: {
                  type: "string",
                  description: `简短任务标签（3-8 字），用于界面展示，例如「查看${dev.deviceName}微信」`,
                },
                prompt: {
                  type: "string",
                  description: `给手机「${dev.deviceName}」原生 dsh-Go 的完整自包含任务指令（它看不到当前 PC 会话历史，请写明目标应用与验收标准）。`,
                },
                phone_session_id: {
                  type: "string",
                  description: "可选：传入上次调用返回的 phoneSessionId，以便在手机端同一原生会话中继续追问或接续任务。",
                },
              },
              required: ["description", "prompt"],
            },
            output: {
              schema: { type: "object", additionalProperties: true },
              render: (_args: unknown, value: unknown) => {
                const v = value as { kind?: string; subagentId?: string; deviceName?: string; output?: string; phoneSessionId?: string } | null;
                if (v?.kind === "activation" && v.subagentId) {
                  return [
                    {
                      type: "text",
                      text: `已启动手机「${v.deviceName || dev.deviceName}」Subagent (${v.subagentId})，完成后将自动回传结果。`,
                    },
                  ];
                }
                if (typeof v?.output === "string") {
                  return [{ type: "text", text: v.output }];
                }
                return [{ type: "text", text: JSON.stringify(v ?? null, null, 2) }];
              },
            },
            isConcurrencySafe: () => true,
            execute: async (
              args: { description: string; prompt: string; phone_session_id?: string },
              exec?: { agent?: unknown; signal?: AbortSignal }
            ) => {
              const promptBlocks = [{ type: "text" as const, text: String(args.prompt || "").trim() }];
              if (typeof args.phone_session_id === "string" && args.phone_session_id.trim()) {
                pendingResumeSessionByPromptObj.set(promptBlocks, args.phone_session_id.trim());
              }

              if (subagentsSvc?.startActivation && exec?.agent) {
                const activation = await subagentsSvc.startActivation({
                  provider: providerName,
                  label: `[${dev.deviceName}] ${args.description}`,
                  request: {
                    prompt: promptBlocks,
                    parent: exec.agent,
                  },
                  signal: exec.signal,
                  delivery: "parent",
                });
                return sanitizeLosslessJson({
                  kind: "activation",
                  subagentId: activation.childId,
                  deviceId: dev.deviceId,
                  deviceName: dev.deviceName,
                  deviceSlug: dev.deviceSlug,
                });
              }

              // Fallback when called outside a full ReactLoopAgent (e.g., direct tool invocation in tests)
              const outcome = await runPhoneMirrorOnce({
                deviceId: dev.deviceId,
                deviceName: dev.deviceName,
                runId: `phone-subagent-${dev.deviceSlug}-${randomUUID().slice(0, 8)}`,
                promptText: promptBlocks[0].text,
                phoneSessionId: args.phone_session_id?.trim() || undefined,
                title: args.description,
                signal: exec?.signal,
              });
              return sanitizeLosslessJson({
                kind: outcome.stopReason,
                deviceId: dev.deviceId,
                deviceName: dev.deviceName,
                deviceSlug: dev.deviceSlug,
                phoneSessionId: outcome.phoneSessionId,
                output: outcome.text,
                ...(outcome.diagnostic ? { diagnostic: outcome.diagnostic } : {}),
              });
            },
          });
          if (typeof unregTool === "function") localDisposers.push(unregTool);
        } catch {
          // Ignore duplicate tool error.
        }
      }

      mountedByDevice.set(dev.deviceId, {
        signature: sig,
        deviceName: dev.deviceName,
        deviceSlug: dev.deviceSlug,
        toolName,
        dispose: () => {
          for (const d of localDisposers) {
            try {
              d();
            } catch {
              // Ignore.
            }
          }
        },
      });
    }

    refreshSystemPromptSection();
  };

  const onBridgeUpdate = () => syncDevices();
  controller.on("state", onBridgeUpdate);
  controller.on("device-ready", onBridgeUpdate);
  controller.on("device-revoked", onBridgeUpdate);

  if (typeof ctx.inject === "function") {
    ctx.inject(["subagents"], (scoped) => {
      subagentsSvc = (scoped.subagents ?? null) as SubagentsServiceLike | null;
      syncDevices();
    });
    ctx.inject(["tools"], (scoped) => {
      toolsSvc = (scoped.tools ?? null) as ToolsServiceLike | null;
      syncDevices();
    });
    ctx.inject(["systemPrompt"], (scoped) => {
      systemPromptSvc = (scoped.systemPrompt ?? null) as SystemPromptServiceLike | null;
      syncDevices();
    });
  } else {
    subagentsSvc = (ctx.get?.("subagents") ?? null) as SubagentsServiceLike | null;
    toolsSvc = (ctx.get?.("tools") ?? null) as ToolsServiceLike | null;
    systemPromptSvc = (ctx.get?.("systemPrompt") ?? null) as SystemPromptServiceLike | null;
    syncDevices();
  }

  const dispose = () => {
    disposed = true;
    controller.off("state", onBridgeUpdate);
    controller.off("device-ready", onBridgeUpdate);
    controller.off("device-revoked", onBridgeUpdate);
    if (promptDisposer) {
      try {
        promptDisposer();
      } catch {
        // Ignore.
      }
      promptDisposer = null;
    }
    for (const entry of mountedByDevice.values()) {
      entry.dispose();
    }
    mountedByDevice.clear();
  };

  ctx.effect?.(() => dispose, "dsh-go-bridge-pc: phone subagents");
  return { syncNow: syncDevices, dispose };
}
