import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  AdaptiveStreamController,
  BridgeHttpError,
  InputGate,
  LanDiscoveryListener,
  PhoneBridgeClient,
  PlainFileCipher,
  ScreenStreamSession,
  TokenVault,
  classifyTransport,
  decodeBinaryVideoFrame,
  encodeBinaryVideoFrame,
  encodePairUri,
  normalizePairingCode,
  parseDumpsysDisplays,
  parsePairUri,
} from "../dist/index.js";

test("pair URI encode/decode supports full connect URI and bare 8-char code", () => {
  const uri = encodePairUri({
    code: "ab23cd45",
    hosts: ["192.168.1.50", "100.64.0.9"],
    adbPort: 5555,
    bridgePort: 3089,
    bridgeInstanceId: "uuid-123",
    name: "Xiaomi 15",
  });
  assert.ok(uri.startsWith("dshbridge://pair?"));
  const parsed = parsePairUri(uri);
  assert.deepEqual(parsed, {
    code: "AB23-CD45",
    hosts: ["192.168.1.50", "100.64.0.9"],
    adbPort: 5555,
    bridgePort: 3089,
    bridgeInstanceId: "uuid-123",
    name: "Xiaomi 15",
  });

  const bare = parsePairUri("ab23-cd45");
  assert.deepEqual(bare, { code: "AB23-CD45", hosts: [] });
  assert.equal(normalizePairingCode("0000-1111"), null); // 0 and 1 excluded
});

test("TokenVault persists by bridgeInstanceId across USB/wireless switches and respects revocation/expiry", () => {
  const dir = mkdtempSync(join(tmpdir(), "dsh-vault-"));
  try {
    const filePath = join(dir, "vault.json");
    const vault = new TokenVault({ filePath, cipher: new PlainFileCipher() });
    vault.set({
      bridgeInstanceId: "phone-uuid-1",
      deviceName: "Pixel 9",
      clientId: "cli-1",
      clientToken: "dshgb_v1_secret_abc",
      createdAt: 1000,
      expiresAt: null,
      lastUsedAt: 1000,
      lastSerial: "USB12345",
    });

    // Reload fresh instance simulating PC restart + wireless ADB serial change
    const vault2 = new TokenVault({ filePath, cipher: new PlainFileCipher() });
    const loaded = vault2.get("phone-uuid-1");
    assert.equal(loaded?.clientToken, "dshgb_v1_secret_abc");
    vault2.markUsed("phone-uuid-1", "192.168.1.88:5555", 2000);
    assert.equal(vault2.get("phone-uuid-1")?.lastSerial, "192.168.1.88:5555");

    // Revocation cleanup
    assert.equal(vault2.remove("phone-uuid-1"), true);
    assert.equal(vault2.get("phone-uuid-1"), undefined);

    // Expiry auto-eviction
    vault2.set({
      bridgeInstanceId: "phone-uuid-exp",
      deviceName: "Old",
      clientId: "cli-2",
      clientToken: "tok",
      createdAt: 100,
      expiresAt: 500,
      lastUsedAt: 100,
    });
    assert.equal(vault2.get("phone-uuid-exp", 600), undefined);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("InputGate blocks commands in view-only and flushes synthetic touch-up on takeover -> view-only switch", () => {
  const gate = new InputGate("view-only");
  const blocked = gate.admit({ type: "touch-down", pointerId: 1, x: 100, y: 200, width: 1080, height: 2400 });
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.code, "CONTROL_MODE_VIEW_ONLY");

  gate.setMode("takeover");
  assert.equal(gate.admit({ type: "touch-down", pointerId: 7, x: 50, y: 60, width: 1080, height: 2400 }).allowed, true);
  assert.equal(gate.admit({ type: "touch-move", pointerId: 7, x: 90, y: 120, width: 1080, height: 2400 }).allowed, true);
  assert.equal(gate.activePointerCount, 1);

  const flushed = [];
  const releases = gate.setMode("view-only", (cmd) => flushed.push(cmd));
  assert.equal(releases.length, 1);
  assert.equal(flushed.length, 1);
  assert.deepEqual(flushed[0], { type: "touch-up", pointerId: 7, x: 90, y: 120, width: 1080, height: 2400 });
  assert.equal(gate.activePointerCount, 0);
  assert.equal(gate.admit({ type: "key", keyCode: 4 }).allowed, false);
});

test("AdaptiveStreamController degrades with hysteresis on cross-network latency and honors manual override", () => {
  const ctrl = new AdaptiveStreamController("auto", "ultra", {
    downgradeStreak: 3,
    upgradeStreak: 4,
  });
  // Single high-RTT spike should NOT immediately flap
  assert.equal(ctrl.recordTelemetry({ rttMs: 120 }), false);
  assert.equal(ctrl.recordTelemetry({ rttMs: 120 }), false);
  assert.equal(ctrl.recordTelemetry({ rttMs: 120 }), true);
  assert.equal(ctrl.getState().activePreset, "balanced");

  // Continued high RTT steps down again to low-bandwidth
  ctrl.recordTelemetry({ rttMs: 130 });
  ctrl.recordTelemetry({ rttMs: 130 });
  assert.equal(ctrl.recordTelemetry({ rttMs: 130 }), true);
  assert.equal(ctrl.getState().activePreset, "low-bandwidth");

  // Manual lock overrides auto adaptation
  ctrl.setMode("ultra");
  assert.equal(ctrl.getState().activePreset, "ultra");
  assert.equal(ctrl.recordTelemetry({ rttMs: 300 }), false);
  assert.equal(ctrl.getState().activePreset, "ultra");

  // Immediate fallback on scrcpy failure
  assert.equal(ctrl.recordTelemetry({ rttMs: 50, scrcpyFailed: true }), true);
  assert.equal(ctrl.getState().activePreset, "snapshot");
});

test("parseDumpsysDisplays identifies Display 0 and dsh-Go virtual background display", () => {
  const sample = `
    DisplayInfo{"Built-in Screen", displayId 0, real 1080 x 2400, density 440, state ON}
    DisplayInfo{"dsh-background", displayId 4, real 720 x 1600, density 320, state ON}
  `;
  const displays = parseDumpsysDisplays(sample);
  assert.equal(displays.length, 2);
  assert.equal(displays[0].id, 0);
  assert.equal(displays[0].isVirtual, false);
  assert.equal(displays[1].id, 4);
  assert.equal(displays[1].isVirtual, true);
  assert.equal(displays[1].isDshBackground, true);
  assert.equal(displays[1].width, 720);
  assert.equal(displays[1].height, 1600);
});

test("LanDiscoveryListener parses phone beacon and classifies transports", () => {
  const listener = new LanDiscoveryListener();
  const payload = Buffer.from(
    JSON.stringify({
      type: "dsh-go-bridge-beacon",
      v: 1,
      bridgeInstanceId: "uuid-99",
      name: "OnePlus 13",
      lanIp: "192.168.10.22",
      vpnIps: ["100.88.1.5"],
      adbTcpPort: 5555,
      bridgePort: 3089,
      dshPort: 3080,
      shizukuStreamReady: true,
    }),
    "utf8"
  );
  listener.handleMessage(payload, "192.168.10.22", Date.now());
  const found = listener.list();
  assert.equal(found.length, 1);
  assert.equal(found[0].name, "OnePlus 13");
  assert.equal(found[0].adbTcpPort, 5555);
  assert.equal(found[0].shizukuStreamReady, true);
  assert.equal(classifyTransport("R5CT12345"), "usb");
  assert.equal(classifyTransport("192.168.1.50:5555"), "wireless");
  assert.equal(classifyTransport("100.88.1.5:5555"), "remote");
});

test("encodeBinaryVideoFrame / decodeBinaryVideoFrame round-trips config, keyframe, delta, and snapshot PNG", () => {
  const configPkt = {
    kind: "scrcpy-config",
    codec: "h264",
    width: 1080,
    height: 2400,
    displayId: 0,
    data: new Uint8Array([0, 0, 0, 1, 0x67, 0x42, 0, 0, 0, 1, 0x68, 0xce]),
  };
  const encodedConfig = encodeBinaryVideoFrame(configPkt);
  assert.equal(encodedConfig[0], 1);
  assert.equal(encodedConfig.readUInt32BE(1), 1080);
  assert.equal(encodedConfig.readUInt32BE(5), 2400);
  assert.equal(encodedConfig.readUInt32BE(9), 0);
  assert.equal(encodedConfig[13], 0);
  assert.deepEqual(decodeBinaryVideoFrame(encodedConfig), configPkt);

  const keyframePkt = {
    kind: "scrcpy-frame",
    codec: "h264",
    keyframe: true,
    pts: 0n,
    displayId: 4,
    data: new Uint8Array([0, 0, 0, 1, 0x65, 0x88, 0x84]),
  };
  const encodedKey = encodeBinaryVideoFrame(keyframePkt);
  assert.equal(encodedKey[0], 2);
  assert.equal(encodedKey.readUInt32BE(9), 4);
  assert.equal(encodedKey[13], 1);
  assert.deepEqual(decodeBinaryVideoFrame(encodedKey), keyframePkt);

  const deltaPkt = {
    kind: "scrcpy-frame",
    codec: "h264",
    keyframe: false,
    pts: 0n,
    displayId: 4,
    data: new Uint8Array([0, 0, 0, 1, 0x41, 0x9a]),
  };
  const encodedDelta = encodeBinaryVideoFrame(deltaPkt);
  assert.equal(encodedDelta[13], 0);
  assert.deepEqual(decodeBinaryVideoFrame(encodedDelta), deltaPkt);

  const snapshotPkt = {
    kind: "snapshot",
    mimeType: "image/png",
    width: 720,
    height: 1600,
    displayId: 2,
    data: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  };
  const encodedSnap = encodeBinaryVideoFrame(snapshotPkt);
  assert.equal(encodedSnap[0], 3);
  assert.equal(encodedSnap.readUInt32BE(1), 720);
  assert.equal(encodedSnap.readUInt32BE(5), 1600);
  assert.equal(encodedSnap.readUInt32BE(9), 2);
  assert.deepEqual(decodeBinaryVideoFrame(new Uint8Array(encodedSnap)), snapshotPkt);

  assert.equal(decodeBinaryVideoFrame(Buffer.alloc(10)), null);
  const badKind = Buffer.from(encodedSnap);
  badKind[0] = 99;
  assert.equal(decodeBinaryVideoFrame(badKind), null);
});

test("TokenVault persists lastHost, lastBridgePort, lastAdbEndpoint and stays compatible with legacy v1 files", () => {
  const dir = mkdtempSync(join(tmpdir(), "dsh-vault-hints-"));
  try {
    const filePath = join(dir, "vault.json");
    const cipher = new PlainFileCipher();

    // Seed legacy v1 disk file without v4 hint fields
    writeFileSync(
      filePath,
      JSON.stringify({
        v: 1,
        cipher: cipher.scheme,
        entries: {
          "legacy-phone": {
            bridgeInstanceId: "legacy-phone",
            deviceName: "Legacy Phone",
            clientId: "cli-legacy",
            encryptedToken: cipher.encrypt("tok-legacy"),
            createdAt: 1000,
            expiresAt: null,
            lastUsedAt: 1000,
            lastSerial: "USB999",
          },
        },
      }),
      "utf8"
    );

    const vault = new TokenVault({ filePath, cipher });
    const legacy = vault.get("legacy-phone");
    assert.equal(legacy?.clientToken, "tok-legacy");
    assert.equal(legacy?.lastHost, undefined);

    vault.updateConnectionHint(
      "legacy-phone",
      {
        lastHost: "100.64.0.12",
        lastBridgePort: 3089,
        lastAdbEndpoint: "192.168.1.44:5555",
      },
      5000
    );

    const reloaded = new TokenVault({ filePath, cipher }).get("legacy-phone");
    assert.equal(reloaded?.lastUsedAt, 5000);
    assert.equal(reloaded?.lastSerial, "USB999");
    assert.equal(reloaded?.lastHost, "100.64.0.12");
    assert.equal(reloaded?.lastBridgePort, 3089);
    assert.equal(reloaded?.lastAdbEndpoint, "192.168.1.44:5555");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("ScreenStreamSession routes Shizuku phoneClient stream, 0ms InputGate, quality, and display changes", async () => {
  const sentControls = [];
  const qualityUpdates = [];
  const displayUpdates = [];
  let openCount = 0;
  let closeCount = 0;

  class MockStreamHandle extends EventEmitter {
    sendControl(cmd) {
      sentControls.push(cmd);
    }
    setQuality(preset) {
      qualityUpdates.push(preset);
    }
    setDisplay(displayId) {
      displayUpdates.push(displayId);
    }
    close() {
      closeCount++;
    }
  }

  let latestStream = null;
  const mockPhoneClient = {
    host: "192.168.1.77",
    port: 3089,
    openScreenStream(opts) {
      openCount++;
      latestStream = new MockStreamHandle();
      latestStream.initialOpts = opts;
      return latestStream;
    },
    async sendBridgeScreenControl(cmd) {
      sentControls.push(cmd);
      return { ok: true };
    },
  };

  const session = new ScreenStreamSession({
    phoneClient: mockPhoneClient,
    preferShizuku: true,
    initialControlMode: "view-only",
    initialQualityMode: "balanced",
  });

  const transports = [];
  const frames = [];
  session.on("transport-change", (t) => transports.push(t));
  session.on("frame", (f) => frames.push(f));

  await session.start();
  assert.equal(openCount, 1);
  assert.equal(session.activeTransport, "shizuku-h264");
  assert.deepEqual(latestStream.initialOpts, { quality: "balanced", displayId: 0 });

  // Server emits status and frames
  latestStream.emit("status", { transport: "shizuku-h264", width: 960, height: 2136 });
  assert.deepEqual(session.dimensions, { width: 960, height: 2136 });

  latestStream.emit("frame", {
    kind: "snapshot",
    mimeType: "image/png",
    width: 720,
    height: 1600,
    displayId: 0,
    data: new Uint8Array([1, 2, 3]),
  });
  assert.equal(session.activeTransport, "shizuku-snapshot");
  assert.equal(frames.length, 1);

  // Quality & display changes reuse existing WS without tearing down
  session.setQualityMode("low-bandwidth");
  await session.setDisplayId(4);
  assert.equal(openCount, 1);
  assert.equal(closeCount, 0);
  assert.deepEqual(qualityUpdates, ["low-bandwidth"]);
  assert.deepEqual(displayUpdates, [4]);

  // InputGate blocks in view-only
  const blocked = await session.sendControl({
    type: "touch-down",
    pointerId: 3,
    x: 120,
    y: 240,
    width: 720,
    height: 1600,
  });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.code, "CONTROL_MODE_VIEW_ONLY");
  assert.equal(sentControls.length, 0);

  // 0ms takeover allows control and flushes touch-up when switching back to view-only
  session.setControlMode("takeover");
  const allowed = await session.sendControl({
    type: "touch-down",
    pointerId: 3,
    x: 120,
    y: 240,
    width: 720,
    height: 1600,
  });
  assert.equal(allowed.ok, true);
  assert.equal(sentControls.length, 1);

  session.setControlMode("view-only");
  assert.equal(sentControls.length, 2);
  assert.deepEqual(sentControls[1], {
    type: "touch-up",
    pointerId: 3,
    x: 120,
    y: 240,
    width: 720,
    height: 1600,
  });
  assert.equal(openCount, 1);

  await session.stop();
  assert.equal(closeCount, 1);
  assert.equal(session.activeTransport, null);
  assert.ok(transports.includes("shizuku-h264"));
  assert.ok(transports.includes("shizuku-snapshot"));
});

test("PhoneBridgeClient exposes host/port and guards missing token in-process", async () => {
  const client = new PhoneBridgeClient(3089, null, "100.64.0.9");
  assert.equal(client.host, "100.64.0.9");
  assert.equal(client.port, 3089);
  assert.equal(client.baseUrl, "http://100.64.0.9:3089");

  await assert.rejects(
    async () => {
      for await (const _chunk of client.streamPhoneLlm({ messages: [{ role: "user", content: "hi" }] })) {
        // noop
      }
    },
    (err) => err instanceof BridgeHttpError && err.status === 401 && err.code === "missing_token"
  );

  const stream = client.openScreenStream({ quality: "ultra", displayId: 2 });
  let revoked = false;
  let closed = false;
  stream.on("revoked", () => {
    revoked = true;
  });
  stream.on("close", () => {
    closed = true;
  });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(revoked, true);
  assert.equal(closed, true);
});

test("ScreenStreamSession prefers adb-scrcpy for wireless ADB when shizukuStreamReady is false, and falls back when jar is missing", async () => {
  const dir = mkdtempSync(join(tmpdir(), "dsh-scrcpy-test-"));
  try {
    const jarPath = join(dir, "scrcpy-server.jar");
    writeFileSync(jarPath, "mock-jar", "utf8");

    class MockStreamHandle extends EventEmitter {
      setQuality() {}
      setDisplay() {}
      close() {}
    }

    let phoneStreamOpenCount = 0;
    const mockPhoneClient = {
      host: "192.168.1.50",
      port: 3089,
      openScreenStream() {
        phoneStreamOpenCount++;
        return new MockStreamHandle();
      },
    };

    let adbClientCreateCount = 0;
    const mockAdbManager = {
      async createAdbClient() {
        adbClientCreateCount++;
        throw new Error("mock-adb-scrcpy-attempted");
      },
    };

    const wirelessSession = new ScreenStreamSession({
      adbManager: mockAdbManager,
      serial: "192.168.1.50:5555",
      phoneClient: mockPhoneClient,
      preferShizuku: true,
      shizukuStreamReady: false,
      scrcpyServerPath: jarPath,
    });

    const wirelessTransports = [];
    wirelessSession.on("transport-change", (t) => wirelessTransports.push(t));
    await wirelessSession.start();

    assert.equal(adbClientCreateCount, 1);
    assert.equal(wirelessTransports[0], "adb-scrcpy");
    assert.equal(phoneStreamOpenCount, 1);
    await wirelessSession.stop();

    // When scrcpy-server.jar is missing, skip adb-scrcpy and fall back smoothly to phoneClient
    adbClientCreateCount = 0;
    phoneStreamOpenCount = 0;
    const missingJarSession = new ScreenStreamSession({
      adbManager: mockAdbManager,
      serial: "192.168.1.50:5555",
      phoneClient: mockPhoneClient,
      preferShizuku: true,
      shizukuStreamReady: false,
      scrcpyServerPath: join(dir, "missing-scrcpy-server.jar"),
    });

    const fallbackTransports = [];
    missingJarSession.on("transport-change", (t) => fallbackTransports.push(t));
    await missingJarSession.start();

    assert.equal(adbClientCreateCount, 0);
    assert.equal(fallbackTransports.includes("adb-scrcpy"), false);
    assert.equal(phoneStreamOpenCount, 1);
    assert.equal(missingJarSession.activeTransport, "phone-tool-snapshot");
    await missingJarSession.stop();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
