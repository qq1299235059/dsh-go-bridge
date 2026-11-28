import { execFileSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const distDir = join(root, "dist-plugins");

function runCmd(bin, args, opts = {}) {
  return execFileSync(bin, args, {
    cwd: root,
    encoding: "utf8",
    stdio: opts.capture ? ["ignore", "pipe", "pipe"] : "inherit",
    shell: process.platform === "win32",
    ...opts,
  });
}

function findLatestTgz(prefix) {
  if (!existsSync(distDir)) return null;
  const match = readdirSync(distDir)
    .filter((f) => f.startsWith(prefix) && f.endsWith(".tgz"))
    .sort()
    .at(-1);
  return match ? join(distDir, match) : null;
}

function resolveAdb() {
  if (process.env.ADB_PATH && existsSync(process.env.ADB_PATH)) return process.env.ADB_PATH;
  if (process.platform === "win32" && existsSync("C:\\platform-tools\\adb.exe")) return "C:\\platform-tools\\adb.exe";
  return process.platform === "win32" ? "adb.exe" : "adb";
}

const skipPack = process.argv.includes("--skip-pack");
const dryRun = process.argv.includes("--dry-run");
const profileIdx = process.argv.indexOf("--profile");
const dshProfile = profileIdx >= 0 && process.argv[profileIdx + 1] ? process.argv[profileIdx + 1] : "web";

if (!skipPack) {
  console.log("[1/3] Packing offline PC & phone plugin tarballs...");
  runCmd(process.execPath, [join(root, "scripts", "pack-plugins.mjs")]);
}

const pcTgz = findLatestTgz("dsh-plugin-go-bridge-pc-");
const phoneTgz = findLatestTgz("dsh-plugin-go-bridge-phone-");
if (!pcTgz || !phoneTgz) {
  throw new Error(`Missing tarballs in ${distDir}. Run 'pnpm pack:plugins' first.`);
}

console.log(`[2/3] Installing PC plugin offline into DSH profile '${dshProfile}'...`);
console.log(`      ${pcTgz}`);
if (!dryRun) {
  const dshBin = process.platform === "win32" ? "dsh.cmd" : "dsh";
  runCmd(dshBin, ["plugin", "--profile", dshProfile, "add", pcTgz]);
}

console.log("[3/3] Checking connected ADB devices to push phone plugin tarball...");
const remotePath = `/sdcard/Download/${phoneTgz.split(/[\\/]/).pop()}`;
let pushedSerial = null;
try {
  const adb = resolveAdb();
  const out = runCmd(adb, ["devices"], { capture: true });
  const serial = out
    .split(/\r?\n/)
    .slice(1)
    .map((l) => l.trim().split(/\s+/))
    .find((parts) => parts.length >= 2 && parts[1] === "device")?.[0];

  if (serial && !dryRun) {
    runCmd(adb, ["-s", serial, "push", phoneTgz, remotePath]);
    pushedSerial = serial;
  }
} catch {
  // ADB optional during offline pack/install.
}

console.log("\n=== 离线安装完成（零 GitHub 网络依赖）===");
console.log(`PC 插件已安装：${pcTgz}`);
if (pushedSerial) {
  console.log(`手机插件已推送到设备 (${pushedSerial})：${remotePath}`);
} else {
  console.log(`手机插件包路径：${phoneTgz}`);
  console.log(`手动推送命令：adb push "${phoneTgz}" "${remotePath}"`);
}
console.log(`在手机 dsh-Go 终端执行离线安装命令：`);
console.log(`  dsh plugin add "${remotePath}"`);
