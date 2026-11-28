import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { EventEmitter } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { dshCookieName, installLoopbackProxyGuardHook, signDshSessionCookie } from "../lib/dsh-cookie.js";
import { apply } from "../lib/index.js";

function dispatchInProcessHttp(bridgeServer, method, path, { body, headers = {}, remoteAddress = "127.0.0.1" } = {}) {
  const req = new EventEmitter();
  req.method = method;
  req.url = path;
  req.headers = Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
  req.socket = { remoteAddress };
  req.destroy = () => {};

  const chunks = [];
  let statusCode = 200;
  let finished;
  const done = new Promise((resolve) => {
    finished = resolve;
  });

  const res = {
    headersSent: false,
    writeHead(code) {
      statusCode = code;
      res.headersSent = true;
    },
    write(chunk) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), "utf8"));
    },
    end(chunk) {
      if (chunk !== undefined) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), "utf8"));
      }
      const text = Buffer.concat(chunks).toString("utf8");
      finished({ status: statusCode, data: text ? JSON.parse(text) : {} });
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

test("phone plugin: single-use pairing, lockout, persistent token reuse, DSH cookie, tool proxy, and instant revocation", async () => {
  const dir = mkdtempSync(join(tmpdir(), "dsh-phone-plugin-"));
  const secretBytes = randomBytes(32);
  const secretB64 = secretBytes.toString("base64url");

  const mockTools = [
    {
      name: "mcp__phone__screen",
      description: "Read current phone screen",
      parameters: { detail: { type: "boolean", required: false } },
      output: {
        render: (_args, val) => [
          { type: "text", text: `Screen: ${val.title}` },
          { type: "image", mimeType: "image/png", data: "iVBORw0KGgo=" },
        ],
      },
      isConcurrencySafe: () => false,
      execute: async (args) => ({ title: args.detail ? "Detailed Home" : "Home" }),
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

  const services = new Map([
    ["tools", { definitions: () => mockTools }],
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
    deviceName: "Test-Phone",
  });

  try {
    await handle.ready;
    const bs = handle.bridgeServer;

    // 0. Native dshGo panel & strip registered cleanly, and generate-code action works
    assert.ok(nativePanels.has("pc-bridge"));
    assert.ok(nativeStrips.has("bridge-status"));
    const genActionOut = nativePanels.get("pc-bridge").actions["generate-code"]({}, { locale: "zh" });
    assert.ok(Array.isArray(genActionOut) && genActionOut[0]?.type === "copy");

    // 1. Loopback-only guard rejects non-loopback requests
    const remoteBlocked = await dispatchInProcessHttp(bs, "GET", "/bridge/v1/health", {
      remoteAddress: "192.168.1.50",
    });
    assert.equal(remoteBlocked.status, 403);

    // 2. Unauthenticated health works and leaks no secrets
    const health = await dispatchInProcessHttp(bs, "GET", "/bridge/v1/health");
    assert.equal(health.status, 200);
    assert.equal(health.data.exposedToolsCount, 2);
    assert.ok(health.data.authModes.includes("direct-cookie"));
    assert.equal(health.data.deviceName, "Test-Phone");

    // 3. Unauthenticated tools access is blocked
    const unauthTools = await dispatchInProcessHttp(bs, "GET", "/bridge/v1/tools");
    assert.equal(unauthTools.status, 401);

    // 4. 5 consecutive wrong pairing attempts return 401 (1..4) then 429 (5th) and invalidate the code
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

    // 5. Strict single-use pairing code works ONCE, then is destroyed
    const pairing = handle.authStore.generatePairingCode();
    const paired = await dispatchInProcessHttp(bs, "POST", "/bridge/v1/pair", {
      body: { code: pairing.code, clientName: "My-Win-PC", platform: "win32" },
    });
    assert.equal(paired.status, 200);
    assert.ok(paired.data.clientToken.startsWith("dshgb_v1_"));
    assert.equal(paired.data.expiresAt, null);

    // Reusing the same one-time code MUST fail
    const reuseCode = await dispatchInProcessHttp(bs, "POST", "/bridge/v1/pair", {
      body: { code: pairing.code, clientName: "Replay" },
    });
    assert.equal(reuseCode.status, 400);

    const authHeaders = { authorization: `Bearer ${paired.data.clientToken}` };

    // 6. Persistent token mints valid official DSH `dsh-auth-<hash>` cookie
    const sess = await dispatchInProcessHttp(bs, "POST", "/bridge/v1/session", {
      headers: authHeaders,
      body: { authority: "127.0.0.1:13080" },
    });
    assert.equal(sess.status, 200);
    assert.equal(sess.data.mode, "direct-cookie");
    assert.equal(sess.data.cookie.name, dshCookieName("127.0.0.1:13080"));
    assert.ok(sess.data.cookie.value.startsWith("v1."));
    assert.equal(signDshSessionCookie(secretBytes, "127.0.0.1:13080", 1000, 5000).name, sess.data.cookie.name);

    // 7. Dynamic tool listing & multimodal execution
    const toolsRes = await dispatchInProcessHttp(bs, "GET", "/bridge/v1/tools", { headers: authHeaders });
    assert.equal(toolsRes.status, 200);
    assert.equal(toolsRes.data.tools.length, 2);

    const execRes = await dispatchInProcessHttp(bs, "POST", "/bridge/v1/tools/execute", {
      headers: authHeaders,
      body: { name: "mcp__phone__screen", args: { detail: true } },
    });
    assert.equal(execRes.status, 200);
    assert.equal(execRes.data.ok, true);
    assert.equal(execRes.data.blocks.length, 2);
    assert.equal(execRes.data.blocks[0].text, "Screen: Detailed Home");
    assert.equal(execRes.data.blocks[1].type, "image");

    // 8. Live Event WS receives hello, handoff_requested, and is kicked immediately on phone-side revocation (4401)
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

    // Revoke on phone -> active WS kicked immediately with 4401 + HTTP returns 401
    assert.equal(handle.authStore.revokeClient(paired.data.clientId), true);
    assert.ok(mockWs.frames.some((f) => f.json?.type === "token_revoked"));
    assert.ok(mockWs.frames.some((f) => f.opcode === 0x8 && f.closeCode === 4401));
    assert.equal(mockWs.sock.destroyed, true);

    const afterRevoke = await dispatchInProcessHttp(bs, "GET", "/bridge/v1/tools", { headers: authHeaders });
    assert.equal(afterRevoke.status, 401);
    assert.equal(afterRevoke.data.error.code, "token_invalid_or_revoked");

    // 9. Verify dsh-go-bridge canary guard stays strictly protected
    assert.equal(mockConnection.requestRejection({ socket: { remoteAddress: "127.0.0.1" }, headers: {} }), 401);
  } finally {
    for (const d of disposers) d?.();
    await handle.bridgeServer.stop();
    rmSync(dir, { recursive: true, force: true });
  }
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
