import { execFile } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import http from "node:http";
import net from "node:net";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const MODULE_DIR = dirname(fileURLToPath(import.meta.url));
import { isAllowedLanOrLoopbackAddress, isLoopbackAddress } from "./adb-shizuku-check.js";
import {
  QUALITY_PROFILES,
  SCRCPY_SERVER_VERSION,
  ScrcpyAudioStreamParser,
  ScrcpyVideoStreamParser,
  align16,
  encodeBinaryVideoFrame,
  encodeScrcpyControlCommand,
  normalizeAudioMode,
  normalizeQualityPreset,
  resolveAudioCaptureProfile,
} from "./scrcpy-protocol.js";

const execFileAsync = promisify(execFile);
const WS_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
const REMOTE_SCRCPY_JAR = `/data/local/tmp/dsh-bridge-scrcpy-server-v${SCRCPY_SERVER_VERSION}.jar`;
const REMOTE_BRIDGE_JAR = "/data/local/tmp/dsh-scrcpy-tcp-bridge.jar";
const REMOTE_LOG_FILE = "/data/local/tmp/dsh-scrcpy-bridge.log";

function encodeWsFrame(opcode, payloadBuf) {
  const len = payloadBuf.byteLength;
  let header;
  if (len < 126) {
    header = Buffer.from([0x80 | opcode, len]);
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payloadBuf]);
}

function sendWsText(socket, obj) {
  if (socket.destroyed || !socket.writable) return;
  try {
    socket.write(encodeWsFrame(0x1, Buffer.from(JSON.stringify(obj), "utf8")));
  } catch {
    // Ignore write failure on closing socket.
  }
}

function sendWsBinary(socket, buf) {
  if (socket.destroyed || !socket.writable) return;
  try {
    socket.write(encodeWsFrame(0x2, buf));
  } catch {
    // Ignore write failure on closing socket.
  }
}

function closeWs(socket, code = 1000, reason = "") {
  if (socket.destroyed || !socket.writable) return;
  try {
    const reasonBuf = Buffer.from(reason, "utf8").subarray(0, 120);
    const payload = Buffer.alloc(2 + reasonBuf.byteLength);
    payload.writeUInt16BE(code, 0);
    reasonBuf.copy(payload, 2);
    socket.end(encodeWsFrame(0x8, payload));
  } catch {
    socket.destroy();
  }
}

function attachWsReader(socket, onText, onClose) {
  let buf = Buffer.alloc(0);
  socket.on("data", (chunk) => {
    buf = buf.length === 0 ? chunk : Buffer.concat([buf, chunk]);
    while (buf.length >= 2) {
      const b0 = buf[0];
      const b1 = buf[1];
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f;
      let offset = 2;
      if (len === 126) {
        if (buf.length < 4) return;
        len = buf.readUInt16BE(2);
        offset = 4;
      } else if (len === 127) {
        if (buf.length < 10) return;
        len = Number(buf.readBigUInt64BE(2));
        offset = 10;
      }
      const maskLen = masked ? 4 : 0;
      if (buf.length < offset + maskLen + len) return;
      const payload = Buffer.alloc(len);
      if (masked) {
        const mask = buf.subarray(offset, offset + 4);
        const raw = buf.subarray(offset + 4, offset + 4 + len);
        for (let i = 0; i < len; i++) payload[i] = raw[i] ^ mask[i & 3];
      } else {
        buf.subarray(offset, offset + len).copy(payload);
      }
      buf = buf.subarray(offset + maskLen + len);

      if (opcode === 0x8) {
        closeWs(socket, 1000);
        return;
      }
      if (opcode === 0x9) {
        if (!socket.destroyed && socket.writable) {
          socket.write(encodeWsFrame(0xa, payload));
        }
        continue;
      }
      if (opcode === 0x1) {
        onText(payload.toString("utf8"));
      }
    }
  });
  socket.on("close", onClose);
  socket.on("error", onClose);
}

function extractToken(req, url) {
  const auth = req.headers.authorization;
  if (typeof auth === "string" && auth.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  const q = url.searchParams.get("token");
  return q ? q.trim() : null;
}

function shellQuote(arg) {
  return `'${String(arg).replace(/'/g, "'\\''")}'`;
}

function extractShellText(result) {
  if (typeof result === "string") return result;
  if (result && typeof result === "object") {
    if (typeof result.stdout === "string") return result.stdout;
    if (Array.isArray(result.content)) {
      return result.content
        .filter((b) => b && b.type === "text" && typeof b.text === "string")
        .map((b) => b.text)
        .join("\n");
    }
    if (typeof result.text === "string") return result.text;
    if (typeof result.output === "string") return result.output;
  }
  return "";
}

function isAndroidShellDisabledOutput(text, result) {
  if (result && typeof result === "object" && result.errorCode === "disabled") return true;
  return /"errorCode"\s*:\s*"disabled"|android_shell.*disabled|Android Shell.*关闭/i.test(text || "");
}

function parseDumpsysDisplaysSimple(raw) {
  const list = [];
  const seen = new Set();
  const re = /DisplayInfo\{"([^"]*)"[^}]*?displayId\s+(\d+)[^}]*?real\s+(\d+)\s*x\s*(\d+)/g;
  let m;
  while ((m = re.exec(raw || "")) !== null) {
    const id = Number(m[2]);
    if (seen.has(id)) continue;
    seen.add(id);
    const name = m[1] || (id === 0 ? "主屏幕" : `屏幕 #${id}`);
    list.push({
      id,
      name: id === 0 ? "主屏幕" : name,
      width: Number(m[3]) || 1080,
      height: Number(m[4]) || 2400,
      isVirtual: id > 0,
      isDshBackground: /dsh/i.test(name),
    });
  }
  if (list.length === 0) {
    const wm = /(\d+)\s*x\s*(\d+)/.exec(raw || "");
    if (wm) {
      list.push({
        id: 0,
        name: "主屏幕",
        width: Number(wm[1]),
        height: Number(wm[2]),
        isVirtual: false,
        isDshBackground: false,
      });
    }
  }
  return list;
}

/**
 * Phone-hosted 60fps H.264 + 4-mode PCM audio + native touch streamer.
 *
 * Launches official `scrcpy-server v3.3.3` + `DshScrcpyTcpBridge` locally on the phone
 * (via `mcp__phone__android_shell` / `rish` / `su` / local `adb 127.0.0.1`), receives the
 * raw byte streams over loopback TCP (`127.0.0.1`), and pushes dsh-go-bridge binary frames
 * directly over an authenticated LAN WebSocket port (default `0.0.0.0:3092`, zero PC ADB!).
 */
export class PhoneLocalScrcpyStreamer {
  constructor({
    authStore,
    toolProxy,
    bindHost = "0.0.0.0",
    preferredPort = 3092,
    getAdbStatus,
    scrcpyJarPath,
    bridgeJarPath,
    cacheDir,
    shellRunner,
    launchBridgeOverride,
    heartbeatIntervalMs = 2000,
    idleStopDelayMs = 1500,
  } = {}) {
    this.authStore = authStore;
    this.toolProxy = toolProxy;
    this.bindHost = typeof bindHost === "string" && bindHost.trim() ? bindHost.trim() : "0.0.0.0";
    this.preferredPort = preferredPort;
    this.getAdbStatus = getAdbStatus || null;
    this.cacheDir =
      cacheDir ||
      join(process.env.DSH_HOME?.trim() || join(homedir(), ".dsh"), "dsh-go-bridge", "scrcpy");
    this.customScrcpyJarPath = scrcpyJarPath || null;
    this.customBridgeJarPath = bridgeJarPath || null;
    this.customShellRunner = shellRunner || null;
    this.launchBridgeOverride = launchBridgeOverride || null;
    this.heartbeatIntervalMs = heartbeatIntervalMs;
    this.idleStopDelayMs = idleStopDelayMs;

    this.server = null;
    this.port = null;
    /** Set<{ socket, clientId }> */
    this.viewers = new Set();

    // Active scrcpy session state
    this.tcpServer = null;
    this.tcpPort = null;
    this.sessionToken = null;
    this.sessionId = 0;
    this.videoTcp = null;
    this.audioTcp = null;
    this.controlTcp = null;
    this.videoParser = null;
    this.audioParser = null;

    this.quality = "balanced";
    this.audioMode = "phone-only";
    this.audioState = "off";
    this.audioError = null;
    this.audioFallbackVideoOnly = false;
    this.displayId = 0;
    this.width = 1080;
    this.height = 2400;
    this.running = false;
    this.streaming = false;
    this.startingPromise = null;
    this.activeRunnerName = null;
    this.lastError = null;
    this.lastConfigFrame = null;
    this.lastKeyframeFrame = null;
    this.heartbeatTimer = null;
    this.idleStopTimer = null;
    this.stagedSignature = null;
  }

  resolveBundledFile(filename) {
    const candidates = [
      join(this.cacheDir, filename),
      resolve(MODULE_DIR, "..", "resources", "scrcpy", filename),
      resolve(MODULE_DIR, "..", "..", "resources", "scrcpy", filename),
      resolve(MODULE_DIR, "..", "..", "..", "resources", "scrcpy", filename),
    ];
    return candidates.find((p) => existsSync(p)) || null;
  }

  getScrcpyJarPath() {
    if (this.customScrcpyJarPath && existsSync(this.customScrcpyJarPath)) return this.customScrcpyJarPath;
    return this.resolveBundledFile("scrcpy-server.jar");
  }

  getBridgeJarPath() {
    if (this.customBridgeJarPath && existsSync(this.customBridgeJarPath)) return this.customBridgeJarPath;
    return this.resolveBundledFile("dsh-scrcpy-tcp-bridge.jar");
  }

  stageUploadedBinaries({ scrcpyJarBase64, bridgeJarBase64 } = {}) {
    mkdirSync(this.cacheDir, { recursive: true });
    const saved = {};
    if (typeof scrcpyJarBase64 === "string" && scrcpyJarBase64.trim()) {
      const buf = Buffer.from(scrcpyJarBase64.trim(), "base64");
      const dst = join(this.cacheDir, "scrcpy-server.jar");
      writeFileSync(dst, buf);
      saved.scrcpyJarBytes = buf.byteLength;
    }
    if (typeof bridgeJarBase64 === "string" && bridgeJarBase64.trim()) {
      const buf = Buffer.from(bridgeJarBase64.trim(), "base64");
      const dst = join(this.cacheDir, "dsh-scrcpy-tcp-bridge.jar");
      writeFileSync(dst, buf);
      saved.bridgeJarBytes = buf.byteLength;
    }
    this.stagedSignature = null;
    return saved;
  }

  getStatus() {
    return {
      port: this.port,
      running: this.running,
      streaming: this.streaming,
      transport: "phone-lan-scrcpy",
      viewersCount: this.viewers.size,
      quality: this.quality,
      audioMode: this.audioMode,
      audioState: this.audioState,
      audioError: this.audioError,
      displayId: this.displayId,
      width: this.width,
      height: this.height,
      runner: this.activeRunnerName,
      binariesReady: Boolean(this.getScrcpyJarPath() && this.getBridgeJarPath()),
      lastError: this.lastError,
    };
  }

  async startServer() {
    if (this.server) return this.port;
    const srv = http.createServer((_req, res) => {
      const body = JSON.stringify({ ok: true, service: "dsh-go-bridge-screen-stream", ...this.getStatus() });
      res.writeHead(200, { "content-type": "application/json; charset=utf-8", "content-length": Buffer.byteLength(body) });
      res.end(body);
    });
    srv.on("upgrade", (req, socket, head) => {
      this.handleUpgrade(req, socket, head);
    });
    srv.on("error", () => {
      // Non-fatal server error guard.
    });

    const candidates =
      this.preferredPort === 0
        ? [0]
        : Array.from({ length: 8 }, (_, i) => this.preferredPort + i);

    for (const candidate of candidates) {
      try {
        await new Promise((resolveListen, rejectListen) => {
          const onErr = (err) => {
            srv.off("listening", onListen);
            rejectListen(err);
          };
          const onListen = () => {
            srv.off("error", onErr);
            resolveListen();
          };
          srv.once("error", onErr);
          srv.once("listening", onListen);
          srv.listen(candidate, this.bindHost);
        });
        const addr = srv.address();
        this.server = srv;
        this.port = typeof addr === "object" && addr ? addr.port : candidate;
        return this.port;
      } catch (err) {
        if (err?.code !== "EADDRINUSE") throw err;
      }
    }
    return null;
  }

  async stop() {
    this.clearIdleStopTimer();
    await this.stopStreamSession();
    for (const v of [...this.viewers]) {
      closeWs(v.socket, 1001, "Stream server stopping");
    }
    this.viewers.clear();
    if (this.server) {
      const srv = this.server;
      this.server = null;
      this.port = null;
      await new Promise((r) => srv.close(() => r()));
    }
  }

  kickClientIds(clientIds) {
    const idSet = new Set(clientIds);
    for (const v of [...this.viewers]) {
      if (idSet.has(v.clientId)) {
        closeWs(v.socket, 4401, "Authorization revoked");
        this.viewers.delete(v);
      }
    }
    if (this.viewers.size === 0 && this.running) {
      this.scheduleIdleStop();
    }
  }

  handleUpgrade(req, socket, _head) {
    const remoteAddr = req.socket?.remoteAddress;
    const allowed = isLoopbackAddress(this.bindHost)
      ? isLoopbackAddress(remoteAddr)
      : isAllowedLanOrLoopbackAddress(remoteAddr);
    if (!allowed) {
      socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
      return;
    }

    const url = new URL(req.url || "/", `http://127.0.0.1:${this.port || 3092}`);
    if (url.pathname !== "/bridge/v1/screen/ws" && url.pathname !== "/screen/ws") {
      socket.end("HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n");
      return;
    }

    const token = extractToken(req, url);
    const client = this.authStore?.verifyToken(token);
    if (!client) {
      socket.end("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
      return;
    }

    const wsKey = req.headers["sec-websocket-key"];
    if (typeof wsKey !== "string" || !wsKey) {
      socket.end("HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n");
      return;
    }

    const accept = createHash("sha1").update(wsKey + WS_GUID).digest("base64");
    socket.write(
      [
        "HTTP/1.1 101 Switching Protocols",
        "Upgrade: websocket",
        "Connection: Upgrade",
        `Sec-WebSocket-Accept: ${accept}`,
        "\r\n",
      ].join("\r\n")
    );
    socket.setNoDelay?.(true);

    this.clearIdleStopTimer();
    const viewer = { socket, clientId: client.clientId };
    this.viewers.add(viewer);

    sendWsText(socket, { type: "screen-status", ...this.getStatus() });
    if (this.lastConfigFrame) {
      sendWsBinary(socket, this.lastConfigFrame);
      if (this.lastKeyframeFrame) {
        sendWsBinary(socket, this.lastKeyframeFrame);
      }
    }

    const cleanup = () => {
      this.viewers.delete(viewer);
      if (this.viewers.size === 0 && this.running) {
        this.scheduleIdleStop();
      }
    };

    attachWsReader(
      socket,
      (rawText) => {
        void this.handleClientMessage(socket, rawText);
      },
      cleanup
    );
  }

  async handleClientMessage(socket, rawText) {
    let msg;
    try {
      msg = JSON.parse(rawText);
    } catch {
      return;
    }
    if (!msg || typeof msg !== "object") return;

    try {
      if (msg.type === "start") {
        const quality = normalizeQualityPreset(msg.quality, this.quality);
        const audioMode = normalizeAudioMode(msg.audioMode, this.audioMode);
        const displayId = Number.isInteger(msg.displayId) && msg.displayId >= 0 ? msg.displayId : this.displayId;
        const needRestart =
          !this.running ||
          quality !== this.quality ||
          displayId !== this.displayId ||
          audioMode !== this.audioMode;
        this.quality = quality;
        this.audioMode = audioMode;
        this.displayId = displayId;
        if (needRestart) {
          await this.startStreamSession();
        } else {
          sendWsText(socket, { type: "screen-status", ...this.getStatus() });
          if (this.lastConfigFrame) {
            sendWsBinary(socket, this.lastConfigFrame);
            if (this.lastKeyframeFrame) sendWsBinary(socket, this.lastKeyframeFrame);
          }
        }
        return;
      }

      if (msg.type === "set-quality") {
        const next = normalizeQualityPreset(msg.quality, this.quality);
        if (next !== this.quality) {
          this.quality = next;
          if (this.running) await this.startStreamSession();
          else this.broadcastStatus();
        }
        return;
      }

      if (msg.type === "set-audio-mode") {
        const next = normalizeAudioMode(msg.mode, this.audioMode);
        const prevProfile = resolveAudioCaptureProfile(this.audioMode);
        const nextProfile = resolveAudioCaptureProfile(next);
        const wasFallback = this.audioFallbackVideoOnly;
        this.audioMode = next;
        this.audioFallbackVideoOnly = false;
        const needsRestart =
          (wasFallback && nextProfile.enabled) ||
          prevProfile.enabled !== nextProfile.enabled ||
          (nextProfile.enabled && (prevProfile.source !== nextProfile.source || prevProfile.dup !== nextProfile.dup));
        if (!nextProfile.enabled) {
          this.audioState = "off";
          this.audioError = null;
        }
        if (needsRestart && this.running) {
          await this.startStreamSession();
        } else {
          this.broadcastStatus();
        }
        return;
      }

      if (msg.type === "set-display") {
        const nextId = Number.isInteger(msg.displayId) && msg.displayId >= 0 ? msg.displayId : 0;
        if (nextId !== this.displayId) {
          this.displayId = nextId;
          if (this.running) await this.startStreamSession();
          else this.broadcastStatus();
        }
        return;
      }

      if (msg.type === "request-keyframe") {
        if (this.lastConfigFrame && this.lastKeyframeFrame) {
          sendWsBinary(socket, this.lastConfigFrame);
          sendWsBinary(socket, this.lastKeyframeFrame);
        } else if (this.running) {
          await this.startStreamSession();
        }
        return;
      }

      if (msg.type === "control" && msg.command) {
        const ok = this.sendControlCommand(msg.command);
        if (!ok) {
          sendWsText(socket, { type: "control-rejected", code: "control_not_ready", message: "投屏控制通道尚未就绪" });
        }
        return;
      }

      if (msg.type === "stop") {
        await this.stopStreamSession();
        this.broadcastStatus();
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.lastError = message;
      sendWsText(socket, {
        type: "screen-error",
        code: err?.code || "stream_start_failed",
        message,
      });
      this.broadcastStatus();
    }
  }

  sendControlCommand(command) {
    if (!this.controlTcp || this.controlTcp.destroyed || !this.controlTcp.writable) {
      return false;
    }
    const packets = encodeScrcpyControlCommand(command, { width: this.width, height: this.height });
    if (packets.length === 0) return true;
    try {
      for (const pkt of packets) {
        this.controlTcp.write(pkt);
      }
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Execute a privileged shell command locally on the phone (ZERO PC ADB required).
   * Tries in order:
   *  1. Custom injected runner (tests)
   *  2. `dsh-Go` native `mcp__phone__android_shell` tool (Shizuku / self-ADB)
   *  3. Direct local `rish` / `su` binary
   *  4. Phone-local `adb -s 127.0.0.1:<port> shell`
   */
  async runLocalShell(command, timeoutMs = 8000) {
    if (this.customShellRunner) {
      this.activeRunnerName = "custom";
      return this.customShellRunner(command, timeoutMs);
    }

    const errors = [];

    // 1. dsh-Go native `mcp__phone__android_shell`
    if (this.toolProxy && typeof this.toolProxy.executeTool === "function") {
      const androidShellDef = this.toolProxy
        .listDefinitions?.()
        ?.find((d) => d.name === "mcp__phone__android_shell");
      if (androidShellDef) {
        try {
          const props = androidShellDef?.parameters?.properties || {};
          const argKey = "command" in props ? "command" : "cmd" in props ? "cmd" : "command";
          const out = await this.toolProxy.executeTool("mcp__phone__android_shell", { [argKey]: command });
          const text = extractShellText(out);
          if (!out?.isError && !isAndroidShellDisabledOutput(text, out)) {
            this.activeRunnerName = "dsh-android-shell";
            return text;
          }
          errors.push(`android_shell: ${text.slice(0, 140) || "disabled"}`);
        } catch (err) {
          errors.push(`android_shell: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
    }

    // 2. Local `rish` (Shizuku CLI) or `su`
    const binCandidates = [
      { name: "rish", bin: "/data/local/tmp/rish", args: ["-c", command] },
      { name: "rish", bin: "rish", args: ["-c", command] },
      { name: "su", bin: "su", args: ["-c", command] },
    ];
    for (const cand of binCandidates) {
      if (cand.bin.startsWith("/") && !existsSync(cand.bin)) continue;
      try {
        const { stdout } = await execFileAsync(cand.bin, cand.args, {
          encoding: "utf8",
          timeout: timeoutMs,
          killSignal: "SIGKILL",
          maxBuffer: 4 * 1024 * 1024,
        });
        this.activeRunnerName = cand.name;
        return stdout;
      } catch (err) {
        errors.push(`${cand.name}: ${err?.code || err?.message || "failed"}`);
      }
    }

    // 3. Phone-local loopback `adb` binary (`127.0.0.1:<5555|detectedPort>`)
    const adbStatus = this.getAdbStatus?.();
    const localPort = adbStatus?.port || 5555;
    try {
      await execFileAsync("adb", ["connect", `127.0.0.1:${localPort}`], {
        encoding: "utf8",
        timeout: 2500,
        killSignal: "SIGKILL",
      });
      const { stdout } = await execFileAsync("adb", ["-s", `127.0.0.1:${localPort}`, "shell", command], {
        encoding: "utf8",
        timeout: timeoutMs,
        killSignal: "SIGKILL",
        maxBuffer: 4 * 1024 * 1024,
      });
      this.activeRunnerName = `local-adb:${localPort}`;
      return stdout;
    } catch (err) {
      errors.push(`local-adb: ${err?.code || err?.message || "unavailable"}`);
    }

    const err = new Error(
      "手机端未启用本机 Shell 权限，无法本地拉起 scrcpy 直推。请在手机 dsh-Go「设置 → 手机操控 → 更多设置 → Android Shell」中开启 Shizuku 或自连 ADB（开启后可 60fps 脱离 PC ADB 直推）"
    );
    err.code = "shell_unavailable";
    err.details = errors;
    throw err;
  }

  async listDisplays() {
    try {
      const raw = await this.runLocalShell("dumpsys display | grep -E 'DisplayInfo\\{' || wm size", 5000);
      return parseDumpsysDisplaysSimple(raw);
    } catch {
      return [];
    }
  }

  async stageBinaryViaShell(localPath, remotePath) {
    const buf = readFileSync(localPath);
    const expectedSize = buf.byteLength;
    try {
      const checkOut = await this.runLocalShell(
        `[ -f ${shellQuote(remotePath)} ] && wc -c < ${shellQuote(remotePath)} || echo 0`,
        4000
      );
      const remoteSize = Number.parseInt(String(checkOut || "").trim().split(/\s+/)[0], 10);
      if (remoteSize === expectedSize) return;
    } catch {
      // Proceed to stage.
    }

    const tmpB64 = `${remotePath}.b64`;
    const b64 = buf.toString("base64");
    const chunkSize = 12_000;
    await this.runLocalShell(`rm -f ${shellQuote(tmpB64)} ${shellQuote(remotePath)}`, 4000);
    for (let i = 0; i < b64.length; i += chunkSize) {
      const slice = b64.slice(i, i + chunkSize);
      const op = i === 0 ? ">" : ">>";
      await this.runLocalShell(`printf '%s' ${shellQuote(slice)} ${op} ${shellQuote(tmpB64)}`, 5000);
    }
    await this.runLocalShell(
      `base64 -d ${shellQuote(tmpB64)} > ${shellQuote(remotePath)} && rm -f ${shellQuote(tmpB64)} && chmod 644 ${shellQuote(remotePath)}`,
      6000
    );
  }

  async ensureBinariesStaged() {
    const scrcpyJar = this.getScrcpyJarPath();
    const bridgeJar = this.getBridgeJarPath();
    if (!scrcpyJar || !bridgeJar) {
      const err = new Error("手机端缺少 scrcpy-server.jar 或 dsh-scrcpy-tcp-bridge.jar 资源文件");
      err.code = "binaries_missing";
      throw err;
    }
    const sig = `${statSync(scrcpyJar).size}:${statSync(bridgeJar).size}`;
    if (this.stagedSignature === sig) return;
    await this.stageBinaryViaShell(scrcpyJar, REMOTE_SCRCPY_JAR);
    await this.stageBinaryViaShell(bridgeJar, REMOTE_BRIDGE_JAR);
    this.stagedSignature = sig;
  }

  async startStreamSession() {
    if (this.startingPromise) {
      await this.startingPromise.catch(() => {});
    }
    const run = this._startStreamSessionInner().finally(() => {
      if (this.startingPromise === run) this.startingPromise = null;
    });
    this.startingPromise = run;
    return run;
  }

  async _startStreamSessionInner() {
    await this.stopStreamSession();
    const mySessionId = ++this.sessionId;
    this.running = true;
    this.streaming = false;
    this.lastError = null;
    this.lastConfigFrame = null;
    this.lastKeyframeFrame = null;

    const profile = QUALITY_PROFILES[this.quality] || QUALITY_PROFILES.balanced;
    const audioProfile = resolveAudioCaptureProfile(this.audioMode);
    const wantAudio = audioProfile.enabled && !this.audioFallbackVideoOnly;
    if (wantAudio) {
      this.audioState = "starting";
      this.audioError = null;
    } else if (!audioProfile.enabled) {
      this.audioState = "off";
      this.audioError = null;
    }
    this.broadcastStatus();

    const token = randomBytes(16).toString("hex");
    // 31-bit positive hex scid (top bit 0 so scrcpy's Integer.parseInt(scid, 16) is always positive)
    const scidBuf = randomBytes(4);
    scidBuf[0] = scidBuf[0] & 0x7f;
    if (scidBuf.readUInt32BE(0) === 0) scidBuf[3] = 1;
    const scidHex = scidBuf.toString("hex");
    this.sessionToken = token;

    let videoReadyResolve;
    let videoReadyReject;
    const videoReadyPromise = new Promise((res, rej) => {
      videoReadyResolve = res;
      videoReadyReject = rej;
    });

    const tcpSrv = net.createServer((sock) => {
      sock.setNoDelay(true);
      sock.on("error", () => {});
      let headerDone = false;
      let role = "";
      let leftover = Buffer.alloc(0);

      sock.on("data", (chunk) => {
        if (this.sessionId !== mySessionId) {
          sock.destroy();
          return;
        }
        if (!headerDone) {
          leftover = leftover.length === 0 ? chunk : Buffer.concat([leftover, chunk]);
          const nl = leftover.indexOf(0x0a);
          if (nl === -1) {
            if (leftover.length > 256) sock.destroy();
            return;
          }
          const line = leftover.subarray(0, nl).toString("ascii").trim();
          const rest = leftover.subarray(nl + 1);
          leftover = Buffer.alloc(0);
          headerDone = true;

          const parts = line.split(/\s+/);
          if (parts.length !== 3 || parts[0] !== "DSH_SCRCPY_V1" || parts[1] !== token) {
            sock.destroy();
            return;
          }
          role = parts[2];
          this.attachBridgeSocket(mySessionId, role, sock, rest, videoReadyResolve, videoReadyReject);
          return;
        }
        this.handleBridgeSocketData(mySessionId, role, chunk);
      });

      sock.on("close", () => {
        if (this.sessionId !== mySessionId) return;
        if (role === "video" && this.videoTcp === sock) {
          this.streaming = false;
          this.videoTcp = null;
          this.broadcastStatus();
        } else if (role === "audio" && this.audioTcp === sock) {
          this.audioTcp = null;
        } else if (role === "control" && this.controlTcp === sock) {
          this.controlTcp = null;
        }
      });
    });

    tcpSrv.on("error", () => {});
    await new Promise((res, rej) => {
      tcpSrv.once("error", rej);
      tcpSrv.listen(0, "127.0.0.1", () => {
        tcpSrv.off("error", rej);
        res();
      });
    });
    const addr = tcpSrv.address();
    this.tcpServer = tcpSrv;
    this.tcpPort = typeof addr === "object" && addr ? addr.port : 0;

    const scrcpyArgs = [
      SCRCPY_SERVER_VERSION,
      `scid=${scidHex}`,
      "tunnel_forward=true",
      "send_dummy_byte=true",
      "send_device_meta=false",
      "send_codec_meta=true",
      "send_frame_meta=true",
      "video=true",
      "video_codec=h264",
      `max_fps=${profile.maxFps}`,
      `max_size=${align16(profile.maxSize)}`,
      `video_bit_rate=${profile.bitRate}`,
      `display_id=${this.displayId}`,
      "control=true",
      "power_off_on_close=false",
      "stay_awake=false",
      "cleanup=false",
      `audio=${wantAudio ? "true" : "false"}`,
    ];
    if (wantAudio) {
      scrcpyArgs.push("audio_codec=raw", `audio_source=${audioProfile.source}`);
      if (audioProfile.dup) scrcpyArgs.push("audio_dup=true");
    }

    const launchTimer = setTimeout(() => {
      videoReadyReject(new Error("等待手机本地 scrcpy 视频流超时（8 秒未收到视频头）"));
    }, 8000);
    launchTimer.unref?.();

    try {
      if (this.launchBridgeOverride) {
        await this.launchBridgeOverride({
          tcpPort: this.tcpPort,
          token,
          scidHex,
          hasAudio: wantAudio,
          hasControl: true,
          scrcpyArgs,
        });
      } else {
        await this.ensureBinariesStaged();
        const bridgeCmdArgs = [
          String(this.tcpPort),
          token,
          scidHex,
          wantAudio ? "1" : "0",
          "1",
          ...scrcpyArgs,
        ]
          .map(shellQuote)
          .join(" ");
        const launchCmd = [
          `CLASSPATH=${REMOTE_SCRCPY_JAR}:${REMOTE_BRIDGE_JAR}`,
          `nohup app_process / DshScrcpyTcpBridge ${bridgeCmdArgs}`,
          `>${REMOTE_LOG_FILE} 2>&1 </dev/null & echo $!`,
        ].join(" ");
        await this.runLocalShell(launchCmd, 6000);
      }

      await videoReadyPromise;
      clearTimeout(launchTimer);
      if (this.sessionId !== mySessionId) return;

      this.streaming = true;
      this.startHeartbeatLoop();
      this.broadcastStatus();
    } catch (err) {
      clearTimeout(launchTimer);
      if (wantAudio && this.sessionId === mySessionId && this.running && err?.code !== "shell_unavailable") {
        this.audioFallbackVideoOnly = true;
        this.audioState = "unsupported";
        this.audioError = "当前手机暂不支持此音频采集模式，已自动切回纯画面 60fps 投屏";
        await this._startStreamSessionInner();
        return;
      }
      await this.stopStreamSession();
      this.lastError = err instanceof Error ? err.message : String(err);
      this.broadcastStatus();
      throw err;
    }
  }

  attachBridgeSocket(sessionId, role, sock, initialData, videoReadyResolve, videoReadyReject) {
    if (this.sessionId !== sessionId) {
      sock.destroy();
      return;
    }
    if (role === "video") {
      this.videoTcp = sock;
      this.videoParser = new ScrcpyVideoStreamParser({
        displayId: this.displayId,
        onMeta: ({ width, height }) => {
          this.width = width;
          this.height = height;
          videoReadyResolve();
        },
        onPacket: (pkt) => {
          const bin = encodeBinaryVideoFrame(pkt);
          if (pkt.kind === "scrcpy-config") {
            this.lastConfigFrame = bin;
            this.lastKeyframeFrame = null;
          } else if (pkt.kind === "scrcpy-frame" && pkt.keyframe) {
            this.lastKeyframeFrame = bin;
          }
          this.broadcastBinary(bin, pkt.kind === "scrcpy-frame" && !pkt.keyframe);
        },
      });
      if (initialData.length > 0) {
        try {
          this.videoParser.push(initialData);
        } catch (err) {
          videoReadyReject(err);
        }
      }
      return;
    }

    if (role === "audio") {
      this.audioTcp = sock;
      this.audioParser = new ScrcpyAudioStreamParser({
        onMeta: () => {
          this.audioState = "streaming";
          this.audioError = null;
          this.broadcastStatus();
        },
        onDisabled: (reason) => {
          this.audioState = "unsupported";
          this.audioError = `当前手机不支持此音频采集模式 (${reason})`;
          this.broadcastStatus();
        },
        onPacket: (pkt) => {
          const audioProfile = resolveAudioCaptureProfile(this.audioMode);
          if (!audioProfile.forwardToPc) return;
          const bin = encodeBinaryVideoFrame(pkt);
          this.broadcastBinary(bin, true);
        },
      });
      if (initialData.length > 0) {
        try {
          this.audioParser.push(initialData);
        } catch {
          // Non-fatal audio parse error.
        }
      }
      return;
    }

    if (role === "control") {
      this.controlTcp = sock;
      return;
    }

    sock.destroy();
  }

  handleBridgeSocketData(sessionId, role, chunk) {
    if (this.sessionId !== sessionId) return;
    if (role === "video" && this.videoParser) {
      try {
        this.videoParser.push(chunk);
      } catch {
        // Ignore corrupt frame tail on disconnect.
      }
    } else if (role === "audio" && this.audioParser) {
      try {
        this.audioParser.push(chunk);
      } catch {
        // Ignore corrupt audio tail.
      }
    }
  }

  broadcastBinary(bin, droppable = false) {
    for (const v of this.viewers) {
      if (v.socket.destroyed || !v.socket.writable) continue;
      if (droppable && v.socket.writableLength > 512 * 1024) continue;
      sendWsBinary(v.socket, bin);
    }
  }

  broadcastStatus() {
    const payload = { type: "screen-status", ...this.getStatus() };
    for (const v of this.viewers) {
      sendWsText(v.socket, payload);
    }
  }

  startHeartbeatLoop() {
    this.stopHeartbeatLoop();
    const hb = encodeBinaryVideoFrame({ kind: "heartbeat", displayId: this.displayId });
    this.heartbeatTimer = setInterval(() => {
      if (!this.streaming || this.viewers.size === 0) return;
      this.broadcastBinary(hb, true);
    }, this.heartbeatIntervalMs);
    this.heartbeatTimer.unref?.();
  }

  stopHeartbeatLoop() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  scheduleIdleStop() {
    this.clearIdleStopTimer();
    this.idleStopTimer = setTimeout(() => {
      this.idleStopTimer = null;
      if (this.viewers.size === 0 && this.running) {
        void this.stopStreamSession();
      }
    }, this.idleStopDelayMs);
    this.idleStopTimer.unref?.();
  }

  clearIdleStopTimer() {
    if (this.idleStopTimer) {
      clearTimeout(this.idleStopTimer);
      this.idleStopTimer = null;
    }
  }

  async stopStreamSession() {
    this.sessionId += 1;
    this.running = false;
    this.streaming = false;
    this.sessionToken = null;
    this.stopHeartbeatLoop();
    this.videoParser = null;
    this.audioParser = null;
    this.lastConfigFrame = null;
    this.lastKeyframeFrame = null;

    for (const sock of [this.videoTcp, this.audioTcp, this.controlTcp]) {
      if (sock) {
        try {
          sock.destroy();
        } catch {
          // Ignore.
        }
      }
    }
    this.videoTcp = null;
    this.audioTcp = null;
    this.controlTcp = null;

    if (this.tcpServer) {
      const srv = this.tcpServer;
      this.tcpServer = null;
      this.tcpPort = null;
      await new Promise((r) => srv.close(() => r()));
    }
  }
}
