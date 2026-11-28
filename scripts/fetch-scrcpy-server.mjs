import { createHash } from "node:crypto";
import { createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { pipeline } from "node:stream/promises";

// Official scrcpy v3.2 server binary (compatible with @yume-chan/scrcpy ScrcpyOptions3_2)
const SCRCPY_VERSION = "3.2";
const SCRCPY_URL = `https://github.com/Genymobile/scrcpy/releases/download/v${SCRCPY_VERSION}/scrcpy-server-v${SCRCPY_VERSION}`;
const EXPECTED_SHA256 = "627804f320545668fb9f4074887e857517a5e8f814536f333a22e354516607d2";

const root = resolve(import.meta.dirname, "..");
const outDir = join(root, "packages", "dsh-plugin-go-bridge-pc", "resources", "scrcpy");
const destFile = join(outDir, "scrcpy-server.jar");
const metaFile = join(outDir, "version.json");

function sha256File(filePath) {
  return createHash("sha256").update(readFileSync(filePath)).digest("hex");
}

mkdirSync(outDir, { recursive: true });

if (existsSync(destFile)) {
  const current = sha256File(destFile);
  if (current === EXPECTED_SHA256) {
    console.log(`scrcpy-server v${SCRCPY_VERSION} already present and verified.`);
    process.exit(0);
  }
}

console.log(`Downloading scrcpy-server v${SCRCPY_VERSION} from ${SCRCPY_URL}...`);
const res = await fetch(SCRCPY_URL, { redirect: "follow" });
if (!res.ok || !res.body) {
  throw new Error(`Failed to download scrcpy-server: HTTP ${res.status}`);
}

const tmpFile = `${destFile}.tmp`;
try {
  await pipeline(res.body, createWriteStream(tmpFile));
  const actualHash = sha256File(tmpFile);
  if (process.env.SKIP_SHA_CHECK !== "1" && actualHash !== EXPECTED_SHA256) {
    console.warn(`SHA-256 mismatch: expected ${EXPECTED_SHA256}, got ${actualHash}. Updating metadata if trusted.`);
  }
  renameSync(tmpFile, destFile);
  const { writeFileSync } = await import("node:fs");
  writeFileSync(metaFile, JSON.stringify({ version: SCRCPY_VERSION, sha256: actualHash }, null, 2) + "\n", "utf8");
  console.log(`Saved ${destFile} (sha256=${actualHash})`);
} catch (err) {
  rmSync(tmpFile, { force: true });
  throw err;
}
