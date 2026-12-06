import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import vm from "node:vm";
import { encodeBinaryVideoFrame } from "@dsh-go-bridge/core";
import {
  PcBridgeService,
  ReliableToolBus,
  buildPhoneSubagentProviderName,
  buildPhoneSubagentToolName,
  buildProxyToolName,
  mountMirrorPresetForController,
  mountPcBridgeWebRoutes,
  mountPhoneSubagents,
  mountPresetToolsForController,
  sanitizeLosslessJson,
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

// Valid minimal 1x1 PNG
const VALID_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

test("ReliableToolBus: persists images via ctx.attachments.saveImage (zero inline base64), hard-falls back when missing, keeps tools across reconnects, and separates human InputGate", async () => {
  const scopedTools = new Map();
  const savedImages = [];

  const mockTools = {
    register(def) {
      scopedTools.set(def.name, def);
      return () => scopedTools.delete(def.name);
    },
  };

  const mockAttachments = {
    async saveImage({ data, mediaType, name }) {
      savedImages.push({ bytes: data.byteLength, mediaType, name });
      return {
        attachmentId: `sha256:mock_${savedImages.length}`,
        mediaType,
        bytes: data.byteLength,
        width: 1,
        height: 1,
        name,
      };
    },
  };

  let supState = "ready";
  let waitReadyCalls = 0;
  let adbActionCalls = 0;
  const writeTimeline = [];

  const mockHost = Object.assign(new EventEmitter(), {
    isAuthorized: () => supState === "ready",
    getSupervisorState: () => supState,
    getPhoneTools: () => [
      {
        name: "mcp__phone__screen",
        description: "Capture phone screen",
        parameters: { type: "object", properties: {} },
        source: "phone-control",
      },
      {
        name: "mcp__phone__tap",
        description: "Tap phone screen",
        parameters: { type: "object", properties: { x: { type: "number" } } },
        source: "phone-control",
      },
    ],
    getToolOptions: () => ({ prefix: "dshgo__" }),
    getStateSummary: () => ({ state: supState }),
    getToolScope: () => "phone-only",
    getControlMode: () => "view-only", // Human panel is view-only!
    async waitUntilReady() {
      waitReadyCalls++;
      return {};
    },
    async executePhoneTool(name, args) {
      if (name === "mcp__phone__screen") {
        return {
          ok: true,
          blocks: [
            { type: "text", text: "Phone Home Screen" },
            { type: "image", mimeType: "image/png", data: VALID_PNG_BASE64 },
          ],
        };
      }
      if (name === "mcp__phone__tap") {
        writeTimeline.push(`start:${args.x}`);
        await new Promise((r) => setTimeout(r, 25));
        writeTimeline.push(`end:${args.x}`);
        return { ok: true, value: { tapped: args.x } };
      }
      return { ok: true };
    },
    async capturePhoneScreenshot(displayId = 0) {
      return {
        base64Png: VALID_PNG_BASE64,
        base64Data: VALID_PNG_BASE64,
        mimeType: "image/png",
        width: 1,
        height: 1,
        displayId,
      };
    },
    async runAdbAction(action) {
      adbActionCalls++;
      return { ok: true, output: `executed:${action}` };
    },
  });

  const ctx = {
    get: (k) => (k === "tools" ? mockTools : k === "attachments" ? mockAttachments : undefined),
  };

  const handle = mountPresetToolsForController(ctx, mockHost);
  try {
    await handle.syncNow();
    assert.ok(scopedTools.has("dshgo_screenshot"));
    assert.ok(scopedTools.has("dshgo__mcp__phone__screen"));
    assert.ok(scopedTools.has("dshgo__mcp__phone__tap"));

    // 1. Dynamic tool persists image via ctx.attachments and NEVER outputs bare base64
    const dynTool = scopedTools.get("dshgo__mcp__phone__screen");
    const dynResult = await dynTool.execute({});
    const dynBlocks = dynTool.output.render({}, dynResult);
    const dynImg = dynBlocks.find((b) => b.type === "image");
    assert.ok(dynImg, "Dynamic tool must emit standard image block");
    assert.equal(dynImg.attachment?.attachmentId, "sha256:mock_1");
    assert.equal("data" in dynImg, false, "MUST NOT emit inline base64 data field");

    // 2. Static dshgo_screenshot also persists via ctx.attachments and NEVER outputs bare base64
    const shotTool = scopedTools.get("dshgo_screenshot");
    const shotResult = await shotTool.execute({ displayId: 0 });
    const shotBlocks = shotTool.output.render({}, shotResult);
    const shotImg = shotBlocks.find((b) => b.type === "image");
    assert.ok(shotImg);
    assert.equal(shotImg.attachment?.attachmentId, "sha256:mock_2");
    assert.equal("data" in shotImg, false);

    // 3. Reconnect (`connecting`) keeps dynamic tools mounted (never triggers tool_not_found!)
    supState = "connecting";
    mockHost.emit("state");
    await handle.syncNow();
    assert.ok(scopedTools.has("dshgo__mcp__phone__screen"), "Tools MUST stay mounted during connecting/reconnect");
    assert.ok(waitReadyCalls >= 2);

    // 4. view-only human panel mode does NOT block Agent dshgo_adb_action
    const adbTool = scopedTools.get("dshgo_adb_action");
    const adbOut = await adbTool.execute({ action: "tap", params: { x: 10, y: 20 } });
    assert.equal(adbOut.ok, true);
    assert.equal(adbActionCalls, 1);

    // 5. Concurrent write tools are serialized
    const tapTool = scopedTools.get("dshgo__mcp__phone__tap");
    await Promise.all([tapTool.execute({ x: 1 }), tapTool.execute({ x: 2 })]);
    assert.deepEqual(writeTimeline, ["start:1", "end:1", "start:2", "end:2"]);

    // 6. Explicit unpair/revoked removes dynamic tools
    supState = "revoked";
    mockHost.emit("state");
    await handle.syncNow();
    assert.equal(scopedTools.has("dshgo__mcp__phone__screen"), false);
  } finally {
    handle.dispose();
  }

  // 7. Hard fallback defense when ctx.attachments is absent: saves temp file and returns text block, NEVER bare image
  const noAttTools = new Map();
  const busNoAtt = new ReliableToolBus(
    { get: (k) => (k === "tools" ? { register: (d) => (noAttTools.set(d.name, d), () => noAttTools.delete(d.name)) } : undefined) },
    mockHost
  );
  busNoAtt.attach();
  const shotNoAtt = noAttTools.get("dshgo_screenshot");
  const fallbackVal = await shotNoAtt.execute({});
  const fallbackBlocks = shotNoAtt.output.render({}, fallbackVal);
  assert.equal(fallbackBlocks.some((b) => b.type === "image"), false, "Must NEVER emit bare image block without attachments service");
  assert.ok(fallbackBlocks.some((b) => b.type === "text" && b.text.includes("截图已保存至")));
  busNoAtt.dispose();
});

test("buildProxyToolName prevents >64 char collisions with deterministic 8-char sha256 suffix", () => {
  const longA = "mcp__very_long_namespace_plugin_name__perform_complex_ui_operation_variant_alpha";
  const longB = "mcp__very_long_namespace_plugin_name__perform_complex_ui_operation_variant_beta";
  const nameA = buildProxyToolName(longA, "dshgo__");
  const nameB = buildProxyToolName(longB, "dshgo__");
  assert.equal(nameA.length, 64);
  assert.equal(nameB.length, 64);
  assert.notEqual(nameA, nameB);
  assert.ok(nameA.startsWith("dshgo__"));
  assert.match(nameA, /_[0-9a-f]{8}$/);
});

test("mountMirrorPresetForController: intercepts agent/pre-step, forwards image, and streams mirror events", async () => {
  const preStepHooks = [];
  const sessionEvents = [];
  const emittedStreams = [];
  let binding = null;
  let capturedReq = null;

  const mockController = {
    getActiveDeviceId: () => "dev-pixel9",
    resolveDeviceId: (sel) => sel || "dev-pixel9",
    getConnectedDevices: () => [
      { deviceId: "dev-pixel9", deviceName: "Pixel 9", deviceSlug: "pixel-9", state: "ready" },
    ],
    getMirrorBinding: () => binding,
    setMirrorBinding: (_pcId, patch) => {
      binding = {
        pcSessionId: "pc-sess-1",
        deviceId: patch.deviceId,
        deviceName: "Pixel 9",
        deviceSlug: "pixel-9",
        phoneSessionId: patch.phoneSessionId || "phone-sess-1",
        updatedAt: Date.now(),
      };
      return binding;
    },
    async *streamPhoneMirrorTurn(_sel, req) {
      capturedReq = req;
      yield { type: "session", phoneSessionId: "phone-sess-1" };
      yield { type: "step-start", step: 1 };
      yield { type: "assistant-stream", frame: { attemptId: "phone-sess-1:1", type: "reasoning-delta", text: "手机端思考中..." } };
      yield { type: "assistant-stream", frame: { attemptId: "phone-sess-1:1", type: "text-delta", text: "好的，正在查看手机。" } };
      yield { type: "tool-call", step: 1, callId: "call-p1", name: "mcp__phone__screen", arguments: "{}" };
      yield {
        type: "tool-result",
        step: 1,
        callId: "call-p1",
        isError: false,
        content: [
          { type: "text", text: "截图完成" },
          {
            type: "image",
            mediaType: "image/png",
            base64: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
          },
        ],
      };
      yield {
        type: "assistant-message",
        step: 1,
        message: {
          role: "assistant",
          content: [{ type: "text", text: "好的，正在查看手机。" }],
        },
      };
      yield { type: "step-end", step: 1 };
      yield { type: "turn-end", reason: { kind: "completed" } };
    },
    abortPhoneMirrorTurn: async () => {},
  };

  const savedImages = [];
  const fakeAgent = {
    id: "agent-mirror-1",
    session: {
      id: "pc-sess-1",
      append(type, data) {
        sessionEvents.push({ type, data });
        return { seq: sessionEvents.length };
      },
    },
    dispatch: {
      emit(ev, payload) {
        emittedStreams.push({ ev, payload });
      },
    },
    ctx: {
      on(ev, listener) {
        if (ev === "agent/pre-step") preStepHooks.push(listener);
        return () => {};
      },
    },
  };

  const ctx = {
    on(ev, cb) {
      if (ev === "agent/pre-step") preStepHooks.push(cb);
      return () => {};
    },
    get(k) {
      if (k === "attachments") {
        return {
          async saveImage(opts) {
            savedImages.push({ len: opts.data.byteLength, mediaType: opts.mediaType });
            return { attachmentId: "sha256:mirrorimg1", mediaType: opts.mediaType, bytes: opts.data.byteLength, width: 1, height: 1 };
          },
          async readImage() {
            return {
              data: Buffer.from(
                "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
                "base64"
              ),
              mediaType: "image/png",
            };
          },
        };
      }
      return undefined;
    },
  };

  const handle = mountMirrorPresetForController(ctx, mockController);
  try {
    assert.equal(preStepHooks.length, 1);

    let nextCalled = false;
    const result = await preStepHooks[0](
      {
        agent: fakeAgent,
        messages: [
          {
            role: "user",
            source: { kind: "user" },
            content: [
              { type: "text", text: "帮我看看这张图" },
              { type: "image", mimeType: "image/png", attachment: { attachmentId: "sha256:pc-img" } },
            ],
          },
        ],
        signal: new AbortController().signal,
      },
      async () => {
        nextCalled = true;
        return { kind: "continue", messages: [] };
      }
    );

    assert.equal(nextCalled, false, "Mirror preset must bypass local PC LLM loop");
    assert.deepEqual(result, { kind: "enter", messages: [] });
    assert.equal(capturedReq.content.length, 2);
    assert.equal(capturedReq.content[1].type, "image");
    assert.ok(capturedReq.content[1].base64.length > 10);
    assert.equal(binding.phoneSessionId, "phone-sess-1");

    const toolMsgEv = sessionEvents.find(
      (e) => e.type === "tool/result" && e.data?.message?.role === "tool"
    );
    assert.ok(toolMsgEv, "Mirrored tool-result must append to PC session");
    const toolImg = toolMsgEv.data.message.content.find((b) => b.type === "image");
    assert.equal(toolImg?.attachment?.attachmentId, "sha256:mirrorimg1");
    assert.equal("data" in toolImg, false, "Mirrored tool image must not keep inline base64");
    assert.ok(emittedStreams.some((e) => e.ev === "agent/assistant-stream"));
  } finally {
    handle.dispose();
  }
});

test("mountPhoneSubagents: registers per-device Subagent & tool, enforces anti-misuse prompt, and cleans up on disconnect", async () => {
  const registeredProviders = new Map();
  const registeredTools = new Map();
  let connected = [
    { deviceId: "d1", deviceName: "vivo V2338A", deviceSlug: "vivo-v2338a", state: "ready", transport: "adb-usb" },
    { deviceId: "d2", deviceName: "Pixel 9", deviceSlug: "pixel-9", state: "ready", transport: "adb-wireless" },
  ];

  const controller = Object.assign(new EventEmitter(), {
    getConnectedDevices: () => connected,
    resolveDeviceId: (sel) => connected.find((d) => d.deviceId === sel || d.deviceSlug === sel)?.deviceId || null,
    async *streamPhoneMirrorTurn(sel) {
      yield { type: "session", phoneSessionId: `ps-${sel}`, created: true };
      yield {
        type: "assistant-message",
        message: { role: "assistant", content: [{ type: "text", text: `来自 ${sel} 的完成报告` }] },
      };
      yield { type: "turn-end", phoneSessionId: `ps-${sel}`, finishReason: "stop" };
    },
    abortPhoneMirrorTurn: async () => {},
  });

  const ctx = {
    get(k) {
      if (k === "subagents") {
        return {
          registerProvider(provider) {
            registeredProviders.set(provider.name, provider);
            return () => registeredProviders.delete(provider.name);
          },
          async startActivation(spec) {
            const p = registeredProviders.get(spec.provider);
            const run = await p.start({ prompt: spec.request.prompt, parent: spec.request.parent, signal: spec.signal });
            return { childId: run.id, result: run.result };
          },
        };
      }
      if (k === "tools") {
        return {
          register(def) {
            registeredTools.set(def.name, def);
            return () => registeredTools.delete(def.name);
          },
        };
      }
      return undefined;
    },
  };

  const handle = mountPhoneSubagents(ctx, controller);
  try {
    const prov1 = buildPhoneSubagentProviderName("vivo-v2338a");
    const prov2 = buildPhoneSubagentProviderName("pixel-9");
    const tool1 = buildPhoneSubagentToolName("vivo-v2338a");
    const tool2 = buildPhoneSubagentToolName("pixel-9");

    assert.ok(registeredProviders.has(prov1) && registeredProviders.has(prov2));
    assert.ok(registeredTools.has(tool1) && registeredTools.has(tool2));
    assert.ok(registeredTools.get(tool1).description.includes("绝对不要用于纯 PC 端任务"));
    assert.ok(registeredTools.get(tool1).description.includes("vivo V2338A"));

    const out = await registeredTools.get(tool2).execute({ description: "查日历", prompt: "查一下手机日历" }, {});
    assert.equal(out.phoneSessionId, "ps-d2");
    assert.ok(String(out.output).includes("来自 d2 的完成报告"));

    // Simulate d1 disconnect -> its Subagent provider & tool must unregister immediately while d2 stays
    connected = connected.filter((d) => d.deviceId !== "d1");
    controller.emit("state", { connectedDevices: connected });
    assert.equal(registeredProviders.has(prov1), false);
    assert.equal(registeredTools.has(tool1), false);
    assert.equal(registeredProviders.has(prov2), true);
    assert.equal(registeredTools.has(tool2), true);
  } finally {
    handle.dispose();
  }
  assert.equal(registeredProviders.size, 0);
  assert.equal(registeredTools.size, 0);
});

test("ReliableToolBus multi-device isolation: namespaces tools per deviceSlug when 2+ devices ready", () => {
  const registeredTools = new Map();
  const mockHost = {
    getStateSummary: () => ({ state: "ready", activeDeviceId: "d1" }),
    getSupervisorState: () => "ready",
    getToolScope: () => "all",
    getControlMode: () => "view-only",
    getAllDeviceTools: () => [
      {
        deviceId: "d1",
        deviceName: "Pixel 9",
        deviceSlug: "pixel-9",
        prefix: "dshgo__pixel-9__",
        tools: [{ name: "mcp__phone__tap", description: "Tap", parameters: {} }],
      },
      {
        deviceId: "d2",
        deviceName: "Xiaomi 15",
        deviceSlug: "xiaomi-15",
        prefix: "dshgo__xiaomi-15__",
        tools: [{ name: "mcp__phone__tap", description: "Tap", parameters: {} }],
      },
    ],
    waitUntilReady: async () => ({}),
    executePhoneTool: async () => ({ ok: true }),
    capturePhoneScreenshot: async () => ({ base64Png: "", width: 1, height: 1, displayId: 0 }),
    runAdbAction: async () => ({ ok: true }),
  };

  const bus = new ReliableToolBus(
    {
      get: (k) =>
        k === "tools"
          ? {
              register(def) {
                registeredTools.set(def.name, def);
                return () => registeredTools.delete(def.name);
              },
            }
          : undefined,
    },
    mockHost
  );
  bus.attach();
  bus.syncPhoneTools(mockHost.getAllDeviceTools());
  assert.ok(registeredTools.has("dshgo__pixel-9__mcp__phone__tap"));
  assert.ok(registeredTools.has("dshgo__xiaomi-15__mcp__phone__tap"));
  assert.equal(registeredTools.has("dshgo__mcp__phone__tap"), false);
  bus.dispose();
});

test("PcBridgeService & mountPcBridgeWebRoutes: v2 4-state snapshot, quality/tool-scope routes, and auth guard", async () => {
  const dir = mkdtempSync(join(tmpdir(), "dshgb-pc-v2-"));
  try {
    const prefsPath = join(dir, "prefs.json");
    const vaultPath = join(dir, "vault.json");
    const svc = new PcBridgeService({}, { prefsPath, vaultPath, autoConnect: false });
    assert.equal(svc.getState().state, "unpaired");
    assert.equal(svc.getToolScope(), "phone-only");
    svc.setToolScope("collaborate");
    await svc.setQualityPreset("high");
    assert.equal(svc.getState().qualityPreset, "high");

    const mockConnection = {
      requestRejection: (req) => (req.headers.cookie === "dsh-auth-ok=1" ? undefined : 401),
    };
    const routes = mountPcBridgeWebRoutes({ get: (k) => (k === "connection" ? mockConnection : undefined) }, svc);
    try {
      const unauth = createMockReqRes("GET", "/dsh-go-bridge/api/state");
      await routes.handleHttp(unauth.req, unauth.res);
      assert.equal((await unauth.done).status, 401);

      const okState = createMockReqRes("GET", "/dsh-go-bridge/api/state", { headers: { cookie: "dsh-auth-ok=1" } });
      await routes.handleHttp(okState.req, okState.res);
      const stateOut = await okState.done;
      assert.equal(stateOut.status, 200);
      assert.equal(stateOut.json.state, "unpaired");
      assert.equal(stateOut.json.qualityPreset, "high");

      const qualRes = createMockReqRes("POST", "/dsh-go-bridge/api/quality", {
        headers: { cookie: "dsh-auth-ok=1" },
        body: { preset: "low" },
      });
      await routes.handleHttp(qualRes.req, qualRes.res);
      assert.equal((await qualRes.done).json.qualityPreset, "low");

      // Manual disconnect & connect routes respond cleanly
      const discRes = createMockReqRes("POST", "/dsh-go-bridge/api/disconnect", {
        headers: { cookie: "dsh-auth-ok=1" },
      });
      await routes.handleHttp(discRes.req, discRes.res);
      assert.equal((await discRes.done).status, 200);

      const connRes = createMockReqRes("POST", "/dsh-go-bridge/api/connect", {
        headers: { cookie: "dsh-auth-ok=1" },
      });
      await routes.handleHttp(connRes.req, connRes.res);
      assert.equal((await connRes.done).status, 200);

      // Legacy v1 Shizuku/direct routes return 404
      for (const p of ["/dsh-go-bridge/api/shizuku-tcpip", "/dsh-go-bridge/api/connect-direct"]) {
        const gone = createMockReqRes("POST", p, { headers: { cookie: "dsh-auth-ok=1" }, body: {} });
        await routes.handleHttp(gone.req, gone.res);
        assert.equal((await gone.done).status, 404);
      }

      const hbBuf = encodeBinaryVideoFrame({ kind: "heartbeat", displayId: 0 });
      assert.equal(hbBuf.byteLength, 1);
    } finally {
      routes.dispose();
    }
    await svc.stop();

    // Persistence verified across restart
    const svc2 = new PcBridgeService({}, { prefsPath, vaultPath, autoConnect: false });
    assert.equal(svc2.getToolScope(), "collaborate");
    assert.equal(svc2.getState().qualityPreset, "low");
    await svc2.stop();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("wrapped lib/client.js loads in window.__ModuleLoader__ and exposes isDshGoPresetId", () => {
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
  assert.equal(modExports.isDshGoPresetId?.("dsh-go"), true);
  assert.equal(modExports.isDshGoPresetId?.("dsh-go-mirror"), true);
  assert.equal(modExports.isDshGoPresetId?.("default"), false);

  const injectedSlots = [];
  const registeredSlots = [];
  modExports.apply({
    sidebarRightTabs: { register: () => () => {} },
    slots: {
      inject: (slotName, factory) => {
        injectedSlots.push(slotName);
        if (typeof factory === "function") {
          return factory();
        }
        return () => {};
      },
      register: (options, Component) => {
        registeredSlots.push({ options, Component });
        return () => {};
      },
    },
  });
  assert.ok(injectedSlots.includes("sidebar.right.pane.tab"), "must register right sidebar tab");
  assert.ok(injectedSlots.includes("shell.overlay"), "must register persistent shell.overlay for floating/PiP");

  const keyedSlotNames = new Set(["sidebar.right.pane.tab", "sidebar.right.pane.tab.title"]);
  const listSlotNames = new Set(["shell.overlay", "settings.plugins.tab"]);
  for (const { options } of registeredSlots) {
    if (keyedSlotNames.has(options.name)) {
      assert.ok(typeof options.key === "string" && options.key.length > 0, `keyed slot "${options.name}" requires options.key`);
    }
    if (listSlotNames.has(options.name)) {
      assert.ok(typeof options.id === "string" && options.id.length > 0, `list slot "${options.name}" requires options.id`);
    }
  }
  const overlayReg = registeredSlots.find((r) => r.options.name === "shell.overlay");
  assert.equal(overlayReg?.options?.id, "dsh-go-bridge-overlay");
  assert.equal(overlayReg?.options?.order, 50);
});

test("Regressions (P0 missing jar diagnostics, P1 lossless JSON status, P3 live system prompt & overlay auto-dismiss)", async () => {
  // P1: sanitizeLosslessJson strips undefined/NaN/Infinity cleanly
  const dirty = {
    a: 1,
    b: undefined,
    c: Number.NaN,
    d: Number.POSITIVE_INFINITY,
    nested: [{ ok: true, dropMe: undefined }],
  };
  const clean = sanitizeLosslessJson(dirty);
  assert.equal("b" in clean, false);
  assert.equal(clean.c, null);
  assert.equal(clean.d, null);
  assert.deepEqual(clean, JSON.parse(JSON.stringify(clean)));

  // P0: PcBridgeService never silently hides missing scrcpy-server.jar
  const dir = mkdtempSync(join(tmpdir(), "dshgb-p0-"));
  try {
    const missingJar = join(dir, "nonexistent-scrcpy-server.jar");
    const svc = new PcBridgeService(
      {},
      {
        prefsPath: join(dir, "prefs.json"),
        vaultPath: join(dir, "vault.json"),
        scrcpyServerPath: missingJar,
        autoConnect: false,
        autoDownloadScrcpy: false,
      }
    );
    const st = svc.getState();
    assert.equal(st.scrcpyAvailable, false);
    assert.equal(st.scrcpyServerPath, missingJar);
    assert.ok(typeof st.scrcpyAvailableReason === "string" && st.scrcpyAvailableReason.length > 0);
    const summary = svc.getStateSummary();
    assert.deepEqual(summary, JSON.parse(JSON.stringify(summary)), "getStateSummary must be strict lossless JSON");
    await svc.stop();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }

  // P3 + Overlay Auto-Dismiss: live prompt updates and PC turn-end triggers endPhoneRun()
  const scopedTools = new Map();
  let latestPrompt = "";
  const endRunCalls = [];
  const ctxEmitter = new EventEmitter();

  let supState = "unpaired";
  let phoneTools = [];
  const mockHost = Object.assign(new EventEmitter(), {
    isAuthorized: () => supState === "ready",
    getSupervisorState: () => supState,
    getPhoneTools: () => phoneTools,
    getToolOptions: () => ({ prefix: "dshgo__" }),
    getStateSummary: () => ({
      state: supState,
      deviceName: supState === "ready" ? "vivo V2338A" : null,
      transientUndefinedField: undefined,
      badFloat: Number.NaN,
    }),
    getToolScope: () => "phone-only",
    getControlMode: () => "view-only",
    async waitUntilReady() {
      return {};
    },
    async executePhoneTool() {
      return { ok: true, value: { tapped: true, extra: undefined } };
    },
    async endPhoneRun(opts) {
      endRunCalls.push(opts);
      return { ok: true, ended: true };
    },
    async capturePhoneScreenshot() {
      return { base64Png: VALID_PNG_BASE64, width: 1, height: 1, displayId: 0 };
    },
    async runAdbAction() {
      return { ok: true, output: "ok" };
    },
  });

  const ctx = {
    get: (k) => {
      if (k === "tools") return { register: (d) => (scopedTools.set(d.name, d), () => scopedTools.delete(d.name)) };
      if (k === "systemPrompt") return { section: ({ text }) => ((latestPrompt = text), () => {}) };
      return undefined;
    },
    on: (ev, fn) => {
      ctxEmitter.on(ev, fn);
      return () => ctxEmitter.off(ev, fn);
    },
  };

  const handle = mountPresetToolsForController(ctx, mockHost);
  try {
    await handle.syncNow();
    assert.ok(latestPrompt.includes("尚未配对"));

    // Transition to ready with tools -> prompt must update immediately & NEVER say "尚未配对"
    supState = "ready";
    phoneTools = [
      {
        name: "mcp__phone__tap",
        description: "Tap screen",
        parameters: { type: "object", properties: {} },
        source: "phone-control",
      },
    ];
    mockHost.emit("tools-updated", phoneTools);
    mockHost.emit("state");
    await handle.syncNow();
    assert.equal(latestPrompt.includes("尚未配对"), false, "Ready prompt must never say unpaired");
    assert.ok(latestPrompt.includes("vivo V2338A"));
    assert.ok(latestPrompt.includes("已同步 1 个手机"));

    // P1: dshgo_bridge_status output is strict lossless JSON
    const statusOut = await scopedTools.get("dshgo_bridge_status").execute({});
    assert.deepEqual(statusOut, JSON.parse(JSON.stringify(statusOut)));
    assert.equal("transientUndefinedField" in statusOut, false);
    assert.equal(statusOut.badFloat, null);

    // Multi-step phone calls stay open across LLM thinking pauses (NO premature mid-turn endPhoneRun!)
    await scopedTools.get("dshgo__mcp__phone__tap").execute({});
    // Intermediate assistant/message WITH tool-call must NOT end the run
    ctxEmitter.emit("session/event", {}, {
      type: "assistant/message",
      data: { message: { content: [{ type: "tool-call", name: "dshgo__mcp__phone__tap" }] } },
    });
    await new Promise((r) => setTimeout(r, 60));
    assert.equal(endRunCalls.length, 0, "Intermediate tool-call step must NOT prematurely close phone run");

    // Authoritative DSH turn/end closes the overlay with completion="other" (no foreground hijack)
    ctxEmitter.emit("session/event", {}, { type: "turn/end", data: { turn: 1 } });
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(endRunCalls.length, 1);
    assert.equal(endRunCalls[0].completion, "other");

    // agent/status: idle also closes an active run cleanly with completion="other"
    await scopedTools.get("dshgo__mcp__phone__tap").execute({});
    ctxEmitter.emit("agent/status", { status: "idle" });
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(endRunCalls.length, 2);
    assert.equal(endRunCalls[1].completion, "other");

    // Static tool dshgo_end_phone_control works explicitly with completion="other"
    const manualEnd = await scopedTools.get("dshgo_end_phone_control").execute({});
    assert.equal(manualEnd.ok, true);
    assert.equal(endRunCalls.length, 3);
    assert.equal(endRunCalls[2].completion, "other");
  } finally {
    handle.dispose();
  }
});

test("Scoped phone skills & companion docs: mounted strictly inside preset-dsh-go scope with builtin guide and phone skill doc reader", async () => {
  const registeredProviders = [];
  const scopedTools = new Map();
  let invalidatedCount = 0;

  const mockSkillsSvc = {
    registerProvider(create) {
      const provider = create({
        signal: new AbortController().signal,
        invalidate: () => {
          invalidatedCount += 1;
        },
      });
      registeredProviders.push(provider);
      return () => {
        const idx = registeredProviders.indexOf(provider);
        if (idx >= 0) registeredProviders.splice(idx, 1);
      };
    },
  };

  let authorized = true;
  const mockHost = Object.assign(new EventEmitter(), {
    isAuthorized: () => authorized,
    getSupervisorState: () => (authorized ? "ready" : "unpaired"),
    getPhoneTools: () => [],
    getPhoneSkills: () => [
      {
        name: "dsh-go-guide",
        description: "DSH Go 官方使用指南",
        whenToUse: "查阅 DSH Go 功能与设置时使用",
        invocation: { modelInvocable: true, userInvocable: true },
        resourceFiles: ["zh-04-phone-control.md"],
      },
      {
        name: "phone-send-message",
        description: "在手机发送消息的常用步骤",
        invocation: { modelInvocable: true, userInvocable: true },
      },
    ],
    getPhoneSkillDocument: async (name) =>
      name === "dsh-go-guide"
        ? {
            name: "dsh-go-guide",
            description: "DSH Go 官方使用指南",
            content: "指南总览内容",
            resourceFiles: ["zh-04-phone-control.md"],
          }
        : null,
    readPhoneSkillResource: async (skillName, relPath) => ({
      ok: true,
      skillName,
      path: relPath,
      content: "# 手机操控说明\n这是来自手机端 dsh-Go 的参考文档。",
      truncated: false,
    }),
    getToolOptions: () => ({ prefix: "dshgo__" }),
    getStateSummary: () => ({ state: "ready", deviceName: "vivo V2338A" }),
    getToolScope: () => "phone-only",
    getControlMode: () => "view-only",
    waitUntilReady: async () => ({}),
    executePhoneTool: async () => ({ ok: true }),
    capturePhoneScreenshot: async () => ({ base64Png: VALID_PNG_BASE64, width: 1, height: 1, displayId: 0 }),
    runAdbAction: async () => ({ ok: true }),
  });

  const ctx = {
    get: (k) => {
      if (k === "tools") return { register: (d) => (scopedTools.set(d.name, d), () => scopedTools.delete(d.name)) };
      if (k === "skills") return mockSkillsSvc;
      return undefined;
    },
  };

  const handle = mountPresetToolsForController(ctx, mockHost);
  try {
    await handle.syncNow();
    assert.equal(registeredProviders.length, 1);
    const provider = registeredProviders[0];
    assert.equal(provider.name, "dsh-go-phone-bridge");

    const list = await provider.list();
    assert.deepEqual(
      list.map((s) => s.name),
      ["dsh-go-phone-control-guide", "dsh-go-guide", "phone-send-message"]
    );

    const builtinDef = await provider.get(list[0]);
    assert.ok(builtinDef.content.includes("dshgo__mcp__phone__*"));
    assert.ok(builtinDef.content.includes("dshgo_read_phone_skill_doc"));

    const phoneGuideDef = await provider.get(list[1]);
    assert.ok(phoneGuideDef.content.includes("指南总览内容"));
    assert.ok(phoneGuideDef.content.includes("zh-04-phone-control.md"));
    assert.ok(phoneGuideDef.content.includes("dshgo_read_phone_skill_doc"));

    // Companion doc reader tool returns strict lossless JSON & renders markdown text
    const docTool = scopedTools.get("dshgo_read_phone_skill_doc");
    assert.ok(docTool);
    const docOut = await docTool.execute({ skillName: "dsh-go-guide", path: "zh-04-phone-control.md" });
    assert.deepEqual(docOut, JSON.parse(JSON.stringify(docOut)));
    assert.equal(docOut.ok, true);
    const rendered = docTool.output.render({}, docOut);
    assert.ok(rendered[0].text.includes("这是来自手机端 dsh-Go 的参考文档"));

    // Skills update triggers provider cache invalidation
    mockHost.emit("skills-updated", []);
    assert.ok(invalidatedCount >= 1);

    // When unpaired/unauthorized, only builtin guide remains advertised in DSH Go mode
    authorized = false;
    const unpairedList = await provider.list();
    assert.deepEqual(
      unpairedList.map((s) => s.name),
      ["dsh-go-phone-control-guide"]
    );
  } finally {
    handle.dispose();
  }
  assert.equal(registeredProviders.length, 0, "Provider must unregister cleanly on preset dispose");
});

test("preset-mirror.apply & preset-tools.apply mount ONLY ONCE when Cordis ctx.inject fires asynchronously and ctx.get already has dshGoBridge", async () => {
  const { apply: applyMirror } = await import("../lib/preset-mirror.js");
  const { apply: applyTools } = await import("../lib/preset-tools.js");

  const registeredSections = new Set();
  let mirrorSectionCalls = 0;
  let toolsSkillProviderCalls = 0;

  const mockController = Object.assign(new EventEmitter(), {
    getConnectedDevices: () => [],
    getActiveDeviceId: () => null,
    getMirrorBinding: () => null,
    setMirrorBinding: () => ({ pcSessionId: "s", deviceId: "d", updatedAt: Date.now() }),
    streamPhoneMirrorTurn: async function* () {},
    abortPhoneMirrorTurn: async () => {},
    isAuthorized: () => false,
    getSupervisorState: () => "unpaired",
    getPhoneTools: () => [],
    getAllDeviceTools: () => [],
    getPhoneSkills: () => [],
    getAllDeviceSkills: () => [],
    getPhoneSkillDocument: async () => null,
    readPhoneSkillResource: async () => ({ ok: false, skillName: "", path: "", content: "", truncated: false }),
    getToolOptions: () => ({ prefix: "dshgo__" }),
    getStateSummary: () => ({ state: "unpaired" }),
    getToolScope: () => "phone-only",
    getControlMode: () => "view-only",
    waitUntilReady: async () => ({}),
    executePhoneTool: async () => ({ ok: true }),
    capturePhoneScreenshot: async () => ({ base64Png: "", width: 1, height: 1, displayId: 0 }),
    runAdbAction: async () => ({ ok: true }),
  });

  const mockSystemPrompt = {
    section(spec) {
      if (spec.name === "plugin:dsh-go-mirror") {
        mirrorSectionCalls += 1;
      }
      if (registeredSections.has(spec.name)) {
        throw new Error(`prompt section "${spec.name}" is already registered in this scope`);
      }
      registeredSections.add(spec.name);
      return () => registeredSections.delete(spec.name);
    },
  };

  const mockSkills = {
    registerProvider() {
      toolsSkillProviderCalls += 1;
      return () => {};
    },
  };

  const makeAsyncCordisCtx = () => {
    const rootDisposers = [];
    const ctx = {
      get(k) {
        if (k === "dshGoBridge") return mockController;
        if (k === "systemPrompt") return mockSystemPrompt;
        if (k === "skills") return mockSkills;
        if (k === "tools") return { register: () => () => {} };
        return undefined;
      },
      inject(deps, cb) {
        queueMicrotask(() => {
          const scoped = {
            ...ctx,
            dshGoBridge: deps.includes("dshGoBridge") ? mockController : undefined,
            systemPrompt: deps.includes("systemPrompt") ? mockSystemPrompt : undefined,
            skills: deps.includes("skills") ? mockSkills : undefined,
            tools: deps.includes("tools") ? { register: () => () => {} } : undefined,
          };
          cb(scoped);
        });
      },
      effect(fn) {
        const d = fn();
        if (typeof d === "function") rootDisposers.push(d);
      },
      on() {
        return () => {};
      },
    };
    return { ctx, dispose: () => rootDisposers.forEach((d) => d()) };
  };

  const mirrorCtx = makeAsyncCordisCtx();
  const toolsCtx = makeAsyncCordisCtx();
  applyMirror(mirrorCtx.ctx);
  applyTools(toolsCtx.ctx);
  await new Promise((r) => setTimeout(r, 30));

  try {
    assert.equal(mirrorSectionCalls, 1, "preset-mirror must register plugin:dsh-go-mirror exactly once");
    assert.equal(registeredSections.has("plugin:dsh-go-mirror"), true);
    assert.equal(toolsSkillProviderCalls, 1, "preset-tools must mount skill provider exactly once");
  } finally {
    mirrorCtx.dispose();
    toolsCtx.dispose();
  }
});
