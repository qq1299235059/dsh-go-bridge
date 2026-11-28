import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import vm from "node:vm";
import { encodeBinaryVideoFrame } from "@dsh-go-bridge/core";
import {
  PcBridgeController,
  PhoneLlmAdapter,
  RemoteToolRegistrar,
  mountPcBridgeWebRoutes,
  mountPhoneLlmAdapter,
  mountPresetToolsForController,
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
        // Non-JSON body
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

test("PhoneLlmAdapter: providerInfo, conditional listModels, BlockAssembler chunks, and adapters-updated", async () => {
  let authorized = false;
  let models = [
    { id: "phone-default", name: "手机 dsh-Go 默认" },
    { id: "deepseek-chat", name: "Phone DeepSeek Chat" },
  ];
  let adaptersUpdatedCount = 0;

  const host = Object.assign(new EventEmitter(), {
    isAuthorized: () => authorized,
    getPhoneLlmModels: () => (authorized ? models : []),
    async *streamPhoneLlm(req) {
      assert.equal(req.model, "deepseek-chat");
      assert.equal(req.system, "Be helpful");
      yield { type: "reasoning-delta", text: "思考中" };
      yield { type: "text-delta", text: "你好，" };
      yield { type: "text-delta", text: "手机！" };
      yield { type: "finish", reason: "stop" };
    },
  });

  const registered = new Map();
  const mockLlm = {
    registerAdapter(providers, adapter) {
      for (const p of providers) registered.set(p, adapter);
      return () => {
        for (const p of providers) registered.delete(p);
      };
    },
    emitAdaptersUpdated() {
      adaptersUpdatedCount++;
    },
  };

  const mounted = mountPhoneLlmAdapter({ get: (k) => (k === "llm" ? mockLlm : undefined) }, host);
  try {
    const adapter = registered.get("dsh-go-phone");
    assert.ok(adapter instanceof PhoneLlmAdapter);
    assert.deepEqual(adapter.providerInfo("dsh-go-phone"), { id: "dsh-go-phone", name: "手机 dsh-Go" });

    // Empty when disconnected/unauthorized
    assert.deepEqual(await adapter.listModels("dsh-go-phone"), []);

    // Populated when authorized + emits adapters updated + filters/dedups malformed entries
    authorized = true;
    host.emit("llm-updated", models);
    assert.equal(adaptersUpdatedCount, 1);

    const listed = await adapter.listModels("dsh-go-phone");
    assert.equal(listed.length, 2);
    assert.equal(listed[0].provider, "dsh-go-phone");
    assert.equal(listed[1].id, "deepseek-chat");

    models = [
      { id: "", name: "Empty" },
      { id: 123, name: "Bad" },
      { id: "deepseek-chat", name: "First" },
      { id: "deepseek-chat", name: "Duplicate" },
      { id: "  qwen-max  ", name: "" },
    ];
    const deduped = await adapter.listModels("dsh-go-phone");
    assert.deepEqual(
      deduped.map((m) => ({ id: m.id, name: m.name, provider: m.provider })),
      [
        { provider: "dsh-go-phone", id: "deepseek-chat", name: "First" },
        { provider: "dsh-go-phone", id: "qwen-max", name: "qwen-max" },
      ]
    );

    models = [{ id: "   ", name: "Blank" }];
    const fallbackList = await adapter.listModels("dsh-go-phone");
    assert.equal(fallbackList.length, 1);
    assert.equal(fallbackList[0].id, "phone-default");
    assert.equal(fallbackList[0].provider, "dsh-go-phone");

    const prepared = await adapter.prepareCall("dsh-go-phone", "deepseek-chat");
    assert.equal(prepared.model.id, "deepseek-chat");
    // Must always provide a positive contextWindow > compaction-basic's 65536 headroom
    assert.equal(prepared.model.context.contextWindow, 131072);

    // Explicit contextWindow & defaultMaxTokens from phone are forwarded verbatim
    models = [
      {
        id: "deepseek-v4.1-flash",
        name: "DeepSeek V4.1 Flash",
        contextWindow: 200000,
        defaultMaxTokens: 16384,
      },
    ];
    const resolvedV4 = await adapter.resolveModel("dsh-go-phone", "deepseek-v4.1-flash");
    assert.deepEqual(resolvedV4.context, { contextWindow: 200000 });
    assert.equal(resolvedV4.defaultMaxTokens, 16384);

    const chunks = [];
    for await (const c of prepared.stream({
      provider: "dsh-go-phone",
      model: "deepseek-chat",
      messages: [
        { role: "system", content: [{ type: "text", text: "Be helpful" }] },
        { role: "user", content: [{ type: "text", text: "hi" }] },
      ],
    })) {
      chunks.push(c);
    }

    assert.deepEqual(chunks, [
      { type: "block-start", index: 0, blockType: "reasoning" },
      { type: "reasoning-delta", index: 0, text: "思考中" },
      { type: "block-end", index: 0, block: { type: "reasoning", text: "思考中" } },
      { type: "block-start", index: 1, blockType: "text" },
      { type: "text-delta", index: 1, text: "你好，" },
      { type: "text-delta", index: 1, text: "手机！" },
      { type: "block-end", index: 1, block: { type: "text", text: "你好，手机！" } },
      { type: "finish", reason: { kind: "stop" } },
    ]);

    // Tool-call streaming + canonical array message preservation
    let capturedReq = null;
    const toolAdapter = new PhoneLlmAdapter({
      isAuthorized: () => true,
      getPhoneLlmModels: () => models,
      on: () => {},
      off: () => {},
      async *streamPhoneLlm(req) {
        capturedReq = req;
        yield { type: "block-start", index: 0, blockType: "tool-call" };
        yield { type: "tool-call-delta", index: 0, id: "call_1", name: "dshgo__mcp__phone__screen", argumentsDelta: '{"detail":true}' };
        yield { type: "block-end", index: 0, block: { type: "tool-call", id: "call_1", name: "dshgo__mcp__phone__screen", arguments: '{"detail":true}' } };
        yield { type: "finish", reason: { kind: "tool-calls" } };
      },
    });
    const toolChunks = [];
    for await (const c of toolAdapter.stream({
      provider: "dsh-go-phone",
      model: "deepseek-v4.1-flash",
      messages: [{ role: "user", content: [{ type: "text", text: "看下手机屏幕" }] }],
      tools: [{ name: "dshgo__mcp__phone__screen", description: "screen", parameters: { type: "object", properties: {} } }],
    })) {
      toolChunks.push(c);
    }
    assert.ok(Array.isArray(capturedReq.messages[0].content), "messages[].content must remain canonical block arrays");
    assert.equal(capturedReq.tools.length, 1);
    assert.equal(toolChunks.at(-1)?.reason?.kind, "tool-calls");

    // Error propagation -> terminal error finish chunk
    const errAdapter = new PhoneLlmAdapter({
      isAuthorized: () => true,
      getPhoneLlmModels: () => [],
      on: () => {},
      off: () => {},
      async *streamPhoneLlm() {
        yield { type: "text-delta", text: "partial" };
        yield { type: "error", message: "boom" };
      },
    });
    const errChunks = [];
    for await (const c of errAdapter.stream({ provider: "dsh-go-phone", model: "phone-default", messages: [] })) {
      errChunks.push(c);
    }
    assert.equal(errChunks.at(-1)?.type, "finish");
    assert.equal(errChunks.at(-1)?.reason?.kind, "error");
    assert.equal(errChunks.at(-1)?.reason?.failure?.message, "boom");
  } finally {
    mounted.dispose();
    assert.equal(registered.has("dsh-go-phone"), false);
  }
});

test("preset-tools & RemoteToolRegistrar: scoped isolation and dynamic phone-only <-> collaborate toggle", async () => {
  const scopedTools = new Map();
  const rootTools = new Map();
  let promptText = "";
  let toolsChangeEmits = 0;

  const mockScopedToolsService = {
    register(def) {
      scopedTools.set(def.name, def);
      return () => scopedTools.delete(def.name);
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

  let toolScope = "phone-only";
  let controlMode = "view-only";
  const mountedCollabPlugins = new Set();
  const importedSpecs = [];

  const mockController = Object.assign(new EventEmitter(), {
    isAuthorized: () => true,
    getPhoneTools: () => [
      {
        name: "mcp__phone__screen",
        description: "Inspect phone UI tree",
        parameters: { type: "object", properties: {} },
        source: "mcp:phone",
      },
    ],
    getToolOptions: () => ({ prefix: "dshgo__" }),
    getStateSummary: () => ({ toolScope, controlMode }),
    getToolScope: () => toolScope,
    getControlMode: () => controlMode,
    executePhoneTool: async (name, args) => ({ ok: true, value: { name, args } }),
    capturePhoneScreenshot: async (displayId = 0) => ({
      base64Png: "iVBORw0KGgo=",
      width: 1080,
      height: 2400,
      displayId,
    }),
    runAdbAction: async (action) =>
      controlMode === "view-only"
        ? { ok: false, code: "CONTROL_MODE_VIEW_ONLY", message: "仅查看" }
        : { ok: true, output: action },
  });

  const mockPresetCtx = {
    get: (k) => (k === "tools" ? mockScopedToolsService : k === "systemPrompt" ? mockPromptService : undefined),
    loader: {
      async import(pkg) {
        importedSpecs.push(pkg);
        return { default: { pkg } };
      },
    },
    plugin(plugin) {
      mountedCollabPlugins.add(plugin.pkg);
      return {
        dispose() {
          mountedCollabPlugins.delete(plugin.pkg);
        },
      };
    },
    root: {
      emit(evt) {
        if (evt === "tools/change") toolsChangeEmits++;
      },
    },
  };

  const handle = mountPresetToolsForController(mockPresetCtx, mockController);
  try {
    await handle.syncNow();

    // Isolated inside preset scope; rootTools untouched
    assert.equal(rootTools.size, 0);
    assert.ok(scopedTools.has("dshgo_bridge_status"));
    assert.ok(scopedTools.has("dshgo_screen_snapshot"));
    assert.ok(scopedTools.has("dshgo_adb_action"));
    assert.ok(scopedTools.has("dshgo__mcp__phone__screen"));
    assert.equal(scopedTools.has("dshgo_switch_endpoint"), false);
    assert.equal(scopedTools.has("dshgo_phone_chat"), false);
    assert.match(promptText, /仅控制手机/);
    assert.equal(mountedCollabPlugins.size, 0);

    // Switch to collaborate -> imports & mounts 4 PC plugins inside preset scope
    toolScope = "collaborate";
    mockController.emit("tool-scope-change", "collaborate");
    await handle.syncNow();

    assert.equal(importedSpecs.length, 4);
    assert.equal(mountedCollabPlugins.size, 4);
    assert.ok(mountedCollabPlugins.has("@deepseek-ai/dsh-tool-fs"));
    assert.ok(mountedCollabPlugins.has("@deepseek-ai/dsh-tool-fs-search"));
    assert.ok(mountedCollabPlugins.has("@deepseek-ai/dsh-tool-web"));
    assert.ok(toolsChangeEmits >= 1);
    assert.match(promptText, /跨端协作/);

    // Switch back to phone-only -> immediately disposes all collaboration forks & emits tools/change
    const prevEmits = toolsChangeEmits;
    toolScope = "phone-only";
    mockController.emit("tool-scope-change", "phone-only");
    await handle.syncNow();

    assert.equal(mountedCollabPlugins.size, 0);
    assert.ok(toolsChangeEmits > prevEmits);
    assert.match(promptText, /仅控制手机/);
  } finally {
    handle.dispose();
    assert.equal(scopedTools.size, 0);
  }
});

test("PcBridgeController: persists toolScope in prefs.json and exposes v4 BridgeSnapshotState", async () => {
  const dir = mkdtempSync(join(tmpdir(), "dshgb-pc-ctrl-"));
  try {
    const prefsPath = join(dir, "prefs.json");
    const vaultPath = join(dir, "vault.json");
    const ctrl1 = new PcBridgeController({}, { prefsPath, vaultPath, autoConnect: false });
    assert.equal(ctrl1.getToolScope(), "phone-only");
    ctrl1.setToolScope("collaborate");
    assert.equal(ctrl1.getToolScope(), "collaborate");
    const st = ctrl1.getState();
    assert.equal(st.toolScope, "collaborate");
    assert.equal(st.activeHost, null);
    assert.equal(st.activeBridgePort, null);
    assert.equal(st.activeTransport, null);
    assert.ok(Array.isArray(st.phoneLlmModels));
    assert.ok(Array.isArray(st.pairedDevices));
    await ctrl1.stop();

    const ctrl2 = new PcBridgeController({}, { prefsPath, vaultPath, autoConnect: false });
    assert.equal(ctrl2.getToolScope(), "collaborate");
    await ctrl2.stop();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("mountPcBridgeWebRoutes: enforces auth guard, exposes tool-scope & connect-direct, removes legacy routes", async () => {
  let controlMode = "view-only";
  let toolScope = "phone-only";
  let directCall = null;

  const mockController = Object.assign(new EventEmitter(), {
    getState: () => ({
      phase: "authorized",
      controlMode,
      toolScope,
      activeHost: directCall?.host ?? null,
      activeBridgePort: directCall?.port ?? null,
    }),
    setControlMode: (m) => {
      controlMode = m;
      return m;
    },
    setToolScope: (s) => {
      toolScope = s;
      return s;
    },
    connectDirect: async (host, port, code) => {
      directCall = { host, port, code };
      return mockController.getState();
    },
  });

  const mockConnection = {
    requestRejection: (req) => (req.headers.cookie === "dsh-auth-ok=1" ? undefined : 401),
  };

  const routes = mountPcBridgeWebRoutes({ get: (k) => (k === "connection" ? mockConnection : undefined) }, mockController);
  try {
    // Unauthenticated rejected
    const unauth = createMockReqRes("GET", "/dsh-go-bridge/api/state");
    await routes.handleHttp(unauth.req, unauth.res);
    assert.equal((await unauth.done).status, 401);

    // tool-scope toggle
    const scopeRes = createMockReqRes("POST", "/dsh-go-bridge/api/tool-scope", {
      headers: { cookie: "dsh-auth-ok=1" },
      body: { scope: "collaborate" },
    });
    await routes.handleHttp(scopeRes.req, scopeRes.res);
    const scopeOut = await scopeRes.done;
    assert.equal(scopeOut.status, 200);
    assert.equal(scopeOut.json.toolScope, "collaborate");
    assert.equal(toolScope, "collaborate");

    // connect-direct
    const directRes = createMockReqRes("POST", "/dsh-go-bridge/api/connect-direct", {
      headers: { cookie: "dsh-auth-ok=1" },
      body: { host: "192.168.1.42", port: 3089, code: "ABCD-2345" },
    });
    await routes.handleHttp(directRes.req, directRes.res);
    const directOut = await directRes.done;
    assert.equal(directOut.status, 200);
    assert.deepEqual(directCall, { host: "192.168.1.42", port: 3089, code: "ABCD-2345" });

    // Removed legacy routes return 404
    for (const [method, path] of [
      ["GET", "/dsh-go-bridge/studio"],
      ["GET", "/dsh-go-bridge/studio-bundle.js"],
      ["POST", "/dsh-go-bridge/api/endpoint-mode"],
      ["POST", "/dsh-go-bridge/api/reverse-relay"],
      ["POST", "/dsh-go-bridge/api/push-phone-plugin"],
      ["GET", "/dsh-go-bridge/api/phone-sessions"],
      ["POST", "/dsh-go-bridge/api/phone-prompt"],
    ]) {
      const legacy = createMockReqRes(method, path, { headers: { cookie: "dsh-auth-ok=1" }, body: {} });
      await routes.handleHttp(legacy.req, legacy.res);
      assert.equal((await legacy.done).status, 404, `Expected 404 for ${method} ${path}`);
    }

    // Binary video frame layout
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
  } finally {
    routes.dispose();
  }
});

test("wrapped lib/client.js loads in window.__ModuleLoader__, omits footer action, and filters dsh-go-phone by agentPreset", () => {
  const rootClientUrl = new URL("../../../lib/client.js", import.meta.url);
  const pkgClientUrl = new URL("../lib/client.js", import.meta.url);
  const clientPath = existsSync(rootClientUrl) ? rootClientUrl : pkgClientUrl;
  assert.ok(existsSync(clientPath), "client.js bundle must exist");

  const clientCode = readFileSync(clientPath, "utf8");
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
    document: {
      head: { appendChild: () => {} },
      querySelector: () => null,
      getElementById: () => null,
      createElement: () => ({ id: "", dataset: {}, textContent: "" }),
    },
    globalThis: undefined,
  };
  sandbox.globalThis = sandbox;

  vm.runInNewContext(clientCode, sandbox);
  assert.ok(loadedEntry?.id === "dsh-go-bridge" || loadedEntry?.id === "dsh-plugin-go-bridge-pc");
  assert.equal(typeof loadedEntry?.factory, "function");

  const fakeReact = {
    useState: (v) => [typeof v === "function" ? v() : v, () => {}],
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
  let sessionPreset = "standard";
  const sessionListeners = new Set();

  const rawGroups = [
    { id: "deepseek-official", name: "DeepSeek", models: [{ provider: "deepseek-official", id: "deepseek-chat", name: "DeepSeek" }] },
    { id: "dsh-go-phone", name: "手机 dsh-Go", models: [{ provider: "dsh-go-phone", id: "phone-default", name: "手机 dsh-Go 默认" }] },
  ];
  const rawListeners = new Set();
  const createRawDir = (sessionId) => {
    let syncInputsCalls = 0;
    return {
      sessionId,
      get syncInputsCalls() {
        return syncInputsCalls;
      },
      syncInputs() {
        syncInputsCalls++;
        for (const fn of rawListeners) fn();
      },
      store: {
        getSnapshot: () => ({
          current: { provider: "dsh-go-phone", model: "phone-default" },
          routable: true,
          groups: rawGroups,
          failures: [],
          status: "ready",
          pending: null,
          error: null,
        }),
        subscribe: (fn) => {
          rawListeners.add(fn);
          return () => rawListeners.delete(fn);
        },
      },
      routable: (provider) => provider === "deepseek-official" || provider === "dsh-go-phone",
      load: async () => rawGroups,
    };
  };

  const preExistingDir = createRawDir("s0");
  const preCapturedStore = preExistingDir.store;
  const rawDirectory = createRawDir("s1");

  const mockSessions = {
    list: {
      getSnapshot: () => ({
        byId: {
          s0: { projectionValues: { agentPreset: sessionPreset } },
          s1: { projectionValues: { agentPreset: sessionPreset } },
        },
      }),
      subscribe: (fn) => {
        sessionListeners.add(fn);
        return () => sessionListeners.delete(fn);
      },
    },
  };
  const mockModelDirectories = {
    live: {
      directories: {
        values: new Set([preExistingDir]),
      },
    },
    directoryFor: (sid) => (sid === "s0" ? preExistingDir : rawDirectory),
  };

  modExports.apply({
    sidebarRightTabs: { register: (t) => (registeredTabs.push(t), () => {}) },
    slots: {
      register: (opts, Comp) => ({ opts, Comp }),
      inject: (slot, factory) => {
        const spec = typeof factory === "function" ? factory() : factory;
        injectedSlots.push({ slot, spec });
        return () => {};
      },
    },
    modelDirectories: mockModelDirectories,
    sessions: mockSessions,
    get: (k) => (k === "modelDirectories" ? mockModelDirectories : k === "sessions" ? mockSessions : undefined),
  });

  assert.equal(registeredTabs.length, 1);
  assert.equal(registeredTabs[0].kind, "dsh-go-bridge");
  assert.ok(injectedSlots.some((s) => s.slot === "sidebar.right.pane.tab"));
  assert.ok(injectedSlots.some((s) => s.slot === "settings.plugins.tab"));
  assert.equal(
    injectedSlots.some((s) => s.slot === "sidebar.footer.action"),
    false,
    "sidebar.footer.action must be removed"
  );

  // Pre-existing ModelDirectory captured BEFORE apply() hides dsh-go-phone immediately in standard mode
  assert.ok(preExistingDir.syncInputsCalls >= 1);
  assert.equal(
    preCapturedStore.getSnapshot().groups.some((g) => g.id === "dsh-go-phone"),
    false,
    "pre-existing directory store must hide dsh-go-phone immediately in standard preset"
  );

  // Verify future ModelDirectory filtering as well
  const dir = mockModelDirectories.directoryFor("s1");
  assert.equal(
    dir.store.getSnapshot().groups.some((g) => g.id === "dsh-go-phone"),
    false,
    "dsh-go-phone must be hidden in standard preset"
  );
  assert.equal(dir.store.getSnapshot().routable, false);

  sessionPreset = "dsh-go";
  for (const fn of sessionListeners) fn();
  assert.equal(
    preCapturedStore.getSnapshot().groups.some((g) => g.id === "dsh-go-phone"),
    true,
    "pre-existing directory store must show dsh-go-phone in dsh-go preset"
  );
  assert.equal(
    dir.store.getSnapshot().groups.some((g) => g.id === "dsh-go-phone"),
    true,
    "dsh-go-phone must be visible in dsh-go preset"
  );
  assert.equal(dir.store.getSnapshot().routable, true);
});
