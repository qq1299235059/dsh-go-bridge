import { randomBytes, timingSafeEqual } from "node:crypto";
import http from "node:http";

interface DshLlmService {
  listProviders?: () => Array<{ provider: string; name?: string }>;
  listModels?: (provider: string) => Promise<Array<{ id: string; name?: string }>>;
  stream?: (options: Record<string, unknown>) => AsyncIterable<{
    type: string;
    text?: string;
    delta?: string;
    error?: { message?: string };
  }>;
}

export interface ReverseApiRelayStatus {
  enabled: boolean;
  active: boolean;
  localPort: number | null;
  remotePort: number;
  sessionSecretPreview: string | null;
  availableModels: Array<{ provider: string; model: string; id: string }>;
  lastError: string | null;
}

function sendJson(res: http.ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "content-length": Buffer.byteLength(payload),
  });
  res.end(payload);
}

function readJson(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let bytes = 0;
    req.on("data", (c: Buffer) => {
      bytes += c.length;
      if (bytes > 4 * 1024 * 1024) {
        req.destroy();
        reject(new Error("Body too large"));
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => {
      try {
        const text = Buffer.concat(chunks).toString("utf8").trim();
        resolve(text ? (JSON.parse(text) as Record<string, unknown>) : {});
      } catch {
        reject(new Error("Invalid JSON"));
      }
    });
    req.on("error", reject);
  });
}

/**
 * Optional loopback-only OpenAI-compatible relay exposed to the authorized phone via
 * `adb reverse tcp:3091 tcp:<localPort>`. Invokes PC DSH's already-configured `ctx.llm`
 * service without ever sending PC's raw provider API keys to the phone.
 */
export class ReverseApiRelay {
  private readonly ctx: { get?: (name: string) => unknown };
  private readonly remotePort: number;
  private server: http.Server | null = null;
  private localPort: number | null = null;
  private sessionSecret: string | null = null;
  private enabled = false;
  private lastError: string | null = null;
  private cachedModels: Array<{ provider: string; model: string; id: string }> = [];

  constructor(ctx: { get?: (name: string) => unknown }, remotePort = 3091) {
    this.ctx = ctx;
    this.remotePort = remotePort;
  }

  getStatus(): ReverseApiRelayStatus {
    return {
      enabled: this.enabled,
      active: Boolean(this.server && this.localPort),
      localPort: this.localPort,
      remotePort: this.remotePort,
      sessionSecretPreview: this.sessionSecret ? `${this.sessionSecret.slice(0, 10)}…` : null,
      availableModels: [...this.cachedModels],
      lastError: this.lastError,
    };
  }

  getSessionSecret(): string | null {
    return this.sessionSecret;
  }

  async refreshModels(): Promise<Array<{ provider: string; model: string; id: string }>> {
    const llm = this.getLlm();
    if (!llm || typeof llm.listProviders !== "function") {
      this.cachedModels = [];
      return [];
    }
    const out: Array<{ provider: string; model: string; id: string }> = [];
    try {
      const providers = llm.listProviders();
      for (const p of providers) {
        if (!p?.provider) continue;
        try {
          const models = (await llm.listModels?.(p.provider)) ?? [];
          for (const m of models.slice(0, 20)) {
            if (m?.id) out.push({ provider: p.provider, model: m.id, id: `${p.provider}/${m.id}` });
          }
        } catch {
          // Ignore single provider listing failure.
        }
      }
    } catch {
      // Ignore.
    }
    this.cachedModels = out;
    return out;
  }

  /** Ensures a per-session secret exists (also usable for in-process testing). */
  ensureSessionSecret(): string {
    if (!this.sessionSecret) {
      this.sessionSecret = `dshrelay_${randomBytes(24).toString("base64url")}`;
    }
    return this.sessionSecret;
  }

  async start(): Promise<{ localPort: number; remotePort: number; sessionSecret: string }> {
    this.enabled = true;
    this.lastError = null;
    await this.refreshModels();
    if (this.server && this.localPort && this.sessionSecret) {
      return { localPort: this.localPort, remotePort: this.remotePort, sessionSecret: this.sessionSecret };
    }
    const secret = this.ensureSessionSecret();
    const srv = http.createServer((req, res) => {
      void this.handleRequest(req, res);
    });
    await new Promise<void>((resolve, reject) => {
      srv.once("error", reject);
      srv.listen(0, "127.0.0.1", () => resolve());
    });
    const addr = srv.address();
    this.localPort = typeof addr === "object" && addr ? addr.port : null;
    this.server = srv;
    if (!this.localPort) throw new Error("Failed to bind local reverse relay port");
    return { localPort: this.localPort, remotePort: this.remotePort, sessionSecret: secret };
  }

  async stop(): Promise<void> {
    this.enabled = false;
    this.sessionSecret = null;
    this.localPort = null;
    if (!this.server) return;
    const srv = this.server;
    this.server = null;
    await new Promise<void>((resolve) => srv.close(() => resolve()));
  }

  private getLlm(): DshLlmService | undefined {
    try {
      return this.ctx?.get?.("llm") as DshLlmService | undefined;
    } catch {
      return undefined;
    }
  }

  private isAuthorized(req: http.IncomingMessage): boolean {
    if (!this.sessionSecret) return false;
    const auth = req.headers.authorization;
    if (typeof auth !== "string" || !auth.toLowerCase().startsWith("bearer ")) return false;
    const supplied = Buffer.from(auth.slice(7).trim(), "utf8");
    const expected = Buffer.from(this.sessionSecret, "utf8");
    return supplied.byteLength === expected.byteLength && timingSafeEqual(supplied, expected);
  }

  async handleRequest(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    const addr = req.socket.remoteAddress;
    if (addr !== "127.0.0.1" && addr !== "::1" && addr !== "::ffff:127.0.0.1") {
      return sendJson(res, 403, { error: { message: "Loopback only" } });
    }
    if (!this.isAuthorized(req)) {
      return sendJson(res, 401, { error: { message: "Invalid or revoked relay token" } });
    }
    const url = new URL(req.url || "/", `http://127.0.0.1:${this.localPort || 3091}`);

    if (url.pathname === "/v1/models" && req.method === "GET") {
      const models = await this.refreshModels();
      return sendJson(res, 200, {
        object: "list",
        data: models.map((m) => ({ id: m.id, object: "model", owned_by: m.provider })),
      });
    }

    if (url.pathname === "/v1/chat/completions" && req.method === "POST") {
      const llm = this.getLlm();
      if (!llm || typeof llm.stream !== "function") {
        this.lastError = "PC 端 DSH llm 服务当前未就绪";
        return sendJson(res, 503, { error: { message: this.lastError } });
      }
      try {
        const body = await readJson(req);
        const requestedModel = typeof body.model === "string" ? body.model : "";
        const models = this.cachedModels.length > 0 ? this.cachedModels : await this.refreshModels();
        let provider: string;
        let model: string;
        if (requestedModel.includes("/")) {
          const slash = requestedModel.indexOf("/");
          provider = requestedModel.slice(0, slash);
          model = requestedModel.slice(slash + 1);
        } else {
          const found = models.find((m) => m.model === requestedModel) ?? models[0];
          if (!found) {
            return sendJson(res, 503, { error: { message: "PC 端 DSH 尚未配置任何可用模型" } });
          }
          provider = found.provider;
          model = found.model;
        }

        const rawMsgs = Array.isArray(body.messages) ? (body.messages as Array<Record<string, unknown>>) : [];
        let system = "";
        const messages: Array<{ role: string; content: Array<{ type: string; text: string }> }> = [];
        for (const m of rawMsgs) {
          const text =
            typeof m.content === "string"
              ? m.content
              : Array.isArray(m.content)
                ? m.content
                    .map((p) => (typeof (p as { text?: unknown })?.text === "string" ? (p as { text: string }).text : ""))
                    .join("\n")
                : "";
          if (m.role === "system") {
            system = system ? `${system}\n\n${text}` : text;
          } else if (m.role === "user" || m.role === "assistant") {
            messages.push({ role: m.role, content: [{ type: "text", text }] });
          }
        }

        const wantStream = body.stream === true;
        const abortCtrl = new AbortController();
        req.once("close", () => abortCtrl.abort());

        const stream = llm.stream({
          provider,
          model,
          system,
          messages,
          signal: abortCtrl.signal,
        });

        const id = `chatcmpl_dshbridge_${Date.now()}`;
        const created = Math.floor(Date.now() / 1000);

        if (wantStream) {
          res.writeHead(200, {
            "content-type": "text/event-stream; charset=utf-8",
            "cache-control": "no-cache",
            connection: "keep-alive",
          });
          for await (const chunk of stream) {
            const deltaText =
              chunk.type === "text-delta"
                ? chunk.delta ?? chunk.text ?? ""
                : chunk.type === "text"
                  ? chunk.text ?? ""
                  : "";
            if (deltaText) {
              res.write(
                `data: ${JSON.stringify({
                  id,
                  object: "chat.completion.chunk",
                  created,
                  model: `${provider}/${model}`,
                  choices: [{ index: 0, delta: { content: deltaText }, finish_reason: null }],
                })}\n\n`
              );
            }
          }
          res.write(
            `data: ${JSON.stringify({
              id,
              object: "chat.completion.chunk",
              created,
              model: `${provider}/${model}`,
              choices: [{ index: 0, delta: {}, finish_reason: "stop" }],
            })}\n\n`
          );
          res.write("data: [DONE]\n\n");
          res.end();
          return;
        }

        let fullText = "";
        for await (const chunk of stream) {
          if (chunk.type === "text-delta") fullText += chunk.delta ?? chunk.text ?? "";
          else if (chunk.type === "text") fullText += chunk.text ?? "";
        }
        return sendJson(res, 200, {
          id,
          object: "chat.completion",
          created,
          model: `${provider}/${model}`,
          choices: [
            {
              index: 0,
              message: { role: "assistant", content: fullText },
              finish_reason: "stop",
            },
          ],
        });
      } catch (err) {
        this.lastError = err instanceof Error ? err.message : String(err);
        if (!res.headersSent) {
          return sendJson(res, 502, { error: { message: this.lastError } });
        }
        res.end();
      }
      return;
    }

    sendJson(res, 404, { error: { message: `Not found: ${url.pathname}` } });
  }
}
