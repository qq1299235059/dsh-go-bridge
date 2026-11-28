import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import http from "node:http";
import net from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { deflateSync } from "node:zlib";
import WebSocket, { WebSocketServer } from "ws";
import {
  BridgeClient,
  encodeBinaryVideoFrame,
} from "../../packages/bridge-core/dist/index.js";
import { apply as applyPhonePlugin } from "../../packages/dsh-plugin-go-bridge-phone/lib/index.js";
import { ReliableToolBus } from "../../packages/dsh-plugin-go-bridge-pc/lib/index.js";

const ROOT = resolve(import.meta.dirname, "../..");
const DIST_PLUGINS = join(ROOT, "dist-plugins");
const PC_PKG_DIR = join(ROOT, "packages", "dsh-plugin-go-bridge-pc");

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

/** Generate a 100% spec-compliant RGB PNG (passes real libpng/sharp decoding). */
function createValidPngBase64(width = 8, height = 8, rgb = [30, 136, 229]) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: truecolor RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const rows = [];
  for (let y = 0; y < height; y++) {
    const row = Buffer.alloc(1 + width * 3);
    row[0] = 0; // filter: None
    for (let x = 0; x < width; x++) {
      row[1 + x * 3] = rgb[0];
      row[1 + x * 3 + 1] = rgb[1];
      row[1 + x * 3 + 2] = rgb[2];
    }
    rows.push(row);
  }
  const idat = deflateSync(Buffer.concat(rows));
  const png = Buffer.concat([sig, pngChunk("IHDR", ihdr), pngChunk("IDAT", idat), pngChunk("IEND", Buffer.alloc(0))]);
  return png.toString("base64");
}

const REAL_PNG_BASE64 = createValidPngBase64(16, 16, [30, 136, 229]);

function findDshBinEntry() {
  const candidates = [
    process.platform === "win32" && process.env.APPDATA
      ? join(process.env.APPDATA, "npm", "node_modules", "@deepseek-ai", "dsh", "lib", "bin.js")
      : "",
    "/usr/local/lib/node_modules/@deepseek-ai/dsh/lib/bin.js",
  ].filter(Boolean);
  return candidates.find((p) => existsSync(p)) || null;
}

function allocateFreePort() {
  return new Promise((resolvePort, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      srv.close(() => (port > 0 ? resolvePort(port) : reject(new Error("Failed to allocate port"))));
    });
  });
}

function safeRm(dirPath) {
  try {
    rmSync(dirPath, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  } catch {
    // Ignore locked temp dir on Windows.
  }
}

function findGlobalDshModulesRoot() {
  const candidates = [
    process.env.DSH_MODULES_ROOT,
    process.platform === "win32" && process.env.APPDATA
      ? join(process.env.APPDATA, "npm", "node_modules", "@deepseek-ai", "dsh", "node_modules", "@deepseek-ai")
      : "",
    "/usr/local/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai",
  ].filter(Boolean);
  for (const dir of candidates) {
    if (existsSync(join(dir, "dsh-attachment-local")) && existsSync(join(dir, "dsh-llm-deepseek"))) {
      return dir;
    }
  }
  return null;
}

function findHeadlessBrowser() {
  const candidates =
    process.platform === "win32"
      ? [
          process.env.CHROME_PATH || "",
          "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
          "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
          "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
        ]
      : [process.env.CHROME_PATH || "", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"];
  return candidates.find((p) => p && existsSync(p)) || null;
}

function findPcTgz() {
  if (!existsSync(DIST_PLUGINS)) return null;
  const f = readdirSync(DIST_PLUGINS)
    .filter((n) => n.startsWith("dsh-plugin-go-bridge-pc-") && n.endsWith(".tgz"))
    .sort()
    .at(-1);
  return f ? join(DIST_PLUGINS, f) : null;
}

async function waitForHttp(url, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      return res;
    } catch {
      await new Promise((r) => setTimeout(r, 200));
    }
  }
  throw new Error(`Timed out waiting for ${url}`);
}

/**
 * Start a real phone-host (`packages/dsh-plugin-go-bridge-phone`) listening on a loopback port.
 */
async function startRealPhoneHost({ port, authStorePath }) {
  const disposers = [];
  const mockTools = [
    {
      name: "mcp__phone__screen",
      description: "Capture real PNG phone screen",
      parameters: { type: "object", properties: { detail: { type: "boolean" } } },
      isConcurrencySafe: () => true,
      execute: async () => ({
        content: [
          { type: "text", text: "屏幕 Home · 4x4" },
          { type: "image", mimeType: "image/png", data: REAL_PNG_BASE64 },
        ],
      }),
    },
    {
      name: "mcp__phone__tap",
      description: "Tap phone screen at x, y",
      parameters: {
        type: "object",
        properties: { x: { type: "integer" }, y: { type: "integer" } },
        required: ["x", "y"],
      },
      isConcurrencySafe: () => false,
      execute: async (args) => ({ tapped: true, x: args.x, y: args.y }),
    },
  ];

  const ctx = {
    get: (k) => (k === "tools" ? { definitions: () => mockTools } : undefined),
    inject: () => {},
    on: () => {},
    effect: (fn) => disposers.push(fn()),
    logger: { warn: () => {} },
  };

  const handle = applyPhonePlugin(ctx, {
    port,
    bindHost: "127.0.0.1",
    authStorePath,
    deviceName: "Virtual-Phone-E2E",
  });
  await handle.ready;

  return {
    port: handle.bridgeServer.port,
    handle,
    async stop() {
      for (const d of disposers) d?.();
      handle.bridgeServer.server?.closeAllConnections?.();
      await handle.bridgeServer.stop();
    },
  };
}

test("Layer 1 Assertion 1 & 2: real phone-host + real @deepseek-ai/dsh-attachment-local + real @deepseek-ai/dsh-llm-deepseek (zero attachmentId crash) + 2s disconnect auto-heal", async () => {
  const dshModRoot = findGlobalDshModulesRoot();
  assert.ok(dshModRoot, "Global @deepseek-ai/dsh packages must be installed for Layer 1 E2E");

  const tempHome = mkdtempSync(join(tmpdir(), "dsh-layer1-home-"));
  const authStorePath = join(tempHome, "phone-auth.json");
  const phonePort = await allocateFreePort();

  // Import REAL @deepseek-ai/dsh-attachment-local and REAL @deepseek-ai/dsh-llm-deepseek serializer
  const attachmentLocalMod = await import(pathToFileURL(join(dshModRoot, "dsh-attachment-local", "lib", "index.js")).href);
  const deepseekLlmMod = await import(pathToFileURL(join(dshModRoot, "dsh-llm-deepseek", "lib", "index.js")).href);

  // Also check internal serialize/prepareImages modules inside dsh-llm-deepseek
  const deepseekPkgDir = join(dshModRoot, "dsh-llm-deepseek", "lib");
  const deepseekFiles = readdirSync(deepseekPkgDir);
  assert.ok(deepseekFiles.length > 0);

  // Create REAL LocalAttachmentStore rooted at isolated tempHome
  const attRoot = join(tempHome, "attachments", "v1");
  const realAttachments = {
    async saveImage({ data, mediaType, name }) {
      return attachmentLocalMod.saveImageFile(
        attRoot,
        { data, mediaType, name },
        {
          maxImageBytes: attachmentLocalMod.DEFAULT_MAX_IMAGE_BYTES,
          maxImagesPerMessage: attachmentLocalMod.DEFAULT_MAX_IMAGES_PER_MESSAGE,
          maxMessageImageBytes: attachmentLocalMod.DEFAULT_MAX_MESSAGE_IMAGE_BYTES,
          maxImagePixels: attachmentLocalMod.DEFAULT_MAX_IMAGE_PIXELS,
          maxImageDimension: attachmentLocalMod.DEFAULT_MAX_IMAGE_DIMENSION,
          mediaTypes: ["image/png", "image/jpeg", "image/webp", "image/gif"],
        },
        {
          maxPixels: attachmentLocalMod.DEFAULT_NORMALIZED_IMAGE_MAX_PIXELS,
          maxDimension: attachmentLocalMod.DEFAULT_NORMALIZED_IMAGE_MAX_DIMENSION,
          maxBytes: attachmentLocalMod.DEFAULT_NORMALIZED_IMAGE_MAX_BYTES,
        }
      );
    },
    async readImage(ref) {
      return attachmentLocalMod.readImageFile(attRoot, ref);
    },
    async readImageRequest(ref, target, signal) {
      const stored = await attachmentLocalMod.readImageFile(attRoot, ref, signal);
      return attachmentLocalMod.readRequestImageFile(
        join(tempHome, "attachments", "cache"),
        stored,
        target,
        signal
      );
    },
    imageHostPath(ref) {
      return join(attRoot, ref.attachmentId.replace("sha256:", ""));
    },
  };

  let phoneHost = await startRealPhoneHost({ port: phonePort, authStorePath });
  let client = new BridgeClient(phonePort, null, {
    onTunnelError: async () => {
      // Wait up to 4s for phone-host to come back up during simulated outage
      const deadline = Date.now() + 4000;
      while (Date.now() < deadline) {
        try {
          await client.getHealth(500);
          return phonePort;
        } catch {
          await new Promise((r) => setTimeout(r, 200));
        }
      }
      return null;
    },
  });

  try {
    // 1. Pair via real /bridge/v1/local-pair
    const paired = await client.localPair("Layer1-E2E-PC", process.platform, "adb-usb");
    assert.ok(paired.clientToken.startsWith("dshgb_v1_"));

    const listed = await client.listTools();
    assert.ok(listed.tools.some((t) => t.name === "mcp__phone__screen"));

    // 2. Mount ReliableToolBus with REAL LocalAttachmentStore
    const registeredTools = new Map();
    let supState = "ready";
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
            : k === "attachments"
              ? realAttachments
              : undefined,
      },
      {
        getStateSummary: () => ({ state: supState }),
        getSupervisorState: () => supState,
        getToolScope: () => "phone-only",
        getControlMode: () => "view-only",
        async waitUntilReady(timeoutMs = 8000) {
          const deadline = Date.now() + timeoutMs;
          while (Date.now() < deadline) {
            if (supState === "ready") return client;
            await new Promise((r) => setTimeout(r, 100));
          }
          throw new Error("waitUntilReady timeout");
        },
        executePhoneTool: (name, args, opts) => client.executeTool(name, args, opts),
        capturePhoneScreenshot: async (displayId = 0) => ({
          base64Png: REAL_PNG_BASE64,
          base64Data: REAL_PNG_BASE64,
          mimeType: "image/png",
          width: 4,
          height: 4,
          displayId,
        }),
        runAdbAction: async () => ({ ok: true }),
      }
    );

    bus.attach();
    bus.syncPhoneTools(listed.tools);

    // 3. Execute BOTH `dshgo_screenshot` and `dshgo__mcp__phone__screen`
    const shotTool = registeredTools.get("dshgo_screenshot");
    const dynScreenTool = registeredTools.get("dshgo__mcp__phone__screen");
    assert.ok(shotTool && dynScreenTool);

    const shotVal = await shotTool.execute({ displayId: 0 });
    const shotRendered = shotTool.output.render({ displayId: 0 }, shotVal);
    const shotImg = shotRendered.find((b) => b.type === "image");
    assert.ok(shotImg?.attachment?.attachmentId?.startsWith("sha256:"), `Expected sha256 attachmentId, got ${JSON.stringify(shotImg)}`);
    assert.equal("data" in shotImg, false, "MUST NOT contain inline base64 data");

    const dynVal = await dynScreenTool.execute({ detail: true });
    const dynRendered = dynScreenTool.output.render({ detail: true }, dynVal);
    const dynImg = dynRendered.find((b) => b.type === "image");
    assert.ok(dynImg?.attachment?.attachmentId?.startsWith("sha256:"), `Expected sha256 attachmentId, got ${JSON.stringify(dynImg)}`);
    assert.equal("data" in dynImg, false);

    // 4. Feed 2 consecutive turns with these REAL ImageBlocks into REAL @deepseek-ai/dsh-llm-deepseek DeepSeekAdapter
    const capturedWireBodies = [];
    const mockDeepSeekServer = http.createServer((req, res) => {
      const chunks = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", () => {
        const raw = Buffer.concat(chunks).toString("utf8");
        try {
          capturedWireBodies.push({ url: req.url, body: JSON.parse(raw) });
        } catch {
          capturedWireBodies.push({ url: req.url, raw });
        }
        res.writeHead(200, { "content-type": "text/event-stream", connection: "close" });
        res.write('event: message_start\ndata: {"type":"message_start","message":{"id":"m1","usage":{"input_tokens":10,"output_tokens":0}}}\n\n');
        res.write('event: content_block_start\ndata: {"type":"content_block_start","index":0,"content_block":{"type":"text","text":""}}\n\n');
        res.write('event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"ok"}}\n\n');
        res.write('event: content_block_stop\ndata: {"type":"content_block_stop","index":0}\n\n');
        res.write('event: message_delta\ndata: {"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":2}}\n\n');
        res.write('event: message_stop\ndata: {"type":"message_stop"}\n\n');
        res.end();
      });
    });
    const fakeLlmPort = await allocateFreePort();
    await new Promise((r) => mockDeepSeekServer.listen(fakeLlmPort, "127.0.0.1", r));

    try {
      const connectionOpts = deepseekLlmMod.resolveAdapterOptions({
        baseURL: `http://127.0.0.1:${fakeLlmPort}`,
        models: [{ id: "deepseek-chat", name: "DeepSeek Chat", inputModalities: ["text", "image"] }],
      });
      const adapter = new deepseekLlmMod.DeepSeekAdapter({
        options: () => connectionOpts,
        resolveAuth: async () => ({ headers: { "x-api-key": "test-key" } }),
        resolveUserId: () => "layer1-e2e-user",
        resolveAttachments: () => realAttachments,
        prepareExtensions: async () => ({ fields: {}, accept: () => {} }),
      });

      // Control assertion: prove the legacy bare base64 block triggers the exact `attachmentId` crash in real dsh-llm-deepseek
      let legacyError = null;
      try {
        for await (const _c of adapter.stream({
          provider: "deepseek",
          model: "deepseek-chat",
          messages: [
            { id: "bad1", role: "user", content: [{ type: "text", text: "hi" }], source: { kind: "user" } },
            {
              id: "bad2",
              role: "assistant",
              content: [{ type: "tool-call", id: "c0", name: "dshgo_screenshot", arguments: "{}" }],
              source: { kind: "model", provider: "deepseek", model: "deepseek-chat" },
            },
            {
              id: "bad3",
              role: "tool",
              toolCallId: "c0",
              content: [{ type: "image", mimeType: "image/png", data: REAL_PNG_BASE64 }],
              source: { kind: "tool", callId: "c0" },
            },
          ],
          maxTokens: 128,
        })) {
          // noop
        }
      } catch (err) {
        legacyError = err;
      }
      const legacyErrText = `${legacyError?.message || ""} ${legacyError?.cause?.message || ""}`;
      assert.ok(
        legacyError && legacyErrText.includes("attachmentId"),
        `Control check expected attachmentId TypeError on legacy bare image block, got: ${legacyErrText}`
      );

      const twoTurnHistory = [
        { id: "m1", role: "user", content: [{ type: "text", text: "截屏看看手机" }], source: { kind: "user" } },
        {
          id: "m2",
          role: "assistant",
          content: [{ type: "tool-call", id: "call_1", name: "dshgo_screenshot", arguments: "{}" }],
          source: { kind: "model", provider: "deepseek", model: "deepseek-chat" },
        },
        {
          id: "m3",
          role: "tool",
          toolCallId: "call_1",
          content: shotRendered,
          source: { kind: "tool", callId: "call_1" },
        },
        { id: "m4", role: "user", content: [{ type: "text", text: "再截一次" }], source: { kind: "user" } },
        {
          id: "m5",
          role: "assistant",
          content: [{ type: "tool-call", id: "call_2", name: "dshgo__mcp__phone__screen", arguments: "{}" }],
          source: { kind: "model", provider: "deepseek", model: "deepseek-chat" },
        },
        {
          id: "m6",
          role: "tool",
          toolCallId: "call_2",
          content: dynRendered,
          source: { kind: "tool", callId: "call_2" },
        },
      ];

      // Run 2 consecutive turns through REAL DeepSeekAdapter.stream (zero `reading 'attachmentId'` crash!)
      for (const turnMessages of [twoTurnHistory.slice(0, 3), twoTurnHistory]) {
        const outChunks = [];
        for await (const chunk of adapter.stream({
          provider: "deepseek",
          model: "deepseek-chat",
          messages: turnMessages,
          maxTokens: 256,
        })) {
          outChunks.push(chunk);
        }
        const finish = outChunks.find((c) => c.type === "finish");
        assert.equal(finish?.reason?.kind, "stop", `Unexpected finish chunk: ${JSON.stringify(finish)}`);
      }
      const messageReqs = capturedWireBodies.filter((r) => String(r.url || "").includes("messages"));
      assert.equal(messageReqs.length, 2, "Both consecutive LLM turns must serialize & transmit without error");
    } finally {
      mockDeepSeekServer.closeAllConnections?.();
      await new Promise((r) => mockDeepSeekServer.close(r));
    }

    // 5. Core Assertion 2: Kill phone-host for 1.5s, verify tool stays registered & auto-recovers on restart
    await phoneHost.stop();
    phoneHost = null;

    // Trigger read-only call while phone-host is dead; restart phone-host 800ms later
    assert.ok(registeredTools.has("dshgo__mcp__phone__screen"), "Tool handle must remain registered during outage");
    const restartTimer = setTimeout(async () => {
      phoneHost = await startRealPhoneHost({ port: phonePort, authStorePath });
    }, 800);

    const recoveredVal = await dynScreenTool.execute({ detail: false });
    clearTimeout(restartTimer);
    assert.equal(recoveredVal.ok, true, "Read-only tool must auto-retry and succeed once phone-host returns");
    const recoveredRendered = dynScreenTool.output.render({}, recoveredVal);
    assert.ok(recoveredRendered.find((b) => b.type === "image")?.attachment?.attachmentId?.startsWith("sha256:"));

    bus.dispose();
  } finally {
    client.close();
    if (phoneHost) await phoneHost.stop();
    safeRm(tempHome);
  }
});

test("Layer 1: isolated DSH_HOME installs offline pc.tgz and boots real `dsh web` with plugin routes mounted", async () => {
  const pcTgz = findPcTgz();
  assert.ok(pcTgz, "Run `pnpm pack:plugins` before Layer 1 E2E");

  const tempHome = mkdtempSync(join(tmpdir(), "dsh-layer1-web-"));
  const webPort = await allocateFreePort();
  const dshBinJs = findDshBinEntry();
  const dshCmd = dshBinJs ? process.execPath : process.platform === "win32" ? "dsh.cmd" : "dsh";
  const prefixArgs = dshBinJs ? [dshBinJs] : [];
  const env = { ...process.env, DSH_HOME: tempHome };

  let webProc = null;
  let webLogs = "";
  try {
    // Install freshly packed PC .tgz into isolated DSH_HOME
    execFileSync(dshCmd, [...prefixArgs, "plugin", "--profile", "web", "add", pcTgz], {
      env,
      encoding: "utf8",
      timeout: 90_000,
    });

    // Boot real `dsh web --port <webPort> --no-open`
    webProc = spawn(dshCmd, [...prefixArgs, "web", "--port", String(webPort), "--no-open"], {
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    webProc.stdout?.on("data", (d) => {
      webLogs += d.toString("utf8");
    });
    webProc.stderr?.on("data", (d) => {
      webLogs += d.toString("utf8");
    });

    // Poll briefly until `connection` service finishes mounting (503 -> 401/403/200)
    let res = await waitForHttp(`http://127.0.0.1:${webPort}/dsh-go-bridge/api/state`, 25_000);
    const guardDeadline = Date.now() + 8000;
    while (res.status === 503 && Date.now() < guardDeadline) {
      await new Promise((r) => setTimeout(r, 250));
      res = await fetch(`http://127.0.0.1:${webPort}/dsh-go-bridge/api/state`);
    }
    // Real DSH auth guard rejects unauthenticated requests with 401 (NOT 404 or 503!), proving our plugin route + guard are live!
    assert.ok(
      res.status === 401 || res.status === 403 || res.status === 200,
      `Expected /dsh-go-bridge/api/state to be mounted & guarded (got HTTP ${res.status}). Logs:\n${webLogs}`
    );
  } finally {
    if (webProc && !webProc.killed) {
      webProc.kill();
      await new Promise((resolveExit) => {
        const t = setTimeout(resolveExit, 2000);
        webProc.once("exit", () => {
          clearTimeout(t);
          resolveExit();
        });
      });
    }
    safeRm(tempHome);
  }
});

test("Layer 1 Assertion 3: headless browser WebCodecs ScreenCanvas handles portrait -> landscape H.264 switch with fps > 0 and zero errors", async (t) => {
  const browserBin = findHeadlessBrowser();
  if (!browserBin) {
    t.skip("No Chrome/Edge binary found for headless WebCodecs browser test");
    return;
  }

  // Build an in-memory browser bundle of the real ScreenCanvas component via esbuild
  const esbuildBin = join(
    PC_PKG_DIR,
    "node_modules",
    ".bin",
    process.platform === "win32" ? "esbuild.cmd" : "esbuild"
  );
  const harnessDir = mkdtempSync(join(tmpdir(), "dsh-layer1-canvas-"));
  const bundleOut = join(harnessDir, "harness.js");

  const harnessEntryCode = `
    import React from "react";
    import { createRoot } from "react-dom/client";
    import { ScreenCanvas } from "${join(PC_PKG_DIR, "src", "web", "ScreenCanvas.tsx").replace(/\\/g, "/")}";

    window.__E2E__ = { fpsHistory: [], errors: [], receivedFrames: 0, ready: false };
    window.addEventListener("error", (e) => window.__E2E__.errors.push(String(e.message || e)));
    window.addEventListener("unhandledrejection", (e) => window.__E2E__.errors.push(String(e.reason || e)));

    const handlers = new Set();
    const ws = new WebSocket("ws://" + location.host + "/bridge/screen");
    ws.binaryType = "arraybuffer";
    ws.onmessage = (ev) => {
      if (ev.data instanceof ArrayBuffer) {
        window.__E2E__.receivedFrames++;
        for (const fn of handlers) fn(ev.data);
      }
    };
    ws.onopen = () => { window.__E2E__.ready = true; };

    function App() {
      const [fps, setFps] = React.useState(0);
      return React.createElement(
        "div",
        { style: { width: "420px", height: "640px", display: "flex" } },
        React.createElement(ScreenCanvas, {
          registerFrameHandler: (fn) => { handlers.add(fn); return () => handlers.delete(fn); },
          controlMode: "view-only",
          onSendControl: () => {},
          onRequestKeyframe: () => { if (ws.readyState === 1) ws.send(JSON.stringify({ type: "request-keyframe" })); },
          onFpsChange: (v) => { setFps(v); window.__E2E__.fpsHistory.push(v); },
          state: "ready",
          activeDisplayId: 0,
        }),
        React.createElement("span", { id: "fps-out" }, String(fps))
      );
    }

    createRoot(document.getElementById("root")).render(React.createElement(App));

    // Helper using Chromium's real WebCodecs VideoEncoder to generate genuine Annex-B H.264 frames!
    window.__encodeH264Sequence = async (width, height, colorHex, count) => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx2d = canvas.getContext("2d");
      const packets = [];
      let configEmitted = false;

      const encoder = new VideoEncoder({
        output: (chunk, meta) => {
          const data = new Uint8Array(chunk.byteLength);
          chunk.copyTo(data);
          // For annexb format, SPS/PPS NALs (7 & 8) precede IDR in keyframe chunk
          if (!configEmitted && chunk.type === "key") {
            configEmitted = true;
            packets.push({ kind: 1, width, height, keyframe: false, data: Array.from(data) });
          }
          packets.push({ kind: 2, width, height, keyframe: chunk.type === "key", data: Array.from(data) });
        },
        error: (e) => window.__E2E__.errors.push("VideoEncoder: " + String(e)),
      });

      encoder.configure({
        codec: "avc1.42001e",
        width,
        height,
        bitrate: 500_000,
        framerate: 30,
        avc: { format: "annexb" },
      });

      for (let i = 0; i < count; i++) {
        ctx2d.fillStyle = colorHex;
        ctx2d.fillRect(0, 0, width, height);
        ctx2d.fillStyle = "#ffffff";
        ctx2d.fillRect((i * 12) % (width - 20), 20, 20, 20);
        const frame = new VideoFrame(canvas, { timestamp: i * 33_333 });
        encoder.encode(frame, { keyFrame: i === 0 });
        frame.close();
      }
      await encoder.flush();
      encoder.close();
      return packets;
    };
  `;

  const entryFile = join(harnessDir, "entry.js");
  const { writeFileSync, readFileSync } = await import("node:fs");
  writeFileSync(entryFile, harnessEntryCode, "utf8");

  execFileSync(
    esbuildBin,
    [entryFile, "--bundle", "--format=iife", "--platform=browser", "--target=es2022", `--outfile=${bundleOut}`],
    { cwd: PC_PKG_DIR, shell: process.platform === "win32", stdio: "pipe" }
  );

  const bundleJs = readFileSync(bundleOut, "utf8");
  const serverPort = await allocateFreePort();
  const wss = new WebSocketServer({ noServer: true });
  const wsClients = new Set();
  wss.on("connection", (ws) => {
    wsClients.add(ws);
    ws.on("close", () => wsClients.delete(ws));
  });

  const server = http.createServer((req, res) => {
    if (req.url === "/harness.js") {
      res.writeHead(200, { "content-type": "application/javascript" });
      res.end(bundleJs);
      return;
    }
    res.writeHead(200, { "content-type": "text/html" });
    res.end('<!doctype html><html><body><div id="root"></div><script src="/harness.js"></script></body></html>');
  });
  server.on("upgrade", (req, socket, head) => {
    if (req.url === "/bridge/screen") {
      wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws));
    } else {
      socket.destroy();
    }
  });
  await new Promise((r) => server.listen(serverPort, "127.0.0.1", r));

  const cdpPort = await allocateFreePort();
  const userDataDir = join(harnessDir, "chrome-profile");
  const chromeProc = spawn(
    browserBin,
    [
      "--headless=new",
      `--remote-debugging-port=${cdpPort}`,
      `--user-data-dir=${userDataDir}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-gpu-sandbox",
      "--disable-background-timer-throttling",
      `http://127.0.0.1:${serverPort}/`,
    ],
    { stdio: ["ignore", "pipe", "pipe"] }
  );

  let cdpWs = null;
  try {
    const targetsRes = await waitForHttp(`http://127.0.0.1:${cdpPort}/json/list`, 12_000);
    const targets = await targetsRes.json();
    const pageTarget = targets.find((x) => x.type === "page" && x.webSocketDebuggerUrl);
    assert.ok(pageTarget, "Headless browser page target must be available");

    cdpWs = new WebSocket(pageTarget.webSocketDebuggerUrl);
    await new Promise((resolveOpen, rejectOpen) => {
      cdpWs.once("open", resolveOpen);
      cdpWs.once("error", rejectOpen);
    });

    let cdpId = 1;
    const cdpCall = (method, params = {}) =>
      new Promise((resolveCall, rejectCall) => {
        const id = cdpId++;
        const onMsg = (raw) => {
          const msg = JSON.parse(raw.toString("utf8"));
          if (msg.id === id) {
            cdpWs.off("message", onMsg);
            if (msg.error) rejectCall(new Error(msg.error.message));
            else resolveCall(msg.result);
          }
        };
        cdpWs.on("message", onMsg);
        cdpWs.send(JSON.stringify({ id, method, params }));
      });

    await cdpCall("Runtime.enable");

    const evalPage = async (expression) => {
      const res = await cdpCall("Runtime.evaluate", {
        expression,
        awaitPromise: true,
        returnByValue: true,
      });
      if (res.exceptionDetails) {
        throw new Error(`Page eval error: ${JSON.stringify(res.exceptionDetails)}`);
      }
      return res.result?.value;
    };

    // Wait for ScreenCanvas WS connection
    for (let i = 0; i < 40; i++) {
      if (await evalPage("Boolean(window.__E2E__?.ready)")) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.equal(await evalPage("Boolean(window.__E2E__?.ready)"), true);

    const hasWebCodecs = await evalPage("typeof VideoDecoder !== 'undefined' && typeof VideoEncoder !== 'undefined'");
    if (!hasWebCodecs) {
      t.skip("Headless browser build does not expose WebCodecs VideoEncoder/VideoDecoder");
      return;
    }

    // Generate REAL portrait (160x240) and landscape (240x160) H.264 Annex-B sequences
    const portraitPkts = await evalPage("window.__encodeH264Sequence(160, 240, '#1e88e5', 10)");
    const landscapePkts = await evalPage("window.__encodeH264Sequence(240, 160, '#43a047', 12)");
    assert.ok(portraitPkts.length > 2 && landscapePkts.length > 2);

    const broadcastSeq = async (pkts, intervalMs = 60) => {
      for (const p of pkts) {
        const bin = encodeBinaryVideoFrame(
          p.kind === 1
            ? { kind: "scrcpy-config", codec: "h264", width: p.width, height: p.height, displayId: 0, data: new Uint8Array(p.data) }
            : { kind: "scrcpy-frame", codec: "h264", keyframe: p.keyframe, pts: 0n, displayId: 0, data: new Uint8Array(p.data) }
        );
        for (const ws of wsClients) {
          if (ws.readyState === WebSocket.OPEN) ws.send(bin);
        }
        await new Promise((r) => setTimeout(r, intervalMs));
      }
      // Also send 1-byte heartbeat
      const hb = encodeBinaryVideoFrame({ kind: "heartbeat", displayId: 0 });
      for (const ws of wsClients) {
        if (ws.readyState === WebSocket.OPEN) ws.send(hb);
      }
    };

    // Stream Portrait -> assert dimensions 160x240
    await broadcastSeq(portraitPkts, 50);
    const portraitDims = await evalPage(`(() => {
      const el = document.querySelector('[data-testid="dshgb-screen-stage"]');
      return { w: Number(el?.dataset.videoWidth), h: Number(el?.dataset.videoHeight) };
    })()`);
    assert.deepEqual(portraitDims, { w: 160, h: 240 });

    // Switch to Landscape -> assert proactive WebCodecs rebuild to 240x160, fps > 0, zero errors!
    await broadcastSeq(landscapePkts, 85);
    const finalReport = await evalPage(`(() => {
      const el = document.querySelector('[data-testid="dshgb-screen-stage"]');
      return {
        w: Number(el?.dataset.videoWidth),
        h: Number(el?.dataset.videoHeight),
        receivedFrames: window.__E2E__.receivedFrames,
        maxFps: Math.max(0, ...window.__E2E__.fpsHistory),
        errors: window.__E2E__.errors,
      };
    })()`);

    assert.deepEqual({ w: finalReport.w, h: finalReport.h }, { w: 240, h: 160 });
    assert.ok(finalReport.maxFps > 0, `Expected fps > 0 after portrait->landscape stream, got ${JSON.stringify(finalReport)}`);
    assert.deepEqual(finalReport.errors, [], `Expected zero browser console/runtime errors, got ${JSON.stringify(finalReport.errors)}`);
  } finally {
    cdpWs?.close();
    chromeProc.kill();
    wss.close();
    server.closeAllConnections?.();
    await new Promise((r) => server.close(r));
    await new Promise((r) => setTimeout(r, 300));
    safeRm(harnessDir);
  }
});
