import type http from "node:http";
import { STATUS_CODES } from "node:http";
import {
  encodeBinaryVideoFrame,
  type ControlMode,
  type QualityMode,
  type ScreenControlCommand,
  type ToolScopeMode,
  type VideoFramePacket,
} from "@dsh-go-bridge/core";
import { WebSocket, WebSocketServer } from "ws";
import type { PcBridgeController } from "./bridge-controller.js";

const PREFIX = "/dsh-go-bridge";
const WS_PATH = "/dsh-go-bridge/ws";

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
 * Mounts `/dsh-go-bridge/*` HTTP + WebSocket routes on PC `dsh web`.
 * Every route strictly checks `connection.requestRejection(req)` before handling.
 */
export function mountPcBridgeWebRoutes(
  ctx: {
    inject?: (deps: string[], cb: (scoped: Record<string, unknown>) => void) => void;
    get?: (name: string) => unknown;
    effect?: (cb: () => () => void, label?: string) => void;
  },
  controller: PcBridgeController
): { handleHttp: (req: http.IncomingMessage, res: http.ServerResponse) => Promise<void>; dispose: () => void } {
  const wss = new WebSocketServer({ noServer: true });
  const clients = new Set<WebSocket>();
  let lastConfigFrame: Buffer | null = null;
  let lastSnapshotFrame: Buffer | null = null;
  const disposers: Array<() => void> = [];

  const checkGuard = (req: http.IncomingMessage): number | undefined => {
    const conn = ctx.get?.("connection") as ConnectionLike | undefined;
    if (!conn || typeof conn.requestRejection !== "function") return 503;
    return conn.requestRejection(req);
  };

  const broadcastState = () => {
    const msg = JSON.stringify({ type: "state", state: controller.getState() });
    for (const ws of clients) {
      if (ws.readyState === WebSocket.OPEN) ws.send(msg);
    }
  };

  const broadcastFrame = (pkt: VideoFramePacket) => {
    const bin = encodeBinaryVideoFrame(pkt);
    if (pkt.kind === "scrcpy-config") {
      lastConfigFrame = bin;
      lastSnapshotFrame = null;
    } else if (pkt.kind === "snapshot") {
      lastSnapshotFrame = bin;
      lastConfigFrame = null;
    }
    for (const ws of clients) {
      // Backpressure guard: drop non-config delta frames if socket buffer is backed up
      if (ws.readyState === WebSocket.OPEN) {
        if (pkt.kind === "scrcpy-frame" && !pkt.keyframe && ws.bufferedAmount > 512 * 1024) continue;
        ws.send(bin);
      }
    }
  };

  controller.on("state", broadcastState);
  controller.on("frame", broadcastFrame);

  wss.on("connection", (ws) => {
    clients.add(ws);
    ws.send(JSON.stringify({ type: "state", state: controller.getState() }));
    if (lastConfigFrame) ws.send(lastConfigFrame);
    else if (lastSnapshotFrame) ws.send(lastSnapshotFrame);

    ws.on("message", async (raw, isBinary) => {
      if (isBinary) return;
      try {
        const msg = JSON.parse(raw.toString("utf8")) as {
          type?: string;
          command?: ScreenControlCommand;
          mode?: ControlMode;
        };
        if (msg.type === "control" && msg.command) {
          const result = await controller.sendScreenControl(msg.command);
          if (!result.ok) {
            ws.send(JSON.stringify({ type: "control-rejected", ...result }));
          }
        } else if (msg.type === "set-control-mode" && (msg.mode === "view-only" || msg.mode === "takeover")) {
          controller.setControlMode(msg.mode);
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
        return sendJson(res, 200, controller.getState());
      }

      if (path === `${PREFIX}/api/refresh-devices` && req.method === "POST") {
        let devices: unknown[] = [];
        try {
          devices = await controller.adb.listDevices(true);
        } catch {
          devices = [];
        }
        await controller.refreshPhoneSelfCheck();
        const displays = controller.getState().activeSerial ? await controller.refreshDisplays() : controller.getState().displays;
        return sendJson(res, 200, { devices, displays, state: controller.getState() });
      }

      if (path === `${PREFIX}/api/connect` && req.method === "POST") {
        const body = await readJsonBody(req);
        const serial = String(body.serial || "").trim();
        if (!serial) return sendJson(res, 400, { error: { code: "missing_serial", message: "Missing serial" } });
        const state = await controller.connectDevice(serial, typeof body.bridgePort === "number" ? body.bridgePort : undefined);
        return sendJson(res, 200, state);
      }

      if (path === `${PREFIX}/api/connect-direct` && req.method === "POST") {
        const body = await readJsonBody(req);
        const host = String(body.host || "").trim();
        if (!host) return sendJson(res, 400, { error: { code: "missing_host", message: "请输入手机 IP 或主机名" } });
        const port = typeof body.port === "number" && Number.isInteger(body.port) && body.port > 0 ? body.port : 3089;
        const code = typeof body.code === "string" && body.code.trim() ? body.code.trim() : undefined;
        const state = await controller.connectDirect(host, port, code);
        return sendJson(res, 200, state);
      }

      if (path === `${PREFIX}/api/quick-connect` && req.method === "POST") {
        const body = await readJsonBody(req);
        const input = String(body.input || "").trim();
        if (!input) return sendJson(res, 400, { error: { code: "missing_input", message: "请输入一次性配对码、连接口令或手机 IP" } });
        const state = await controller.quickConnect(input, typeof body.serial === "string" ? body.serial : undefined);
        return sendJson(res, 200, state);
      }

      if (path === `${PREFIX}/api/pair` && req.method === "POST") {
        const body = await readJsonBody(req);
        const state = await controller.pairWithCode(String(body.code || ""), typeof body.clientName === "string" ? body.clientName : undefined);
        return sendJson(res, 200, state);
      }

      if (path === `${PREFIX}/api/wireless-pair` && req.method === "POST") {
        const body = await readJsonBody(req);
        const pairOut = await controller.adb.pairWireless(String(body.pairAddress || ""), String(body.pairingCode || ""));
        let connectOut = "";
        if (typeof body.connectAddress === "string" && body.connectAddress.trim()) {
          connectOut = await controller.adb.connectEndpoint(body.connectAddress.trim());
          await controller.adb.listDevices(true);
        }
        return sendJson(res, 200, { ok: true, pairOut, connectOut, state: controller.getState() });
      }

      if (path === `${PREFIX}/api/usb-to-wireless` && req.method === "POST") {
        const body = await readJsonBody(req);
        const serial = String(body.serial || controller.getState().activeSerial || "").trim();
        if (!serial) return sendJson(res, 400, { error: { code: "missing_serial", message: "请先连接 USB 设备" } });
        const resTcp = await controller.adb.switchUsbToWireless(serial, typeof body.port === "number" ? body.port : 5555);
        await controller.adb.listDevices(true);
        return sendJson(res, 200, { ok: true, ...resTcp, state: controller.getState() });
      }

      if (path === `${PREFIX}/api/shizuku-tcpip` && req.method === "POST") {
        const body = await readJsonBody(req);
        const out = await controller.triggerPhoneShizukuWirelessAdb(typeof body.port === "number" ? body.port : 5555);
        return sendJson(res, out.ok ? 200 : 400, out);
      }

      if (path === `${PREFIX}/api/tool-scope` && req.method === "POST") {
        const body = await readJsonBody(req);
        const scope: ToolScopeMode = body.scope === "collaborate" ? "collaborate" : "phone-only";
        controller.setToolScope(scope);
        return sendJson(res, 200, { ok: true, toolScope: scope, state: controller.getState() });
      }

      if (path === `${PREFIX}/api/control-mode` && req.method === "POST") {
        const body = await readJsonBody(req);
        const mode: ControlMode = body.mode === "takeover" ? "takeover" : "view-only";
        controller.setControlMode(mode);
        return sendJson(res, 200, { ok: true, controlMode: mode });
      }

      if (path === `${PREFIX}/api/quality-mode` && req.method === "POST") {
        const body = await readJsonBody(req);
        const allowed: QualityMode[] = ["auto", "ultra", "balanced", "low-bandwidth", "snapshot"];
        const mode = allowed.includes(body.mode as QualityMode) ? (body.mode as QualityMode) : "auto";
        const streamState = controller.setQualityMode(mode);
        return sendJson(res, 200, { ok: true, streamState });
      }

      if (path === `${PREFIX}/api/display` && req.method === "POST") {
        const body = await readJsonBody(req);
        const displayId = Number(body.displayId ?? 0);
        await controller.setActiveDisplay(Number.isInteger(displayId) && displayId >= 0 ? displayId : 0);
        return sendJson(res, 200, { ok: true, activeDisplayId: controller.getState().activeDisplayId });
      }

      if (path === `${PREFIX}/api/launch-dsh-go` && req.method === "POST") {
        const serial = controller.getState().activeSerial;
        if (!serial) return sendJson(res, 400, { error: { code: "no_device", message: "未连接 ADB 设备" } });
        const out = await controller.adb.launchDshGo(serial);
        return sendJson(res, 200, { ok: true, output: out });
      }

      if (path === `${PREFIX}/api/unpair` && req.method === "POST") {
        const body = await readJsonBody(req);
        const state = await controller.unpairCurrent(
          body.revokeOnPhone !== false,
          typeof body.bridgeInstanceId === "string" ? body.bridgeInstanceId : undefined
        );
        return sendJson(res, 200, state);
      }

      if (path === `${PREFIX}/api/screenshot.png` && req.method === "GET") {
        const dParam = url.searchParams.get("displayId");
        const shot = await controller.capturePhoneScreenshot(dParam !== null ? Number(dParam) : undefined);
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

  const attachWebServer = (webServer: WebServerLike) => {
    disposers.push(webServer.register({ kind: "prefix", path: PREFIX, handler: handleHttp }));
    disposers.push(
      webServer.registerUpgrade({
        path: WS_PATH,
        handler: (req, socket, head) => {
          const rejection = checkGuard(req);
          if (rejection !== undefined) {
            socket.end(`HTTP/1.1 ${rejection} ${STATUS_CODES[rejection] || "Rejected"}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
            return;
          }
          wss.handleUpgrade(req, socket, head, (ws) => {
            wss.emit("connection", ws, req);
          });
        },
      })
    );
  };

  if (typeof ctx.inject === "function") {
    ctx.inject(["webServer"], (scoped) => {
      if (scoped.webServer) attachWebServer(scoped.webServer as WebServerLike);
    });
  } else {
    const ws = ctx.get?.("webServer") as WebServerLike | undefined;
    if (ws) attachWebServer(ws);
  }

  const dispose = () => {
    controller.off("state", broadcastState);
    controller.off("frame", broadcastFrame);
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
