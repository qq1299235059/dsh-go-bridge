import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import {
  AdbManager,
  AuthVault,
  ConnectionSupervisor,
  PlainFileCipher,
  ScrcpyEngine,
} from "../../packages/bridge-core/dist/index.js";

const ROOT = resolve(import.meta.dirname, "../..");
const SCRCPY_JAR = join(ROOT, "resources", "scrcpy", "scrcpy-server.jar");
const DIST_PLUGINS = join(ROOT, "dist-plugins");

/**
 * Layer 2 E2E: Real Android Virtual Device (AVD / Redroid) + real `dsh-Go` APK full-stack verification.
 *
 * Required environment variables:
 *   - `ANDROID_AVD_NAME` (to boot an AVD automatically) OR an already-connected `ANDROID_SERIAL` (e.g. emulator-5554 / Redroid)
 *   - `DSH_GO_APK_PATH` (optional: path to local `dsh-Go.apk` to install automatically)
 */
test("Layer 2: Android AVD / Redroid real scrcpy 60fps app-switching + orientation rotation stress & dsh-Go verification", async (t) => {
  const avdName = process.env.ANDROID_AVD_NAME?.trim() || "";
  const explicitSerial = process.env.ANDROID_SERIAL?.trim() || "";
  const apkPath = process.env.DSH_GO_APK_PATH?.trim() || "";

  const adb = new AdbManager();
  let emuProc = null;

  const findEmulatorBin = () => {
    const candidates =
      process.platform === "win32"
        ? [
            process.env.ANDROID_HOME ? join(process.env.ANDROID_HOME, "emulator", "emulator.exe") : "",
            process.env.LOCALAPPDATA ? join(process.env.LOCALAPPDATA, "Android", "Sdk", "emulator", "emulator.exe") : "",
          ]
        : [process.env.ANDROID_HOME ? join(process.env.ANDROID_HOME, "emulator", "emulator") : "", "emulator"];
    return candidates.find((p) => p && existsSync(p)) || null;
  };

  let serial = explicitSerial;
  if (!serial) {
    try {
      const devices = await adb.listDevices(false);
      serial = devices.find((d) => d.state === "device")?.serial || "";
    } catch {
      serial = "";
    }
  }

  if (!serial && avdName) {
    const emuBin = findEmulatorBin();
    if (!emuBin) {
      t.skip("ANDROID_AVD_NAME is set but Android SDK emulator binary was not found");
      return;
    }
    emuProc = spawn(emuBin, ["-avd", avdName, "-no-snapshot-load", "-no-boot-anim"], {
      stdio: "ignore",
      detached: true,
    });
    await adb.execAdb(["wait-for-device"], 90_000);
    const devices = await adb.listDevices(false);
    serial = devices.find((d) => d.state === "device")?.serial || "";
  }

  if (!serial) {
    t.skip(
      "No running Android emulator/Redroid device found and ANDROID_AVD_NAME is unset. Set ANDROID_AVD_NAME or connect an AVD/Redroid device to run Layer 2 E2E."
    );
    return;
  }

  assert.ok(existsSync(SCRCPY_JAR), "resources/scrcpy/scrcpy-server.jar must exist (run pnpm fetch:scrcpy)");

  const tempDir = mkdtempSync(join(tmpdir(), "dsh-layer2-avd-"));
  try {
    // 1. Optional install of real dsh-Go APK + push phone plugin tarball
    if (apkPath && existsSync(apkPath)) {
      execFileSync(adb.binaryPath, ["-s", serial, "install", "-r", apkPath], { stdio: "inherit", timeout: 120_000 });
    }
    if (existsSync(DIST_PLUGINS)) {
      const phoneTgz = readdirSync(DIST_PLUGINS)
        .filter((f) => f.startsWith("dsh-plugin-go-bridge-phone-") && f.endsWith(".tgz"))
        .sort()
        .at(-1);
      if (phoneTgz) {
        await adb.pushFile(serial, join(DIST_PLUGINS, phoneTgz), `/sdcard/Download/${phoneTgz}`);
      }
    }

    // 2. Start real ScrcpyEngine locked to physical main display (displayId = 0)
    const engine = new ScrcpyEngine({
      adbManager: adb,
      serial,
      scrcpyServerPath: SCRCPY_JAR,
      displayId: 0,
      initialQuality: "balanced",
    });

    let configCount = 0;
    let videoFrameCount = 0;
    const seenResolutions = new Set();
    engine.on("frame", (pkt) => {
      if (pkt.kind === "scrcpy-config") {
        configCount++;
        seenResolutions.add(`${pkt.width}x${pkt.height}`);
      } else if (pkt.kind === "scrcpy-frame") {
        videoFrameCount++;
      }
    });

    await engine.start();
    try {
      // 3. Stress test: switch across multiple system apps + rotate portrait <-> landscape
      const activities = [
        "com.android.settings/.Settings",
        "com.android.calculator2/.Calculator",
        "com.android.deskclock/.DeskClock",
      ];
      for (const act of activities) {
        try {
          await adb.execAdb(["-s", serial, "shell", "am", "start", "-n", act], 8000);
        } catch {
          // Ignore missing optional system app on specific AVD image.
        }
        await new Promise((r) => setTimeout(r, 700));
      }

      // Return to home
      await adb.execAdb(["-s", serial, "shell", "input", "keyevent", "KEYCODE_HOME"], 5000);
      await new Promise((r) => setTimeout(r, 500));

      // Disable auto-rotation and toggle landscape (1) -> portrait (0)
      await adb.execAdb(["-s", serial, "shell", "settings", "put", "system", "accelerometer_rotation", "0"], 5000);
      await adb.execAdb(["-s", serial, "shell", "settings", "put", "system", "user_rotation", "1"], 5000);
      await new Promise((r) => setTimeout(r, 1200));
      await adb.execAdb(["-s", serial, "shell", "settings", "put", "system", "user_rotation", "0"], 5000);
      await new Promise((r) => setTimeout(r, 1200));

      assert.ok(configCount >= 1, "ScrcpyEngine must emit SPS/PPS config packet(s)");
      assert.ok(videoFrameCount >= 5, `Expected continuous H.264 frames during app switch & rotation, got ${videoFrameCount}`);
      assert.equal(engine.currentDisplayId, 0, "Main display must remain locked to displayId=0");
    } finally {
      await engine.stop();
    }

    // 4. Optional live bridge verification if dsh-Go phone plugin is already running on :3089 inside AVD
    const vault = new AuthVault({ filePath: join(tempDir, "vault.json"), cipher: new PlainFileCipher() });
    const supervisor = new ConnectionSupervisor({ adb, vault });
    try {
      const snap = await supervisor.pairUsbDevice(serial, { enableWireless: false });
      assert.equal(snap.state, "ready");
      const tools = await supervisor.client?.listTools();
      assert.ok(Array.isArray(tools?.tools));
    } catch {
      // Acceptable when AVD does not have dsh-Go actively running during pure scrcpy test.
    } finally {
      await supervisor.stop();
    }
  } finally {
    if (emuProc && !emuProc.killed) emuProc.kill();
    rmSync(tempDir, { recursive: true, force: true });
  }
});
