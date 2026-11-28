import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { EventEmitter } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { runAdbShizukuSelfCheck } from "../lib/adb-shizuku-check.js";
import { PhoneBridgeServer } from "../lib/bridge-server.js";
import { dshCookieName, installLoopbackProxyGuardHook, signDshSessionCookie } from "../lib/dsh-cookie.js";
import { apply } from "../lib/index.js";
import {
  AnnexBNalSplitter,
  computeAlignedSize,
  encodeBinaryVideoFrame,
  ShizukuScreenStreamer,
} from "../lib/shizuku-screen-streamer.js";

function dispatchInProcessHttp(bridgeServer, method, path, { body, headers = {}, remoteAddress = "127.0.0.1" } = {}) {
  const req = new EventEmitter();
  req.method = method;
  req.url = path;
  req.headers = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  req.socket = { remoteAddress };
  req.destroy = () => {};

  const chunks = [];
  let statusCode = 200;
  let responseHeaders = {};
  let finished;
  const done = new Promise((resolve) => {
    finished = resolve;
  });

  const res = {
    headersSent: false,
    writableEnded: false,
    writeHead(code, hdrs = {}) {
      statusCode = code;
      responseHeaders = Object.fromEntries(Object.entries(hdrs).map(([k, v]) => [k.toLowerCase(), v]));
      res.headersSent = true;
    },
    write(chunk) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), "utf8"));
    },
    end(chunk) {
      if (chunk !== undefined) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), "utf8"));
      }
      res.writableEnded = true;
      const rawBuf = Buffer.concat(chunks);
      const ctype = String(responseHeaders["content-type"] || "");
      let data = {};
      if (ctype.includes("application/json") || (!ctype && rawBuf.length > 0)) {
        const text = rawBuf.toString("utf8");
        try {
          data = text ? JSON.parse(text) : {};
        } catch {
          data = text;
        }
      }
      finished({ status: statusCode, headers: responseHeaders, raw: rawBuf, data });
    },
  };

  queueMicrotask(() => {
    if (body !== undefined) {
      req.emit("data", Buffer.from(JSON.stringify(body), "utf8"));
    }
    req.emit("end");
  });

  void bridgeServer.handleHttp(req, res);
  return done;
}

/** Lightweight in-process RFC 6455 receiver socket for testing BridgeServer.handleUpgrade without TCP sockets. */
function createMockWsSocket() {
  const sock = new EventEmitter();
  sock.writable = true;
  sock.destroyed = false;
  const frames = [];
  let handshakeSeen = false;

  const parseServerFrame = (buf) => {
    if (typeof buf === "string") {
      if (buf.startsWith("HTTP/1.1 101")) handshakeSeen = true;
      return;
    }
    if (!Buffer.isBuffer(buf) || buf.length < 2) return;
    const opcode = buf[0] & 0x0f;
    let len = buf[1] & 0x7f;
    let offset = 2;
    if (len === 126) {
      len = buf.readUInt16BE(2);
      offset = 4;
    } else if (len === 127) {
      len = Number(buf.readBigUInt64BE(2));
      offset = 10;
    }
    const payload = buf.subarray(offset, offset + len);
    if (opcode === 0x1) {
      frames.push({ opcode, json: JSON.parse(payload.toString("utf8")) });
    } else if (opcode === 0x2) {
      frames.push({ opcode, binary: Buffer.from(payload) });
    } else if (opcode === 0x8) {
      const code = payload.length >= 2 ? payload.readUInt16BE(0) : 1005;
      frames.push({ opcode, closeCode: code });
    }
  };

  sock.write = (chunk) => {
    parseServerFrame(chunk);
    return true;
  };
  sock.end = (chunk) => {
    if (chunk) parseServerFrame(chunk);
    sock.writable = false;
    sock.destroyed = true;
    sock.emit("close");
  };
  sock.destroy = () => {
    sock.writable = false;
    sock.destroyed = true;
    sock.emit("close");
  };

  /** Simulate a masked client text frame arriving on the server socket. */
  const sendClientJson = (obj) => {
    const payload = Buffer.from(JSON.stringify(obj), "utf8");
    const mask = Buffer.from([0x11, 0x22, 0x33, 0x44]);
    const header =
      payload.length < 126
        ? Buffer.from([0x81, 0x80 | payload.length])
        : Buffer.from([0x81, 0x80 | 126, (payload.length >> 8) & 0xff, payload.length & 0xff]);
    const masked = Buffer.alloc(payload.length);
    for (let i = 0; i < payload.length; i++) masked[i] = payload[i] ^ mask[i & 3];
    sock.emit("data", Buffer.concat([header, mask, masked]));
  };

  return { sock, frames, hasHandshake: () => handshakeSeen, sendClientJson };
}

test("AnnexBNalSplitter splits 3/4-byte start codes, caches SPS+PPS, emits IDR and P-frames, and encodes 14-byte header", () => {
  const splitter = new AnnexBNalSplitter({ width: 576, height: 1280, displayId: 2 });
  const packets = [];
  splitter.on("packet", (p) => packets.push(p));

  const sps = Buffer.from([0x00, 0x00, 0x01, 0x67, 0x42, 0xc0, 0x1e]); // 3-byte start code, NAL type 7
  const pps = Buffer.from([0x00, 0x00, 0x00, 0x01, 0x68, 0xce, 0x3c, 0x80]); // 4-byte start code, NAL type 8
  const idr = Buffer.from([0x00, 0x00, 0x01, 0x65, 0x88, 0x84, 0x21]); // 3-byte start code, NAL type 5
  const pFrame = Buffer.from([0x00, 0x00, 0x00, 0x01, 0x41, 0x9a, 0x01]); // 4-byte start code, NAL type 1

  const combined = Buffer.concat([sps, pps, idr, pFrame]);
  // Push across odd byte splits to verify chunk boundary handling
  splitter.push(combined.subarray(0, 5));
  splitter.push(combined.subarray(5, 13));
  splitter.push(combined.subarray(13));
  const flushed = splitter.flush();

  assert.equal(flushed.length, 1);
  assert.equal(packets.length, 3);

  assert.equal(packets[0].kind, "scrcpy-config");
  assert.equal(packets[0].width, 576);
  assert.equal(packets[0].height, 1280);
  assert.equal(packets[0].displayId, 2);
  // Both SPS and PPS normalized with 4-byte start codes
  assert.deepEqual(
    packets[0].data,
    Buffer.from([0, 0, 0, 1, 0x67, 0x42, 0xc0, 0x1e, 0, 0, 0, 1, 0x68, 0xce, 0x3c, 0x80])
  );

  assert.equal(packets[1].kind, "scrcpy-frame");
  assert.equal(packets[1].keyframe, true);
  assert.deepEqual(packets[1].data, Buffer.from([0, 0, 0, 1, 0x65, 0x88, 0x84, 0x21]));

  assert.equal(packets[2].kind, "scrcpy-frame");
  assert.equal(packets[2].keyframe, false);
  assert.deepEqual(packets[2].data, Buffer.from([0, 0, 0, 1, 0x41, 0x9a, 0x01]));

  const cfgBin = encodeBinaryVideoFrame(packets[0]);
  assert.equal(cfgBin[0], 1);
  assert.equal(cfgBin.readUInt32BE(1), 576);
  assert.equal(cfgBin.readUInt32BE(5), 1280);
  assert.equal(cfgBin.readUInt32BE(9), 2);
  assert.equal(cfgBin[13], 0);
  assert.deepEqual(cfgBin.subarray(14), packets[0].data);

  const idrBin = encodeBinaryVideoFrame(packets[1]);
  assert.equal(idrBin[0], 2);
  assert.equal(idrBin.readUInt32BE(9), 2);
  assert.equal(idrBin[13], 1);
});

test("computeAlignedSize rounds down to multiples of 16 with min 160", () => {
  assert.deepEqual(computeAlignedSize(1440, 3200, 1280), { width: 576, height: 1280 });
  assert.deepEqual(computeAlignedSize(1080, 2340, 960), { width: 432, height: 960 });
  assert.deepEqual(computeAlignedSize(1080, 2400, 640), { width: 288, height: 640 });
  assert.deepEqual(computeAlignedSize(120, 150, 960), { width: 160, height: 160 });
});

test("ShizukuScreenStreamer supports H.264 stream, snapshot fallback, L2 gestures, and L3 tool fallback", async () => {
  const rishLines = [];
  const spawnCalls = [];
  let fakeVideoProc = null;

  const fakeSpawn = (bin, args) => {
    spawnCalls.push({ bin, args });
    const proc = new EventEmitter();
    proc.killed = false;
    proc.kill = () => {
      proc.killed = true;
    };
    if (args[0] === "-c") {
      proc.stdout = new EventEmitter();
      proc.stderr = new EventEmitter();
      fakeVideoProc = proc;
    } else {
      proc.stdin = {
        destroyed: false,
        write: (line) => rishLines.push(line.trim()),
        end: () => {
          proc.stdin.destroyed = true;
        },
      };
      proc.stderr = new EventEmitter();
    }
    return proc;
  };

  const fakeExecFile = async (_bin, args) => {
    if (args[1] === "wm size") return { stdout: "Physical size: 1080x2400\n" };
    if (args[1].startsWith("screencap")) {
      const png = Buffer.alloc(24);
      png.write("\x89PNG\r\n\x1a\n", 0, "binary");
      png.writeUInt32BE(1080, 16);
      png.writeUInt32BE(2400, 20);
      return { stdout: png };
    }
    return { stdout: "" };
  };

  const toolCalls = [];
  const mockToolProxy = {
    listDefinitions: () => [
      { name: "mcp__phone__screen" },
      { name: "mcp__phone__tap_xy" },
      { name: "mcp__phone__swipe" },
      { name: "mcp__phone__key" },
      { name: "mcp__phone__type" },
    ],
    executeTool: async (name, args) => {
      toolCalls.push({ name, args });
      if (name === "mcp__phone__screen") {
        const png = Buffer.alloc(24);
        png.write("\x89PNG\r\n\x1a\n", 0, "binary");
        png.writeUInt32BE(720, 16);
        png.writeUInt32BE(1600, 20);
        return { ok: true, blocks: [{ type: "image", mimeType: "image/png", data: png.toString("base64") }] };
      }
      return { ok: true, value: { ok: true } };
    },
  };

  // L2 streamer with rish available
  let useRish = true;
  const streamer = new ShizukuScreenStreamer({
    toolProxy: mockToolProxy,
    findRish: () => (useRish ? "/data/local/tmp/rish" : null),
    spawnFn: fakeSpawn,
    execFileFn: fakeExecFile,
    snapshotIntervalMs: 5000,
  });

  const frames = [];
  const statuses = [];
  streamer.on("frame", (buf) => frames.push(buf));
  streamer.on("status", (st) => statuses.push(st));

  await streamer.start();
  assert.equal(statuses[0].transport, "shizuku-h264");
  assert.equal(statuses[0].width, 432);
  assert.equal(statuses[0].height, 960);
  assert.ok(spawnCalls[0].args[1].includes("--size=432x960 --bit-rate=2000000"));

  // Push SPS+PPS+IDR through fake screenrecord stdout
  fakeVideoProc.stdout.emit(
    "data",
    Buffer.from([0, 0, 0, 1, 0x67, 0x42, 0x00, 0, 0, 0, 1, 0x68, 0xce, 0, 0, 0, 1, 0x65, 0x88, 0x00])
  );
  fakeVideoProc.stdout.emit("data", Buffer.from([0, 0, 0, 1, 0x41, 0x9a]));
  assert.equal(frames.length, 2); // config + IDR (P-frame waits for next start code or flush)
  assert.equal(frames[0][0], 1);
  assert.equal(frames[1][0], 2);
  assert.equal(frames[1][13], 1);

  // L2 gestures: short tap, long press, drag swipe, scroll, key, non-ASCII text, screen-power, displayId>0
  await streamer.sendControl({ type: "touch-down", pointerId: 1, x: 216, y: 480, width: 432, height: 960 });
  await streamer.sendControl({ type: "touch-up", pointerId: 1, x: 218, y: 482, width: 432, height: 960 });
  assert.equal(rishLines.at(-1), "input tap 545 1205");

  // Long press (>=450ms, dist < 12px)
  const realNow = Date.now;
  let fakeNow = 10_000;
  Date.now = () => fakeNow;
  try {
    await streamer.sendControl({ type: "touch-down", pointerId: 2, x: 100, y: 200, width: 1080, height: 2400 });
    fakeNow += 520;
    await streamer.sendControl({ type: "touch-up", pointerId: 2, x: 102, y: 201, width: 1080, height: 2400 });
    assert.equal(rishLines.at(-1), "input swipe 100 200 102 201 600");

    // Drag swipe (dist >= 12px)
    await streamer.sendControl({ type: "touch-down", pointerId: 3, x: 100, y: 800, width: 1080, height: 2400 });
    fakeNow += 240;
    await streamer.sendControl({ type: "touch-up", pointerId: 3, x: 100, y: 300, width: 1080, height: 2400 });
    assert.equal(rishLines.at(-1), "input swipe 100 800 100 300 240");
  } finally {
    Date.now = realNow;
  }

  await streamer.sendControl({ type: "key", keyCode: 4 });
  assert.equal(rishLines.at(-1), "input keyevent 4");

  await streamer.sendControl({ type: "screen-power", on: false });
  assert.equal(rishLines.at(-1), "input keyevent KEYCODE_POWER");

  await streamer.sendControl({ type: "text", text: "hello world" });
  assert.equal(rishLines.at(-1), "input text 'hello%sworld'");

  await streamer.sendControl({ type: "text", text: "你好世界" });
  assert.equal(toolCalls.at(-1).name, "mcp__phone__type");
  assert.equal(toolCalls.at(-1).args.text, "你好世界");

  // DisplayId > 0 uses `input -d <id>`
  await streamer.setDisplay(3);
  await streamer.sendControl({ type: "key", keyCode: 3 });
  assert.equal(rishLines.at(-1), "input -d 3 keyevent 3");

  await streamer.stop();

  // L3 fallback when rish is unavailable -> honestly reports phone-tool-snapshot
  useRish = false;
  await streamer.start();
  assert.equal(streamer.getStatus().transport, "phone-tool-snapshot");
  const snapPng = await streamer.captureSnapshotPng(0);
  assert.equal(snapPng.readUInt32BE(16), 720);

  await streamer.sendControl({ type: "touch-down", pointerId: 7, x: 300, y: 400, width: 1080, height: 2400 });
  await streamer.sendControl({ type: "touch-up", pointerId: 7, x: 302, y: 401, width: 1080, height: 2400 });
  assert.equal(toolCalls.at(-1).name, "mcp__phone__tap_xy");
  assert.deepEqual(toolCalls.at(-1).args, { x: 302, y: 401, displayId: 3 });

  await streamer.sendControl({ type: "key", keyCode: 4 });
  assert.equal(toolCalls.at(-1).name, "mcp__phone__key");
  await streamer.stop();
});

test("phone plugin: 0.0.0.0 strict Bearer auth, pairing, LLM routes, screen routes, and WS 4401 revocation", async () => {
  const dir = mkdtempSync(join(tmpdir(), "dsh-phone-plugin-"));
  const secretBytes = randomBytes(32);
  const secretB64 = secretBytes.toString("base64url");

  const fakePng = Buffer.alloc(24);
  fakePng.write("\x89PNG\r\n\x1a\n", 0, "binary");
  fakePng.writeUInt32BE(1080, 16);
  fakePng.writeUInt32BE(2400, 20);

  const mockTools = [
    {
      name: "mcp__phone__screen",
      description: "Read current phone screen",
      parameters: { detail: { type: "boolean", required: false } },
      output: {
        render: (_args, val) => [
          { type: "text", text: `Screen: ${val.title}` },
          { type: "image", mimeType: "image/png", data: fakePng.toString("base64") },
        ],
      },
      isConcurrencySafe: () => false,
      execute: async (args) => ({ title: args.detail ? "Detailed Home" : "Home" }),
    },
    {
      name: "mcp__phone__tap",
      description: "Tap phone screen",
      parameters: { x: { type: "number", required: true }, y: { type: "number", required: true } },
      execute: async (args) => ({ tapped: true, x: args.x, y: args.y }),
    },
    {
      name: "mcp__phone__handoff",
      description: "Ask user to take over manually",
      parameters: { reason: { type: "string", required: true } },
      execute: async (args) => ({ handedOff: true, reason: args.reason }),
    },
  ];

  const mockConnection = {
    requestRejection: (req) => (req.headers.cookie ? undefined : 401),
  };

  const nativePanels = new Map();
  const nativeStrips = new Map();
  const mockDshGo = {
    panel: (id, def) => {
      nativePanels.set(id, def);
      return { notify: () => {} };
    },
    strip: (id, fn) => {
      nativeStrips.set(id, fn);
      return { notify: () => {} };
    },
  };

  const mockLlm = {
    listProviders: () => [{ id: "deepseek", name: "DeepSeek" }],
    listModels: async () => [{ id: "deepseek-chat", name: "DeepSeek Chat" }],
    async *stream(opts) {
      yield { type: "reasoning-delta", index: 0, text: `Thinking for ${opts.model}` };
      yield { type: "text-delta", index: 1, text: "Hello from phone LLM" };
      yield { type: "finish", reason: { kind: "stop" } };
    },
  };

  const services = new Map([
    ["tools", { definitions: () => mockTools }],
    ["llm", mockLlm],
    [
      "credentials",
      {
        readRecord: async (key) =>
          key === "client-connection/browser-session"
            ? { kind: "grant", payload: { version: 1, secret: secretB64 } }
            : undefined,
      },
    ],
    ["webServer", { getOrigin: () => "http://127.0.0.1:3080" }],
    ["connection", mockConnection],
    ["dshGo", mockDshGo],
  ]);

  const disposers = [];
  const ctx = {
    get: (k) => services.get(k),
    inject: (deps, cb) => {
      if (deps.every((d) => services.has(d))) {
        const scoped = Object.fromEntries(deps.map((d) => [d, services.get(d)]));
        cb(scoped);
      }
    },
    effect: (fn) => disposers.push(fn()),
    on: () => {},
  };

  const handle = apply(ctx, {
    port: 0,
    authStorePath: join(dir, "auth.json"),
    lanDiscovery: false,
    autoEnableWirelessAdb: false,
    deviceName: "Test-Phone",
    rishPath: "",
  });

  try {
    await handle.ready;
    const bs = handle.bridgeServer;
    assert.equal(bs.bindHost, "0.0.0.0");

    // 0. Native dshGo panel & strip registered cleanly, and generate-code action works
    assert.ok(nativePanels.has("pc-bridge"));
    assert.ok(nativeStrips.has("bridge-status"));
    const genActionOut = nativePanels.get("pc-bridge").actions["generate-code"]({}, { locale: "zh" });
    assert.ok(Array.isArray(genActionOut) && genActionOut[0]?.type === "copy");

    // 1. 0.0.0.0 allows health from LAN IP (no secrets) while rejecting protected routes without Bearer token
    const remoteHealth = await dispatchInProcessHttp(bs, "GET", "/bridge/v1/health", {
      remoteAddress: "192.168.1.50",
    });
    assert.equal(remoteHealth.status, 200);
    assert.equal(remoteHealth.data.bindHost, "0.0.0.0");
    assert.equal(remoteHealth.data.exposedToolsCount, 3);
    assert.ok(remoteHealth.data.authModes.includes("direct-cookie"));
    assert.equal(remoteHealth.data.deviceName, "Test-Phone");

    for (const [m, p] of [
      ["GET", "/bridge/v1/tools"],
      ["GET", "/bridge/v1/llm/models"],
      ["POST", "/bridge/v1/llm/stream"],
      ["GET", "/bridge/v1/screen/snapshot"],
      ["POST", "/bridge/v1/screen/control"],
    ]) {
      const blocked = await dispatchInProcessHttp(bs, m, p, { remoteAddress: "192.168.1.50", body: {} });
      assert.equal(blocked.status, 401, `${m} ${p} must require Bearer auth`);
    }

    // Also verify loopback-only mode enforces 403 when bindHost === "127.0.0.1"
    const loopbackOnlyServer = new PhoneBridgeServer({
      ctx,
      authStore: handle.authStore,
      toolProxy: handle.toolProxy,
      bindHost: "127.0.0.1",
      preferredPort: 0,
    });
    const remoteBlocked = await dispatchInProcessHttp(loopbackOnlyServer, "GET", "/bridge/v1/health", {
      remoteAddress: "192.168.1.50",
    });
    assert.equal(remoteBlocked.status, 403);

    // 2. 5 consecutive wrong pairing attempts return 401 (1..4) then 429 (5th) and invalidate the code
    const lockPairing = handle.authStore.generatePairingCode();
    for (let i = 0; i < 5; i++) {
      const bad = await dispatchInProcessHttp(bs, "POST", "/bridge/v1/pair", {
        body: { code: "ZZZZ-ZZZZ", clientName: "BruteForcer" },
      });
      assert.equal(bad.status, i < 4 ? 401 : 429);
    }
    const lockedOut = await dispatchInProcessHttp(bs, "POST", "/bridge/v1/pair", {
      body: { code: lockPairing.code, clientName: "TooLate" },
    });
    assert.equal(lockedOut.status, 429);

    // 3. Strict single-use pairing code works ONCE, then is destroyed
    const pairing = handle.authStore.generatePairingCode();
    const paired = await dispatchInProcessHttp(bs, "POST", "/bridge/v1/pair", {
      remoteAddress: "192.168.1.50",
      body: { code: pairing.code, clientName: "My-Win-PC", platform: "win32" },
    });
    assert.equal(paired.status, 200);
    assert.ok(paired.data.clientToken.startsWith("dshgb_v1_"));
    assert.equal(paired.data.expiresAt, null);

    const reuseCode = await dispatchInProcessHttp(bs, "POST", "/bridge/v1/pair", {
      body: { code: pairing.code, clientName: "Replay" },
    });
    assert.equal(reuseCode.status, 400);

    const authHeaders = { authorization: `Bearer ${paired.data.clientToken}` };

    // 4. Persistent token mints valid official DSH `dsh-auth-<hash>` cookie
    const sess = await dispatchInProcessHttp(bs, "POST", "/bridge/v1/session", {
      headers: authHeaders,
      body: { authority: "127.0.0.1:13080" },
    });
    assert.equal(sess.status, 200);
    assert.equal(sess.data.mode, "direct-cookie");
    assert.equal(sess.data.cookie.name, dshCookieName("127.0.0.1:13080"));
    assert.ok(sess.data.cookie.value.startsWith("v1."));
    assert.equal(signDshSessionCookie(secretBytes, "127.0.0.1:13080", 1000, 5000).name, sess.data.cookie.name);

    // 5. Dynamic tool listing & multimodal execution
    const toolsRes = await dispatchInProcessHttp(bs, "GET", "/bridge/v1/tools", { headers: authHeaders });
    assert.equal(toolsRes.status, 200);
    assert.equal(toolsRes.data.tools.length, 3);

    const execRes = await dispatchInProcessHttp(bs, "POST", "/bridge/v1/tools/execute", {
      headers: authHeaders,
      body: { name: "mcp__phone__screen", args: { detail: true } },
    });
    assert.equal(execRes.status, 200);
    assert.equal(execRes.data.ok, true);
    assert.equal(execRes.data.blocks.length, 2);
    assert.equal(execRes.data.blocks[0].text, "Screen: Detailed Home");
    assert.equal(execRes.data.blocks[1].type, "image");

    // 6. Phone native LLM models & NDJSON streaming
    const modelsRes = await dispatchInProcessHttp(bs, "GET", "/bridge/v1/llm/models", {
      headers: authHeaders,
      remoteAddress: "192.168.1.50",
    });
    assert.equal(modelsRes.status, 200);
    const chatModel = modelsRes.data.models.find((m) => m.id === "deepseek-chat");
    assert.ok(chatModel);
    assert.equal(chatModel.contextWindow, 131072);
    const defaultModel = modelsRes.data.models.find((m) => m.id === "phone-default");
    assert.ok(defaultModel);
    assert.equal(defaultModel.contextWindow, 131072);

    const streamRes = await dispatchInProcessHttp(bs, "POST", "/bridge/v1/llm/stream", {
      headers: authHeaders,
      remoteAddress: "192.168.1.50",
      body: { model: "deepseek-chat", messages: [{ role: "user", content: "hi" }] },
    });
    assert.equal(streamRes.status, 200);
    assert.ok(streamRes.headers["content-type"].includes("application/x-ndjson"));
    const ndjsonLines = streamRes.raw
      .toString("utf8")
      .trim()
      .split("\n")
      .map((l) => JSON.parse(l));
    assert.deepEqual(ndjsonLines, [
      { type: "reasoning-delta", index: 0, text: "Thinking for deepseek-chat" },
      { type: "text-delta", index: 1, text: "Hello from phone LLM" },
      { type: "finish", reason: { kind: "stop" } },
    ]);

    // 7. Screen snapshot & control HTTP routes (force L3 no-rish on streamer)
    handle.screenStreamer.findRish = () => null;
    const snapRes = await dispatchInProcessHttp(bs, "GET", "/bridge/v1/screen/snapshot?displayId=0", {
      headers: authHeaders,
      remoteAddress: "192.168.1.50",
    });
    assert.equal(snapRes.status, 200);
    assert.equal(snapRes.headers["content-type"], "image/png");
    assert.equal(snapRes.raw.readUInt32BE(16), 1080);

    const ctrlRes = await dispatchInProcessHttp(bs, "POST", "/bridge/v1/screen/control", {
      headers: authHeaders,
      body: { type: "touch-up", pointerId: 1, x: 500, y: 900, width: 1080, height: 2400 },
    });
    assert.equal(ctrlRes.status, 200);
    assert.equal(ctrlRes.data.ok, true);
    assert.equal(ctrlRes.data.transport, "l3-tool");

    // 8. WS /bridge/v1/screen/stream forwards binary frames, status, and kicks with 4401 on revoke
    const mockScreenWs = createMockWsSocket();
    bs.handleUpgrade(
      {
        url: `/bridge/v1/screen/stream?token=${encodeURIComponent(paired.data.clientToken)}&quality=snapshot&displayId=0`,
        headers: { "sec-websocket-key": "dGhlIHNhbXBsZSBub25jZQ==" },
        socket: { remoteAddress: "192.168.1.50" },
      },
      mockScreenWs.sock,
      Buffer.alloc(0)
    );
    assert.equal(mockScreenWs.hasHandshake(), true);
    await new Promise((r) => setTimeout(r, 40));
    assert.ok(mockScreenWs.frames.some((f) => f.json?.type === "screen_status" && f.json?.transport === "phone-tool-snapshot"));
    assert.ok(mockScreenWs.frames.some((f) => f.opcode === 0x2 && f.binary[0] === 3));

    // Client JSON messages over screen WS (display, quality, control, ping)
    mockScreenWs.sendClientJson({ type: "ping" });
    mockScreenWs.sendClientJson({ type: "display", displayId: 2 });
    mockScreenWs.sendClientJson({ type: "control", command: { type: "touch-up", pointerId: 1, x: 100, y: 200 } });
    await new Promise((r) => setTimeout(r, 30));
    assert.ok(mockScreenWs.frames.some((f) => f.json?.type === "pong"));
    assert.equal(handle.screenStreamer.displayId, 2);

    // 9. Live Event WS receives hello, handoff_requested, and both WS connections are kicked with 4401 on revoke
    const mockWs = createMockWsSocket();
    bs.handleUpgrade(
      {
        url: `/bridge/v1/events?token=${encodeURIComponent(paired.data.clientToken)}`,
        headers: { "sec-websocket-key": "dGhlIHNhbXBsZSBub25jZQ==" },
        socket: { remoteAddress: "127.0.0.1" },
      },
      mockWs.sock,
      Buffer.alloc(0)
    );
    assert.equal(mockWs.hasHandshake(), true);
    assert.equal(mockWs.frames[0]?.json?.type, "hello");

    await dispatchInProcessHttp(bs, "POST", "/bridge/v1/tools/execute", {
      headers: authHeaders,
      body: { name: "mcp__phone__handoff", args: { reason: "需要输入验证码" } },
    });
    assert.ok(mockWs.frames.some((f) => f.json?.type === "handoff_requested" && f.json?.reason === "需要输入验证码"));

    // Revoke on phone -> active WS & screen WS kicked immediately with 4401 + HTTP returns 401
    assert.equal(handle.authStore.revokeClient(paired.data.clientId), true);
    assert.ok(mockWs.frames.some((f) => f.json?.type === "token_revoked"));
    assert.ok(mockWs.frames.some((f) => f.opcode === 0x8 && f.closeCode === 4401));
    assert.equal(mockWs.sock.destroyed, true);
    assert.ok(mockScreenWs.frames.some((f) => f.opcode === 0x8 && f.closeCode === 4401));
    assert.equal(mockScreenWs.sock.destroyed, true);
    assert.equal(handle.screenStreamer.running, false);

    const afterRevoke = await dispatchInProcessHttp(bs, "GET", "/bridge/v1/tools", { headers: authHeaders });
    assert.equal(afterRevoke.status, 401);
    assert.equal(afterRevoke.data.error.code, "token_invalid_or_revoked");

    // 10. Verify dsh-go-bridge canary guard stays strictly protected
    assert.equal(mockConnection.requestRejection({ socket: { remoteAddress: "127.0.0.1" }, headers: {} }), 401);
  } finally {
    for (const d of disposers) d?.();
    await handle.bridgeServer.stop();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("runAdbShizukuSelfCheck reports shizukuStreamReady and phoneNativeControlReady booleans", async () => {
  const sc = await runAdbShizukuSelfCheck({ bridgePort: 3089 });
  assert.equal(typeof sc.shizukuStreamReady, "boolean");
  assert.equal(typeof sc.phoneNativeControlReady, "boolean");
});

test("loopback proxy guard hook admits only matching per-boot secret on loopback", () => {
  const conn = { requestRejection: () => 401 };
  const hook = installLoopbackProxyGuardHook({ get: (k) => (k === "connection" ? conn : undefined) });
  assert.equal(conn.requestRejection({ socket: { remoteAddress: "127.0.0.1" }, headers: {} }), 401);
  assert.equal(
    conn.requestRejection({
      socket: { remoteAddress: "192.168.1.9" },
      headers: { [hook.headerName]: hook.headerValue },
    }),
    401
  );
  assert.equal(
    conn.requestRejection({
      socket: { remoteAddress: "127.0.0.1" },
      headers: { [hook.headerName]: hook.headerValue },
    }),
    undefined
  );
  hook.dispose();
  assert.equal(
    conn.requestRejection({
      socket: { remoteAddress: "127.0.0.1" },
      headers: { [hook.headerName]: hook.headerValue },
    }),
    401
  );
});

test("dsh-mcp-client JPEG value.content extraction, single-flight snapshot dedup, and stale selfCheck refresh", async () => {
  const dir = mkdtempSync(join(tmpdir(), "dshgb-jpeg-"));
  const disposers = [];
  // Minimal valid JPEG with SOF0 marker encoding 585x1300
  const fakeJpeg = Buffer.from([
    0xff, 0xd8, // SOI
    0xff, 0xc0, 0x00, 0x0b, 0x08, // SOF0, length=11, precision=8
    0x05, 0x14, // height = 1300 (0x0514)
    0x02, 0x49, // width = 585 (0x0249)
    0x01, 0x01, 0x11, 0x00,
    0xff, 0xd9, // EOI
  ]);
  let screenCalls = 0;

  const mockTools = {
    definitions: () => [
      {
        name: "mcp__phone__screen",
        description: "Capture phone screen",
        parameters: { type: "object", properties: {} },
        // Mirrors real @deepseek-ai/dsh-mcp-client: output.render strips images to text placeholder
        output: {
          render: () => [{ type: "text", text: "屏幕 s377\n[image unavailable: image/jpeg; not admitted]" }],
        },
        execute: async () => {
          screenCalls++;
          await new Promise((r) => setTimeout(r, 35));
          return {
            content: [
              { type: "text", text: "屏幕 s377 · DSH Go · 585×1300" },
              { type: "image", mimeType: "image/jpeg", data: fakeJpeg.toString("base64") },
            ],
          };
        },
      },
    ],
  };

  const ctx = {
    get: (k) => (k === "tools" ? mockTools : undefined),
    inject: () => {},
    on: () => {},
    effect: (fn) => disposers.push(fn()),
    logger: { warn: () => {} },
  };

  const handle = apply(ctx, {
    authStorePath: join(dir, "auth.json"),
    port: 0,
    bindHost: "0.0.0.0",
    lanDiscovery: false,
    autoEnableWirelessAdb: false,
  });

  try {
    await handle.ready;
    const bs = handle.bridgeServer;
    handle.screenStreamer.findRish = () => null;

    const pairing = handle.authStore.generatePairingCode();
    const paired = await dispatchInProcessHttp(bs, "POST", "/bridge/v1/pair", {
      body: { code: pairing.code, clientName: "Win-PC", platform: "win32" },
    });
    const authHeaders = { authorization: `Bearer ${paired.data.clientToken}` };

    // 1. Tool execution preserves raw image/jpeg block from MCP value.content
    const toolRes = await dispatchInProcessHttp(bs, "POST", "/bridge/v1/tools/execute", {
      headers: authHeaders,
      body: { name: "mcp__phone__screen", args: {} },
    });
    assert.equal(toolRes.status, 200);
    assert.equal(toolRes.data.ok, true);
    const imgBlock = toolRes.data.blocks.find((b) => b.type === "image");
    assert.ok(imgBlock, "PhoneToolProxy must extract image block from value.content");
    assert.equal(imgBlock.mimeType, "image/jpeg");

    // 2. Concurrent /bridge/v1/screen/snapshot calls share single-flight capture & return real JPEG + dimensions
    screenCalls = 0;
    const [r1, r2] = await Promise.all([
      dispatchInProcessHttp(bs, "GET", "/bridge/v1/screen/snapshot?displayId=0&fresh=1", { headers: authHeaders }),
      dispatchInProcessHttp(bs, "GET", "/bridge/v1/screen/snapshot?displayId=0&fresh=1", { headers: authHeaders }),
    ]);
    assert.equal(screenCalls, 1, "Concurrent snapshot requests must deduplicate single-flight");
    assert.equal(r1.status, 200);
    assert.equal(r2.status, 200);
    assert.equal(r1.headers["content-type"], "image/jpeg");
    assert.equal(r1.headers["x-dsh-screen-width"], "585");
    assert.equal(r1.headers["x-dsh-screen-height"], "1300");
    assert.equal(r1.headers["x-dsh-screen-transport"], "phone-tool-snapshot");
    assert.deepEqual(r1.raw, fakeJpeg);

    // 3. Stale selfCheck (>30s old) automatically refreshes on GET /bridge/v1/health
    const staleTs = Date.now() - 60_000;
    bs.lastSelfCheck = { ...(bs.lastSelfCheck || {}), checkedAt: staleTs };
    const healthRes = await dispatchInProcessHttp(bs, "GET", "/bridge/v1/health");
    assert.equal(healthRes.status, 200);
    assert.ok(healthRes.data.selfCheck.checkedAt > staleTs, "Stale selfCheck must refresh automatically");
  } finally {
    for (const d of disposers) d?.();
    await handle.bridgeServer.stop();
    rmSync(dir, { recursive: true, force: true });
  }
});
