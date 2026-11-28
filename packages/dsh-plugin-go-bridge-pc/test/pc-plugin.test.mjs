import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import {
  RemoteToolRegistrar,
  ReverseApiRelay,
  encodeBinaryVideoFrame,
  mountPcBridgeWebRoutes,
} from "../lib/index.js";

function createMockReqRes(method, url, { body, headers = {}, remoteAddress = "127.0.0.1" } = {}) {
  const req = new EventEmitter();
  req.method = method;
  req.url = url;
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
    writeHead(code, hdrs = {}) {
      statusCode = code;
      responseHeaders = hdrs;
      res.headersSent = true;
    },
    write(chunk) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), "utf8"));
    },
    end(chunk) {
      if (chunk !== undefined) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), "utf8"));
      }
      const raw = Buffer.concat(chunks);
      const text = raw.toString("utf8");
      let json = null;
      try {
        json = text ? JSON.parse(text) : null;
      } catch {
        // Non-JSON body (HTML/SSE/binary)
      }
      finished({ status: statusCode, headers: responseHeaders, raw, text, json });
    },
  };

  queueMicrotask(() => {
    if (body !== undefined) {
      req.emit("data", Buffer.from(typeof body === "string" ? body : JSON.stringify(body), "utf8"));
    }
    req.emit("end");
  });

  return { req, res, done };
}

test("RemoteToolRegistrar: dual API endpoint switching, dynamic phone tools mount/dispose, and systemPrompt", async () => {
  const registered = new Map();
  let promptText = "";

  const mockToolsService = {
    register(def) {
      registered.set(def.name, def);
      return () => {
        registered.delete(def.name);
      };
    },
  };

  const mockPromptService = {
    section({ text }) {
      promptText = text;
      return () => {
        promptText = "";
      };
    },
  };

  let endpointMode = "pc";
  let controlMode = "view-only";
  const executedCalls = [];

  const mockHost = {
    getStateSummary: () => ({ endpointMode, controlMode }),
    getEndpointMode: () => endpointMode,
    setEndpointMode: async (m) => {
      endpointMode = m;
      return { ok: true, endpointMode };
    },
    getControlMode: () => controlMode,
    setControlMode: (m) => {
      controlMode = m;
      return controlMode;
    },
    executePhoneTool: async (name, args) => {
      executedCalls.push({ name, args });
      return {
        ok: true,
        blocks: [
          { type: "text", text: `Executed ${name}` },
          { type: "image", mimeType: "image/png", data: "iVBORw0KGgo=" },
        ],
      };
    },
    sendPhoneChat: async ({ prompt }) => ({ ok: true, reply: `Phone said: ${prompt}` }),
    listPhoneSessions: async () => [{ id: "s1", title: "Phone Chat 1" }],
    capturePhoneScreenshot: async (displayId = 0) => ({
      base64Png: "iVBORw0KGgo=",
      width: 1080,
      height: 2400,
      displayId,
    }),
    runAdbAction: async (action, params) => {
      if (controlMode === "view-only") {
        return { ok: false, code: "CONTROL_MODE_VIEW_ONLY", message: "当前为仅查看模式" };
      }
      return { ok: true, output: `did ${action} ${JSON.stringify(params)}` };
    },
  };

  const ctx = {
    get: (k) => (k === "tools" ? mockToolsService : k === "systemPrompt" ? mockPromptService : undefined),
  };

  const registrar = new RemoteToolRegistrar(ctx, mockHost, { prefix: "dshgo__" });
  registrar.attach();

  // Static tools always mounted
  assert.ok(registered.has("dshgo_bridge_status"));
  assert.ok(registered.has("dshgo_switch_endpoint"));
  assert.ok(registered.has("dshgo_phone_chat"));
  assert.ok(registered.has("dshgo_screen_snapshot"));
  assert.ok(registered.has("dshgo_adb_action"));

  // Mount all phone tools in PC endpoint mode
  const synced = registrar.syncPhoneTools(
    [
      {
        name: "mcp__phone__screen",
        description: "Inspect phone UI tree",
        parameters: { type: "object", properties: { detail: { type: "boolean" } } },
        source: "mcp:phone",
      },
      {
        name: "read_file",
        description: "Read file on phone",
        parameters: { type: "object", properties: { path: { type: "string" } } },
        source: "builtin",
      },
    ],
    true
  );
  assert.equal(synced.length, 2);
  assert.ok(registered.has("dshgo__mcp__phone__screen"));
  assert.ok(registered.has("dshgo__read_file"));
  assert.match(promptText, /PC 接入点/);
  assert.match(promptText, /dshgo__mcp__phone__screen/);

  // Execute dynamic proxied phone tool and render multimodal output
  const proxyDef = registered.get("dshgo__mcp__phone__screen");
  const result = await proxyDef.execute({ detail: true });
  assert.equal(executedCalls.length, 1);
  assert.equal(executedCalls[0].name, "mcp__phone__screen");
  const rendered = proxyDef.output.render({}, result);
  assert.equal(rendered.length, 2);
  assert.equal(rendered[1].type, "image");

  // View-only blocks dshgo_adb_action but allows dshgo_screen_snapshot
  const blocked = await registered.get("dshgo_adb_action").execute({ action: "tap", params: { x: 10, y: 20 } });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.code, "CONTROL_MODE_VIEW_ONLY");

  const shot = await registered.get("dshgo_screen_snapshot").execute({ displayId: 0 });
  assert.equal(shot.width, 1080);

  // Switch to takeover -> adb_action succeeds
  controlMode = "takeover";
  registrar.refreshSystemPrompt();
  assert.match(promptText, /接管操作/);
  const allowed = await registered.get("dshgo_adb_action").execute({ action: "tap", params: { x: 10, y: 20 } });
  assert.equal(allowed.ok, true);

  // Switch to Phone endpoint mode -> dynamic dshgo__* tools cleanly disposed while static tools remain
  endpointMode = "phone";
  registrar.syncPhoneTools([], false);
  assert.equal(registered.has("dshgo__mcp__phone__screen"), false);
  assert.equal(registered.has("dshgo__read_file"), false);
  assert.ok(registered.has("dshgo_phone_chat"));
  assert.match(promptText, /手机 dsh-Go 接入点/);

  const phoneChatRes = await registered.get("dshgo_phone_chat").execute({ action: "send", prompt: "打开设置" });
  assert.equal(phoneChatRes.reply, "Phone said: 打开设置");

  registrar.dispose();
  assert.equal(registered.size, 0);
});

test("mountPcBridgeWebRoutes: enforces connection.requestRejection guard and binary frame envelope", async () => {
  let controlMode = "view-only";
  let endpointMode = "pc";
  const mockController = Object.assign(new EventEmitter(), {
    getState: () => ({ phase: "authorized", controlMode, endpointMode }),
    setControlMode: (m) => {
      controlMode = m;
      return m;
    },
    setEndpointMode: async (m) => {
      endpointMode = m;
      return { ok: true, endpointMode: m };
    },
  });

  const mockConnection = {
    requestRejection: (req) => (req.headers.cookie === "dsh-auth-ok=1" ? undefined : 401),
  };

  const routes = mountPcBridgeWebRoutes({ get: (k) => (k === "connection" ? mockConnection : undefined) }, mockController);
  try {
    // Unauthenticated request rejected by DSH connection guard
    const unauth = createMockReqRes("GET", "/dsh-go-bridge/api/state");
    await routes.handleHttp(unauth.req, unauth.res);
    const unauthOut = await unauth.done;
    assert.equal(unauthOut.status, 401);

    // Authenticated state request passes
    const authed = createMockReqRes("GET", "/dsh-go-bridge/api/state", {
      headers: { cookie: "dsh-auth-ok=1" },
    });
    await routes.handleHttp(authed.req, authed.res);
    const authedOut = await authed.done;
    assert.equal(authedOut.status, 200);
    assert.equal(authedOut.json.phase, "authorized");

    // Control mode switch endpoint
    const toggle = createMockReqRes("POST", "/dsh-go-bridge/api/control-mode", {
      headers: { cookie: "dsh-auth-ok=1" },
      body: { mode: "takeover" },
    });
    await routes.handleHttp(toggle.req, toggle.res);
    const toggleOut = await toggle.done;
    assert.equal(toggleOut.status, 200);
    assert.equal(toggleOut.json.controlMode, "takeover");
    assert.equal(controlMode, "takeover");

    // Studio HTML served cleanly when authenticated
    const studio = createMockReqRes("GET", "/dsh-go-bridge/studio", {
      headers: { cookie: "dsh-auth-ok=1" },
    });
    await routes.handleHttp(studio.req, studio.res);
    const studioOut = await studio.done;
    assert.equal(studioOut.status, 200);
    assert.match(studioOut.text, /DSH Go Bridge Studio/);

    // Verify binary video framing header layout
    const cfgBuf = encodeBinaryVideoFrame({
      kind: "scrcpy-config",
      codec: "h264",
      width: 1080,
      height: 2400,
      displayId: 2,
      data: new Uint8Array([0x00, 0x00, 0x00, 0x01, 0x67]),
    });
    assert.equal(cfgBuf[0], 1);
    assert.equal(cfgBuf.readUInt32BE(1), 1080);
    assert.equal(cfgBuf.readUInt32BE(5), 2400);
    assert.equal(cfgBuf.readUInt32BE(9), 2);
    assert.equal(cfgBuf.byteLength, 19);

    const frameBuf = encodeBinaryVideoFrame({
      kind: "scrcpy-frame",
      codec: "h264",
      keyframe: true,
      pts: 123n,
      displayId: 0,
      data: new Uint8Array([0xaa, 0xbb]),
    });
    assert.equal(frameBuf[0], 2);
    assert.equal(frameBuf[13], 1);
  } finally {
    routes.dispose();
  }
});

test("ReverseApiRelay: loopback guard, session token enforcement, /v1/models and /v1/chat/completions", async () => {
  const mockLlm = {
    listProviders: () => [{ provider: "deepseek" }],
    listModels: async () => [{ id: "deepseek-chat" }],
    stream: async function* () {
      yield { type: "text-delta", delta: "你好，" };
      yield { type: "text-delta", delta: "手机端！" };
    },
  };

  const relay = new ReverseApiRelay({ get: (k) => (k === "llm" ? mockLlm : undefined) }, 3091);
  const secret = relay.ensureSessionSecret();

  // Non-loopback blocked (403)
  const nonLoop = createMockReqRes("GET", "/v1/models", {
    remoteAddress: "192.168.1.9",
    headers: { authorization: `Bearer ${secret}` },
  });
  await relay.handleRequest(nonLoop.req, nonLoop.res);
  assert.equal((await nonLoop.done).status, 403);

  // Wrong token blocked (401)
  const badAuth = createMockReqRes("GET", "/v1/models", {
    headers: { authorization: "Bearer wrong" },
  });
  await relay.handleRequest(badAuth.req, badAuth.res);
  assert.equal((await badAuth.done).status, 401);

  // /v1/models succeeds with valid session secret
  const modelsReq = createMockReqRes("GET", "/v1/models", {
    headers: { authorization: `Bearer ${secret}` },
  });
  await relay.handleRequest(modelsReq.req, modelsReq.res);
  const modelsOut = await modelsReq.done;
  assert.equal(modelsOut.status, 200);
  assert.equal(modelsOut.json.data[0].id, "deepseek/deepseek-chat");

  // Non-streaming /v1/chat/completions relays through PC ctx.llm
  const chatReq = createMockReqRes("POST", "/v1/chat/completions", {
    headers: { authorization: `Bearer ${secret}` },
    body: {
      model: "deepseek/deepseek-chat",
      messages: [{ role: "user", content: "hi" }],
      stream: false,
    },
  });
  await relay.handleRequest(chatReq.req, chatReq.res);
  const chatOut = await chatReq.done;
  assert.equal(chatOut.status, 200);
  assert.equal(chatOut.json.choices[0].message.content, "你好，手机端！");

  // Streaming SSE /v1/chat/completions
  const sseReq = createMockReqRes("POST", "/v1/chat/completions", {
    headers: { authorization: `Bearer ${secret}` },
    body: {
      model: "deepseek-chat",
      messages: [{ role: "user", content: "stream" }],
      stream: true,
    },
  });
  await relay.handleRequest(sseReq.req, sseReq.res);
  const sseOut = await sseReq.done;
  assert.equal(sseOut.status, 200);
  assert.match(sseOut.text, /你好，/);
  assert.match(sseOut.text, /data: \[DONE\]/);

  // After stop(), secret is cleared -> immediately returns 401
  await relay.stop();
  const afterStop = createMockReqRes("GET", "/v1/models", {
    headers: { authorization: `Bearer ${secret}` },
  });
  await relay.handleRequest(afterStop.req, afterStop.res);
  assert.equal((await afterStop.done).status, 401);
});

test("wrapped lib/client.js loads via window.__ModuleLoader__ and registers dsh web sidebar & slots", () => {
  const clientCode = readFileSync(new URL("../lib/client.js", import.meta.url), "utf8");
  let loadedEntry = null;
  const sandbox = {
    console,
    ReadableStream,
    WritableStream,
    TransformStream,
    TextEncoder,
    TextDecoder,
    URL,
    Blob,
    performance,
    window: {
      __ModuleLoader__: {
        load(entry) {
          loadedEntry = entry;
        },
      },
    },
    globalThis: undefined,
  };
  sandbox.globalThis = sandbox;

  vm.runInNewContext(clientCode, sandbox);
  assert.equal(loadedEntry?.id, "dsh-plugin-go-bridge-pc");
  assert.equal(typeof loadedEntry?.factory, "function");

  const fakeReact = {
    useState: () => [null, () => {}],
    useEffect: () => {},
    useRef: () => ({ current: null }),
    useMemo: (fn) => fn(),
    useCallback: (fn) => fn,
  };
  const fakeJsx = { jsx: () => null, jsxs: () => null, Fragment: Symbol("Fragment") };
  const modExports = loadedEntry.factory((id) => {
    if (id === "react") return fakeReact;
    if (id === "react/jsx-runtime") return fakeJsx;
    throw new Error(`Unexpected external require: ${id}`);
  });

  assert.equal(modExports.name, "dsh-go-bridge");
  assert.equal(typeof modExports.apply, "function");

  const registeredTabs = [];
  const injectedSlots = [];
  const registeredSlotSpecs = [];
  modExports.apply({
    sidebarRightTabs: { register: (t) => (registeredTabs.push(t), () => {}) },
    slots: {
      register: (opts, Comp) => {
        const spec = { opts, Comp };
        registeredSlotSpecs.push(spec);
        return spec;
      },
      inject: (slot, factory) => {
        const spec = typeof factory === "function" ? factory() : factory;
        injectedSlots.push({ slot, spec });
        return () => {};
      },
    },
  });

  assert.equal(registeredTabs.length, 1);
  assert.equal(registeredTabs[0].kind, "dsh-go-bridge");
  assert.equal(registeredSlotSpecs.length, 4);
  assert.ok(injectedSlots.some((s) => s.slot === "sidebar.right.pane.tab"));
  assert.ok(injectedSlots.some((s) => s.slot === "sidebar.footer.action"));
  assert.ok(injectedSlots.some((s) => s.slot === "settings.plugins.tab"));
});
