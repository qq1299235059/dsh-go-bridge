import type http from "node:http";
import { STATUS_CODES } from "node:http";
import {
  encodeBinaryVideoFrame,
  normalizeAudioOutputMode,
  normalizeQualityPreset,
  type AudioOutputMode,
  type ControlMode,
  type ScreenControlCommand,
  type ToolScopeMode,
  type VideoFramePacket,
} from "@dsh-go-bridge/core";
import { WebSocket, WebSocketServer } from "ws";
import type { PcBridgeService } from "./pc-bridge-service.js";

const PREFIX = "/dsh-go-bridge";
const WS_PATH = "/dsh-go-bridge/ws";
const WS_SCREEN_ALIAS = "/bridge/screen";

interface WebServerLike {
  register: (route: {
    kind: "exact" | "prefix";
    path: string;
    handler: (req: http.IncomingMessage, res: http.ServerResponse) => void | Promise<void>;
  }) => () => void;
  registerUpgrade: (route: {
    path: string;
    handler: (req: http.IncomingMessage, socket: import("node:net").Socket, head: Buffer) => void;
  }) => () => void;
}

interface ConnectionLike {
  requestRejection?: (req: http.IncomingMessage) => number | undefined;
}

function sendJson(res: http.ServerResponse, status: number, body: unknown): void {
  const text = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "content-length": Buffer.byteLength(text),
  });
  res.end(text);
}

function readJsonBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolveBody, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (c: Buffer) => {
      size += c.length;
      if (size > 2 * 1024 * 1024) {
        req.destroy();
        reject(new Error("Body too large"));
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => {
      try {
        const text = Buffer.concat(chunks).toString("utf8").trim();
        resolveBody(text ? (JSON.parse(text) as Record<string, unknown>) : {});
      } catch {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

export { encodeBinaryVideoFrame };

/**
 * Streamlined v2 HTTP + WebSocket routes on PC `dsh web`:
 * - Unified state & single-step pairing API (`/pair/usb`, `/pair/wireless`)
 * - Binary H.264 + 1-byte heartbeat screen WS with SPS/PPS replay and `request-keyframe`
 */
export function mountPcBridgeWebRoutes(
  ctx: {
    inject?: (deps: string[], cb: (scoped: Record<string, unknown>) => void) => void;
    get?: (name: string) => unknown;
    effect?: (cb: () => () => void, label?: string) => void;
  },
  service: PcBridgeService
): { handleHttp: (req: http.IncomingMessage, res: http.ServerResponse) => Promise<void>; dispose: () => void } {
  const wss = new WebSocketServer({ noServer: true });
  wss.on("error", () => {
    // Prevent unhandled WebSocketServer errors from killing host `dsh web`.
  });
  const clients = new Set<WebSocket>();
  let lastConfigFrame: Buffer | null = null;
  let lastKeyframeFrame: Buffer | null = null;
  let lastSnapshotFrame: Buffer | null = null;
  let injectedConnection: ConnectionLike | undefined;
  const disposers: Array<() => void> = [];

  const safeWsSend = (ws: WebSocket, payload: string | Buffer) => {
    if (ws.readyState !== WebSocket.OPEN) return;
    try {
      ws.send(payload, () => {
        // Swallow async write errors on closing sockets so they never crash `dsh web`.
      });
    } catch {
      clients.delete(ws);
    }
  };

  const checkGuard = (req: http.IncomingMessage): number | undefined => {
    const conn = injectedConnection ?? (ctx.get?.("connection") as ConnectionLike | undefined);
    if (!conn || typeof conn.requestRejection !== "function") return 503;
    return conn.requestRejection(req);
  };

  const broadcastState = () => {
    if (clients.size === 0) return;
    const msg = JSON.stringify({ type: "state", state: service.getState() });
    for (const ws of clients) {
      safeWsSend(ws, msg);
    }
  };

  const broadcastFrame = (pkt: VideoFramePacket) => {
    const bin = encodeBinaryVideoFrame(pkt);
    if (pkt.kind === "scrcpy-config") {
      lastConfigFrame = bin;
      lastKeyframeFrame = null;
      lastSnapshotFrame = null;
    } else if (pkt.kind === "scrcpy-frame" && pkt.keyframe) {
      lastKeyframeFrame = bin;
      lastSnapshotFrame = null;
    } else if (pkt.kind === "snapshot") {
      lastSnapshotFrame = bin;
    }
    if (clients.size === 0) return;
    for (const ws of clients) {
      if (ws.readyState === WebSocket.OPEN) {
        if (pkt.kind === "scrcpy-frame" && !pkt.keyframe && ws.bufferedAmount > 512 * 1024) continue;
        if (pkt.kind === "scrcpy-audio" && ws.bufferedAmount > 128 * 1024) continue;
        safeWsSend(ws, bin);
      }
    }
  };

  service.on("state", broadcastState);
  service.on("frame", broadcastFrame);

  wss.on("connection", (ws) => {
    clients.add(ws);
    safeWsSend(ws, JSON.stringify({ type: "state", state: service.getState() }));

    // Replay cached SPS/PPS config + latest keyframe (or fallback snapshot) immediately
    const cached = service.getCachedScrcpyFrames?.();
    if (cached?.config) {
      safeWsSend(ws, encodeBinaryVideoFrame(cached.config));
      if (cached.keyframe) safeWsSend(ws, encodeBinaryVideoFrame(cached.keyframe));
    } else if (cached?.snapshot) {
      safeWsSend(ws, encodeBinaryVideoFrame(cached.snapshot));
    } else if (lastConfigFrame) {
      safeWsSend(ws, lastConfigFrame);
      if (lastKeyframeFrame) safeWsSend(ws, lastKeyframeFrame);
    } else if (lastSnapshotFrame) {
      safeWsSend(ws, lastSnapshotFrame);
    }

    ws.on("message", async (raw, isBinary) => {
      if (isBinary) return;
      try {
        const msg = JSON.parse(raw.toString("utf8")) as {
          type?: string;
          command?: ScreenControlCommand;
          mode?: ControlMode | AudioOutputMode;
        };
        if (msg.type === "control" && msg.command) {
          const result = await service.sendScreenControl(msg.command);
          if (!result.ok) {
            safeWsSend(ws, JSON.stringify({ type: "control-rejected", ...result }));
          }
        } else if (msg.type === "set-control-mode" && (msg.mode === "view-only" || msg.mode === "takeover")) {
          service.setControlMode(msg.mode);
        } else if (msg.type === "set-audio-mode" && msg.mode) {
          await service.setAudioMode(normalizeAudioOutputMode(msg.mode, service.getAudioMode()));
        } else if (msg.type === "request-keyframe") {
          service.requestKeyframe();
        }
      } catch {
        // Ignore malformed client message.
      }
    });

    ws.on("close", () => clients.delete(ws));
    ws.on("error", () => clients.delete(ws));
  });

  const handleHttp = async (req: http.IncomingMessage, res: http.ServerResponse): Promise<void> => {
    const rejection = checkGuard(req);
    if (rejection !== undefined) {
      sendJson(res, rejection, { error: { code: "unauthorized", message: STATUS_CODES[rejection] || "Rejected" } });
      return;
    }

    const url = new URL(req.url || "/", "http://127.0.0.1");
    const path = url.pathname;

    try {
      if (path === `${PREFIX}/api/state` && req.method === "GET") {
        return sendJson(res, 200, service.getState());
      }

      if (path === `${PREFIX}/api/pair/usb` && req.method === "POST") {
        const body = await readJsonBody(req);
        const serial = typeof body.serial === "string" && body.serial.trim() ? body.serial.trim() : undefined;
        const enableWireless = body.enableWireless !== false;
        const state = await service.pairUsbDevice(serial, enableWireless);
        return sendJson(res, 200, state);
      }

      if (path === `${PREFIX}/api/pair/wireless` && req.method === "POST") {
        const body = await readJsonBody(req);
        const pairAddress = String(body.pairAddress || "").trim();
        const pairingCode = String(body.pairingCode || "").trim();
        const connectAddress = typeof body.connectAddress === "string" && body.connectAddress.trim() ? body.connectAddress.trim() : undefined;
        const state = await service.pairWirelessOneStep(pairAddress, pairingCode, connectAddress);
        return sendJson(res, 200, state);
      }

      if (path === `${PREFIX}/api/pair/lan` && req.method === "POST") {
        const body = await readJsonBody(req);
        const host = String(body.host || body.lanAddress || "").trim();
        const pairingCode = String(body.pairingCode || body.code || "").trim();
        const state = await service.pairLanDirect(host, pairingCode);
        return sendJson(res, 200, state);
      }

      if (path === `${PREFIX}/api/screen/start` && req.method === "POST") {
        const body = await readJsonBody(req);
        const deviceId = typeof body.deviceId === "string" ? body.deviceId : undefined;
        const allowUiFallback = body.allowUiFallback !== false;
        const result = await service.startScreen(deviceId, { allowUiFallback });
        return sendJson(res, 200, { ...result.state, adbResult: result.adbResult });
      }

      if (path === `${PREFIX}/api/screen/stop` && req.method === "POST") {
        const body = await readJsonBody(req);
        const deviceId = typeof body.deviceId === "string" ? body.deviceId : undefined;
        const state = await service.stopScreen(deviceId);
        return sendJson(res, 200, state);
      }

      if (path === `${PREFIX}/api/connect` && req.method === "POST") {
        const body = await readJsonBody(req);
        const deviceId = typeof body.deviceId === "string" ? body.deviceId : undefined;
        const state = await service.connect(deviceId);
        return sendJson(res, 200, state);
      }

      if (path === `${PREFIX}/api/connect-endpoint` && req.method === "POST") {
        const body = await readJsonBody(req);
        const endpoint = String(body.endpoint || "").trim();
        const deviceId = typeof body.deviceId === "string" ? body.deviceId : undefined;
        const state = await service.connectManualEndpoint(endpoint, deviceId);
        return sendJson(res, 200, state);
      }

      if (path === `${PREFIX}/api/disconnect` && req.method === "POST") {
        const body = await readJsonBody(req);
        const deviceId = typeof body.deviceId === "string" ? body.deviceId : undefined;
        const state = await service.disconnect(deviceId);
        return sendJson(res, 200, state);
      }

      if (path === `${PREFIX}/api/active-device` && req.method === "POST") {
        const body = await readJsonBody(req);
        const deviceId = String(body.deviceId || "").trim();
        const state = await service.setActiveDevice(deviceId);
        return sendJson(res, 200, state);
      }

      if (path === `${PREFIX}/api/mirror/bindings` && req.method === "GET") {
        return sendJson(res, 200, { bindings: service.listMirrorBindings() });
      }

      if (path === `${PREFIX}/api/mirror/bind` && req.method === "POST") {
        const body = await readJsonBody(req);
        const pcSessionId = String(body.pcSessionId || "").trim();
        const deviceId = String(body.deviceId || "").trim();
        if (!pcSessionId || !deviceId) {
          return sendJson(res, 400, { error: { code: "bad_request", message: "pcSessionId and deviceId are required" } });
        }
        const resolvedId = service.resolveDeviceId(deviceId) || deviceId;
        const binding = service.setMirrorBinding(pcSessionId, {
          deviceId: resolvedId,
          ...(typeof body.phoneSessionId === "string" ? { phoneSessionId: body.phoneSessionId } : {}),
        });
        return sendJson(res, 200, { ok: true, binding });
      }

      if (path === `${PREFIX}/api/reconnect` && req.method === "POST") {
        const state = await service.triggerReconnect();
        return sendJson(res, 200, state);
      }

      if (path === `${PREFIX}/api/screen/retry` && req.method === "POST") {
        const state = await service.retryScreenStream();
        return sendJson(res, 200, state);
      }

      if (path === `${PREFIX}/api/phone-run-end` && req.method === "POST") {
        const body = await readJsonBody(req);
        const result = await service.endPhoneRun({
          sessionId: typeof body.sessionId === "string" ? body.sessionId : undefined,
          runId: typeof body.runId === "string" ? body.runId : undefined,
          completion: typeof body.completion === "string" ? body.completion : "other",
        });
        return sendJson(res, 200, result);
      }

      if (path === `${PREFIX}/api/unpair` && req.method === "POST") {
        const body = await readJsonBody(req);
        const state = await service.unpair({
          revokeOnPhone: body.revokeOnPhone !== false,
          bridgeInstanceId: typeof body.bridgeInstanceId === "string" ? body.bridgeInstanceId : undefined,
          deviceId: typeof body.deviceId === "string" ? body.deviceId : undefined,
        });
        return sendJson(res, 200, state);
      }

      if (path === `${PREFIX}/api/tool-scope` && req.method === "POST") {
        const body = await readJsonBody(req);
        const scope: ToolScopeMode = body.scope === "collaborate" ? "collaborate" : "phone-only";
        service.setToolScope(scope);
        return sendJson(res, 200, { ok: true, toolScope: scope, state: service.getState() });
      }

      if (path === `${PREFIX}/api/control-mode` && req.method === "POST") {
        const body = await readJsonBody(req);
        const mode: ControlMode = body.mode === "takeover" ? "takeover" : "view-only";
        service.setControlMode(mode);
        return sendJson(res, 200, { ok: true, controlMode: mode });
      }

      if (path === `${PREFIX}/api/quality` && req.method === "POST") {
        const body = await readJsonBody(req);
        const preset = normalizeQualityPreset(body.preset ?? body.mode, "balanced");
        const profile = await service.setQualityPreset(preset);
        return sendJson(res, 200, { ok: true, qualityPreset: preset, qualityProfile: profile, state: service.getState() });
      }

      if (path === `${PREFIX}/api/audio` && req.method === "POST") {
        const body = await readJsonBody(req);
        const mode = normalizeAudioOutputMode(body.mode, service.getAudioMode());
        const applied = await service.setAudioMode(mode);
        return sendJson(res, 200, { ok: true, audioMode: applied, state: service.getState() });
      }

      if (path === `${PREFIX}/api/display` && req.method === "POST") {
        const body = await readJsonBody(req);
        const displayId = Number(body.displayId ?? 0);
        await service.setActiveDisplay(Number.isInteger(displayId) && displayId >= 0 ? displayId : 0);
        return sendJson(res, 200, { ok: true, activeDisplayId: service.getState().activeDisplayId });
      }

      if (path === `${PREFIX}/api/screenshot.png` && req.method === "GET") {
        const dParam = url.searchParams.get("displayId");
        const shot = await service.capturePhoneScreenshot(dParam !== null ? Number(dParam) : undefined);
        const imgBuf = Buffer.from(shot.base64Data || shot.base64Png, "base64");
        res.writeHead(200, {
          "content-type": shot.mimeType || "image/png",
          "cache-control": "no-store",
          "content-length": imgBuf.byteLength,
        });
        res.end(imgBuf);
        return;
      }

      sendJson(res, 404, { error: { code: "not_found", message: `Unknown route: ${path}` } });
    } catch (err) {
      sendJson(res, 400, {
        error: { code: "request_failed", message: err instanceof Error ? err.message : String(err) },
      });
    }
  };

  const upgradeHandler = (req: http.IncomingMessage, socket: import("node:net").Socket, head: Buffer) => {
    const rejection = checkGuard(req);
    if (rejection !== undefined) {
      socket.end(`HTTP/1.1 ${rejection} ${STATUS_CODES[rejection] || "Rejected"}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit("connection", ws, req);
    });
  };

  const attachWebServer = (webServer: WebServerLike) => {
    disposers.push(webServer.register({ kind: "prefix", path: PREFIX, handler: handleHttp }));
    disposers.push(webServer.registerUpgrade({ path: WS_PATH, handler: upgradeHandler }));
    disposers.push(webServer.registerUpgrade({ path: WS_SCREEN_ALIAS, handler: upgradeHandler }));
  };

  if (typeof ctx.inject === "function") {
    ctx.inject(["connection"], (scoped) => {
      if (scoped.connection) injectedConnection = scoped.connection as ConnectionLike;
    });
    ctx.inject(["webServer"], (scoped) => {
      if (scoped.webServer) attachWebServer(scoped.webServer as WebServerLike);
    });
  } else {
    injectedConnection = ctx.get?.("connection") as ConnectionLike | undefined;
    const ws = ctx.get?.("webServer") as WebServerLike | undefined;
    if (ws) attachWebServer(ws);
  }

  const dispose = () => {
    service.off("state", broadcastState);
    service.off("frame", broadcastFrame);
    for (const ws of clients) {
      try {
        ws.close();
      } catch {
        // Ignore.
      }
    }
    clients.clear();
    wss.close();
    for (const d of disposers) {
      try {
        d();
      } catch {
        // Ignore.
      }
    }
    disposers.length = 0;
  };

  ctx.effect?.(() => dispose, "dsh-plugin-go-bridge-pc: web routes");
  return { handleHttp, dispose };
}
