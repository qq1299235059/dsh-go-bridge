import type { PhoneLlmModelInfo, PhoneLlmStreamChunk } from "@dsh-go-bridge/core";

export const PHONE_LLM_PROVIDER_ID = "dsh-go-phone";
export const PHONE_LLM_PROVIDER_NAME = "手机 dsh-Go";

/**
 * Fallback context window when the phone adapter does not advertise one.
 * Must comfortably exceed `dsh-compaction-basic`'s default headroom (65536) + output budget.
 */
export const DEFAULT_PHONE_CONTEXT_WINDOW = 131_072;

export const DEFAULT_PHONE_LLM_MODEL: PhoneLlmModelInfo = {
  provider: PHONE_LLM_PROVIDER_ID,
  id: "phone-default",
  name: "手机 dsh-Go 默认",
  inputModalities: ["text"],
  contextWindow: DEFAULT_PHONE_CONTEXT_WINDOW,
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
  context: { contextWindow: number };
  defaultMaxTokens?: number;
  reasoning?: {
    efforts: Array<{ id: string; name: string; description?: string }>;
    defaultEffort?: string;
  };
}

export type DshStreamChunk =
  | { type: "block-start"; index: number; blockType: "text" | "reasoning" | "tool-call" }
  | { type: "text-delta"; index: number; text: string }
  | { type: "reasoning-delta"; index: number; text: string }
  | { type: "tool-call-delta"; index: number; id: string; name?: string; argumentsDelta: string }
  | { type: "block-end"; index: number; block: Record<string, unknown> }
  | { type: "usage"; usage: Record<string, unknown> }
  | {
      type: "finish";
      reason:
        | { kind: "stop" }
        | { kind: "tool-calls" }
        | { kind: "max-tokens" }
        | { kind: "aborted"; failure: { message: string; code: string } }
        | { kind: "error"; failure: { message: string; code: string } };
    };

export interface DshGenerateOptions {
  provider: string;
  model: string;
  messages: Array<Record<string, unknown>>;
  system?: string;
  tools?: Array<Record<string, unknown>>;
  reasoningEffort?: string;
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
}

export interface PhoneLlmHost {
  isAuthorized(): boolean;
  getPhoneLlmModels(): PhoneLlmModelInfo[];
  streamPhoneLlm(req: {
    provider?: string;
    model?: string;
    messages: Array<Record<string, unknown>>;
    system?: string;
    tools?: Array<Record<string, unknown>>;
    reasoningEffort?: string;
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

function normalizeMessageBlocks(content: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(content)) {
    return content
      .map((block) => {
        if (typeof block === "string") return { type: "text", text: block };
        if (block && typeof block === "object") return block as Record<string, unknown>;
        return null;
      })
      .filter((b): b is Record<string, unknown> => b !== null);
  }
  if (typeof content === "string") {
    return content.length === 0 ? [] : [{ type: "text", text: content }];
  }
  if (content === undefined || content === null) return [];
  return [{ type: "text", text: String(content) }];
}

function normalizeOutgoingMessages(
  messages: Array<Record<string, unknown>>,
  explicitSystem?: string
): { system?: string; messages: Array<Record<string, unknown>> } {
  const sysParts: string[] = [];
  if (typeof explicitSystem === "string" && explicitSystem.trim()) {
    sysParts.push(explicitSystem);
  }
  const normalized = messages.map((m) => {
    const blocks = normalizeMessageBlocks(m.content);
    if (m.role === "system" && sysParts.length === 0) {
      const txt = blocks
        .filter((b) => b.type === "text" && typeof b.text === "string")
        .map((b) => b.text as string)
        .join("\n")
        .trim();
      if (txt) sysParts.push(txt);
    }
    return {
      ...m,
      content: blocks,
    };
  });
  return {
    ...(sysParts.length > 0 ? { system: sysParts.join("\n\n") } : {}),
    messages: normalized,
  };
}

function sanitizeReasoning(
  raw: PhoneLlmModelInfo["reasoning"]
): DshLlmResolvedModelInfo["reasoning"] | undefined {
  if (!raw || !Array.isArray(raw.efforts) || raw.efforts.length === 0) return undefined;
  const seen = new Set<string>();
  const efforts: Array<{ id: string; name: string; description?: string }> = [];
  for (const e of raw.efforts) {
    if (!e || typeof e.id !== "string" || !e.id || seen.has(e.id)) continue;
    const name = typeof e.name === "string" && e.name.trim() ? e.name.trim() : e.id;
    seen.add(e.id);
    efforts.push({
      id: e.id,
      name,
      ...(typeof e.description === "string" ? { description: e.description } : {}),
    });
  }
  if (efforts.length === 0) return undefined;
  const defaultEffort =
    typeof raw.defaultEffort === "string" && seen.has(raw.defaultEffort) ? raw.defaultEffort : undefined;
  return {
    efforts,
    ...(defaultEffort !== undefined ? { defaultEffort } : {}),
  };
}

function normalizeFinishReason(
  rawReason: string | Record<string, unknown> | undefined
):
  | { kind: "stop" }
  | { kind: "tool-calls" }
  | { kind: "max-tokens" }
  | { kind: "aborted"; failure: { message: string; code: string } }
  | { kind: "error"; failure: { message: string; code: string } } {
  const kind =
    typeof rawReason === "string"
      ? rawReason
      : typeof rawReason?.kind === "string"
        ? rawReason.kind
        : "stop";
  if (kind === "tool-calls") return { kind: "tool-calls" };
  if (kind === "max-tokens") return { kind: "max-tokens" };
  if (kind === "aborted") {
    const failure = (rawReason as { failure?: { message?: string; code?: string } })?.failure;
    return {
      kind: "aborted",
      failure: {
        message: failure?.message || "请求已取消",
        code: failure?.code || "ABORTED",
      },
    };
  }
  if (kind === "error") {
    const failure = (rawReason as { failure?: { message?: string; code?: string } })?.failure;
    return {
      kind: "error",
      failure: {
        message: failure?.message || "手机端模型调用失败",
        code: failure?.code || "PHONE_LLM_ERROR",
      },
    };
  }
  return { kind: "stop" };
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
    const deduped: DshLlmModelInfo[] = [];
    for (const m of raw) {
      if (!m || typeof m.id !== "string") continue;
      const id = m.id.trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const name = typeof m.name === "string" && m.name.trim() ? m.name.trim() : id;
      deduped.push({
        provider: PHONE_LLM_PROVIDER_ID,
        id,
        name,
        ...(typeof m.description === "string" && m.description ? { description: m.description } : {}),
        ...(Array.isArray(m.inputModalities) && m.inputModalities.length > 0
          ? { inputModalities: [...m.inputModalities] }
          : {}),
      });
    }
    if (deduped.length === 0) {
      return [
        {
          provider: PHONE_LLM_PROVIDER_ID,
          id: DEFAULT_PHONE_LLM_MODEL.id,
          name: DEFAULT_PHONE_LLM_MODEL.name,
          inputModalities: [...(DEFAULT_PHONE_LLM_MODEL.inputModalities ?? ["text"])],
        },
      ];
    }
    return deduped;
  }

  async resolveModel(provider: string, model: string, _signal?: AbortSignal): Promise<DshLlmResolvedModelInfo> {
    const found = this.host.getPhoneLlmModels().find((m) => m.id === model);
    const contextWindow =
      typeof found?.contextWindow === "number" && Number.isInteger(found.contextWindow) && found.contextWindow > 0
        ? found.contextWindow
        : DEFAULT_PHONE_CONTEXT_WINDOW;
    const defaultMaxTokens =
      typeof found?.defaultMaxTokens === "number" &&
      Number.isSafeInteger(found.defaultMaxTokens) &&
      found.defaultMaxTokens > 0 &&
      found.defaultMaxTokens < contextWindow
        ? found.defaultMaxTokens
        : undefined;
    const reasoning = sanitizeReasoning(found?.reasoning);

    return {
      provider,
      id: model,
      name: found?.name ?? (model === DEFAULT_PHONE_LLM_MODEL.id ? DEFAULT_PHONE_LLM_MODEL.name : model),
      context: { contextWindow },
      ...(defaultMaxTokens !== undefined ? { defaultMaxTokens } : {}),
      ...(found?.description ? { description: found.description } : {}),
      ...(Array.isArray(found?.inputModalities) && found.inputModalities.length > 0
        ? { inputModalities: [...found.inputModalities] }
        : { inputModalities: ["text"] }),
      ...(reasoning !== undefined ? { reasoning } : {}),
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
    let passthroughFraming = false;
    let openBlock: { index: number; blockType: "text" | "reasoning"; text: string } | null = null;
    const openToolCalls = new Map<number, { index: number; id: string; name: string; arguments: string }>();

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

    const closeOpenToolCalls = (): DshStreamChunk[] => {
      const out: DshStreamChunk[] = [];
      for (const tc of openToolCalls.values()) {
        out.push({
          type: "block-end",
          index: tc.index,
          block: {
            type: "tool-call",
            id: tc.id,
            name: tc.name,
            arguments: tc.arguments,
          },
        });
      }
      openToolCalls.clear();
      return out;
    };

    try {
      const prepared = normalizeOutgoingMessages(options.messages ?? [], options.system);
      const upstream = this.host.streamPhoneLlm({
        model: options.model,
        messages: prepared.messages,
        ...(prepared.system !== undefined ? { system: prepared.system } : {}),
        ...(Array.isArray(options.tools) ? { tools: options.tools } : {}),
        ...(options.reasoningEffort !== undefined ? { reasoningEffort: options.reasoningEffort } : {}),
        ...(options.maxTokens !== undefined ? { maxTokens: options.maxTokens } : {}),
        ...(options.temperature !== undefined ? { temperature: options.temperature } : {}),
        ...(options.signal !== undefined ? { signal: options.signal } : {}),
      });

      for await (const chunk of upstream) {
        if (options.signal?.aborted) {
          if (!passthroughFraming) {
            const end = closeOpenBlock();
            if (end) yield end;
            for (const tcEnd of closeOpenToolCalls()) yield tcEnd;
          }
          yield {
            type: "finish",
            reason: {
              kind: "aborted",
              failure: { message: "请求已取消", code: "ABORTED" },
            },
          };
          return;
        }

        if (chunk.type === "block-start") {
          passthroughFraming = true;
          nextIndex = Math.max(nextIndex, chunk.index + 1);
          yield { type: "block-start", index: chunk.index, blockType: chunk.blockType };
          continue;
        }

        if (chunk.type === "block-end") {
          passthroughFraming = true;
          openToolCalls.delete(chunk.index);
          if (openBlock && openBlock.index === chunk.index) openBlock = null;
          yield { type: "block-end", index: chunk.index, block: chunk.block };
          continue;
        }

        if (chunk.type === "usage") {
          yield { type: "usage", usage: chunk.usage };
          continue;
        }

        if (chunk.type === "tool-call-delta") {
          if (passthroughFraming && typeof chunk.index === "number") {
            yield {
              type: "tool-call-delta",
              index: chunk.index,
              id: chunk.id,
              ...(chunk.name !== undefined ? { name: chunk.name } : {}),
              argumentsDelta: chunk.argumentsDelta ?? "",
            };
          } else {
            const end = closeOpenBlock();
            if (end) yield end;
            const idx = typeof chunk.index === "number" ? chunk.index : nextIndex++;
            nextIndex = Math.max(nextIndex, idx + 1);
            let tc = openToolCalls.get(idx);
            if (!tc) {
              tc = { index: idx, id: chunk.id || `call-${idx}`, name: chunk.name || "", arguments: "" };
              openToolCalls.set(idx, tc);
              yield { type: "block-start", index: idx, blockType: "tool-call" };
            }
            if (chunk.id) tc.id = chunk.id;
            if (chunk.name) tc.name = chunk.name;
            tc.arguments += chunk.argumentsDelta ?? "";
            yield {
              type: "tool-call-delta",
              index: idx,
              id: tc.id,
              ...(chunk.name !== undefined ? { name: chunk.name } : {}),
              argumentsDelta: chunk.argumentsDelta ?? "",
            };
          }
          continue;
        }

        if (chunk.type === "reasoning-delta") {
          if (passthroughFraming && typeof chunk.index === "number") {
            yield { type: "reasoning-delta", index: chunk.index, text: chunk.text };
          } else {
            if (openBlock && openBlock.blockType !== "reasoning") {
              const end = closeOpenBlock();
              if (end) yield end;
            }
            if (!openBlock) {
              const idx = typeof chunk.index === "number" ? chunk.index : nextIndex++;
              nextIndex = Math.max(nextIndex, idx + 1);
              openBlock = { index: idx, blockType: "reasoning", text: "" };
              yield { type: "block-start", index: openBlock.index, blockType: "reasoning" };
            }
            openBlock.text += chunk.text;
            yield { type: "reasoning-delta", index: openBlock.index, text: chunk.text };
          }
        } else if (chunk.type === "text-delta") {
          if (passthroughFraming && typeof chunk.index === "number") {
            yield { type: "text-delta", index: chunk.index, text: chunk.text };
          } else {
            if (openBlock && openBlock.blockType !== "text") {
              const end = closeOpenBlock();
              if (end) yield end;
            }
            if (!openBlock) {
              const idx = typeof chunk.index === "number" ? chunk.index : nextIndex++;
              nextIndex = Math.max(nextIndex, idx + 1);
              openBlock = { index: idx, blockType: "text", text: "" };
              yield { type: "block-start", index: openBlock.index, blockType: "text" };
            }
            openBlock.text += chunk.text;
            yield { type: "text-delta", index: openBlock.index, text: chunk.text };
          }
        } else if (chunk.type === "error") {
          if (!passthroughFraming) {
            const end = closeOpenBlock();
            if (end) yield end;
            for (const tcEnd of closeOpenToolCalls()) yield tcEnd;
          }
          yield {
            type: "finish",
            reason: {
              kind: "error",
              failure: {
                message: chunk.message || "手机端模型调用失败",
                code: chunk.code || "PHONE_LLM_ERROR",
              },
            },
          };
          return;
        } else if (chunk.type === "finish") {
          if (!passthroughFraming) {
            const end = closeOpenBlock();
            if (end) yield end;
            for (const tcEnd of closeOpenToolCalls()) yield tcEnd;
          }
          yield {
            type: "finish",
            reason: normalizeFinishReason(chunk.reason),
          };
          return;
        }
      }

      if (!passthroughFraming) {
        const end = closeOpenBlock();
        if (end) yield end;
        for (const tcEnd of closeOpenToolCalls()) yield tcEnd;
      }
      yield { type: "finish", reason: { kind: "stop" } };
    } catch (err) {
      if (!passthroughFraming) {
        const end = closeOpenBlock();
        if (end) yield end;
        for (const tcEnd of closeOpenToolCalls()) yield tcEnd;
      }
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
      .map((m) => `${m.id}=${m.name}:${m.contextWindow ?? ""}`)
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
