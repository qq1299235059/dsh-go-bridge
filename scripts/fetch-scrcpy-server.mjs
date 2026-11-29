import { createHash } from "node:crypto";
import { copyFileSync, createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import { join, resolve } from "node:path";
import { pipeline } from "node:stream/promises";

// Official scrcpy v3.3.3 server binary (Android 16 compatible, matches @yume-chan/adb-scrcpy AdbScrcpyOptions3_3_3)
const SCRCPY_VERSION = "3.3.3";
const SCRCPY_URL = `https://github.com/Genymobile/scrcpy/releases/download/v${SCRCPY_VERSION}/scrcpy-server-v${SCRCPY_VERSION}`;
const EXPECTED_SHA256 = "7e70323ba7f259649dd4acce97ac4fefbae8102b2c6d91e2e7be613fd5354be0";

const root = resolve(import.meta.dirname, "..");
const outDir = join(root, "packages", "dsh-plugin-go-bridge-pc", "resources", "scrcpy");
const rootOutDir = join(root, "resources", "scrcpy");
const destFile = join(outDir, "scrcpy-server.jar");
const metaFile = join(outDir, "version.json");

function sha256File(filePath) {
  return createHash("sha256").update(readFileSync(filePath)).digest("hex");
}

function syncToRoot() {
  if (!existsSync(destFile)) return;
  mkdirSync(rootOutDir, { recursive: true });
  copyFileSync(destFile, join(rootOutDir, "scrcpy-server.jar"));
  if (existsSync(metaFile)) {
    copyFileSync(metaFile, join(rootOutDir, "version.json"));
  }
}

function getProxyUrl() {
  return process.env.HTTPS_PROXY || process.env.https_proxy || process.env.HTTP_PROXY || process.env.http_proxy || "";
}

/**
 * Download with automatic HTTP CONNECT tunnel support when `HTTPS_PROXY` / `HTTP_PROXY` is set.
 */
async function downloadWithProxy(urlStr, destPath, redirects = 5) {
  const proxyRaw = getProxyUrl();
  if (!proxyRaw) {
    const res = await fetch(urlStr, { redirect: "follow" });
    if (!res.ok || !res.body) {
      throw new Error(`Failed to download scrcpy-server: HTTP ${res.status}`);
    }
    await pipeline(res.body, createWriteStream(destPath));
    return;
  }

  const target = new URL(urlStr);
  const proxy = new URL(proxyRaw);

  await new Promise((resolveDone, rejectDone) => {
    const connectReq = http.request({
      host: proxy.hostname,
      port: Number(proxy.port) || 8080,
      method: "CONNECT",
      path: `${target.hostname}:${target.port || 443}`,
      headers: {
        Host: `${target.hostname}:${target.port || 443}`,
      },
    });

    connectReq.on("connect", (res, socket) => {
      if (res.statusCode !== 200) {
        socket.destroy();
        rejectDone(new Error(`Proxy CONNECT failed: HTTP ${res.statusCode}`));
        return;
      }
      const req = https.request(
        {
          host: target.hostname,
          port: Number(target.port) || 443,
          path: target.pathname + target.search,
          method: "GET",
          socket,
          agent: false,
          servername: target.hostname,
          headers: {
            Host: target.host,
            "User-Agent": "dsh-go-bridge-fetch-scrcpy/2.0",
          },
        },
        (incoming) => {
          const status = incoming.statusCode || 0;
          if (status >= 300 && status < 400 && incoming.headers.location && redirects > 0) {
            incoming.resume();
            const nextUrl = new URL(incoming.headers.location, urlStr).toString();
            downloadWithProxy(nextUrl, destPath, redirects - 1).then(resolveDone, rejectDone);
            return;
          }
          if (status < 200 || status >= 300) {
            incoming.resume();
            rejectDone(new Error(`Failed to download scrcpy-server via proxy: HTTP ${status}`));
            return;
          }
          pipeline(incoming, createWriteStream(destPath)).then(resolveDone, rejectDone);
        }
      );
      req.on("error", rejectDone);
      req.end();
    });

    connectReq.on("error", rejectDone);
    connectReq.end();
  });
}

mkdirSync(outDir, { recursive: true });

if (existsSync(destFile)) {
  const current = sha256File(destFile);
  if (current === EXPECTED_SHA256) {
    syncToRoot();
    console.log(`scrcpy-server v${SCRCPY_VERSION} already present and verified.`);
    process.exit(0);
  }
}

const proxyUsed = getProxyUrl();
console.log(
  `Downloading scrcpy-server v${SCRCPY_VERSION} from ${SCRCPY_URL}${proxyUsed ? ` via proxy ${proxyUsed}` : ""}...`
);

const tmpFile = `${destFile}.tmp`;
try {
  await downloadWithProxy(SCRCPY_URL, tmpFile);
  const actualHash = sha256File(tmpFile);
  if (process.env.SKIP_SHA_CHECK !== "1" && actualHash !== EXPECTED_SHA256) {
    console.warn(`SHA-256 mismatch: expected ${EXPECTED_SHA256}, got ${actualHash}.`);
  }
  renameSync(tmpFile, destFile);
  writeFileSync(metaFile, JSON.stringify({ version: SCRCPY_VERSION, sha256: actualHash }, null, 2) + "\n", "utf8");
  syncToRoot();
  console.log(`Saved ${destFile} (sha256=${actualHash})`);
} catch (err) {
  rmSync(tmpFile, { force: true });
  throw err;
}
