import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const pcPkgDir = join(root, "packages", "dsh-plugin-go-bridge-pc");
const phonePkgDir = join(root, "packages", "dsh-plugin-go-bridge-phone");
const rootLibDir = join(root, "lib");

mkdirSync(rootLibDir, { recursive: true });
rmSync(join(rootLibDir, "studio-bundle.js"), { force: true });

const esbuildBin = join(
  pcPkgDir,
  "node_modules",
  ".bin",
  process.platform === "win32" ? "esbuild.cmd" : "esbuild"
);

function runEsbuild(args, cwd) {
  execFileSync(esbuildBin, args, {
    cwd,
    stdio: "inherit",
    shell: process.platform === "win32",
  });
}

// 1. Copy compiled PC host, preset-tools & preset-mirror bundles into root lib/
copyFileSync(join(pcPkgDir, "lib", "index.js"), join(rootLibDir, "pc-host.js"));
copyFileSync(join(pcPkgDir, "lib", "preset-tools.js"), join(rootLibDir, "preset-tools.js"));
copyFileSync(join(pcPkgDir, "lib", "preset-mirror.js"), join(rootLibDir, "preset-mirror.js"));

const pcScrcpyDir = join(pcPkgDir, "resources", "scrcpy");
const phoneScrcpyDir = join(phonePkgDir, "resources", "scrcpy");
const rootScrcpyDir = join(root, "resources", "scrcpy");
for (const filename of ["scrcpy-server.jar", "dsh-scrcpy-tcp-bridge.jar"]) {
  const src = [join(rootScrcpyDir, filename), join(pcScrcpyDir, filename), join(phoneScrcpyDir, filename)].find((p) =>
    existsSync(p)
  );
  if (!src) continue;
  for (const dstDir of [rootScrcpyDir, pcScrcpyDir, phoneScrcpyDir]) {
    const dst = join(dstDir, filename);
    if (dst !== src) {
      mkdirSync(dstDir, { recursive: true });
      copyFileSync(src, dst);
    }
  }
}

// 2. Bundle phone host (zero external deps) into root lib/phone-host.js
runEsbuild(
  [
    join(phonePkgDir, "lib", "index.js"),
    "--bundle",
    "--format=esm",
    "--platform=node",
    "--target=node22",
    `--outfile=${join(rootLibDir, "phone-host.js")}`,
  ],
  root
);

// 3. Build root client bundle wrapped with exact root package id "dsh-go-bridge"
const rawClient = join(rootLibDir, "client.raw.js");
runEsbuild(
  [
    "src/web/client-entry.tsx",
    "--bundle",
    "--minify",
    "--format=iife",
    "--global-name=__DshGoBridgeClientBundle",
    "--platform=browser",
    "--target=es2022",
    "--external:react",
    "--external:react/jsx-runtime",
    `--outfile=${rawClient}`,
  ],
  pcPkgDir
);

execFileSync(
  process.execPath,
  [
    join(pcPkgDir, "scripts", "wrap-dsh-client.mjs"),
    "--id=dsh-go-bridge",
    `--in=${rawClient}`,
    `--out=${join(rootLibDir, "client.js")}`,
  ],
  { cwd: root, stdio: "inherit" }
);

// 4. Write universal dual-platform host dispatcher at root lib/index.js
const dispatcher = `// Auto-generated universal entry for dsh-go-bridge (PC & Android dsh-Go)
import { apply as applyPcHost } from "./pc-host.js";
import { apply as applyPhoneHost } from "./phone-host.js";

export const name = "dsh-go-bridge";

/**
 * Automatically selects the Phone Bridge plugin on Android (dsh-Go) or the PC Bridge plugin on desktop,
 * allowing both devices to install directly from the same GitHub repository URL.
 * Override explicitly via \`config.role = "phone" | "pc"\`.
 */
export function apply(ctx, config = {}) {
  const opts = typeof config === "object" && config !== null ? config : {};
  const role = opts.role === "phone" || opts.role === "pc"
    ? opts.role
    : process.platform === "android"
      ? "phone"
      : "pc";

  if (role === "phone") {
    return applyPhoneHost(ctx, opts);
  }
  return applyPcHost(ctx, opts);
}

export * from "./pc-host.js";
`;

writeFileSync(join(rootLibDir, "index.js"), dispatcher, "utf8");
console.log("Built universal root DSH bundle in:", rootLibDir);
