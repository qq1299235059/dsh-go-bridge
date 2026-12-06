import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { EventEmitter } from "node:events";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { runDeviceSelfCheck } from "../lib/adb-shizuku-check.js";
import { MAX_BODY_BYTES } from "../lib/bridge-server.js";
import { dshCookieName, installLoopbackProxyGuardHook, signDshSessionCookie } from "../lib/dsh-cookie.js";
import { apply } from "../lib/index.js";
import { PhoneRunController } from "../lib/phone-run-controller.js";
import { PhoneToolProxy, coerceArgsBySchema } from "../lib/tool-proxy.js";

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
      req.emit("data", Buffer.from(typeof body === "string" ? body : JSON.stringify(body), "utf8"));
    }
    req.emit("end");
  });

  void bridgeServer.handleHttp(req, res);
  return done;
}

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

  return { sock, frames, hasHandshake: () => handshakeSeen };
}

test("coerceArgsBySchema normalizes string numbers, booleans, and JSON objects/arrays", () => {
  const schema = {
    type: "object",
    properties: {
      x: { type: "integer" },
      ratio: { type: "number" },
      detail: { type: "boolean" },
      meta: { type: "object" },
      tags: { type: "array" },
    },
  };
  const coerced = coerceArgsBySchema(
    { x: "540", ratio: "0.75", detail: "true", meta: '{"a":1}', tags: '["one","two"]' },
    schema
  );
  assert.deepEqual(coerced, { x: 540, ratio: 0.75, detail: true, meta: { a: 1 }, tags: ["one", "two"] });
});

test("phone plugin v2: 127.0.0.1 loopback-only, local-pair, 16MB body limit, schema coercion, structured errors, LLM stream, WS 4401 revoke", async () => {
  const dir = mkdtempSync(join(tmpdir(), "dsh-phone-v2-"));
  const secretBytes = randomBytes(32);
  const secretB64 = secretBytes.toString("base64url");

  const fakePng = Buffer.alloc(24);
  fakePng.write("\x89PNG\r\n\x1a\n", 0, "binary");
  fakePng.writeUInt32BE(1080, 16);
  fakePng.writeUInt32BE(2400, 20);

  let capturedTapArgs = null;
  const mockTools = [
    {
      name: "mcp__phone__screen",
      description: "Read current phone screen",
      parameters: { detail: { type: "boolean", required: false } },
      output: {
        render: () => [{ type: "text", text: "[image unavailable]" }],
      },
      isConcurrencySafe: () => true,
      execute: async (args) => ({
        content: [
          { type: "text", text: `Screen: ${args.detail ? "Detailed" : "Home"}` },
          { type: "image", mimeType: "image/png", data: fakePng.toString("base64") },
        ],
      }),
    },
    {
      name: "mcp__phone__tap",
      description: "Tap phone screen",
      parameters: { x: { type: "integer", required: true }, y: { type: "integer", required: true } },
      execute: async (args) => {
        capturedTapArgs = args;
        return { tapped: true, x: args.x, y: args.y };
      },
    },
    {
      name: "mcp__phone__echo_big",
      description: "Accept large payload > 2MB",
      parameters: { data: { type: "string", required: true } },
      execute: async (args) => ({ length: args.data.length }),
    },
  ];

  const mockLlm = {
    listProviders: () => [{ id: "deepseek", name: "DeepSeek" }],
    listModels: async () => [{ id: "deepseek-chat", name: "DeepSeek Chat" }],
    async *stream(opts) {
      yield { type: "text-delta", index: 0, text: `Hello from ${opts.model}` };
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
  ]);

  const disposers = [];
  const ctx = {
    get: (k) => services.get(k),
    inject: () => {},
    effect: (fn) => disposers.push(fn()),
    on: () => {},
  };

  const handle = apply(ctx, {
    port: 0,
    bindHost: "127.0.0.1",
    authStorePath: join(dir, "auth.json"),
    deviceName: "Test-Phone-v2",
  });

  try {
    await handle.ready;
    const bs = handle.bridgeServer;
    assert.equal(bs.bindHost, "127.0.0.1");
    assert.equal(MAX_BODY_BYTES, 16 * 1024 * 1024);

    // 1. Remote LAN IP strictly rejected with 403 on loopback-only default
    const remoteRes = await dispatchInProcessHttp(bs, "GET", "/bridge/v1/health", {
      remoteAddress: "192.168.1.50",
    });
    assert.equal(remoteRes.status, 403);

    // 2. Loopback health succeeds
    const health = await dispatchInProcessHttp(bs, "GET", "/bridge/v1/health");
    assert.equal(health.status, 200);
    assert.equal(health.data.v, 2);
    assert.equal(health.data.deviceName, "Test-Phone-v2");

    // 3. Trusted loopback /bridge/v1/local-pair requires trustConfirmed: true
    const deniedPair = await dispatchInProcessHttp(bs, "POST", "/bridge/v1/local-pair", {
      body: { clientName: "Win-PC" },
    });
    assert.equal(deniedPair.status, 400);

    const paired = await dispatchInProcessHttp(bs, "POST", "/bridge/v1/local-pair", {
      body: { clientName: "Win-PC", platform: "win32", transport: "adb-usb", trustConfirmed: true },
    });
    assert.equal(paired.status, 200);
    assert.ok(paired.data.clientToken.startsWith("dshgb_v1_"));
    const authHeaders = { authorization: `Bearer ${paired.data.clientToken}` };

    // 4. Removed Shizuku/screen routes return 404
    for (const [m, p] of [
      ["GET", "/bridge/v1/screen/snapshot"],
      ["POST", "/bridge/v1/screen/control"],
      ["POST", "/bridge/v1/shizuku/enable-tcpip"],
    ]) {
      const gone = await dispatchInProcessHttp(bs, m, p, { headers: authHeaders, body: {} });
      assert.equal(gone.status, 404, `${m} ${p} must be removed in v2`);
    }

    // 5. Schema-guided argument coercion works ("540" -> 540, "true" -> true)
    const tapRes = await dispatchInProcessHttp(bs, "POST", "/bridge/v1/tools/execute", {
      headers: authHeaders,
      body: { name: "mcp__phone__tap", args: { x: "540", y: "1200" } },
    });
    assert.equal(tapRes.status, 200);
    assert.equal(tapRes.data.ok, true);
    assert.deepEqual(capturedTapArgs, { x: 540, y: 1200 });

    // 6. MCP value.content image block preserved cleanly
    const screenRes = await dispatchInProcessHttp(bs, "POST", "/bridge/v1/tools/execute", {
      headers: authHeaders,
      body: { name: "mcp__phone__screen", args: { detail: "true" } },
    });
    assert.equal(screenRes.status, 200);
    assert.equal(screenRes.data.ok, true);
    assert.equal(screenRes.data.blocks[0].text, "Screen: Detailed");
    assert.equal(screenRes.data.blocks[1].type, "image");

    // 7. Payload > 2MB (e.g. 3MB) succeeds under 16MB limit
    const bigString = "A".repeat(3 * 1024 * 1024);
    const bigRes = await dispatchInProcessHttp(bs, "POST", "/bridge/v1/tools/execute", {
      headers: authHeaders,
      body: { name: "mcp__phone__echo_big", args: { data: bigString } },
    });
    assert.equal(bigRes.status, 200);
    assert.equal(bigRes.data.ok, true);
    assert.equal(bigRes.data.value.length, 3 * 1024 * 1024);

    // 8. Structured error on unknown tool
    const missingTool = await dispatchInProcessHttp(bs, "POST", "/bridge/v1/tools/execute", {
      headers: authHeaders,
      body: { name: "mcp__phone__nope", args: {} },
    });
    assert.equal(missingTool.data.ok, false);
    assert.equal(missingTool.data.error.code, "tool_not_found");
    assert.equal(missingTool.data.error.retryable, false);

    // 9. DSH session cookie minting
    const sess = await dispatchInProcessHttp(bs, "POST", "/bridge/v1/session", {
      headers: authHeaders,
      body: { authority: "127.0.0.1:13080" },
    });
    assert.equal(sess.data.cookie.name, dshCookieName("127.0.0.1:13080"));
    assert.equal(signDshSessionCookie(secretBytes, "127.0.0.1:13080", 1000, 5000).name, sess.data.cookie.name);

    // 10. Events WS + instant 4401 revoke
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
    assert.equal(handle.authStore.revokeClient(paired.data.clientId), true);
    assert.ok(mockWs.frames.some((f) => f.opcode === 0x8 && f.closeCode === 4401));
  } finally {
    for (const d of disposers) d?.();
    await handle.bridgeServer.stop();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("runDeviceSelfCheck & loopback proxy guard work cleanly without rish", async () => {
  const sc = await runDeviceSelfCheck({ bridgePort: 3089 });
  assert.equal(sc.bridgePort, 3089);
  assert.equal("shizukuStatus" in sc, false);

  const conn = { requestRejection: () => 401 };
  const hook = installLoopbackProxyGuardHook({ get: (k) => (k === "connection" ? conn : undefined) });
  assert.equal(
    conn.requestRejection({ socket: { remoteAddress: "127.0.0.1" }, headers: { [hook.headerName]: hook.headerValue } }),
    undefined
  );
  hook.dispose();
});

test("PhoneRunController & PhoneToolProxy: injects phoneCaller, auto-dismisses dsh-Go overlay, handles /phone-run-end, and enriches tool hints", async () => {
  const emitted = [];
  const relayBatches = [];
  let capturedDiagCaller = null;

  const mockTools = [
    {
      name: "mcp__phone__diagnostics",
      description: "Phone diagnostics",
      parameters: {},
      execute: async (_args, execCtx) => {
        capturedDiagCaller = execCtx.phoneCaller;
        return { ok: true, caller: execCtx.phoneCaller };
      },
    },
    {
      name: "mcp__phone__android_shell",
      description: "Run shell command",
      parameters: { command: { type: "string" } },
      execute: async () => ({ ok: false, errorCode: "disabled", message: "Android shell is disabled" }),
    },
    {
      name: "mcp__phone__apps",
      description: "List apps",
      parameters: { query: { type: "string" } },
      execute: async () => ({ apps: [] }),
    },
    {
      name: "mcp__phone__tap",
      description: "Tap element",
      parameters: { text: { type: "string" } },
      execute: async () => "点击完成，但屏幕文本没变",
    },
  ];

  const ctx = {
    get: (k) => (k === "tools" ? { definitions: () => mockTools } : undefined),
    emit: (ev, payload) => emitted.push({ ev, payload }),
  };

  const runCtrl = new PhoneRunController(ctx, {
    relayDispatcher: async (requests) => {
      relayBatches.push(requests);
    },
  });
  const proxy = new PhoneToolProxy(ctx, { phoneRunController: runCtrl });

  try {
    // 1. Default idleEndMs is 0: multi-step calls NEVER fire premature mid-turn phone-run-end
    assert.equal(runCtrl.idleEndMs, 0);
    const diagRes = await proxy.executeTool("mcp__phone__diagnostics", {}, { sessionId: "sess-1", runId: "run-1" });
    assert.equal(diagRes.ok, true);
    assert.deepEqual(capturedDiagCaller, { sessionId: "sess-1", runId: "run-1", runLifecycle: 1 });

    await new Promise((r) => setTimeout(r, 80));
    assert.equal(emitted.length, 0, "Must NOT prematurely end run between multi-step LLM tool calls");
    assert.equal(relayBatches.length, 0);

    // 2. Tool hint enrichments (android_shell disabled, apps empty/DSH, tap unchanged) keep same run active
    const shellRes = await proxy.executeTool("mcp__phone__android_shell", { command: "id" });
    assert.ok(shellRes.blocks.some((b) => b.type === "text" && b.text.includes("Shizuku")));

    const appsRes = await proxy.executeTool("mcp__phone__apps", { query: "DSH" });
    assert.ok(appsRes.blocks.some((b) => b.type === "text" && b.text.includes('open({ app: "DSH Go" })')));

    const tapRes = await proxy.executeTool("mcp__phone__tap", { text: "确定" });
    assert.ok(tapRes.blocks.some((b) => b.type === "text" && b.text.includes("dshgo_screenshot")));
    assert.equal(emitted.length, 0);

    // 3. Explicit endPhoneRun closes overlay with completion="other" (prevents dsh-Go returnToApp foreground hijack)
    const endRes = await proxy.endPhoneRun({ completion: "completed" });
    assert.equal(endRes.ended, true);
    assert.equal(endRes.completion, "other");
    assert.equal(emitted.length, 1);
    assert.equal(emitted[0].ev, "dsh-go/phone-run-end");
    assert.equal(emitted[0].payload.sessionId, "sess-1");
    assert.equal(emitted[0].payload.completion, "other");
    assert.equal(relayBatches.length, 1);
    assert.equal(relayBatches[0][0].method, "dsh-go/phone-run-end");
    assert.equal(relayBatches[0][0].params.completion, "other");
    assert.equal(relayBatches[0][1].method, "dsh-go/phone-skills");
    assert.equal(relayBatches[0][1].params.op, "finish");

    // 4. Opt-in returnToApp: true preserves completion="completed"
    await proxy.executeTool("mcp__phone__diagnostics", {}, { sessionId: "sess-2", runId: "run-2" });
    const endReturn = await proxy.endPhoneRun({ completion: "completed", returnToApp: true });
    assert.equal(endReturn.completion, "completed");
  } finally {
    proxy.dispose();
  }
});

test("PhoneSkillProxy & bridge-server: exposes phone skills, companion docs, and blocks path traversal", async () => {
  const dir = mkdtempSync(join(tmpdir(), "dsh-phone-skills-"));
  const guideDir = join(dir, "dsh-go-guide");
  mkdirSync(guideDir, { recursive: true });
  writeFileSync(
    join(guideDir, "SKILL.md"),
    "---\nname: dsh-go-guide\ndescription: Official DSH Go Guide\n---\nRead zh-04-phone-control.md for phone control.",
    "utf8"
  );
  writeFileSync(join(guideDir, "zh-04-phone-control.md"), "# 手机操控\n测试附带文档内容。", "utf8");
  writeFileSync(join(dir, "secret.txt"), "TOP_SECRET", "utf8");

  const services = new Map([
    ["tools", { definitions: () => [] }],
    [
      "skills",
      {
        list: async () => [
          {
            name: "dsh-go-guide",
            description: "Official DSH Go Guide",
            whenToUse: "When user asks about DSH Go",
            source: "bundled",
            provider: "dsh-go-bundled",
            invocation: { modelInvocable: true, userInvocable: true },
            resourceBase: { kind: "directory", path: guideDir },
          },
        ],
        get: async (name) =>
          name === "dsh-go-guide"
            ? {
                name: "dsh-go-guide",
                description: "Official DSH Go Guide",
                whenToUse: "When user asks about DSH Go",
                source: "bundled",
                provider: "dsh-go-bundled",
                invocation: { modelInvocable: true, userInvocable: true },
                resourceBase: { kind: "directory", path: guideDir },
                content: "Read zh-04-phone-control.md for phone control.",
              }
            : undefined,
      },
    ],
  ]);

  const disposers = [];
  const ctx = {
    get: (k) => services.get(k),
    inject: () => {},
    effect: (fn) => disposers.push(fn()),
    on: () => {},
  };

  const handle = apply(ctx, {
    port: 0,
    authStorePath: join(dir, "auth.json"),
    deviceName: "Skill-Phone",
  });

  try {
    await handle.ready;
    const bs = handle.bridgeServer;
    const paired = await dispatchInProcessHttp(bs, "POST", "/bridge/v1/local-pair", {
      body: { clientName: "PC", trustConfirmed: true },
    });
    const authHeaders = { authorization: `Bearer ${paired.data.clientToken}` };

    const listRes = await dispatchInProcessHttp(bs, "GET", "/bridge/v1/skills", { headers: authHeaders });
    assert.equal(listRes.status, 200);
    assert.equal(listRes.data.skills.length, 1);
    assert.equal(listRes.data.skills[0].name, "dsh-go-guide");
    assert.deepEqual(listRes.data.skills[0].resourceFiles, ["zh-04-phone-control.md"]);

    const getRes = await dispatchInProcessHttp(bs, "GET", "/bridge/v1/skills/dsh-go-guide", { headers: authHeaders });
    assert.equal(getRes.status, 200);
    assert.equal(getRes.data.skill.content, "Read zh-04-phone-control.md for phone control.");

    const docRes = await dispatchInProcessHttp(
      bs,
      "GET",
      "/bridge/v1/skills/dsh-go-guide/resource?path=zh-04-phone-control.md",
      { headers: authHeaders }
    );
    assert.equal(docRes.status, 200);
    assert.ok(docRes.data.content.includes("测试附带文档内容"));

    const travRes = await dispatchInProcessHttp(
      bs,
      "GET",
      "/bridge/v1/skills/dsh-go-guide/resource?path=../secret.txt",
      { headers: authHeaders }
    );
    assert.ok(travRes.status === 400 || travRes.status === 403);
  } finally {
    for (const d of disposers) d?.();
    await handle.bridgeServer.stop();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("PhoneMirrorSessionManager & bridge-server: 1:1 mirror turn streaming, image roundtrip, abort, and removed llm routes", async () => {
  const dir = mkdtempSync(join(tmpdir(), "dsh-phone-mirror-"));
  const listeners = new Map();
  const emitCtx = (ev, ...args) => {
    for (const fn of listeners.get(ev) || []) fn(...args);
  };
  let cancelledCount = 0;
  let capturedFollowup = null;

  const agentStore = new Map();
  const mockAgents = {
    get(sid) {
      return agentStore.get(sid);
    },
    async create(opts) {
      const sid = opts.id || opts.sessionId;
      const agent = {
        id: `agent_${sid}`,
        options: { provider: "deepseek", model: "deepseek-chat" },
        followup(msg) {
          capturedFollowup = msg;
          setTimeout(() => {
            const session = { id: sid };
            emitCtx("session/event", session, { type: "step/start", data: { step: 1 } });
            emitCtx("agent/assistant-stream", {
              frame: { attemptId: `${sid}:1`, type: "reasoning-delta", text: "手机思考中..." },
            });
            emitCtx("session/event", session, {
              type: "tool/call",
              data: { step: 1, callId: "c1", name: "mcp__phone__screen", arguments: "{}" },
            });
            emitCtx("session/event", session, {
              type: "tool/result",
              data: {
                step: 1,
                message: {
                  toolCallId: "c1",
                  content: [
                    { type: "text", text: "截屏成功" },
                    {
                      type: "image",
                      mimeType: "image/png",
                      data: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
                    },
                  ],
                  isError: false,
                },
              },
            });
            emitCtx("session/event", session, {
              type: "assistant/message",
              data: {
                step: 1,
                message: { role: "assistant", content: [{ type: "text", text: "手机已完成检查" }] },
              },
            });
            emitCtx("session/event", session, { type: "step/end", data: { step: 1 } });
            emitCtx("session/event", session, { type: "turn/end", data: { reason: { kind: "completed" } } });
          }, 10);
        },
        cancel() {
          cancelledCount += 1;
        },
      };
      agentStore.set(sid, agent);
      return { agent, dispose: async () => agentStore.delete(sid) };
    },
    async resume(opts) {
      return this.create({ sessionId: opts.resumeSessionId || opts.id || opts });
    },
  };

  const savedImages = [];
  const ctx = {
    get(k) {
      if (k === "agents") return mockAgents;
      if (k === "tools") return { definitions: () => [] };
      if (k === "attachments") {
        return {
          async saveImage(opts) {
            savedImages.push(opts);
            return { attachmentId: `sha256:pimg_${savedImages.length}`, mediaType: opts.mediaType };
          },
        };
      }
      return undefined;
    },
    inject: () => {},
    effect: (fn) => fn?.(),
    on(ev, fn) {
      if (!listeners.has(ev)) listeners.set(ev, new Set());
      listeners.get(ev).add(fn);
      return () => listeners.get(ev)?.delete(fn);
    },
  };

  const handle = apply(ctx, {
    port: 0,
    authStorePath: join(dir, "auth.json"),
    deviceName: "Mirror-Phone",
  });

  try {
    await handle.ready;
    const bs = handle.bridgeServer;
    const paired = await dispatchInProcessHttp(bs, "POST", "/bridge/v1/local-pair", {
      body: { clientName: "PC", trustConfirmed: true },
    });
    const authHeaders = { authorization: `Bearer ${paired.data.clientToken}` };

    // Removed LLM passthrough route returns 404
    const removedLlm = await dispatchInProcessHttp(bs, "GET", "/bridge/v1/llm/models", { headers: authHeaders });
    assert.equal(removedLlm.status, 404);

    // Mirror turn streams full session/step/stream/tool-call/tool-result/assistant-message/turn-end NDJSON
    const turnRes = await dispatchInProcessHttp(bs, "POST", "/bridge/v1/mirror/turn", {
      headers: authHeaders,
      body: {
        pcSessionId: "pc-mirror-1",
        title: "PC测试会话",
        content: [
          { type: "text", text: "看下手机" },
          {
            type: "image",
            mediaType: "image/png",
            base64: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
          },
        ],
      },
    });
    assert.equal(turnRes.status, 200);
    assert.equal(savedImages.length, 1);
    assert.ok(capturedFollowup.content.some((b) => b.type === "image" && b.attachment?.attachmentId === "sha256:pimg_1"));

    const lines = String(turnRes.raw || "")
      .trim()
      .split(/\r?\n/)
      .filter(Boolean)
      .map((l) => JSON.parse(l));
    assert.equal(lines[0].type, "session");
    assert.ok(lines.some((e) => e.type === "assistant-stream" && e.frame?.type === "reasoning-delta"));
    assert.ok(lines.some((e) => e.type === "tool-call" && e.callId === "c1"));
    const trEv = lines.find((e) => e.type === "tool-result" && e.callId === "c1");
    assert.ok(trEv && trEv.content.some((b) => b.type === "image" && typeof b.base64 === "string"));
    assert.equal(lines.at(-1).type, "turn-end");

    const phoneSessionId = lines[0].phoneSessionId;
    const sessList = await dispatchInProcessHttp(bs, "GET", "/bridge/v1/mirror/sessions", { headers: authHeaders });
    assert.equal(sessList.status, 200);
    assert.ok(sessList.data.sessions.some((m) => m.pcSessionId === "pc-mirror-1" && m.phoneSessionId === phoneSessionId));

    const abortRes = await dispatchInProcessHttp(bs, "POST", "/bridge/v1/mirror/abort", {
      headers: authHeaders,
      body: { phoneSessionId },
    });
    assert.equal(abortRes.status, 200);
    assert.equal(abortRes.data.ok, true);
    assert.ok(cancelledCount >= 1);

    // Phone-initiated active disconnect closes WS with 4408, pauses background probes, and resumes cleanly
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

    const discOut = bs.disconnectAll({ pause: true });
    assert.equal(discOut.ok, true);
    assert.equal(discOut.pausedByPhone, true);
    assert.ok(mockWs.frames.some((f) => f.opcode === 0x8 && f.closeCode === 4408));

    const pausedTools = await dispatchInProcessHttp(bs, "GET", "/bridge/v1/tools", { headers: authHeaders });
    assert.equal(pausedTools.status, 503);
    assert.equal(pausedTools.data.error.code, "paused_by_phone");

    const resumed = await dispatchInProcessHttp(bs, "POST", "/bridge/v1/resume", { headers: authHeaders, body: {} });
    assert.equal(resumed.status, 200);
    assert.equal(resumed.data.pausedByPhone, false);

    const okTools = await dispatchInProcessHttp(bs, "GET", "/bridge/v1/tools", { headers: authHeaders });
    assert.equal(okTools.status, 200);
  } finally {
    await handle.bridgeServer.stop();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("PhoneMirrorSessionManager uses sessionController.create with workspace/cwd and self-heals sessions missing header.cwd", async () => {
  const { PhoneMirrorSessionManager } = await import("../lib/mirror-session.js");
  const dir = mkdtempSync(join(tmpdir(), "dsh-phone-sc-"));
  try {
    const createCalls = [];
    const resolveCalls = [];
    const liveAgents = new Map();

    // Legacy broken session without header.cwd
    liveAgents.set("legacy-no-cwd", {
      id: "legacy-no-cwd",
      session: { id: "legacy-no-cwd", header: { id: "legacy-no-cwd" } },
    });

    const ctx = {
      get(k) {
        if (k === "workspaceRegistry") {
          return { list: () => [{ id: "ws-default", path: "/data/dsh/workspace" }] };
        }
        if (k === "agents") {
          return { get: (id) => liveAgents.get(id) };
        }
        if (k === "sessionController") {
          return {
            async resolveAgent(id) {
              resolveCalls.push(id);
              const ag = liveAgents.get(id);
              if (!ag || !ag.session?.header?.cwd) {
                return { error: new Error(`session "${id}" not found`) };
              }
              return { agent: ag };
            },
            async create(req) {
              createCalls.push(req);
              const id = req.sessionId || `session-healed-${createCalls.length}`;
              const ag = {
                id,
                session: { id, header: { id, cwd: "/data/dsh/workspace", agentPreset: "standard" } },
              };
              liveAgents.set(id, ag);
              return { sessionId: id, agentPreset: "standard" };
            },
          };
        }
        return undefined;
      },
    };

    const mgr = new PhoneMirrorSessionManager({ ctx, mappingPath: join(dir, "mirror.json") });

    // 1. Fresh mirror session must be created via sessionController with workspaceId
    const fresh = await mgr.getOrCreatePhoneAgent("session-new-1", false, "测试标题");
    assert.equal(fresh.phoneSessionId, "session-new-1");
    assert.equal(fresh.agent.session.header.cwd, "/data/dsh/workspace");
    assert.equal(createCalls.length, 1);
    assert.equal(createCalls[0].workspaceId, "ws-default");

    // 2. Subsequent turn resolves existing healthy session cleanly via sessionController.resolveAgent
    const reused = await mgr.getOrCreatePhoneAgent("session-new-1", true);
    assert.equal(reused.phoneSessionId, "session-new-1");
    assert.equal(createCalls.length, 1);
    assert.ok(resolveCalls.includes("session-new-1"));

    // 3. Legacy broken session missing header.cwd self-heals into a fresh syncable session
    const healed = await mgr.getOrCreatePhoneAgent("legacy-no-cwd", true);
    assert.notEqual(healed.phoneSessionId, "legacy-no-cwd");
    assert.equal(healed.agent.session.header.cwd, "/data/dsh/workspace");
    assert.equal(createCalls.length, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("phone ADB status detection, native UI display, and HMAC UDP beacon push", async () => {
  const { detectLocalAdbStatus } = await import("../lib/adb-shizuku-check.js");
  const { registerDshGoNativeUi } = await import("../lib/native-ui.js");
  const dgram = await import("node:dgram");
  const net = await import("node:net");

  // 1. Mock local Android wireless debugging STLS server
  const fakeAdbd = net.createServer((sock) => {
    sock.once("data", (d) => {
      if (d.subarray(0, 4).toString("ascii") === "CNXN") {
        const reply = Buffer.alloc(24);
        reply.write("STLS", 0, "ascii");
        reply.writeUInt32LE(1, 4);
        sock.write(reply);
      }
    });
  });
  await new Promise((r) => fakeAdbd.listen(0, "127.0.0.1", r));
  const fakeAdbPort = fakeAdbd.address().port;

  // 2. Mock PC UDP beacon listener
  const udpRx = dgram.createSocket("udp4");
  await new Promise((r) => udpRx.bind(0, "127.0.0.1", r));
  const udpPort = udpRx.address().port;
  const rxPromise = new Promise((resolve) => {
    udpRx.once("message", (msg) => resolve(JSON.parse(msg.toString("utf8"))));
  });

  const dir = mkdtempSync(join(tmpdir(), "dsh-phone-adb-ui-"));
  let handle = null;
  try {
    const adbStatus = await detectLocalAdbStatus(["192.168.1.100"], {
      lastKnownPort: fakeAdbPort,
      allowLoopbackScan: false,
    });
    assert.equal(adbStatus.enabled, true);
    assert.equal(adbStatus.wirelessEnabled, true);
    assert.equal(adbStatus.kind, "tls");
    assert.equal(adbStatus.port, fakeAdbPort);
    assert.equal(adbStatus.endpoint, `192.168.1.100:${fakeAdbPort}`);

    let panelSpec = null;
    const mockCtx = {
      get: () => undefined,
      inject(deps, cb) {
        if (deps.includes("dshGo")) {
          cb({
            dshGo: {
              panel(_id, spec) {
                panelSpec = spec;
              },
              strip() {},
            },
          });
        }
      },
      effect() {},
    };
    handle = apply(mockCtx, {
      authStorePath: join(dir, "auth.json"),
      port: 0,
      allowLocalPair: true,
    });
    const bs = handle.bridgeServer;
    bs.lastSelfCheck = {
      checkedAt: Date.now(),
      lanIps: ["192.168.1.100"],
      vpnIps: [],
      dshPort: 3080,
      bridgePort: 3089,
      adbStatus,
    };

    // Pair and register PC UDP beacon target
    const paired = await dispatchInProcessHttp(bs, "POST", "/bridge/v1/local-pair", {
      body: { trustConfirmed: true, clientName: "TestPC", platform: "win32" },
    });
    assert.equal(paired.status, 200);
    const authHeaders = { authorization: `Bearer ${paired.data.clientToken}` };

    const regRes = await dispatchInProcessHttp(bs, "POST", "/bridge/v1/pc-beacon-target", {
      headers: authHeaders,
      body: { hosts: ["127.0.0.1"], port: udpPort },
    });
    assert.equal(regRes.status, 200);
    assert.equal(regRes.data.ok, true);

    const beacon = await rxPromise;
    assert.equal(beacon.v, 1);
    assert.equal(beacon.adbStatus.port, fakeAdbPort);
    assert.equal(beacon.adbStatus.endpoint, `192.168.1.100:${fakeAdbPort}`);
    assert.equal(typeof beacon.sig, "string");
    assert.equal(beacon.sig.length, 64);

    // Verify phone native UI panel renders ADB status & port and supports copy action
    assert.ok(panelSpec, "dshGo panel must be registered");
    const view = panelSpec.view(null, { locale: "zh-CN" });
    const kv = view.children.find((c) => c.type === "keyValue");
    assert.ok(kv.items.some(([label]) => label === "ADB 状态"));
    assert.ok(kv.items.some(([label]) => label === "ADB 端口"));

    let emittedData = null;
    const stopData = panelSpec.data(null, (d) => { emittedData = d; }, { locale: "zh-CN" });
    stopData?.();
    assert.ok(emittedData.adbStatusText.includes("无线调试"));
    assert.equal(emittedData.adbPortDisplay, `192.168.1.100:${fakeAdbPort}`);

    const copyOut = await panelSpec.actions["copy-adb-endpoint"](null, { locale: "zh-CN" });
    assert.equal(copyOut[0].type, "copy");
    assert.equal(copyOut[0].text, `192.168.1.100:${fakeAdbPort}`);
    void registerDshGoNativeUi;
  } finally {
    if (handle?.bridgeServer) await handle.bridgeServer.stop();
    await new Promise((r) => fakeAdbd.close(r));
    udpRx.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("LAN direct security boundary (RFC1918 whitelist, loopback-locked local-pair) & /bridge/v1/adb/ensure tiers", async () => {
  const { ensureWirelessAdbEnabled, isAllowedLanOrLoopbackAddress } = await import("../lib/adb-shizuku-check.js");
  assert.equal(isAllowedLanOrLoopbackAddress("127.0.0.1"), true);
  assert.equal(isAllowedLanOrLoopbackAddress("::ffff:192.168.1.100"), true);
  assert.equal(isAllowedLanOrLoopbackAddress("10.1.2.3"), true);
  assert.equal(isAllowedLanOrLoopbackAddress("172.16.5.9"), true);
  assert.equal(isAllowedLanOrLoopbackAddress("8.8.8.8"), false);
  assert.equal(isAllowedLanOrLoopbackAddress("203.0.113.10"), false);

  // Tier 1 ensureWirelessAdbEnabled: settings put global adb_wifi_enabled 1 -> discovers new port
  let settingsCalled = false;
  let polls = 0;
  const tier1 = await ensureWirelessAdbEnabled(["192.168.1.100"], {
    waitMs: 1200,
    async execCommand(bin, args) {
      if (bin === "settings" && args.includes("adb_wifi_enabled")) {
        settingsCalled = true;
        return { stdout: "", stderr: "" };
      }
      throw new Error("unexpected");
    },
    async detectFn() {
      polls += 1;
      if (polls === 1) {
        return { enabled: false, wirelessEnabled: false, usbEnabled: false, port: null, kind: "none", endpoint: null, checkedAt: Date.now() };
      }
      return { enabled: true, wirelessEnabled: true, usbEnabled: false, port: 42888, kind: "tls", endpoint: "192.168.1.100:42888", checkedAt: Date.now() };
    },
  });
  assert.equal(settingsCalled, true);
  assert.equal(tier1.ok, true);
  assert.equal(tier1.method, "settings-global");
  assert.equal(tier1.adbStatus.port, 42888);

  // Tier 2 fallback when settings put is denied -> opens developer settings or prompts user cleanly
  const tier2 = await ensureWirelessAdbEnabled(["192.168.1.100"], {
    allowUiFallback: true,
    async execCommand(bin) {
      if (bin === "settings") throw new Error("SecurityException");
      if (bin === "am") return { stdout: "Starting: Intent", stderr: "" };
      throw new Error("unexpected");
    },
    async detectFn() {
      return { enabled: false, wirelessEnabled: false, usbEnabled: false, port: null, kind: "none", endpoint: null, checkedAt: Date.now() };
    },
  });
  assert.equal(tier2.ok, false);
  assert.equal(tier2.needsUserAction, true);
  assert.equal(tier2.method, "opened-developer-settings");

  // PhoneBridgeServer LAN security enforcement
  const dir = mkdtempSync(join(tmpdir(), "dsh-phone-lan-sec-"));
  const handle = apply(
    { get: () => undefined, inject() {}, effect() {} },
    { authStorePath: join(dir, "auth.json"), bindHost: "0.0.0.0", port: 0, allowLocalPair: true }
  );
  const bs = handle.bridgeServer;
  try {
    // 1. Public IP rejected with 403 lan_only
    const pubRes = await dispatchInProcessHttp(bs, "GET", "/bridge/v1/health", { remoteAddress: "8.8.8.8" });
    assert.equal(pubRes.status, 403);
    assert.equal(pubRes.data.error.code, "lan_only");

    // 2. Private LAN IP blocked on passwordless /bridge/v1/local-pair
    const lanLocalPair = await dispatchInProcessHttp(bs, "POST", "/bridge/v1/local-pair", {
      remoteAddress: "192.168.0.50",
      body: { trustConfirmed: true },
    });
    assert.equal(lanLocalPair.status, 403);
    assert.equal(lanLocalPair.data.error.code, "loopback_only");

    // 3. Private LAN IP succeeds via 8-char one-time code /bridge/v1/pair and can query /bridge/v1/adb/status
    const { code } = handle.authStore.generatePairingCode();
    const lanPair = await dispatchInProcessHttp(bs, "POST", "/bridge/v1/pair", {
      remoteAddress: "192.168.0.50",
      body: { code, clientName: "LanPC", platform: "win32", transport: "lan" },
    });
    assert.equal(lanPair.status, 200);
    assert.ok(lanPair.data.clientToken.startsWith("dshgb_v1_"));

    const adbStat = await dispatchInProcessHttp(bs, "GET", "/bridge/v1/adb/status", {
      remoteAddress: "192.168.0.50",
      headers: { authorization: `Bearer ${lanPair.data.clientToken}` },
    });
    assert.equal(adbStat.status, 200);
    assert.equal(adbStat.data.ok, true);
  } finally {
    await bs.stop();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("filterAndSortLanAddresses excludes Android cellular rmnet/ccmni/clat interfaces and prioritizes wlan0", async () => {
  const { filterAndSortLanAddresses } = await import("../lib/adb-shizuku-check.js");
  const { lanIps, vpnIps } = filterAndSortLanAddresses({
    lo: [{ address: "127.0.0.1", family: "IPv4", internal: true }],
    rmnet_data0: [{ address: "10.20.30.40", family: "IPv4", internal: false }],
    "v4-rmnet_data1": [{ address: "10.99.1.5", family: "IPv4", internal: false }],
    ccmni0: [{ address: "10.12.34.56", family: "IPv4", internal: false }],
    clat4: [{ address: "192.0.0.4", family: "IPv4", internal: false }],
    dummy0: [{ address: "10.0.0.1", family: "IPv4", internal: false }],
    tun0: [{ address: "100.64.0.9", family: "IPv4", internal: false }],
    wlan0: [{ address: "192.168.1.100", family: "IPv4", internal: false }],
  });
  assert.deepEqual(lanIps, ["192.168.1.100"]);
  assert.deepEqual(vpnIps, ["100.64.0.9"]);
});

test("PhoneLocalScrcpyStreamer & scrcpy-protocol: zero-PC-ADB dedicated port video/audio WS stream, control forwarding, and auth", async () => {
  const {
    ScrcpyVideoStreamParser,
    ScrcpyAudioStreamParser,
    encodeScrcpyControlCommand,
  } = await import("../lib/scrcpy-protocol.js");
  const { PhoneLocalScrcpyStreamer } = await import("../lib/local-scrcpy-streamer.js");
  const { PhoneAuthStore } = await import("../lib/auth-store.js");
  const { default: net } = await import("node:net");

  // 1. Verify exact scrcpy v3.3.3 binary control packet serialization
  const touchPkts = encodeScrcpyControlCommand({
    type: "touch-down",
    pointerId: 1,
    x: 100,
    y: 200,
    width: 1080,
    height: 2400,
  });
  assert.equal(touchPkts.length, 1);
  assert.equal(
    touchPkts[0].toString("hex"),
    "0200000000000000000100000064000000c804380960ffff0000000100000001"
  );
  const keyPkts = encodeScrcpyControlCommand({ type: "key", keyCode: "BACK", action: "down" });
  assert.equal(keyPkts[0].toString("hex"), "0000000000040000000000000000");

  // 2. End-to-end loopback DshScrcpyTcpBridge -> PhoneLocalScrcpyStreamer -> authenticated WS client
  const dir = mkdtempSync(join(tmpdir(), "dsh-phone-lan-stream-"));
  const authStore = new PhoneAuthStore({ filePath: join(dir, "auth.json"), deviceName: "DemoPhone" });
  const issued = authStore.issueClientToken({ clientName: "TestPC", platform: "win32", transport: "lan" });

  const receivedControlChunks = [];
  const openBridgeSockets = [];

  const streamer = new PhoneLocalScrcpyStreamer({
    authStore,
    bindHost: "127.0.0.1",
    preferredPort: 0,
    heartbeatIntervalMs: 120,
    idleStopDelayMs: 5000,
    async launchBridgeOverride({ tcpPort, token, hasAudio, hasControl }) {
      const connectRole = (role) =>
        new Promise((resolveSock, rejectSock) => {
          const s = net.connect(tcpPort, "127.0.0.1", () => {
            s.write(`DSH_SCRCPY_V1 ${token} ${role}\n`);
            resolveSock(s);
          });
          s.on("error", rejectSock);
          openBridgeSockets.push(s);
        });

      const videoSock = await connectRole("video");
      const audioSock = hasAudio ? await connectRole("audio") : null;
      const controlSock = hasControl ? await connectRole("control") : null;

      if (controlSock) {
        controlSock.on("data", (d) => receivedControlChunks.push(Buffer.from(d)));
      }

      // Send 12-byte scrcpy video codec meta (h264 1080x2400) + config packet + keyframe packet
      const codecMeta = Buffer.alloc(12);
      codecMeta.write("h264", 0, "ascii");
      codecMeta.writeUInt32BE(1080, 4);
      codecMeta.writeUInt32BE(2400, 8);

      const sps = Buffer.from([0, 0, 0, 1, 0x67, 0x42, 0x00, 0x1f]);
      const cfgHdr = Buffer.alloc(12);
      cfgHdr.writeBigUInt64BE(1n << 63n, 0);
      cfgHdr.writeUInt32BE(sps.length, 8);

      const idr = Buffer.from([0, 0, 0, 1, 0x65, 0x88, 0x84, 0x21]);
      const kfHdr = Buffer.alloc(12);
      kfHdr.writeBigUInt64BE((1n << 62n) | 1000n, 0);
      kfHdr.writeUInt32BE(idr.length, 8);

      videoSock.write(Buffer.concat([codecMeta, cfgHdr, sps, kfHdr, idr]));

      if (audioSock) {
        const aMeta = Buffer.alloc(4);
        aMeta.writeUInt32BE(0x00726177, 0);
        const pcm = Buffer.from([1, 2, 3, 4, 5, 6, 7, 8]);
        const aHdr = Buffer.alloc(12);
        aHdr.writeBigUInt64BE(2000n, 0);
        aHdr.writeUInt32BE(pcm.length, 8);
        audioSock.write(Buffer.concat([aMeta, aHdr, pcm]));
      }
    },
  });

  try {
    const port = await streamer.startServer();
    assert.ok(port > 0);

    // Connect raw WebSocket client using Node built-in global WebSocket (Node 22+) or manual upgrade check
    // First test unauthorized upgrade -> 401
    const unauthStatus = await new Promise((resolve) => {
      const s = net.connect(port, "127.0.0.1", () => {
        s.write(
          "GET /bridge/v1/screen/ws HTTP/1.1\r\nHost: 127.0.0.1\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n"
        );
      });
      s.once("data", (d) => {
        resolve(d.toString("ascii").split("\r\n")[0]);
        s.destroy();
      });
    });
    assert.ok(unauthStatus.includes("401"), `Expected 401 for unauthenticated WS, got ${unauthStatus}`);

    // Authenticated WebSocket via Node's native WebSocket (with ?token= query param)
    const ws = new WebSocket(`ws://127.0.0.1:${port}/bridge/v1/screen/ws?token=${encodeURIComponent(issued.clientToken)}`);
    ws.binaryType = "arraybuffer";
    const binaryFrames = [];
    const textMessages = [];

    await new Promise((resolve, reject) => {
      ws.addEventListener("open", () => {
        ws.send(JSON.stringify({ type: "start", quality: "high", audioMode: "pc-only", displayId: 0 }));
      });
      ws.addEventListener("message", (ev) => {
        if (typeof ev.data === "string") {
          textMessages.push(JSON.parse(ev.data));
        } else {
          binaryFrames.push(Buffer.from(ev.data));
          if (binaryFrames.some((b) => b[0] === 1) && binaryFrames.some((b) => b[0] === 2) && binaryFrames.some((b) => b[0] === 5)) {
            resolve();
          }
        }
      });
      ws.addEventListener("error", (e) => reject(e));
      setTimeout(() => reject(new Error("Timed out waiting for direct LAN video+audio frames")), 4000);
    });

    assert.ok(binaryFrames.some((b) => b[0] === 1), "Must receive scrcpy-config frame (kind=1)");
    assert.ok(binaryFrames.some((b) => b[0] === 2 && (b[13] & 1) === 1), "Must receive scrcpy keyframe (kind=2, keyframe=1)");
    assert.ok(binaryFrames.some((b) => b[0] === 5), "Must receive scrcpy-audio PCM frame (kind=5)");

    // Send touch control over WS -> must arrive as exact 32-byte scrcpy INJECT_TOUCH_EVENT on controlTcp!
    ws.send(
      JSON.stringify({
        type: "control",
        command: { type: "touch-down", pointerId: 1, x: 100, y: 200, width: 1080, height: 2400 },
      })
    );
    await new Promise((r) => setTimeout(r, 80));
    const ctrlAll = Buffer.concat(receivedControlChunks);
    assert.equal(
      ctrlAll.toString("hex"),
      "0200000000000000000100000064000000c804380960ffff0000000100000001"
    );

    ws.close();
    void ScrcpyVideoStreamParser;
    void ScrcpyAudioStreamParser;
  } finally {
    for (const s of openBridgeSockets) {
      try { s.destroy(); } catch {}
    }
    await streamer.stop();
    rmSync(dir, { recursive: true, force: true });
  }
});
