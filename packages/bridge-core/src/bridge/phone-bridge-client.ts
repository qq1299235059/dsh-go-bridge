import { EventEmitter } from "node:events";
import http from "node:http";
import WebSocket from "ws";
import type {
  AuthorizedClientSummary,
  DshSessionGrant,
  PhoneHealth,
  PhoneToolDefinition,
  PhoneToolExecuteResult,
} from "../types.js";

export class BridgeHttpError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "BridgeHttpError";
    this.status = status;
    this.code = code;
  }
}

export interface PairResponse {
  bridgeInstanceId: string;
  deviceName: string;
  clientId: string;
  clientToken: string;
  createdAt: number;
  expiresAt: number | null;
}

export interface BridgeEventMessage {
  type: "hello" | "tools_changed" | "token_revoked" | "handoff_requested" | "selfcheck_updated" | "pong";
  [key: string]: unknown;
}

/**
 * HTTP + WebSocket client for communicating with the phone-side `dsh-plugin-go-bridge-phone`
 * over a local ADB-forwarded loopback port (`127.0.0.1:<localBridgePort>`).
 */
export class PhoneBridgeClient extends EventEmitter {
  private readonly host: string;
  private readonly port: number;
  private clientToken: string | null;
  private ws: WebSocket | null = null;
  private closed = false;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private pingTimer: NodeJS.Timeout | null = null;

  constructor(port: number, clientToken: string | null = null, host = "127.0.0.1") {
    super();
    this.host = host;
    this.port = port;
    this.clientToken = clientToken;
  }

  get baseUrl(): string {
    return `http://${this.host}:${this.port}`;
  }

  setToken(token: string | null): void {
    this.clientToken = token;
  }

  async getHealth(timeoutMs = 5000): Promise<PhoneHealth> {
    return this.requestJson<PhoneHealth>("GET", "/bridge/v1/health", { timeoutMs, auth: false });
  }

  async triggerSelfCheck(timeoutMs = 8000): Promise<PhoneHealth> {
    return this.requestJson<PhoneHealth>("POST", "/bridge/v1/selfcheck", { timeoutMs, auth: true });
  }

  async enableWirelessAdbViaShizuku(port = 5555, timeoutMs = 10000): Promise<{ ok: boolean; message: string; adbTcpPort?: number }> {
    return this.requestJson("POST", "/bridge/v1/shizuku/enable-tcpip", {
      body: { port },
      timeoutMs,
      auth: true,
    });
  }

  async pair(code: string, clientName: string, platform = process.platform): Promise<PairResponse> {
    const res = await this.requestJson<PairResponse>("POST", "/bridge/v1/pair", {
      body: { code, clientName, platform },
      auth: false,
      timeoutMs: 8000,
    });
    this.clientToken = res.clientToken;
    return res;
  }

  async openSession(authority: string): Promise<DshSessionGrant> {
    return this.requestJson<DshSessionGrant>("POST", "/bridge/v1/session", {
      body: { authority },
      auth: true,
      timeoutMs: 8000,
    });
  }

  async listTools(): Promise<{ rev: string; tools: PhoneToolDefinition[] }> {
    return this.requestJson("GET", "/bridge/v1/tools", { auth: true, timeoutMs: 10000 });
  }

  async executeTool(
    name: string,
    args: Record<string, unknown>,
    options: { callId?: string; signal?: AbortSignal; timeoutMs?: number } = {}
  ): Promise<PhoneToolExecuteResult> {
    return this.requestJson<PhoneToolExecuteResult>("POST", "/bridge/v1/tools/execute", {
      body: { name, args, callId: options.callId },
      auth: true,
      signal: options.signal,
      timeoutMs: options.timeoutMs ?? 120_000,
    });
  }

  async listClients(): Promise<{ clients: AuthorizedClientSummary[] }> {
    return this.requestJson("GET", "/bridge/v1/clients", { auth: true, timeoutMs: 8000 });
  }

  async revokeClient(clientId: string): Promise<{ ok: boolean }> {
    return this.requestJson("DELETE", `/bridge/v1/clients/${encodeURIComponent(clientId)}`, {
      auth: true,
      timeoutMs: 8000,
    });
  }

  async listPhoneSessions(): Promise<{ sessions: unknown[] }> {
    return this.requestJson("GET", "/bridge/v1/dsh/sessions", { auth: true, timeoutMs: 10000 });
  }

  async readPhoneSession(sessionId: string): Promise<Record<string, unknown>> {
    return this.requestJson("GET", `/bridge/v1/dsh/sessions/${encodeURIComponent(sessionId)}`, {
      auth: true,
      timeoutMs: 15000,
    });
  }

  async sendPhonePrompt(input: {
    sessionId?: string;
    prompt: string;
    waitForReply?: boolean;
    timeoutMs?: number;
  }): Promise<Record<string, unknown>> {
    return this.requestJson("POST", "/bridge/v1/dsh/prompt", {
      body: {
        sessionId: input.sessionId,
        prompt: input.prompt,
        waitForReply: input.waitForReply ?? true,
      },
      auth: true,
      timeoutMs: input.timeoutMs ?? 120_000,
    });
  }

  /** Measure round-trip latency over the active bridge tunnel. */
  async pingRttMs(timeoutMs = 3000): Promise<number> {
    const t0 = performance.now();
    await this.getHealth(timeoutMs);
    return Math.max(1, Math.round(performance.now() - t0));
  }

  /** Subscribe to live phone bridge events (`tools_changed`, `token_revoked`, `handoff_requested`). */
  connectEvents(): void {
    this.closed = false;
    this.openEventSocket();
  }

  private openEventSocket(): void {
    if (this.closed || !this.clientToken) return;
    this.clearEventSocket();
    const url = `ws://${this.host}:${this.port}/bridge/v1/events`;
    const ws = new WebSocket(url, {
      headers: {
        Authorization: `Bearer ${this.clientToken}`,
      },
      handshakeTimeout: 8000,
    });
    this.ws = ws;

    ws.on("open", () => {
      this.emit("events-open");
      this.pingTimer = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "ping", t: Date.now() }));
        }
      }, 15_000);
      this.pingTimer.unref?.();
    });

    ws.on("message", (raw) => {
      try {
        const msg = JSON.parse(raw.toString("utf8")) as BridgeEventMessage;
        this.emit("event", msg);
        if (msg.type === "token_revoked") {
          this.closed = true;
          this.emit("revoked", msg);
          ws.close();
        } else if (msg.type === "tools_changed") {
          this.emit("tools-changed", msg);
        } else if (msg.type === "handoff_requested") {
          this.emit("handoff", msg);
        }
      } catch {
        // Ignore malformed frame.
      }
    });

    ws.on("unexpected-response", (_req, res) => {
      if (res.statusCode === 401 || res.statusCode === 403) {
        this.closed = true;
        this.emit("revoked", { type: "token_revoked", status: res.statusCode });
      }
    });

    ws.on("close", (code) => {
      this.clearTimers();
      this.emit("events-close", code);
      if (code === 4401) {
        this.closed = true;
        this.emit("revoked", { type: "token_revoked", code });
        return;
      }
      if (!this.closed) {
        this.reconnectTimer = setTimeout(() => this.openEventSocket(), 3000);
        this.reconnectTimer.unref?.();
      }
    });

    ws.on("error", () => {
      // Handled by close/unexpected-response.
    });
  }

  private clearTimers(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private clearEventSocket(): void {
    this.clearTimers();
    if (this.ws) {
      try {
        this.ws.removeAllListeners();
        this.ws.close();
      } catch {
        // Ignore.
      }
      this.ws = null;
    }
  }

  close(): void {
    this.closed = true;
    this.clearEventSocket();
  }

  private requestJson<T>(
    method: string,
    path: string,
    options: { body?: unknown; auth?: boolean; timeoutMs?: number; signal?: AbortSignal } = {}
  ): Promise<T> {
    return new Promise((resolve, reject) => {
      if (options.signal?.aborted) {
        reject(new BridgeHttpError(0, "aborted", "Request aborted"));
        return;
      }
      const headers: Record<string, string> = {
        Host: `${this.host}:${this.port}`,
        Accept: "application/json",
      };
      if (options.auth) {
        if (!this.clientToken) {
          reject(new BridgeHttpError(401, "missing_token", "未配对：缺少持久化授权令牌"));
          return;
        }
        headers.Authorization = `Bearer ${this.clientToken}`;
      }
      let payload: Buffer | undefined;
      if (options.body !== undefined) {
        payload = Buffer.from(JSON.stringify(options.body), "utf8");
        headers["Content-Type"] = "application/json; charset=utf-8";
        headers["Content-Length"] = String(payload.byteLength);
      }

      const req = http.request(
        {
          host: this.host,
          port: this.port,
          method,
          path,
          headers,
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on("data", (chunk: Buffer) => chunks.push(chunk));
          res.on("end", () => {
            cleanup();
            const rawText = Buffer.concat(chunks).toString("utf8");
            let parsed: unknown;
            try {
              parsed = rawText ? JSON.parse(rawText) : {};
            } catch {
              parsed = { raw: rawText };
            }
            const status = res.statusCode ?? 0;
            if (status >= 200 && status < 300) {
              resolve(parsed as T);
              return;
            }
            const errObj = (parsed as { error?: { code?: string; message?: string } })?.error;
            const code = errObj?.code ?? `http_${status}`;
            const message = errObj?.message ?? `HTTP ${status}`;
            if (status === 401 && (code === "token_invalid_or_revoked" || code === "token_revoked")) {
              this.emit("revoked", { type: "token_revoked", code, message });
            }
            reject(new BridgeHttpError(status, code, message));
          });
        }
      );

      const onAbort = () => {
        req.destroy(new BridgeHttpError(0, "aborted", "Request aborted"));
      };
      const cleanup = () => {
        options.signal?.removeEventListener("abort", onAbort);
      };
      options.signal?.addEventListener("abort", onAbort, { once: true });

      req.setTimeout(options.timeoutMs ?? 10_000, () => {
        req.destroy(new BridgeHttpError(0, "timeout", `Request ${method} ${path} timed out`));
      });
      req.on("error", (err) => {
        cleanup();
        if (err instanceof BridgeHttpError) reject(err);
        else reject(new BridgeHttpError(0, "network_error", err.message));
      });
      if (payload) req.write(payload);
      req.end();
    });
  }
}
