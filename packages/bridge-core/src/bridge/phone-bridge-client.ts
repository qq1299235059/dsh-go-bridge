import { EventEmitter } from "node:events";
import http from "node:http";
import { StringDecoder } from "node:string_decoder";
import WebSocket, { type RawData } from "ws";
import { decodeBinaryVideoFrame } from "../screen/video-frame.js";
import type {
  AuthorizedClientSummary,
  DshSessionGrant,
  PhoneHealth,
  PhoneLlmModelInfo,
  PhoneLlmStreamChunk,
  PhoneToolDefinition,
  PhoneToolExecuteResult,
  QualityPreset,
  ScreenControlCommand,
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

export interface PhoneScreenStreamStatus {
  transport: "shizuku-h264" | "shizuku-snapshot" | "phone-tool-snapshot";
  width?: number;
  height?: number;
  displayId?: number;
  level?: "info" | "warn" | "error";
  detail?: string;
}

function rawDataToBuffer(raw: RawData): Buffer {
  if (Buffer.isBuffer(raw)) return raw;
  if (Array.isArray(raw)) return Buffer.concat(raw);
  return Buffer.from(raw);
}

/**
 * Live WebSocket handle for `/bridge/v1/screen/stream` carrying 14-byte binary
 * H.264/PNG frames, JSON status updates, and upstream control/quality/display messages.
 */
export class PhoneScreenStreamHandle extends EventEmitter {
  private ws: WebSocket | null = null;
  private closed = false;
  private readonly pendingMessages: string[] = [];

  constructor(
    url: string,
    token: string | null,
    onDispose?: () => void
  ) {
    super();
    if (!token) {
      this.closed = true;
      queueMicrotask(() => {
        this.emit("revoked", { type: "token_revoked", code: "missing_token" });
        this.emit("close", 4401);
        onDispose?.();
      });
      return;
    }

    const ws = new WebSocket(url, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      handshakeTimeout: 8000,
    });
    this.ws = ws;

    ws.on("open", () => {
      while (this.pendingMessages.length > 0 && ws.readyState === WebSocket.OPEN) {
        const msg = this.pendingMessages.shift();
        if (msg) ws.send(msg);
      }
      this.emit("open");
    });

    ws.on("message", (raw: RawData, isBinary: boolean) => {
      if (isBinary) {
        const pkt = decodeBinaryVideoFrame(rawDataToBuffer(raw));
        if (pkt) this.emit("frame", pkt);
        return;
      }
      try {
        const text = rawDataToBuffer(raw).toString("utf8");
        const msg = JSON.parse(text) as Record<string, unknown>;
        if (
          (msg.type === "screen_status" || msg.type === "status" || msg.type === undefined) &&
          (msg.transport === "shizuku-h264" ||
            msg.transport === "shizuku-snapshot" ||
            msg.transport === "phone-tool-snapshot")
        ) {
          const status: PhoneScreenStreamStatus = {
            transport: msg.transport,
            ...(typeof msg.width === "number" ? { width: msg.width } : {}),
            ...(typeof msg.height === "number" ? { height: msg.height } : {}),
            ...(typeof msg.displayId === "number" ? { displayId: msg.displayId } : {}),
            ...(msg.level === "info" || msg.level === "warn" || msg.level === "error" ? { level: msg.level } : {}),
            ...(typeof msg.detail === "string" ? { detail: msg.detail } : {}),
          };
          this.emit("status", status);
        } else if (msg.type === "token_revoked") {
          this.closed = true;
          this.emit("revoked", msg);
          ws.close();
        } else if (msg.type === "error") {
          this.emit("error", new Error(typeof msg.message === "string" ? msg.message : "Screen stream error"));
        }
      } catch {
        // Ignore malformed status frame.
      }
    });

    ws.on("unexpected-response", (_req, res) => {
      if (res.statusCode === 401 || res.statusCode === 403) {
        this.closed = true;
        this.emit("revoked", { type: "token_revoked", status: res.statusCode });
      }
    });

    ws.on("close", (code) => {
      this.closed = true;
      this.pendingMessages.length = 0;
      if (code === 4401) {
        this.emit("revoked", { type: "token_revoked", code });
      }
      this.emit("close", code);
      onDispose?.();
    });

    ws.on("error", () => {
      // Handled via close / unexpected-response without crashing caller.
    });
  }

  private sendJson(payload: Record<string, unknown>): void {
    if (this.closed || !this.ws) return;
    const text = JSON.stringify(payload);
    if (this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(text);
    } else if (this.ws.readyState === WebSocket.CONNECTING) {
      if (this.pendingMessages.length > 64) this.pendingMessages.shift();
      this.pendingMessages.push(text);
    }
  }

  sendControl(cmd: ScreenControlCommand): void {
    this.sendJson({ type: "control", command: cmd });
  }

  setQuality(preset: QualityPreset): void {
    this.sendJson({ type: "quality", quality: preset });
  }

  setDisplay(displayId: number): void {
    this.sendJson({ type: "display", displayId });
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.pendingMessages.length = 0;
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore.
      }
    }
  }
}

/**
 * HTTP + WebSocket client for communicating with the phone-side `dsh-plugin-go-bridge-phone`
 * over either a direct host:port (LAN / Tailscale / FRP) or ADB-forwarded loopback (`127.0.0.1:<port>`).
 */
export class PhoneBridgeClient extends EventEmitter {
  readonly host: string;
  readonly port: number;
  private clientToken: string | null;
  private ws: WebSocket | null = null;
  private closed = false;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private pingTimer: NodeJS.Timeout | null = null;
  private readonly screenStreams = new Set<PhoneScreenStreamHandle>();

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

  /** Open multiplexed Shizuku H.264 / snapshot screen WebSocket over the bridge port. */
  openScreenStream(options: { quality?: QualityPreset; displayId?: number } = {}): PhoneScreenStreamHandle {
    const params = new URLSearchParams();
    params.set("quality", options.quality ?? "balanced");
    params.set("displayId", String(options.displayId ?? 0));
    const url = `ws://${this.host}:${this.port}/bridge/v1/screen/stream?${params.toString()}`;
    const handle = new PhoneScreenStreamHandle(url, this.clientToken, () => {
      this.screenStreams.delete(handle);
    });
    handle.on("revoked", (msg) => {
      this.emit("revoked", msg);
    });
    this.screenStreams.add(handle);
    return handle;
  }

  async fetchBridgeScreenshotPng(displayId = 0, timeoutMs = 15_000): Promise<Buffer> {
    const path = `/bridge/v1/screen/snapshot?displayId=${encodeURIComponent(String(displayId))}&timeoutMs=${encodeURIComponent(String(timeoutMs))}`;
    return this.requestBuffer("GET", path, { auth: true, timeoutMs: timeoutMs + 2000 });
  }

  async sendBridgeScreenControl(
    command: ScreenControlCommand,
    timeoutMs = 8000
  ): Promise<{ ok: boolean; message?: string }> {
    return this.requestJson<{ ok: boolean; message?: string }>("POST", "/bridge/v1/screen/control", {
      body: command,
      auth: true,
      timeoutMs,
    });
  }

  async listPhoneLlmModels(timeoutMs = 8000): Promise<PhoneLlmModelInfo[]> {
    const res = await this.requestJson<PhoneLlmModelInfo[] | { models?: PhoneLlmModelInfo[] }>(
      "GET",
      "/bridge/v1/llm/models",
      { auth: true, timeoutMs }
    );
    if (Array.isArray(res)) return res;
    if (res && Array.isArray(res.models)) return res.models;
    return [];
  }

  async *streamPhoneLlm(req: {
    provider?: string;
    model?: string;
    messages: Array<Record<string, unknown>>;
    system?: string;
    tools?: Array<Record<string, unknown>>;
    reasoningEffort?: string;
    maxTokens?: number;
    temperature?: number;
    signal?: AbortSignal;
    timeoutMs?: number;
  }): AsyncGenerator<PhoneLlmStreamChunk> {
    if (!this.clientToken) {
      throw new BridgeHttpError(401, "missing_token", "未配对：缺少持久化授权令牌");
    }
    if (req.signal?.aborted) {
      throw new BridgeHttpError(0, "aborted", "Request aborted");
    }

    const bodyObj: Record<string, unknown> = {
      messages: req.messages,
      ...(req.provider !== undefined ? { provider: req.provider } : {}),
      ...(req.model !== undefined ? { model: req.model } : {}),
      ...(req.system !== undefined ? { system: req.system } : {}),
      ...(req.tools !== undefined ? { tools: req.tools } : {}),
      ...(req.reasoningEffort !== undefined ? { reasoningEffort: req.reasoningEffort } : {}),
      ...(req.maxTokens !== undefined ? { maxTokens: req.maxTokens } : {}),
      ...(req.temperature !== undefined ? { temperature: req.temperature } : {}),
    };
    const payload = Buffer.from(JSON.stringify(bodyObj), "utf8");
    const timeoutMs = req.timeoutMs ?? 120_000;

    let httpReq: http.ClientRequest | null = null;
    const onAbort = () => {
      httpReq?.destroy(new BridgeHttpError(0, "aborted", "Request aborted"));
    };
    req.signal?.addEventListener("abort", onAbort, { once: true });

    try {
      const res = await new Promise<http.IncomingMessage>((resolve, reject) => {
        httpReq = http.request(
          {
            host: this.host,
            port: this.port,
            method: "POST",
            path: "/bridge/v1/llm/stream",
            headers: {
              Host: `${this.host}:${this.port}`,
              Accept: "application/x-ndjson, application/json",
              Authorization: `Bearer ${this.clientToken}`,
              "Content-Type": "application/json; charset=utf-8",
              "Content-Length": String(payload.byteLength),
            },
          },
          (incoming) => resolve(incoming)
        );
        httpReq.setTimeout(timeoutMs, () => {
          httpReq?.destroy(new BridgeHttpError(0, "timeout", "Request POST /bridge/v1/llm/stream timed out"));
        });
        httpReq.on("error", (err) => {
          if (err instanceof BridgeHttpError) reject(err);
          else reject(new BridgeHttpError(0, "network_error", err.message));
        });
        httpReq.write(payload);
        httpReq.end();
      });

      const status = res.statusCode ?? 0;
      if (status < 200 || status >= 300) {
        const chunks: Buffer[] = [];
        for await (const chunk of res) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        }
        const rawText = Buffer.concat(chunks).toString("utf8");
        let parsed: unknown;
        try {
          parsed = rawText ? JSON.parse(rawText) : {};
        } catch {
          parsed = { raw: rawText };
        }
        const errObj = (parsed as { error?: { code?: string; message?: string } })?.error;
        const code = errObj?.code ?? `http_${status}`;
        const message = errObj?.message ?? `HTTP ${status}`;
        if (status === 401 && (code === "token_invalid_or_revoked" || code === "token_revoked")) {
          this.emit("revoked", { type: "token_revoked", code, message });
        }
        throw new BridgeHttpError(status, code, message);
      }

      const decoder = new StringDecoder("utf8");
      let lineBuf = "";

      const parseLine = (rawLine: string): PhoneLlmStreamChunk | null => {
        const trimmed = rawLine.trim();
        if (!trimmed) return null;
        const clean = trimmed.startsWith("data:") ? trimmed.slice(5).trim() : trimmed;
        if (!clean || clean === "[DONE]") return null;
        return JSON.parse(clean) as PhoneLlmStreamChunk;
      };

      for await (const chunk of res) {
        lineBuf += decoder.write(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        let idx = lineBuf.indexOf("\n");
        while (idx !== -1) {
          const line = lineBuf.slice(0, idx);
          lineBuf = lineBuf.slice(idx + 1);
          const item = parseLine(line);
          if (item) yield item;
          idx = lineBuf.indexOf("\n");
        }
      }

      lineBuf += decoder.end();
      if (lineBuf.trim()) {
        const tail = parseLine(lineBuf);
        if (tail) yield tail;
      }
    } finally {
      req.signal?.removeEventListener("abort", onAbort);
      if (httpReq && !(httpReq as http.ClientRequest).destroyed) {
        (httpReq as http.ClientRequest).destroy();
      }
    }
  }

  /** Measure round-trip latency over the active bridge tunnel and return latest health snapshot. */
  async pingWithHealth(timeoutMs = 3000): Promise<{ rttMs: number; health: PhoneHealth }> {
    const t0 = performance.now();
    const health = await this.getHealth(timeoutMs);
    return {
      rttMs: Math.max(1, Math.round(performance.now() - t0)),
      health,
    };
  }

  /** Measure round-trip latency over the active bridge tunnel. */
  async pingRttMs(timeoutMs = 3000): Promise<number> {
    const { rttMs } = await this.pingWithHealth(timeoutMs);
    return rttMs;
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
    for (const stream of [...this.screenStreams]) {
      stream.close();
    }
    this.screenStreams.clear();
  }

  private async requestJson<T>(
    method: string,
    path: string,
    options: { body?: unknown; auth?: boolean; timeoutMs?: number; signal?: AbortSignal } = {}
  ): Promise<T> {
    const buf = await this.requestRaw(method, path, {
      ...options,
      accept: "application/json",
    });
    const rawText = buf.toString("utf8");
    try {
      return (rawText ? JSON.parse(rawText) : {}) as T;
    } catch {
      return { raw: rawText } as T;
    }
  }

  private requestBuffer(
    method: string,
    path: string,
    options: { body?: unknown; auth?: boolean; timeoutMs?: number; signal?: AbortSignal } = {}
  ): Promise<Buffer> {
    return this.requestRaw(method, path, {
      ...options,
      accept: "image/png, application/octet-stream, */*",
    });
  }

  private requestRaw(
    method: string,
    path: string,
    options: { body?: unknown; auth?: boolean; timeoutMs?: number; signal?: AbortSignal; accept?: string } = {}
  ): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      if (options.signal?.aborted) {
        reject(new BridgeHttpError(0, "aborted", "Request aborted"));
        return;
      }
      const headers: Record<string, string> = {
        Host: `${this.host}:${this.port}`,
        Accept: options.accept ?? "application/json",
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
            const bodyBuf = Buffer.concat(chunks);
            const status = res.statusCode ?? 0;
            if (status >= 200 && status < 300) {
              resolve(bodyBuf);
              return;
            }
            const rawText = bodyBuf.toString("utf8");
            let parsed: unknown;
            try {
              parsed = rawText ? JSON.parse(rawText) : {};
            } catch {
              parsed = { raw: rawText };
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
