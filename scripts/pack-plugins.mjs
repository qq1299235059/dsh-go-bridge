import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const outDir = join(root, "dist-plugins");
const pcResDir = join(root, "packages", "dsh-plugin-go-bridge-pc", "resources", "phone-plugin");
const rootResDir = join(root, "resources", "phone-plugin");
const npmCacheDir = mkdtempSync(join(tmpdir(), "dshgb-npm-cache-"));

// Safety check: ensure neither packaged plugin declares workspace:* in runtime dependencies
for (const pkgName of ["dsh-plugin-go-bridge-phone", "dsh-plugin-go-bridge-pc"]) {
  const pkgJson = JSON.parse(readFileSync(join(root, "packages", pkgName, "package.json"), "utf8"));
  for (const [dep, ver] of Object.entries(pkgJson.dependencies || {})) {
    if (String(ver).startsWith("workspace:")) {
      throw new Error(`Package ${pkgName} has workspace dependency "${dep}: ${ver}" in runtime dependencies`);
    }
  }
}

mkdirSync(outDir, { recursive: true });
mkdirSync(pcResDir, { recursive: true });
mkdirSync(rootResDir, { recursive: true });

function packPackage(pkgDir) {
  const npmBin = process.platform === "win32" ? "npm.cmd" : "npm";
  const stdout = execFileSync(npmBin, ["pack", "--pack-destination", outDir], {
    cwd: pkgDir,
    encoding: "utf8",
    shell: process.platform === "win32",
    env: {
      ...process.env,
      npm_config_cache: npmCacheDir,
    },
  });
  const lines = stdout.trim().split(/\r?\n/).filter(Boolean);
  const tgzName = lines[lines.length - 1].trim();
  return join(outDir, tgzName);
}

try {
  // Clean old tarballs
  for (const f of readdirSync(outDir)) {
    if (f.endsWith(".tgz")) rmSync(join(outDir, f), { force: true });
  }
  for (const f of readdirSync(pcResDir)) {
    if (f.endsWith(".tgz")) rmSync(join(pcResDir, f), { force: true });
  }

  const phoneTgz = packPackage(join(root, "packages", "dsh-plugin-go-bridge-phone"));
  copyFileSync(phoneTgz, join(pcResDir, "dsh-plugin-go-bridge-phone.tgz"));
  copyFileSync(phoneTgz, join(rootResDir, "dsh-plugin-go-bridge-phone.tgz"));
  console.log("Packed phone plugin:", phoneTgz);
  console.log("Copied phone plugin bundle for adb push:", join(rootResDir, "dsh-plugin-go-bridge-phone.tgz"));

  const pcTgz = packPackage(join(root, "packages", "dsh-plugin-go-bridge-pc"));
  console.log("Packed PC plugin:", pcTgz);
} finally {
  rmSync(npmCacheDir, { recursive: true, force: true });
}
