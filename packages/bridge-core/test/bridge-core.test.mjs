import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  AdaptiveStreamController,
  InputGate,
  LanDiscoveryListener,
  PlainFileCipher,
  TokenVault,
  classifyTransport,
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
    }),
    "utf8"
  );
  listener.handleMessage(payload, "192.168.10.22", Date.now());
  const found = listener.list();
  assert.equal(found.length, 1);
  assert.equal(found[0].name, "OnePlus 13");
  assert.equal(found[0].adbTcpPort, 5555);
  assert.equal(classifyTransport("R5CT12345"), "usb");
  assert.equal(classifyTransport("192.168.1.50:5555"), "wireless");
  assert.equal(classifyTransport("100.88.1.5:5555"), "remote");
});
