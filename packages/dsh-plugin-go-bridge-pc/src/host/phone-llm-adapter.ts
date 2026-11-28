import type { PhoneLlmModelInfo, PhoneLlmStreamChunk } from "@dsh-go-bridge/core";

export const PHONE_LLM_PROVIDER_ID = "dsh-go-phone";
export const PHONE_LLM_PROVIDER_NAME = "手机 dsh-Go";
export const DEFAULT_PHONE_LLM_MODEL: PhoneLlmModelInfo = {
  provider: PHONE_LLM_PROVIDER_ID,
  id: "phone-default",
  name: "手机 dsh-Go 默认",
  inputModalities: ["text"],
};

export interface DshLlmProviderInfo {
  id: string;
  name: string;
}

export interface DshLlmModelInfo {
  provider: string;
  id: string;
  name: string;
  description?: string;
  inputModalities?: readonly string[];
}

export interface DshLlmResolvedModelInfo extends DshLlmModelInfo {
  context?: { contextWindow: number };
  defaultMaxTokens?: number;
}

export type DshStreamChunk =
  | { type: "block-start"; index: number; blockType: "text" | "reasoning" | "tool-call" }
  | { type: "text-delta"; index: number; text: string }
  | { type: "reasoning-delta"; index: number; text: string }
  | { type: "block-end"; index: number; block: { type: "text" | "reasoning"; text: string } }
  | {
      type: "finish";
      reason:
        | { kind: "stop" }
        | { kind: "max-tokens" }
        | { kind: "aborted"; failure: { message: string; code: string } }
        | { kind: "error"; failure: { message: string; code: string } };
    };

export interface DshGenerateOptions {
  provider: string;
  model: string;
  messages: Array<{ role: string; content: unknown }>;
  system?: string;
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
}

export interface PhoneLlmHost {
  isAuthorized(): boolean;
  getPhoneLlmModels(): PhoneLlmModelInfo[];
  streamPhoneLlm(req: {
    model?: string;
    messages: Array<{ role: string; content: unknown }>;
    system?: string;
    maxTokens?: number;
    temperature?: number;
    signal?: AbortSignal;
  }): AsyncIterable<PhoneLlmStreamChunk>;
  on(event: string, listener: (...args: unknown[]) => void): unknown;
  off(event: string, listener: (...args: unknown[]) => void): unknown;
}

export interface DshLlmRuntimeLike {
  registerAdapter(providers: string[], adapter: PhoneLlmAdapter): () => void;
  emitAdaptersUpdated?: () => void;
}

function serializeMessageContent(content: unknown): unknown {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return content ?? "";
  const textParts: string[] = [];
  for (const block of content) {
    if (block && typeof block === "object" && (block as { type?: string }).type === "text") {
      const t = (block as { text?: unknown }).text;
      if (typeof t === "string") textParts.push(t);
    }
  }
  return textParts.length > 0 ? textParts.join("\n") : content;
}

function extractLeadingSystem(messages: Array<{ role: string; content: unknown }>, explicitSystem?: string): {
  system?: string;
  messages: Array<{ role: string; content: unknown }>;
} {
  if (explicitSystem) {
    return {
      system: explicitSystem,
      messages: messages.map((m) => ({ role: m.role, content: serializeMessageContent(m.content) })),
    };
  }
  const sysParts: string[] = [];
  const rest: Array<{ role: string; content: unknown }> = [];
  for (const m of messages) {
    if (m.role === "system") {
      const serialized = serializeMessageContent(m.content);
      if (typeof serialized === "string" && serialized.trim()) sysParts.push(serialized);
    } else {
      rest.push({ role: m.role, content: serializeMessageContent(m.content) });
    }
  }
  return {
    ...(sysParts.length > 0 ? { system: sysParts.join("\n\n") } : {}),
    messages: rest,
  };
}

/**
 * Native `@deepseek-ai/dsh-llm` adapter exposing the connected phone's `dsh-Go`
 * LLM endpoint as provider `"dsh-go-phone"` ("手机 dsh-Go") inside DSH's model picker.
 */
export class PhoneLlmAdapter {
  private readonly host: PhoneLlmHost;

  constructor(host: PhoneLlmHost) {
    this.host = host;
  }

  providerInfo(provider: string): DshLlmProviderInfo {
    return {
      id: provider,
      name: PHONE_LLM_PROVIDER_NAME,
    };
  }

  providerRetryPolicy(_provider: string): undefined {
    return undefined;
  }

  imageRequestPricing(_provider: string, _model: string): undefined {
    return undefined;
  }

  imageRequestTarget(_provider: string, _model: string, image: { width: number; height: number; bytes: number }) {
    return {
      width: image.width,
      height: image.height,
      maxBytes: image.bytes,
    };
  }

  async listModels(provider: string): Promise<DshLlmModelInfo[]> {
    if (provider !== PHONE_LLM_PROVIDER_ID || !this.host.isAuthorized()) {
      return [];
    }
    const raw = this.host.getPhoneLlmModels();
    const seen = new Set<string>();
    const valid: DshLlmModelInfo[] = [];
    for (const m of Array.isArray(raw) ? raw : []) {
      if (!m || typeof m.id !== "string") continue;
      const id = m.id.trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const name = typeof m.name === "string" && m.name.trim() ? m.name.trim() : id;
      valid.push({
        provider: PHONE_LLM_PROVIDER_ID,
        id,
        name,
        ...(typeof m.description === "string" ? { description: m.description } : {}),
        ...(Array.isArray(m.inputModalities) && m.inputModalities.length > 0
          ? { inputModalities: [...m.inputModalities] }
          : {}),
      });
    }
    return valid.length > 0
      ? valid
      : [{ ...DEFAULT_PHONE_LLM_MODEL, provider: PHONE_LLM_PROVIDER_ID }];
  }

  async resolveModel(provider: string, model: string, _signal?: AbortSignal): Promise<DshLlmResolvedModelInfo> {
    const found = this.host.getPhoneLlmModels().find((m) => m.id === model);
    return {
      provider,
      id: model,
      name: found?.name ?? (model === DEFAULT_PHONE_LLM_MODEL.id ? DEFAULT_PHONE_LLM_MODEL.name : model),
      ...(found?.description ? { description: found.description } : {}),
      ...(found?.inputModalities && found.inputModalities.length > 0
        ? { inputModalities: [...found.inputModalities] }
        : { inputModalities: ["text"] }),
    };
  }

  async prepareCall(provider: string, model: string, signal?: AbortSignal) {
    return {
      model: await this.resolveModel(provider, model, signal),
      stream: (options: DshGenerateOptions) => this.stream(options),
    };
  }

  async *stream(options: DshGenerateOptions): AsyncGenerator<DshStreamChunk> {
    if (!this.host.isAuthorized()) {
      yield {
        type: "finish",
        reason: {
          kind: "error",
          failure: {
            message: "手机 dsh-Go 未连接或未授权，无法调用手机端模型",
            code: "PHONE_NOT_CONNECTED",
          },
        },
      };
      return;
    }

    let nextIndex = 0;
    let openBlock: { index: number; blockType: "text" | "reasoning"; text: string } | null = null;

    const closeOpenBlock = (): DshStreamChunk | null => {
      if (!openBlock) return null;
      const chunk: DshStreamChunk = {
        type: "block-end",
        index: openBlock.index,
        block: { type: openBlock.blockType, text: openBlock.text },
      };
      openBlock = null;
      return chunk;
    };

    try {
      const prepared = extractLeadingSystem(options.messages ?? [], options.system);
      const upstream = this.host.streamPhoneLlm({
        model: options.model,
        messages: prepared.messages,
        ...(prepared.system !== undefined ? { system: prepared.system } : {}),
        ...(options.maxTokens !== undefined ? { maxTokens: options.maxTokens } : {}),
        ...(options.temperature !== undefined ? { temperature: options.temperature } : {}),
        ...(options.signal !== undefined ? { signal: options.signal } : {}),
      });

      for await (const chunk of upstream) {
        if (options.signal?.aborted) {
          const end = closeOpenBlock();
          if (end) yield end;
          yield {
            type: "finish",
            reason: {
              kind: "aborted",
              failure: { message: "请求已取消", code: "ABORTED" },
            },
          };
          return;
        }

        if (chunk.type === "reasoning-delta") {
          if (openBlock && openBlock.blockType !== "reasoning") {
            const end = closeOpenBlock();
            if (end) yield end;
          }
          if (!openBlock) {
            openBlock = { index: nextIndex++, blockType: "reasoning", text: "" };
            yield { type: "block-start", index: openBlock.index, blockType: "reasoning" };
          }
          openBlock.text += chunk.text;
          yield { type: "reasoning-delta", index: openBlock.index, text: chunk.text };
        } else if (chunk.type === "text-delta") {
          if (openBlock && openBlock.blockType !== "text") {
            const end = closeOpenBlock();
            if (end) yield end;
          }
          if (!openBlock) {
            openBlock = { index: nextIndex++, blockType: "text", text: "" };
            yield { type: "block-start", index: openBlock.index, blockType: "text" };
          }
          openBlock.text += chunk.text;
          yield { type: "text-delta", index: openBlock.index, text: chunk.text };
        } else if (chunk.type === "error") {
          const end = closeOpenBlock();
          if (end) yield end;
          yield {
            type: "finish",
            reason: {
              kind: "error",
              failure: {
                message: chunk.message || "手机端模型调用失败",
                code: "PHONE_LLM_ERROR",
              },
            },
          };
          return;
        } else if (chunk.type === "finish") {
          const end = closeOpenBlock();
          if (end) yield end;
          yield {
            type: "finish",
            reason: chunk.reason === "max-tokens" ? { kind: "max-tokens" } : { kind: "stop" },
          };
          return;
        }
      }

      const end = closeOpenBlock();
      if (end) yield end;
      yield { type: "finish", reason: { kind: "stop" } };
    } catch (err) {
      const end = closeOpenBlock();
      if (end) yield end;
      const aborted = Boolean(options.signal?.aborted);
      yield {
        type: "finish",
        reason: {
          kind: aborted ? "aborted" : "error",
          failure: {
            message: err instanceof Error ? err.message : String(err),
            code: aborted ? "ABORTED" : "TRANSPORT",
          },
        },
      };
    }
  }
}

export function mountPhoneLlmAdapter(
  ctx: {
    inject?: (deps: string[], cb: (scoped: Record<string, unknown>) => void) => void;
    get?: (name: string) => unknown;
    effect?: (cb: () => () => void, label?: string) => void;
    emit?: (event: string, ...args: unknown[]) => void;
  },
  host: PhoneLlmHost
): { adapter: PhoneLlmAdapter; dispose: () => void } {
  const adapter = new PhoneLlmAdapter(host);
  let llmService: DshLlmRuntimeLike | null = null;
  let unregister: (() => void) | null = null;
  let lastSnapshotKey = "";

  const computeKey = () =>
    `${host.isAuthorized() ? "1" : "0"}:${host
      .getPhoneLlmModels()
      .map((m) => `${m.id}=${m.name}`)
      .join(",")}`;

  const notifyIfChanged = () => {
    const nextKey = computeKey();
    if (nextKey === lastSnapshotKey) return;
    lastSnapshotKey = nextKey;
    try {
      llmService?.emitAdaptersUpdated?.();
      ctx.emit?.("llm/models-updated", PHONE_LLM_PROVIDER_ID);
    } catch {
      // Ignore notification listener errors.
    }
  };

  const attachLlm = (llm: DshLlmRuntimeLike) => {
    if (unregister) {
      try {
        unregister();
      } catch {
        // Ignore.
      }
      unregister = null;
    }
    llmService = llm;
    lastSnapshotKey = computeKey();
    unregister = llm.registerAdapter([PHONE_LLM_PROVIDER_ID], adapter);
  };

  if (typeof ctx.inject === "function") {
    ctx.inject(["llm"], (scoped) => {
      if (scoped.llm) attachLlm(scoped.llm as DshLlmRuntimeLike);
    });
  } else {
    const llm = ctx.get?.("llm") as DshLlmRuntimeLike | undefined;
    if (llm) attachLlm(llm);
  }

  host.on("llm-updated", notifyIfChanged);
  host.on("state", notifyIfChanged);

  const dispose = () => {
    host.off("llm-updated", notifyIfChanged);
    host.off("state", notifyIfChanged);
    if (unregister) {
      try {
        unregister();
      } catch {
        // Ignore.
      }
      unregister = null;
    }
    llmService = null;
  };

  ctx.effect?.(() => dispose, "dsh-plugin-go-bridge-pc: phone llm adapter");
  return { adapter, dispose };
}
