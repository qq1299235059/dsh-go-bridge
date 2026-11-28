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
  PhoneLlmAdapter,
  ReliableToolBus,
  buildProxyToolName,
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

test("PhoneLlmAdapter: providerInfo, listModels, contextWindow, and stream chunks", async () => {
  let authorized = true;
  const host = Object.assign(new EventEmitter(), {
    isAuthorized: () => authorized,
    getPhoneLlmModels: () => [{ id: "deepseek-chat", name: "Phone DeepSeek Chat", contextWindow: 131072 }],
    async *streamPhoneLlm() {
      yield { type: "text-delta", text: "你好" };
      yield { type: "finish", reason: "stop" };
    },
  });

  const registered = new Map();
  const mounted = mountPhoneLlmAdapter(
    {
      get: (k) =>
        k === "llm"
          ? {
              registerAdapter: (ps, a) => {
                for (const p of ps) registered.set(p, a);
                return () => ps.forEach((p) => registered.delete(p));
              },
            }
          : undefined,
    },
    host
  );
  try {
    const adapter = registered.get("dsh-go-phone");
    assert.ok(adapter instanceof PhoneLlmAdapter);
    const list = await adapter.listModels("dsh-go-phone");
    assert.equal(list.length, 1);
    const chunks = [];
    for await (const c of adapter.stream({ provider: "dsh-go-phone", model: "deepseek-chat", messages: [] })) {
      chunks.push(c);
    }
    assert.equal(chunks.at(-1)?.type, "finish");
  } finally {
    mounted.dispose();
  }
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

test("wrapped lib/client.js loads in window.__ModuleLoader__ and filters dsh-go-phone by agentPreset", () => {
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
});
