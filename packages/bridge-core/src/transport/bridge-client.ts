import { EventEmitter } from "node:events";
import http from "node:http";
import { StringDecoder } from "node:string_decoder";
import WebSocket from "ws";
import type {
  AuthorizedClientSummary,
  BridgeStructuredError,
  DisplayInfo,
  DshSessionGrant,
  EnsureWirelessAdbResult,
  MirrorContentBlock,
  MirrorStreamEvent,
  PhoneAdbStatus,
  PhoneHealth,
  PhoneSkillDocument,
  PhoneSkillResourceDoc,
  PhoneSkillSummary,
  PhoneToolDefinition,
  PhoneToolExecuteResult,
} from "../types.js";

const RETRYABLE_NET_CODES = new Set([
  "ECONNRESET",
  "ECONNREFUSED",
  "ETIMEDOUT",
  "EPIPE",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "network_error",
  "timeout",
]);

export class BridgeHttpError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryable: boolean;
  readonly hint?: string;

  constructor(status: number, code: string, message: string, retryable?: boolean, hint?: string) {
    super(message);
    this.name = "BridgeHttpError";
    this.status = status;
    this.code = code;
    this.retryable =
      retryable !== undefined
        ? retryable
        : status === 0 || status === 502 || status === 503 || status === 504 || RETRYABLE_NET_CODES.has(code);
    this.hint = hint;
  }

  toStructured(): BridgeStructuredError {
    return {
      code: this.code,
      message: this.message,
      retryable: this.retryable,
      ...(this.hint ? { hint: this.hint } : {}),
    };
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
  type:
    | "hello"
    | "tools_changed"
    | "skills_changed"
    | "token_revoked"
    | "phone_disconnected"
    | "handoff_requested"
    | "selfcheck_updated"
    | "adb_status_changed"
    | "pong";
  [key: string]: unknown;
}

export interface BridgeClientOptions {
  host?: string;
  onTunnelError?: (err: BridgeHttpError) => Promise<number | null>;
}

/**
 * Resilient HTTP + WebSocket client talking exclusively to the ADB-forwarded
 * loopback bridge (`127.0.0.1:<localPort>`) with 16MB+ payload support,
 * idempotent retry on transient tunnel drops, and live event subscriptions.
 */
export class BridgeClient extends EventEmitter {
  private _host: string;
  private _port: number;
  private clientToken: string | null;
  private readonly onTunnelError?: (err: BridgeHttpError) => Promise<number | null>;
  private ws: WebSocket | null = null;
  private closed = false;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private pingTimer: NodeJS.Timeout | null = null;

  constructor(port: number, clientToken: string | null = null, options: BridgeClientOptions = {}) {
    super();
    this._host = options.host ?? "127.0.0.1";
    this._port = port;
    this.clientToken = clientToken;
    this.onTunnelError = options.onTunnelError;
  }

  get host(): string {
    return this._host;
  }

  get port(): number {
    return this._port;
  }

  get baseUrl(): string {
    return `http://${this._host}:${this._port}`;
  }

  updatePort(nextPort: number): void {
    this.updateEndpoint(this._host, nextPort);
  }

  updateEndpoint(nextHost: string, nextPort: number): void {
    if (nextHost === this._host && nextPort === this._port) return;
    this._host = nextHost;
    this._port = nextPort;
    if (this.ws && !this.closed) {
      this.openEventSocket();
    }
  }

  setToken(token: string | null): void {
    this.clientToken = token;
  }

  getToken(): string | null {
    return this.clientToken;
  }

  async getHealth(timeoutMs = 4500): Promise<PhoneHealth> {
    return this.requestJson<PhoneHealth>("GET", "/bridge/v1/health", { timeoutMs, auth: false });
  }

  /** Loopback-only trusted one-click ADB pairing (no manual second code required). */
  async localPair(
    clientName: string,
    platform = process.platform,
    transport: "adb-usb" | "adb-wireless" = "adb-usb"
  ): Promise<PairResponse> {
    const res = await this.requestJson<PairResponse>("POST", "/bridge/v1/local-pair", {
      body: { clientName, platform, transport, trustConfirmed: true },
      auth: false,
      timeoutMs: 8000,
    });
    this.clientToken = res.clientToken;
    return res;
  }

  /** One-time 8-character code pairing (used for pure LAN direct pairing or fallback). */
  async pair(
    code: string,
    clientName: string,
    platform = process.platform,
    transport: "lan" | "adb" = "adb"
  ): Promise<PairResponse> {
    const res = await this.requestJson<PairResponse>("POST", "/bridge/v1/pair", {
      body: { code, clientName, platform, transport },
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
    return this.requestWithRetry(
      () => this.requestJson<{ rev: string; tools: PhoneToolDefinition[] }>("GET", "/bridge/v1/tools", { auth: true, timeoutMs: 10_000 }),
      true
    );
  }

  async listSkills(): Promise<{ rev: string; skills: PhoneSkillSummary[] }> {
    return this.requestWithRetry(
      () => this.requestJson<{ rev: string; skills: PhoneSkillSummary[] }>("GET", "/bridge/v1/skills", { auth: true, timeoutMs: 10_000 }),
      true
    );
  }

  async getSkill(name: string): Promise<PhoneSkillDocument | null> {
    try {
      const res = await this.requestWithRetry(
        () =>
          this.requestJson<{ ok?: boolean; skill?: PhoneSkillDocument } & Partial<PhoneSkillDocument>>(
            "GET",
            `/bridge/v1/skills/${encodeURIComponent(name)}`,
            { auth: true, timeoutMs: 12_000 }
          ),
        true
      );
      if (res && typeof res.skill === "object" && res.skill && typeof res.skill.content === "string") {
        return res.skill;
      }
      if (res && typeof res.name === "string" && typeof res.content === "string") {
        return res as PhoneSkillDocument;
      }
      return null;
    } catch (err) {
      if (err instanceof BridgeHttpError && err.status === 404) return null;
      throw err;
    }
  }

  async readSkillResource(skillName: string, relPath: string): Promise<PhoneSkillResourceDoc> {
    return this.requestWithRetry(
      () =>
        this.requestJson<PhoneSkillResourceDoc>(
          "GET",
          `/bridge/v1/skills/${encodeURIComponent(skillName)}/resource?path=${encodeURIComponent(relPath)}`,
          { auth: true, timeoutMs: 12_000 }
        ),
      true
    );
  }

  async executeTool(
    name: string,
    args: Record<string, unknown>,
    options: { callId?: string; signal?: AbortSignal; timeoutMs?: number; idempotent?: boolean; sessionId?: string; runId?: string } = {}
  ): Promise<PhoneToolExecuteResult> {
    return this.requestWithRetry(
      () =>
        this.requestJson<PhoneToolExecuteResult>("POST", "/bridge/v1/tools/execute", {
          body: {
            name,
            args,
            callId: options.callId,
            ...(options.sessionId ? { sessionId: options.sessionId } : {}),
            ...(options.runId ? { runId: options.runId } : {}),
          },
          auth: true,
          signal: options.signal,
          timeoutMs: options.timeoutMs ?? 120_000,
        }),
      Boolean(options.idempotent),
      options.signal
    );
  }

  /** Proactively notify phone `dsh-Go` that a control turn ended so its floating HUD overlay dismisses immediately. */
  async endPhoneRun(options: { sessionId?: string; runId?: string; completion?: string } = {}): Promise<{ ok: boolean }> {
    return this.requestJson<{ ok: boolean }>("POST", "/bridge/v1/phone-run-end", {
      body: {
        completion: options.completion ?? "other",
        ...(options.sessionId ? { sessionId: options.sessionId } : {}),
        ...(options.runId ? { runId: options.runId } : {}),
      },
      auth: true,
      timeoutMs: 5000,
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

  async resumeBridge(): Promise<{ ok: boolean; pausedByPhone?: boolean }> {
    return this.requestJson<{ ok: boolean; pausedByPhone?: boolean }>("POST", "/bridge/v1/resume", {
      body: {},
      auth: true,
      timeoutMs: 5000,
    });
  }

  /** Register this PC's LAN IPv4 addresses + UDP beacon port so the phone can actively report ADB port/IP changes. */
  async registerPcBeaconTarget(target: { hosts: string[]; port: number }): Promise<{ ok: boolean }> {
    return this.requestJson<{ ok: boolean }>("POST", "/bridge/v1/pc-beacon-target", {
      body: { hosts: target.hosts, port: target.port },
      auth: true,
      timeoutMs: 5000,
    });
  }

  /** Query real-time ADB status and active wireless debugging port directly over the control plane. */
  async getAdbStatus(refresh = false): Promise<{ ok: boolean; adbStatus: PhoneAdbStatus | null; lanIps: string[] }> {
    return this.requestJson<{ ok: boolean; adbStatus: PhoneAdbStatus | null; lanIps: string[] }>(
      "GET",
      `/bridge/v1/adb/status${refresh ? "?refresh=1" : ""}`,
      { auth: true, timeoutMs: 8000 }
    );
  }

  /** Query phone-hosted direct LAN video stream server status (zero PC ADB). */
  async getScreenStreamStatus(): Promise<{
    ok: boolean;
    status: {
      port: number | null;
      running: boolean;
      streaming: boolean;
      binariesReady: boolean;
      runner: string | null;
      lastError: string | null;
    };
  }> {
    return this.requestJson("GET", "/bridge/v1/screen/status", { auth: true, timeoutMs: 5000 });
  }

  /** Query Android displays via phone's local shell without touching PC ADB. */
  async getScreenDisplays(): Promise<{ ok: boolean; displays: DisplayInfo[] }> {
    return this.requestJson("GET", "/bridge/v1/screen/displays", { auth: true, timeoutMs: 6000 });
  }

  /** Upload scrcpy-server.jar / dsh-scrcpy-tcp-bridge.jar to phone cache over LAN if missing on phone. */
  async stageScreenBinaries(payload: { scrcpyJarBase64?: string; bridgeJarBase64?: string }): Promise<{ ok: boolean }> {
    return this.requestJson("POST", "/bridge/v1/screen/stage-binaries", {
      body: payload,
      auth: true,
      timeoutMs: 15_000,
    });
  }

  /** Ask the phone control plane to enable/verify wireless ADB on demand and return the active port. */
  async ensureWirelessAdb(options: { allowUiFallback?: boolean; waitMs?: number } = {}): Promise<EnsureWirelessAdbResult> {
    return this.requestJson<EnsureWirelessAdbResult>("POST", "/bridge/v1/adb/ensure", {
      body: {
        allowUiFallback: options.allowUiFallback !== false,
        ...(typeof options.waitMs === "number" ? { waitMs: options.waitMs } : {}),
      },
      auth: true,
      timeoutMs: Math.max(10_000, (options.waitMs ?? 5000) + 5000),
    });
  }

  async listMirrorSessions(): Promise<Array<{ pcSessionId: string; phoneSessionId: string; updatedAt: number }>> {
    const res = await this.requestJson<{ sessions?: Array<{ pcSessionId: string; phoneSessionId: string; updatedAt: number }> }>(
      "GET",
      "/bridge/v1/mirror/sessions",
      { auth: true, timeoutMs: 8000 }
    );
    return Array.isArray(res?.sessions) ? res.sessions : [];
  }

  async abortMirrorTurn(phoneSessionId: string): Promise<{ ok: boolean; aborted?: boolean }> {
    return this.requestJson<{ ok: boolean; aborted?: boolean }>("POST", "/bridge/v1/mirror/abort", {
      body: { phoneSessionId },
      auth: true,
      timeoutMs: 5000,
    });
  }

  async *streamMirrorTurn(req: {
    pcSessionId: string;
    phoneSessionId?: string;
    content: MirrorContentBlock[];
    source?: "mirror-preset" | "subagent";
    title?: string;
    signal?: AbortSignal;
    timeoutMs?: number;
  }): AsyncGenerator<MirrorStreamEvent> {
    if (!this.clientToken) {
      throw new BridgeHttpError(401, "missing_token", "未配对：缺少持久化授权令牌", false);
    }
    if (req.signal?.aborted) {
      throw new BridgeHttpError(0, "aborted", "Request aborted", false);
    }

    const bodyObj: Record<string, unknown> = {
      pcSessionId: req.pcSessionId,
      content: req.content,
      ...(req.phoneSessionId !== undefined ? { phoneSessionId: req.phoneSessionId } : {}),
      ...(req.source !== undefined ? { source: req.source } : {}),
      ...(req.title !== undefined ? { title: req.title } : {}),
    };
    const payload = Buffer.from(JSON.stringify(bodyObj), "utf8");
    const timeoutMs = req.timeoutMs ?? 600_000;

    let httpReq: http.ClientRequest | null = null;
    const onAbort = () => {
      httpReq?.destroy(new BridgeHttpError(0, "aborted", "Request aborted", false));
    };
    req.signal?.addEventListener("abort", onAbort, { once: true });

    try {
      const res = await new Promise<http.IncomingMessage>((resolve, reject) => {
        httpReq = http.request(
          {
            host: this.host,
            port: this._port,
            method: "POST",
            path: "/bridge/v1/mirror/turn",
            headers: {
              Host: `${this.host}:${this._port}`,
              Accept: "application/x-ndjson, application/json",
              Authorization: `Bearer ${this.clientToken}`,
              "Content-Type": "application/json; charset=utf-8",
              "Content-Length": String(payload.byteLength),
            },
          },
          (incoming) => resolve(incoming)
        );
        httpReq.setTimeout(timeoutMs, () => {
          httpReq?.destroy(new BridgeHttpError(0, "ETIMEDOUT", "Request POST /bridge/v1/mirror/turn timed out", true));
        });
        httpReq.on("error", (err) => {
          if (err instanceof BridgeHttpError) reject(err);
          else {
            const code = (err as NodeJS.ErrnoException).code || "network_error";
            reject(new BridgeHttpError(0, code, err.message, true));
          }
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
        const errObj = (parsed as { error?: { code?: string; message?: string; retryable?: boolean; hint?: string } })?.error;
        const code = errObj?.code ?? `http_${status}`;
        const message = errObj?.message ?? `HTTP ${status}`;
        if (status === 401 && (code === "token_invalid_or_revoked" || code === "token_revoked")) {
          this.emit("revoked", { type: "token_revoked", code, message });
        }
        throw new BridgeHttpError(status, code, message, errObj?.retryable, errObj?.hint);
      }

      const decoder = new StringDecoder("utf8");
      let lineBuf = "";

      const parseLine = (rawLine: string): MirrorStreamEvent | null => {
        const trimmed = rawLine.trim();
        if (!trimmed) return null;
        const clean = trimmed.startsWith("data:") ? trimmed.slice(5).trim() : trimmed;
        if (!clean || clean === "[DONE]") return null;
        return JSON.parse(clean) as MirrorStreamEvent;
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

  async pingWithHealth(timeoutMs = 3000): Promise<{ rttMs: number; health: PhoneHealth }> {
    const t0 = performance.now();
    const health = await this.getHealth(timeoutMs);
    return {
      rttMs: Math.max(1, Math.round(performance.now() - t0)),
      health,
    };
  }

  connectEvents(): void {
    this.closed = false;
    this.openEventSocket();
  }

  private openEventSocket(): void {
    if (this.closed || !this.clientToken) return;
    this.clearEventSocket();
    const url = `ws://${this.host}:${this._port}/bridge/v1/events`;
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
        } else if (msg.type === "phone_disconnected") {
          this.closed = true;
          this.emit("phone-disconnected", msg);
          ws.close();
        } else if (msg.type === "tools_changed") {
          this.emit("tools-changed", msg);
        } else if (msg.type === "skills_changed") {
          this.emit("skills-changed", msg);
        } else if (msg.type === "handoff_requested") {
          this.emit("handoff", msg);
        } else if (msg.type === "adb_status_changed") {
          this.emit("adb-status-changed", msg);
        }
      } catch {
        // Ignore malformed frame.
      }
    });

    ws.on("unexpected-response", (_req, res) => {
      if (res.statusCode === 401 || res.statusCode === 403) {
        this.closed = true;
        this.emit("revoked", { type: "token_revoked", status: res.statusCode });
      } else if (res.statusCode === 503) {
        this.closed = true;
        this.emit("phone-disconnected", { type: "phone_disconnected", status: res.statusCode });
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
      if (code === 4408) {
        this.closed = true;
        this.emit("phone-disconnected", { type: "phone_disconnected", code });
        return;
      }
      if (!this.closed) {
        this.reconnectTimer = setTimeout(() => this.openEventSocket(), 2500);
        this.reconnectTimer.unref?.();
      }
    });

    ws.on("error", () => {
      // Handled via close / unexpected-response.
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

  private async requestWithRetry<T>(fn: () => Promise<T>, retryIdempotent: boolean, signal?: AbortSignal): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      if (!retryIdempotent || signal?.aborted || !(err instanceof BridgeHttpError) || !err.retryable) {
        throw err;
      }
      if (this.onTunnelError) {
        const nextPort = await this.onTunnelError(err);
        if (typeof nextPort === "number" && nextPort > 0) {
          this.updatePort(nextPort);
        }
      } else {
        await new Promise((r) => setTimeout(r, 400));
      }
      if (signal?.aborted) throw err;
      return fn();
    }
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

  private requestRaw(
    method: string,
    path: string,
    options: { body?: unknown; auth?: boolean; timeoutMs?: number; signal?: AbortSignal; accept?: string } = {}
  ): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      if (options.signal?.aborted) {
        reject(new BridgeHttpError(0, "aborted", "Request aborted", false));
        return;
      }
      const headers: Record<string, string> = {
        Host: `${this.host}:${this._port}`,
        Accept: options.accept ?? "application/json",
      };
      if (options.auth) {
        if (!this.clientToken) {
          reject(new BridgeHttpError(401, "missing_token", "未配对：缺少持久化授权令牌", false));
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
          port: this._port,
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
            const errObj = (parsed as { error?: { code?: string; message?: string; retryable?: boolean; hint?: string } })?.error;
            const code = errObj?.code ?? `http_${status}`;
            const message = errObj?.message ?? `HTTP ${status}`;
            if (status === 401 && (code === "token_invalid_or_revoked" || code === "token_revoked")) {
              this.emit("revoked", { type: "token_revoked", code, message });
            }
            reject(new BridgeHttpError(status, code, message, errObj?.retryable, errObj?.hint));
          });
        }
      );

      const onAbort = () => {
        req.destroy(new BridgeHttpError(0, "aborted", "Request aborted", false));
      };
      const cleanup = () => {
        options.signal?.removeEventListener("abort", onAbort);
      };
      options.signal?.addEventListener("abort", onAbort, { once: true });

      req.setTimeout(options.timeoutMs ?? 12_000, () => {
        req.destroy(new BridgeHttpError(0, "ETIMEDOUT", `Request ${method} ${path} timed out`, true));
      });
      req.on("error", (err) => {
        cleanup();
        if (err instanceof BridgeHttpError) reject(err);
        else {
          const code = (err as NodeJS.ErrnoException).code || "network_error";
          reject(new BridgeHttpError(0, code, err.message, true));
        }
      });
      if (payload) req.write(payload);
      req.end();
    });
  }
}

export { BridgeClient as PhoneBridgeClient };
