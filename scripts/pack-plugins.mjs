import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const outDir = join(root, "dist-plugins");
const npmCacheDir = mkdtempSync(join(tmpdir(), "dshgb-npm-cache-"));
const LEGAL_FILES = ["LICENSE", "THIRD_PARTY_NOTICES.md"];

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

function packPackage(pkgDir) {
  const staged = [];
  for (const name of LEGAL_FILES) {
    const src = join(root, name);
    const dst = join(pkgDir, name);
    if (existsSync(src) && !existsSync(dst)) {
      copyFileSync(src, dst);
      staged.push(dst);
    }
  }
  try {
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
  } finally {
    for (const dst of staged) {
      rmSync(dst, { force: true });
    }
  }
}

try {
  // Clean old tarballs
  for (const f of readdirSync(outDir)) {
    if (f.endsWith(".tgz")) rmSync(join(outDir, f), { force: true });
  }

  const phoneTgz = packPackage(join(root, "packages", "dsh-plugin-go-bridge-phone"));
  console.log("Packed phone plugin:", phoneTgz);

  const pcTgz = packPackage(join(root, "packages", "dsh-plugin-go-bridge-pc"));
  console.log("Packed PC plugin:", pcTgz);
} finally {
  rmSync(npmCacheDir, { recursive: true, force: true });
}
