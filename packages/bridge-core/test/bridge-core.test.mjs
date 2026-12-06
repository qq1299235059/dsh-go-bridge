import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import dgram from "node:dgram";
import { EventEmitter } from "node:events";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import net from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { ReadableStream } from "@yume-chan/stream-extra";
import {
  AdbManager,
  AuthVault,
  BridgeClient,
  BridgeHttpError,
  ConnectionSupervisor,
  HEARTBEAT_BYTE,
  InputGate,
  LanScreenEngine,
  LanScreenStartError,
  MultiDeviceManager,
  PhoneBeaconReceiver,
  PlainFileCipher,
  ScrcpyEngine,
  align16,
  classifyTransport,
  decodeBinaryVideoFrame,
  detectImageMimeAndSize,
  discoverMdnsConnectEndpoints,
  encodeBinaryVideoFrame,
  encodePairUri,
  normalizePairingCode,
  normalizeQualityPreset,
  parseAdbMdnsServices,
  parseDumpsysDisplays,
  parsePairUri,
  probeAdbPort,
  scanHostForAdbPorts,
  signPhoneBeacon,
  slugifyDeviceName,
  verifyPhoneBeacon,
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
  assert.equal(normalizePairingCode("0000-1111"), null);
});

test("parseAdbMdnsServices and discoverMdnsConnectEndpoints parse Android 11+ wireless debugging ports", async () => {
  const sample = `
List of discovered mdns services
adb-R5CT12345-xyz123\t_adb-tls-pairing._tcp.\t192.168.1.50:37111
adb-R5CT12345-abc999\t_adb-tls-connect._tcp.\t192.168.1.50:42888
adb-OTHER-def000\t_adb-tls-connect._tcp.\t192.168.1.99:40111
`;
  const parsed = parseAdbMdnsServices(sample);
  assert.equal(parsed.length, 3);
  assert.equal(parsed[0].kind, "pairing");
  assert.equal(parsed[1].kind, "connect");
  assert.equal(parsed[1].endpoint, "192.168.1.50:42888");

  const ranked = await discoverMdnsConnectEndpoints(
    { listMdnsServices: async () => parsed },
    { preferredHost: "192.168.1.50", waitMs: 0 }
  );
  assert.equal(ranked.length, 2);
  assert.equal(ranked[0].endpoint, "192.168.1.50:42888");
});

test("AuthVault persists fingerprints, migrates legacy v1 files, and matches by androidId/roSerial/serial", () => {
  const dir = mkdtempSync(join(tmpdir(), "dsh-vault-v2-"));
  try {
    const filePath = join(dir, "vault.json");
    const cipher = new PlainFileCipher();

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
            lastHost: "192.168.1.44",
            lastAdbEndpoint: "192.168.1.44:5555",
          },
        },
      }),
      "utf8"
    );

    const vault = new AuthVault({ filePath, cipher });
    const legacy = vault.get("legacy-phone");
    assert.equal(legacy?.clientToken, "tok-legacy");
    assert.equal(legacy?.lastWlanIp, "192.168.1.44");
    assert.equal(legacy?.lastWirelessEndpoint, "192.168.1.44:5555");

    vault.updateMetadata(
      "legacy-phone",
      { androidId: "aid-abc-123", roSerial: "R5CT12345", lastSerial: "192.168.1.44:41234" },
      5000
    );

    const reloaded = new AuthVault({ filePath, cipher });
    assert.equal(reloaded.findByFingerprint({ androidId: "aid-abc-123" })?.bridgeInstanceId, "legacy-phone");
    assert.equal(reloaded.findByFingerprint({ roSerial: "R5CT12345" })?.bridgeInstanceId, "legacy-phone");
    assert.equal(reloaded.remove("legacy-phone"), true);
    assert.equal(reloaded.get("legacy-phone"), undefined);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("ConnectionSupervisor: USB 1-click pair -> auto switch to wireless 5555 -> mDNS dynamic port change reconnect -> tunnel self-heal", async () => {
  const dir = mkdtempSync(join(tmpdir(), "dsh-sup-"));
  try {
    const vault = new AuthVault({ filePath: join(dir, "vault.json"), cipher: new PlainFileCipher() });

    let onlineDevices = [
      {
        serial: "USB-PIXEL-9",
        state: "device",
        transport: "usb",
        model: "Pixel 9",
        wlanIp: "192.168.1.66",
        roSerial: "PIX9SER",
        androidId: "aid-pix9",
      },
    ];
    let mdnsServices = [];
    const connectedEndpoints = [];
    let nextLocalPort = 41001;
    let bridgeAlive = true;

    const mockAdb = {
      async listDevices() {
        return onlineDevices;
      },
      async listMdnsServices() {
        return mdnsServices;
      },
      async switchUsbToWireless(_serial, port = 5555) {
        return { wlanIp: "192.168.1.66", endpoint: `192.168.1.66:${port}`, output: "connected" };
      },
      async connectEndpoint(ep) {
        connectedEndpoints.push(ep);
        onlineDevices = [
          {
            serial: ep,
            state: "device",
            transport: "wireless",
            model: "Pixel 9",
            wlanIp: "192.168.1.66",
            roSerial: "PIX9SER",
            androidId: "aid-pix9",
          },
        ];
        return `connected to ${ep}`;
      },
      async forwardPort(serial, remotePort) {
        return { serial, localPort: nextLocalPort++, remotePort };
      },
      async removeForward() {},
      async cleanupAllTunnels() {},
    };

    const createMockClient = (port, token) => {
      const client = Object.assign(new EventEmitter(), {
        port,
        token,
        setToken(t) {
          this.token = t;
        },
        async pingWithHealth() {
          if (!bridgeAlive) throw new BridgeHttpError(0, "ECONNREFUSED", "down", true);
          return {
            rttMs: 12,
            health: {
              v: 2,
              ok: true,
              bridgeInstanceId: "inst-pix9",
              deviceName: "Pixel 9",
              pluginVersion: "0.2.0",
              dshOrigin: null,
              dshPort: 3080,
              bridgePort: 3089,
              authModes: ["proxy"],
              pairingActive: false,
              pairedClientsCount: 1,
              exposedToolsCount: 2,
              selfCheck: { checkedAt: Date.now(), lanIps: ["192.168.1.66"], vpnIps: [], dshPort: 3080, bridgePort: 3089 },
            },
          };
        },
        async getHealth() {
          return (await this.pingWithHealth()).health;
        },
        async localPair() {
          this.token = "dshgb_v1_mock_token";
          return {
            bridgeInstanceId: "inst-pix9",
            deviceName: "Pixel 9",
            clientId: "pc_1",
            clientToken: "dshgb_v1_mock_token",
            createdAt: Date.now(),
            expiresAt: null,
          };
        },
        async listTools() {
          return { rev: "1", tools: [] };
        },
        connectEvents() {},
        close() {},
      });
      return client;
    };

    const sup = new ConnectionSupervisor({
      adb: mockAdb,
      vault,
      healthIntervalMs: 60_000,
      reconnectBaseMs: 50,
      reconnectMaxMs: 200,
      createClient: createMockClient,
    });

    assert.equal(sup.state, "unpaired");

    // 1. USB 1-click pair + wireless 5555 enablement
    const afterPair = await sup.pairUsbDevice("USB-PIXEL-9", { enableWireless: true });
    assert.equal(afterPair.state, "ready");
    assert.equal(afterPair.activeSerial, "USB-PIXEL-9");
    assert.equal(vault.get("inst-pix9")?.lastWirelessEndpoint, "192.168.1.66:5555");

    // 2. Simulate USB unplugged + Android 11+ wireless debugging port changed via mDNS
    bridgeAlive = false;
    onlineDevices = [];
    mdnsServices = [
      {
        instanceName: "adb-PIX9SER-xyz",
        serviceType: "_adb-tls-connect._tcp",
        host: "192.168.1.66",
        port: 43999,
        endpoint: "192.168.1.66:43999",
        kind: "connect",
      },
    ];

    // Re-enable bridge on the new mDNS endpoint after initial disconnect detection
    let probeChecks = 0;
    const origConnect = mockAdb.connectEndpoint;
    mockAdb.connectEndpoint = async (ep) => {
      probeChecks++;
      bridgeAlive = true;
      return origConnect(ep);
    };

    const recovered = await sup.probeAndConnectOnce();
    assert.equal(recovered, true);
    assert.equal(probeChecks, 1);
    assert.equal(sup.state, "ready");
    assert.equal(sup.serial, "192.168.1.66:43999");
    assert.ok(connectedEndpoints.includes("192.168.1.66:43999"));

    // 3. Manual disconnect keeps pairing vault intact, pauses auto-reconnect, and manual connect restores ready
    const afterDisconnect = await sup.disconnect();
    assert.equal(afterDisconnect.state, "disconnected");
    assert.equal(afterDisconnect.pairedDevices.length, 1);
    assert.equal(await sup.probeAndConnectOnce(), false, "Paused supervisor must not auto-reconnect while manually disconnected");
    await assert.rejects(
      () => sup.waitUntilReady(200),
      (err) => err instanceof BridgeHttpError && err.code === "manual_disconnected"
    );

    const reconnected = await sup.connect();
    assert.equal(reconnected, true);
    assert.equal(sup.state, "ready");

    await sup.stop();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("ScrcpyEngine: caches SPS/PPS, emits 1-byte heartbeat, falls back from virtual display to displayId=0, and gates human InputGate", async () => {
  const sentTouches = [];
  let startCount = 0;
  let streamController = null;

  const mockAdb = {
    async createAdbClient() {
      return { async close() {} };
    },
    async runInputCommand() {
      return "";
    },
  };

  const engine = new ScrcpyEngine({
    adbManager: mockAdb,
    serial: "MOCK-SER",
    scrcpyServerPath: "mock.jar",
    displayId: 0,
    initialControlMode: "view-only",
    initialQuality: "high",
    heartbeatIntervalMs: 40,
    virtualDisplayTimeoutMs: 120,
    keyframeRecoveryTimeoutMs: 80,
    async startScrcpyClient(_adb, _opts) {
      startCount++;
      const stream = new ReadableStream({
        start(ctrl) {
          streamController = ctrl;
        },
      });
      return {
        videoStream: Promise.resolve({ width: 1080, height: 2400, stream }),
        controller: {
          async injectTouch(msg) {
            sentTouches.push(msg);
          },
          async injectKeyCode() {},
          async injectScroll() {},
          async injectText() {},
          async setClipboard() {},
          async setScreenPowerMode() {},
        },
        async close() {
          try {
            streamController?.close();
          } catch {
            // Ignore.
          }
        },
      };
    },
  });

  const frames = [];
  const fallbacks = [];
  engine.on("frame", (pkt) => frames.push(pkt));
  engine.on("display-fallback", (evt) => fallbacks.push(evt));

  await engine.start();
  assert.equal(startCount, 1);

  const sps = new Uint8Array([0, 0, 0, 1, 0x67, 0x42, 0x00, 0x1f]);
  const idr = new Uint8Array([0, 0, 0, 1, 0x65, 0x88, 0x84]);
  streamController.enqueue({ type: "configuration", data: sps });
  streamController.enqueue({ type: "data", keyframe: true, pts: 100n, data: idr });
  await new Promise((r) => setTimeout(r, 60));

  assert.ok(engine.getCachedConfig());
  assert.ok(engine.getCachedKeyframe());
  assert.ok(frames.some((f) => f.kind === "heartbeat"), "Should emit 1-byte heartbeat packets");

  // InputGate blocks human input in view-only, allows in takeover
  const blocked = await engine.sendHumanControl({ type: "touch-down", pointerId: 1, x: 10, y: 20, width: 1080, height: 2400 });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.code, "CONTROL_MODE_VIEW_ONLY");
  assert.equal(sentTouches.length, 0);

  engine.setControlMode("takeover");
  const ok = await engine.sendHumanControl({ type: "touch-down", pointerId: 1, x: 10, y: 20, width: 1080, height: 2400 });
  assert.equal(ok.ok, true);
  assert.equal(sentTouches.length, 1);

  // Switch quality (60fps -> 30fps) keeps cleanup=false, clears stale cache, and restarts pipeline cleanly
  await engine.setQuality("balanced");
  assert.equal(engine.currentQuality, "balanced");
  assert.equal(engine.getCachedConfig(), null);
  assert.equal(engine.getCachedKeyframe(), null);
  assert.ok(startCount >= 2);

  // Switch to virtual display 4 without feeding frames -> auto-falls back to displayId=0 after virtualDisplayTimeoutMs
  await engine.setDisplayId(4);
  assert.equal(engine.currentDisplayId, 4);
  await new Promise((r) => setTimeout(r, 180));
  assert.equal(engine.currentDisplayId, 0);
  assert.equal(fallbacks.length, 1);
  assert.equal(fallbacks[0].toDisplayId, 0);

  await engine.stop();
});

test("Binary video frame codec round-trips config, keyframe, delta, and 1-byte heartbeat; align16 & quality presets work", () => {
  const hb = encodeBinaryVideoFrame({ kind: "heartbeat", displayId: 0 });
  assert.equal(hb.byteLength, 1);
  assert.equal(hb[0], HEARTBEAT_BYTE);
  assert.deepEqual(decodeBinaryVideoFrame(hb), { kind: "heartbeat", displayId: 0 });

  const cfg = {
    kind: "scrcpy-config",
    codec: "h264",
    width: 1080,
    height: 2400,
    displayId: 0,
    data: new Uint8Array([0, 0, 0, 1, 0x67, 0x42]),
  };
  assert.deepEqual(decodeBinaryVideoFrame(encodeBinaryVideoFrame(cfg)), cfg);

  const kf = {
    kind: "scrcpy-frame",
    codec: "h264",
    keyframe: true,
    pts: 0n,
    displayId: 0,
    data: new Uint8Array([0, 0, 0, 1, 0x65, 0x88]),
  };
  assert.deepEqual(decodeBinaryVideoFrame(encodeBinaryVideoFrame(kf)), kf);

  const snap = {
    kind: "snapshot",
    mimeType: "image/png",
    width: 1080,
    height: 2400,
    displayId: 0,
    data: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]),
  };
  assert.deepEqual(decodeBinaryVideoFrame(encodeBinaryVideoFrame(snap)), snap);

  const audioPkt = {
    kind: "scrcpy-audio",
    codec: "raw",
    sampleRate: 48000,
    channels: 2,
    pts: 0n,
    data: new Uint8Array([0x01, 0x02, 0x03, 0x04, 0xfe, 0xff, 0x7f, 0x00]),
  };
  assert.deepEqual(decodeBinaryVideoFrame(encodeBinaryVideoFrame(audioPkt)), audioPkt);

  assert.equal(align16(1080), 1072);
  assert.equal(align16(720), 720);
  assert.equal(align16(120), 160);
  assert.equal(normalizeQualityPreset("ultra"), "high");
  assert.equal(normalizeQualityPreset("low-bandwidth"), "low");
  assert.equal(normalizeQualityPreset("snapshot"), "balanced");
  assert.equal(classifyTransport("R5CT12345"), "usb");
  assert.equal(classifyTransport("192.168.1.50:5555"), "wireless");

  const gifBuf = Buffer.from([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x20, 0x01, 0x40, 0x02]);
  assert.deepEqual(detectImageMimeAndSize(gifBuf), { mimeType: "image/gif", width: 288, height: 576 });

  const badBuf = Buffer.from("not an image");
  assert.equal(detectImageMimeAndSize(badBuf).mimeType, null);

  const displays = parseDumpsysDisplays(`
    DisplayInfo{"Built-in Screen", displayId 0, real 1080 x 2400, density 440, state ON}
    DisplayInfo{"dsh-background", displayId 4, real 720 x 1600, density 320, state ON}
  `);
  assert.equal(displays.length, 2);
  assert.equal(displays[1].isDshBackground, true);
});

test("InputGate blocks commands in view-only and flushes synthetic touch-up when leaving takeover", () => {
  const gate = new InputGate("view-only");
  assert.equal(gate.admit({ type: "touch-down", pointerId: 1, x: 100, y: 200, width: 1080, height: 2400 }).allowed, false);
  gate.setMode("takeover");
  assert.equal(gate.admit({ type: "touch-down", pointerId: 7, x: 50, y: 60, width: 1080, height: 2400 }).allowed, true);
  const flushed = [];
  gate.setMode("view-only", (cmd) => flushed.push(cmd));
  assert.equal(flushed.length, 1);
  assert.equal(flushed[0].type, "touch-up");
});

test("BridgeClient guards missing token in-process", async () => {
  const client = new BridgeClient(3089, null);
  assert.equal(client.baseUrl, "http://127.0.0.1:3089");
  await assert.rejects(
    async () => {
      for await (const _chunk of client.streamMirrorTurn({ pcSessionId: "s1", content: [{ type: "text", text: "hi" }] })) {
        // noop
      }
    },
    (err) => err instanceof BridgeHttpError && err.status === 401 && err.code === "missing_token"
  );
});

test("AdbManager.forwardPort deduplicates stale duplicate adb forwards for the same (serial, remotePort)", async () => {
  const adb = new AdbManager({ adbPath: "mock-adb" });
  adb.ensureServer = async () => {};
  const removed = [];
  const added = [];
  let forwardTable = [
    { serial: "192.168.1.100:5555", localSpec: "tcp:51001", remoteSpec: "tcp:3089" },
    { serial: "192.168.1.100:5555", localSpec: "tcp:50487", remoteSpec: "tcp:3089" },
    { serial: "OTHER-DEV", localSpec: "tcp:40001", remoteSpec: "tcp:3089" },
  ];

  adb.execAdb = async (args) => {
    if (args.includes("forward") && args.includes("--list")) {
      return forwardTable.map((f) => `${f.serial} ${f.localSpec} ${f.remoteSpec}`).join("\n");
    }
    if (args[0] === "-s" && args[2] === "forward" && args[3] === "--remove") {
      const serial = args[1];
      const localSpec = args[4];
      removed.push({ serial, localSpec });
      forwardTable = forwardTable.filter((f) => !(f.serial === serial && f.localSpec === localSpec));
      return "";
    }
    if (args[0] === "-s" && args[2] === "forward" && args[3]?.startsWith("tcp:")) {
      const serial = args[1];
      const localSpec = args[3];
      const remoteSpec = args[4];
      added.push({ serial, localSpec, remoteSpec });
      if (!forwardTable.some((f) => f.serial === serial && f.localSpec === localSpec && f.remoteSpec === remoteSpec)) {
        forwardTable.push({ serial, localSpec, remoteSpec });
      }
      return "";
    }
    return "";
  };

  // First call: had 2 stale entries (51001, 50487) -> reuses 51001 and removes duplicate 50487
  const t1 = await adb.forwardPort("192.168.1.100:5555", 3089);
  assert.equal(t1.localPort, 51001);
  assert.deepEqual(removed, [{ serial: "192.168.1.100:5555", localSpec: "tcp:50487" }]);
  assert.equal(
    forwardTable.filter((f) => f.serial === "192.168.1.100:5555" && f.remoteSpec === "tcp:3089").length,
    1
  );
  // Unrelated device forward untouched
  assert.equal(forwardTable.filter((f) => f.serial === "OTHER-DEV").length, 1);

  // Second call: keeps single forward without duplicating
  const t2 = await adb.forwardPort("192.168.1.100:5555", 3089);
  assert.equal(t2.localPort, 51001);
  assert.equal(
    forwardTable.filter((f) => f.serial === "192.168.1.100:5555" && f.remoteSpec === "tcp:3089").length,
    1
  );
});

test("ScrcpyEngine 4-mode audio routing: phone-only / pc-only / both / mute-all (0ms pc-only <-> mute-all)", async () => {
  const seenOptions = [];
  let audioCtrl = null;
  let videoCtrl = null;

  const mockAdb = {
    async createAdbClient() {
      return { async close() {} };
    },
    async runInputCommand() {
      return "";
    },
  };

  const engine = new ScrcpyEngine({
    adbManager: mockAdb,
    serial: "MOCK-AUDIO",
    scrcpyServerPath: "mock.jar",
    initialAudioMode: "phone-only",
    heartbeatIntervalMs: 5000,
    async startScrcpyClient(_adb, opts) {
      seenOptions.push({
        audio: opts.value.audio,
        audioCodec: opts.value.audioCodec,
        audioSource: opts.value.audioSource,
        audioDup: opts.value.audioDup,
      });
      const vStream = new ReadableStream({
        start(ctrl) {
          videoCtrl = ctrl;
        },
      });
      const aStream = opts.value.audio
        ? Promise.resolve({
            type: "success",
            stream: new ReadableStream({
              start(ctrl) {
                audioCtrl = ctrl;
              },
            }),
          })
        : undefined;
      return {
        videoStream: Promise.resolve({ width: 1080, height: 2400, stream: vStream }),
        audioStream: aStream,
        controller: {
          async injectTouch() {},
          async injectKeyCode() {},
          async injectScroll() {},
          async injectText() {},
          async setClipboard() {},
          async setScreenPowerMode() {},
        },
        async close() {
          try { videoCtrl?.close(); } catch {}
          try { audioCtrl?.close(); } catch {}
        },
      };
    },
  });

  const audioFrames = [];
  engine.on("frame", (pkt) => {
    if (pkt.kind === "scrcpy-audio") audioFrames.push(pkt);
  });

  await engine.start();
  assert.equal(seenOptions.length, 1);
  assert.equal(seenOptions[0].audio, false);

  // Switch to pc-only: restarts pipeline with audio=true, source=output, dup=false and forwards PCM
  await engine.setAudioMode("pc-only");
  assert.equal(seenOptions.length, 2);
  assert.equal(seenOptions[1].audio, true);
  assert.equal(seenOptions[1].audioCodec, "raw");
  assert.equal(seenOptions[1].audioSource, "output");
  assert.equal(seenOptions[1].audioDup, false);

  audioCtrl.enqueue({ type: "data", pts: 10n, data: new Uint8Array([1, 2, 3, 4]) });
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(audioFrames.length, 1);

  // Switch pc-only -> mute-all: 0ms switch WITHOUT pipeline restart, drops audio frames to PC
  await engine.setAudioMode("mute-all");
  assert.equal(seenOptions.length, 2, "pc-only -> mute-all should not restart scrcpy pipeline");
  audioCtrl.enqueue({ type: "data", pts: 20n, data: new Uint8Array([5, 6, 7, 8]) });
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(audioFrames.length, 1, "mute-all should drain audio stream without emitting PC frames");

  // Switch to both: restarts with audioSource=playback and audioDup=true
  await engine.setAudioMode("both");
  assert.equal(seenOptions.length, 3);
  assert.equal(seenOptions[2].audio, true);
  assert.equal(seenOptions[2].audioSource, "playback");
  assert.equal(seenOptions[2].audioDup, true);

  audioCtrl.enqueue({ type: "data", pts: 30n, data: new Uint8Array([9, 10, 11, 12]) });
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(audioFrames.length, 2);

  await engine.stop();
});

test("slugifyDeviceName & MultiDeviceManager: concurrent devices, isolation, and active switching", async () => {
  const usedSlugs = new Set();
  assert.equal(slugifyDeviceName("Demo Phone", "id-1", usedSlugs), "demo_phone");
  assert.equal(slugifyDeviceName("Demo Phone", "id-1b", usedSlugs), "demo_phone_2");
  assert.equal(slugifyDeviceName("小米 15 Ultra!", "id-2"), "15_ultra");
  assert.equal(slugifyDeviceName("测试设备", "abc12345"), "phone_abc123");

  const dir = mkdtempSync(join(tmpdir(), "dsh-multidev-"));
  const portA = 42001;
  const portB = 42002;

  try {
    const vault = new AuthVault({ filePath: join(dir, "vault.json"), cipher: new PlainFileCipher() });
    vault.set({
      bridgeInstanceId: "dev-a",
      deviceName: "Pixel 9",
      clientId: "c-a",
      clientToken: "tok-a",
      createdAt: 1,
      expiresAt: null,
      lastUsedAt: 1,
      lastSerial: "SER-A",
      androidId: "aid-a",
      roSerial: "SER-A",
    });
    vault.set({
      bridgeInstanceId: "dev-b",
      deviceName: "Xiaomi 15",
      clientId: "c-b",
      clientToken: "tok-b",
      createdAt: 2,
      expiresAt: null,
      lastUsedAt: 2,
      lastSerial: "192.168.1.99:5555",
      androidId: "aid-b",
      roSerial: "RO-B",
    });

    const mockAdb = {
      async listDevices() {
        return [
          { serial: "SER-A", state: "device", transport: "usb", model: "Pixel 9", androidId: "aid-a", roSerial: "SER-A" },
          { serial: "192.168.1.99:5555", state: "device", transport: "wireless", model: "Xiaomi 15", androidId: "aid-b", roSerial: "RO-B" },
        ];
      },
      async listMdnsServices() {
        return [];
      },
      async connectEndpoint() {
        return "connected";
      },
      async forwardPort(serial, remotePort) {
        return {
          serial,
          localPort: serial === "SER-A" ? portA : portB,
          remotePort,
        };
      },
      async removeForward() {},
      async cleanupAllTunnels() {},
    };

    const createClient = (port, token) =>
      Object.assign(new EventEmitter(), {
        port,
        baseUrl: `http://127.0.0.1:${port}`,
        token,
        setToken(t) {
          this.token = t;
        },
        async pingWithHealth() {
          const isA = port === portA;
          return {
            rttMs: 5,
            health: {
              v: 2,
              ok: true,
              bridgeInstanceId: isA ? "dev-a" : "dev-b",
              deviceName: isA ? "Pixel 9" : "Xiaomi 15",
              pluginVersion: "0.2.0",
              dshOrigin: null,
              dshPort: 3080,
              bridgePort: 3089,
              authModes: ["proxy"],
              pairingActive: false,
              pairedClientsCount: 1,
              exposedToolsCount: 0,
            },
          };
        },
        async getHealth() {
          return (await this.pingWithHealth()).health;
        },
        async listTools() {
          return { rev: "1", tools: [] };
        },
        connectEvents() {},
        close() {},
      });

    const mgr = new MultiDeviceManager({
      vault,
      adb: mockAdb,
      healthIntervalMs: 60_000,
      createClient,
    });
    mgr.start();
    const ok = await mgr.probeAndConnectOnce();
    assert.equal(ok, true);

    const clientA = await mgr.waitUntilReady("dev-a", 3000);
    const clientB = await mgr.waitUntilReady("dev-b", 3000);
    assert.notEqual(clientA.baseUrl, clientB.baseUrl);

    const snap1 = mgr.getSnapshot();
    assert.equal(snap1.slots.filter((s) => s.state === "ready").length, 2);
    assert.ok(snap1.activeDeviceId);

    const targetActive = snap1.activeDeviceId === "dev-a" ? "dev-b" : "dev-a";
    const switched = mgr.setActiveDevice(targetActive);
    assert.equal(switched.deviceId, targetActive);
    assert.equal(mgr.getActiveDeviceId(), targetActive);

    // Disconnecting one phone leaves the other phone ready and promotes it if active
    const snap2 = await mgr.disconnect(targetActive);
    const remainingId = targetActive === "dev-a" ? "dev-b" : "dev-a";
    assert.equal(snap2.activeDeviceId, remainingId);
    assert.equal(mgr.getSlot(remainingId)?.state, "ready");
    assert.equal(mgr.getSlot(targetActive)?.state, "disconnected");

    // Phone-initiated disconnect on the remaining phone immediately disconnects it without unpairing
    const remClient = mgr.getClient(remainingId);
    assert.ok(remClient);
    let disconnectedEvents = 0;
    mgr.on("disconnected", () => {
      disconnectedEvents += 1;
    });
    remClient.emit("phone-disconnected", { type: "phone_disconnected", code: 4408 });
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(mgr.getSlot(remainingId)?.state, "disconnected");
    assert.equal(mgr.getSlot(remainingId)?.manualDisconnected, true);
    assert.ok(disconnectedEvents >= 1);

    await mgr.stop();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("ScrcpyEngine falls back to video-only immediately when audio capture fails on startup", async () => {
  const seenAudioFlags = [];
  let videoCtrl;
  const mockAdb = {
    async createAdbClient() {
      return { async close() {} };
    },
    async runInputCommand() {
      return "";
    },
  };

  const engine = new ScrcpyEngine({
    adbManager: mockAdb,
    serial: "MOCK-A16-FALLBACK",
    scrcpyServerPath: "mock.jar",
    initialAudioMode: "mute-all",
    heartbeatIntervalMs: 5000,
    async startScrcpyClient(_adb, opts) {
      seenAudioFlags.push(Boolean(opts.value.audio));
      if (opts.value.audio) {
        throw new Error("ExactReadable ended");
      }
      const vStream = new ReadableStream({
        start(ctrl) {
          videoCtrl = ctrl;
        },
      });
      return {
        videoStream: Promise.resolve({ width: 720, height: 1600, stream: vStream }),
        controller: {
          async injectTouch() {},
          async injectKeyCode() {},
          async injectScroll() {},
          async injectText() {},
          async setClipboard() {},
          async setScreenPowerMode() {},
        },
        async close() {
          try { videoCtrl?.close(); } catch {}
        },
      };
    },
  });

  await engine.start();
  await new Promise((r) => setTimeout(r, 80));
  assert.deepEqual(seenAudioFlags, [true, false]);
  assert.equal(engine.getStatus().streaming, true);
  assert.equal(engine.currentAudioState.state, "unsupported");
  await engine.stop();
});

test("probeAdbPort & scanHostForAdbPorts identify STLS/AUTH listeners and ignore non-ADB ports", async () => {
  const adbServer = net.createServer((sock) => {
    sock.once("data", (d) => {
      if (d.subarray(0, 4).toString("ascii") === "CNXN") {
        const reply = Buffer.alloc(24);
        reply.write("STLS", 0, "ascii");
        reply.writeUInt32LE(1, 4);
        sock.write(reply);
      }
    });
  });
  const junkServer = net.createServer((sock) => {
    sock.once("data", () => {
      sock.write("HTTP/1.1 400 Bad Request\r\n\r\n");
      sock.end();
    });
  });

  await new Promise((r) => adbServer.listen(0, "127.0.0.1", r));
  await new Promise((r) => junkServer.listen(0, "127.0.0.1", r));
  const adbPort = adbServer.address().port;
  const junkPort = junkServer.address().port;

  try {
    const good = await probeAdbPort("127.0.0.1", adbPort, 1000);
    assert.deepEqual(good, {
      host: "127.0.0.1",
      port: adbPort,
      endpoint: `127.0.0.1:${adbPort}`,
      kind: "tls",
    });

    const bad = await probeAdbPort("127.0.0.1", junkPort, 1000);
    assert.equal(bad, null);

    const scanned = await scanHostForAdbPorts("127.0.0.1", {
      priorityPorts: [junkPort],
      minPort: Math.min(adbPort, junkPort),
      maxPort: Math.max(adbPort, junkPort),
      scanWirelessRange: true,
    });
    assert.equal(scanned.length, 1);
    assert.equal(scanned[0].port, adbPort);
    assert.equal(scanned[0].kind, "tls");
  } finally {
    await new Promise((r) => adbServer.close(r));
    await new Promise((r) => junkServer.close(r));
  }
});

test("PhoneBeaconReceiver & MultiDeviceManager handle signed phone beacons and dynamic port scan fallback", async () => {
  const dir = mkdtempSync(join(tmpdir(), "dsh-beacon-"));
  const vault = new AuthVault({ filePath: join(dir, "vault.json"), cipher: new PlainFileCipher() });
  const token = "dshgb_v1_test_secret_token_for_beacon_123456";
  const tokenHash = createHash("sha256").update(token, "utf8").digest("hex");
  vault.set({
    bridgeInstanceId: "phone-beacon-1",
    deviceName: "DemoPhone",
    clientId: "pc_beacon_1",
    clientToken: token,
    createdAt: Date.now(),
    expiresAt: null,
    lastUsedAt: Date.now(),
    lastWlanIp: "192.168.1.100",
    lastWirelessEndpoint: "192.168.1.100:39999",
  });

  const connectedEndpoints = [];
  let dynamicScanCount = 0;
  const mockAdb = {
    async listDevices() {
      return [];
    },
    async listMdnsServices() {
      return [];
    },
    async connectEndpoint(ep) {
      connectedEndpoints.push(ep);
    },
    async cleanupAllTunnels() {},
  };

  const receiver = new PhoneBeaconReceiver({ preferredPort: 0 });
  const mgr = new MultiDeviceManager({
    adb: mockAdb,
    vault,
    dynamicScanCooldownMs: 0,
    async scanHostAdb(host) {
      dynamicScanCount += 1;
      return [{ host, port: 37891, endpoint: `${host}:37891`, kind: "tls" }];
    },
  });

  try {
    // 1. Dynamic scan fallback triggers when mDNS is empty and connects the discovered port
    await mgr.probeAndConnectOnce();
    assert.equal(dynamicScanCount, 1);
    assert.ok(connectedEndpoints.includes("192.168.1.100:37891"));
    assert.equal(vault.get("phone-beacon-1")?.lastWirelessEndpoint, "192.168.1.100:37891");

    // 2. Real UDP signed beacon from phone updates IP/port and rejects tampered signatures
    const port = await receiver.start();
    const received = new Promise((resolve) => receiver.once("beacon", resolve));

    const unsigned = {
      v: 1,
      bridgeInstanceId: "phone-beacon-1",
      clientId: "pc_beacon_1",
      deviceName: "DemoPhone",
      ts: Date.now(),
      lanIps: ["192.168.0.188"],
      adbStatus: {
        enabled: true,
        wirelessEnabled: true,
        usbEnabled: false,
        port: 43210,
        kind: "tls",
        endpoint: "192.168.0.188:43210",
        checkedAt: Date.now(),
      },
      pausedByPhone: false,
    };
    const sig = signPhoneBeacon(tokenHash, unsigned);
    assert.equal(verifyPhoneBeacon(token, { ...unsigned, sig }), true);
    assert.equal(verifyPhoneBeacon(token, { ...unsigned, sig: "0".repeat(64) }), false);

    const sender = dgram.createSocket("udp4");
    await new Promise((r) => sender.send(Buffer.from(JSON.stringify({ ...unsigned, sig })), port, "127.0.0.1", r));
    sender.close();

    const ev = await received;
    const accepted = await mgr.handlePhoneBeacon(ev.beacon, ev.remoteAddress);
    assert.equal(accepted, true);
    assert.equal(vault.get("phone-beacon-1")?.lastWlanIp, "192.168.0.188");
    assert.equal(vault.get("phone-beacon-1")?.lastWirelessEndpoint, "192.168.0.188:43210");
    assert.ok(connectedEndpoints.includes("192.168.0.188:43210"));

    // 3. Manual bare port connects using the device's latest LAN IP
    await mgr.connectManualEndpoint("44111", "phone-beacon-1");
    assert.ok(connectedEndpoints.includes("192.168.0.188:44111"));
  } finally {
    receiver.stop();
    await mgr.stop();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("MultiDeviceManager dual-channel decoupling: pure LAN pair (zero ADB) -> on-demand ensureWirelessAdb -> auto tcpip 5555 pin", async () => {
  const dir = mkdtempSync(join(tmpdir(), "dsh-dual-chan-"));
  const vault = new AuthVault({ filePath: join(dir, "vault.json"), cipher: new PlainFileCipher() });
  const onlineAdbDevices = [];
  const pinCalls = [];
  const connectCalls = [];
  let ensureWirelessCalled = 0;

  const mockAdb = {
    async listDevices() {
      return [...onlineAdbDevices];
    },
    async listMdnsServices() {
      return [];
    },
    async connectEndpoint(ep) {
      connectCalls.push(ep);
      if (ep === "192.168.1.100:37891" && !onlineAdbDevices.some((d) => d.serial === ep)) {
        onlineAdbDevices.push({ serial: ep, state: "device", transport: "wireless", wlanIp: "192.168.1.100", model: "DemoPhone" });
      }
    },
    async pinWirelessTcpipPort(serial, wlanIp, port = 5555) {
      pinCalls.push({ serial, wlanIp, port });
      const ep = `${wlanIp}:${port}`;
      onlineAdbDevices.push({ serial: ep, state: "device", transport: "wireless", wlanIp, model: "DemoPhone" });
      return { wlanIp, endpoint: ep, pinned: true };
    },
    async removeForward() {},
    async cleanupAllTunnels() {},
  };

  const mockClients = [];
  const mgr = new MultiDeviceManager({
    adb: mockAdb,
    vault,
    autoPinTcpipPort: 5555,
    enableDynamicPortScan: false,
    createClient(port, token, _onErr, host = "127.0.0.1") {
      const c = new EventEmitter();
      c.host = host;
      c.port = port;
      let tok = token;
      c.setToken = (t) => { tok = t; };
      c.getToken = () => tok;
      c.pingWithHealth = async () => ({
        rttMs: 8,
        health: {
          v: 2,
          ok: true,
          bridgeInstanceId: "lan-dev-1",
          deviceName: "DemoPhone",
          pluginVersion: "0.2.0",
          dshOrigin: null,
          dshPort: 3080,
          bridgePort: port,
          lanDirectEnabled: true,
          authModes: ["proxy"],
          pairingActive: true,
          pairedClientsCount: 1,
          exposedToolsCount: 12,
          selfCheck: { checkedAt: Date.now(), lanIps: ["192.168.1.100"], vpnIps: [], dshPort: 3080, bridgePort: port },
        },
      });
      c.getHealth = async () => (await c.pingWithHealth()).health;
      c.pair = async (code) => {
        assert.equal(code, "ABCD-1234");
        tok = "dshgb_v1_lan_direct_token";
        return {
          bridgeInstanceId: "lan-dev-1",
          deviceName: "DemoPhone",
          clientId: "pc_lan_1",
          clientToken: tok,
          createdAt: Date.now(),
          expiresAt: null,
        };
      };
      c.listTools = async () => ({ rev: "1", tools: [] });
      c.ensureWirelessAdb = async () => {
        ensureWirelessCalled += 1;
        return {
          ok: true,
          alreadyEnabled: false,
          needsUserAction: false,
          method: "settings-global",
          message: "ok",
          adbStatus: {
            enabled: true,
            wirelessEnabled: true,
            usbEnabled: false,
            port: 37891,
            kind: "tls",
            endpoint: "192.168.1.100:37891",
            checkedAt: Date.now(),
          },
        };
      };
      c.registerPcBeaconTarget = async () => ({ ok: true });
      c.connectEvents = () => {};
      c.close = () => {};
      mockClients.push(c);
      return c;
    },
  });

  try {
    // 1. Pure LAN pairing succeeds with ZERO ADB devices online
    const snap = await mgr.pairLanDirect("192.168.1.100:3089", "ABCD-1234");
    assert.equal(snap.controlState, "ready");
    assert.equal(snap.activeTransport, "lan");
    assert.equal(snap.activeSerial, null);
    assert.equal(snap.screenState, "off");

    // 2. On-demand media plane asks phone over LAN -> connects 37891 -> auto-pins to :5555
    const adbRes = await mgr.ensureAdbReadyForDevice("lan-dev-1");
    assert.equal(ensureWirelessCalled, 1);
    assert.equal(adbRes.ok, true);
    assert.equal(adbRes.serial, "192.168.1.100:5555");
    assert.equal(adbRes.pinnedEndpoint, "192.168.1.100:5555");
    assert.equal(pinCalls.length, 1);
    assert.equal(pinCalls[0].serial, "192.168.1.100:37891");
    assert.equal(vault.get("lan-dev-1")?.lastWirelessEndpoint, "192.168.1.100:5555");
    assert.ok(connectCalls.includes("192.168.1.100:37891"));
  } finally {
    await mgr.stop();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("AdbManager.connectEndpoint fails fast on unreachable TCP port without invoking adb; MultiDeviceManager prefers reachable LAN bridgeHost over cellular 10.x endpoint", async () => {
  // 1. AdbManager TCP pre-check rejects closed/unreachable endpoint immediately without invoking adb.exe
  const closedSrv = net.createServer();
  await new Promise((r) => closedSrv.listen(0, "127.0.0.1", r));
  const unusedPort = closedSrv.address().port;
  await new Promise((r) => closedSrv.close(r));

  const adb = new AdbManager({ adbPath: "mock-adb" });
  let execCalled = false;
  adb.ensureServer = async () => {
    execCalled = true;
  };
  adb.execAdb = async () => {
    execCalled = true;
    return "connected";
  };

  const t0 = Date.now();
  await assert.rejects(
    () => adb.connectEndpoint(`127.0.0.1:${unusedPort}`, { precheckTimeoutMs: 400 }),
    /端口不可达/
  );
  assert.equal(execCalled, false, "Must never invoke adb connect when TCP pre-check fails");
  assert.ok(Date.now() - t0 < 1500, "Pre-check rejection must be fast");

  // 2. MultiDeviceManager prefers slot.bridgeHost (192.168.1.100) over cellular 10.20.30.40 and deduplicates concurrent calls
  const dir = mkdtempSync(join(tmpdir(), "dsh-cellular-guard-"));
  const vault = new AuthVault({ filePath: join(dir, "vault.json"), cipher: new PlainFileCipher() });
  const connectAttempts = [];
  const onlineDevices = [];
  let ensureCalls = 0;

  const mockAdb = {
    async listDevices() {
      return [...onlineDevices];
    },
    async listMdnsServices() {
      return [];
    },
    async connectEndpoint(ep) {
      connectAttempts.push(ep);
      if (ep === "192.168.1.100:38123") {
        onlineDevices.push({
          serial: ep,
          state: "device",
          transport: "wireless",
          wlanIp: "192.168.1.100",
          model: "DemoPhone",
        });
        return `connected to ${ep}`;
      }
      throw new Error(`unreachable ${ep}`);
    },
    async pinWirelessTcpipPort(serial, wlanIp, port = 5555) {
      return { wlanIp, endpoint: `${wlanIp}:${port}`, pinned: true };
    },
    async removeForward() {},
    async cleanupAllTunnels() {},
  };

  const mgr = new MultiDeviceManager({
    adb: mockAdb,
    vault,
    autoPinTcpipPort: 5555,
    enableDynamicPortScan: false,
    createClient(port, token, _onErr, host = "127.0.0.1") {
      const c = new EventEmitter();
      c.host = host;
      c.port = port;
      c.setToken = () => {};
      c.pingWithHealth = async () => ({
        rttMs: 5,
        health: {
          v: 2,
          ok: true,
          bridgeInstanceId: "cell-phone-1",
          deviceName: "DemoPhone",
          pluginVersion: "0.2.0",
          dshOrigin: null,
          dshPort: 3080,
          bridgePort: port,
          lanDirectEnabled: true,
          authModes: ["proxy"],
          pairingActive: true,
          pairedClientsCount: 1,
          exposedToolsCount: 1,
          selfCheck: {
            checkedAt: Date.now(),
            // Simulate an older phone plugin reporting cellular IP first!
            lanIps: ["10.20.30.40", "192.168.1.100"],
            vpnIps: [],
            dshPort: 3080,
            bridgePort: port,
            adbStatus: {
              enabled: true,
              wirelessEnabled: true,
              usbEnabled: false,
              port: 38123,
              kind: "tls",
              endpoint: "10.20.30.40:38123",
              checkedAt: Date.now(),
            },
          },
        },
      });
      c.getHealth = async () => (await c.pingWithHealth()).health;
      c.pair = async () => ({
        bridgeInstanceId: "cell-phone-1",
        deviceName: "DemoPhone",
        clientId: "pc_c1",
        clientToken: "dshgb_v1_cell_tok",
        createdAt: Date.now(),
        expiresAt: null,
      });
      c.listTools = async () => ({ rev: "1", tools: [] });
      c.ensureWirelessAdb = async () => {
        ensureCalls += 1;
        return {
          ok: true,
          alreadyEnabled: true,
          needsUserAction: false,
          method: "already-enabled",
          message: "ok",
          adbStatus: {
            enabled: true,
            wirelessEnabled: true,
            usbEnabled: false,
            port: 38123,
            kind: "tls",
            endpoint: "10.20.30.40:38123",
            checkedAt: Date.now(),
          },
        };
      };
      c.registerPcBeaconTarget = async () => ({ ok: true });
      c.connectEvents = () => {};
      c.close = () => {};
      return c;
    },
  });

  try {
    await mgr.pairLanDirect("192.168.1.100:3089", "WXYZ-5678");
    const [r1, r2] = await Promise.all([
      mgr.ensureAdbReadyForDevice("cell-phone-1"),
      mgr.ensureAdbReadyForDevice("cell-phone-1"),
    ]);
    assert.equal(r1.ok, true);
    assert.equal(r2.ok, true);
    assert.equal(r1.serial, "192.168.1.100:5555");
    assert.ok(connectAttempts.includes("192.168.1.100:38123"), "Must connect via reachable bridgeHost 192.168.1.100:38123");
    assert.equal(
      connectAttempts.includes("10.20.30.40:38123"),
      false,
      "Must NEVER attempt unreachable cellular 10.20.30.40:38123 when bridgeHost is 192.168.1.100"
    );
    assert.equal(ensureCalls, 0, "Should already connect via normalized slot.phoneAdbStatus on bridgeHost");
  } finally {
    await mgr.stop();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("LanScreenEngine: streams binary H.264/audio frames over authenticated LAN WS, enforces InputGate, and surfaces shell_unavailable", async () => {
  const { WebSocketServer } = await import("ws");
  const wss = new WebSocketServer({ host: "127.0.0.1", port: 0 });
  await new Promise((r) => wss.once("listening", r));
  const port = wss.address().port;

  const receivedMsgs = [];
  let failWithShellUnavailable = false;

  wss.on("connection", (ws, req) => {
    assert.equal(req.headers.authorization, "Bearer tok-lan-stream");
    ws.on("message", (raw) => {
      const msg = JSON.parse(raw.toString("utf8"));
      receivedMsgs.push(msg);
      if (msg.type === "start") {
        if (failWithShellUnavailable) {
          ws.send(JSON.stringify({ type: "screen-error", code: "shell_unavailable", message: "no shell" }));
          return;
        }
        ws.send(JSON.stringify({ type: "screen-status", running: true, streaming: true, width: 1080, height: 2400, audioState: "streaming" }));
        ws.send(
          encodeBinaryVideoFrame({
            kind: "scrcpy-config",
            codec: "h264",
            width: 1080,
            height: 2400,
            displayId: 0,
            data: new Uint8Array([0, 0, 0, 1, 0x67, 0x42]),
          })
        );
        ws.send(
          encodeBinaryVideoFrame({
            kind: "scrcpy-frame",
            codec: "h264",
            keyframe: true,
            pts: 0n,
            displayId: 0,
            data: new Uint8Array([0, 0, 0, 1, 0x65, 0x88]),
          })
        );
      }
    });
  });

  try {
    const engine = new LanScreenEngine({
      host: "127.0.0.1",
      port,
      token: "tok-lan-stream",
      initialControlMode: "view-only",
      initialQuality: "high",
      initialAudioMode: "pc-only",
    });
    const frames = [];
    engine.on("frame", (f) => frames.push(f));
    await engine.start();
    await new Promise((r) => setTimeout(r, 40));

    assert.ok(engine.getCachedConfig());
    assert.ok(engine.getCachedKeyframe());
    assert.ok(frames.some((f) => f.kind === "scrcpy-config"));
    assert.ok(frames.some((f) => f.kind === "scrcpy-frame" && f.keyframe));

    // InputGate blocks in view-only and sends over WS in takeover
    const blocked = await engine.sendHumanControl({ type: "touch-down", pointerId: 1, x: 10, y: 20, width: 1080, height: 2400 });
    assert.equal(blocked.ok, false);
    assert.equal(blocked.code, "CONTROL_MODE_VIEW_ONLY");

    engine.setControlMode("takeover");
    const allowed = await engine.sendHumanControl({ type: "touch-down", pointerId: 1, x: 10, y: 20, width: 1080, height: 2400 });
    assert.equal(allowed.ok, true);
    await new Promise((r) => setTimeout(r, 30));
    assert.ok(receivedMsgs.some((m) => m.type === "control" && m.command?.type === "touch-down"));
    await engine.stop();

    // Verify shell_unavailable surfaces structured LanScreenStartError immediately for fallback
    failWithShellUnavailable = true;
    const engine2 = new LanScreenEngine({ host: "127.0.0.1", port, token: "tok-lan-stream" });
    await assert.rejects(
      () => engine2.start(),
      (err) => err instanceof LanScreenStartError && err.code === "shell_unavailable"
    );
  } finally {
    await new Promise((r) => wss.close(r));
  }
});
