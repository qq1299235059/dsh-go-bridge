import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const AUTH_RECORD_KEY = "client-connection/browser-session";
const COOKIE_PREFIX = "dsh-auth-";
const DEFAULT_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const ORIGINAL = Symbol.for("cordis.original");
const INTERNAL_HEADER = "x-dsh-go-pc-bridge-internal";

function encodeBase64Url(buf) {
  return Buffer.from(buf).toString("base64").replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/u, "");
}

function decodeBase64Url(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]+$/.test(value)) return null;
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const decoded = Buffer.from(value.replaceAll("-", "+").replaceAll("_", "/") + padding, "base64");
  return encodeBase64Url(decoded) === value ? decoded : null;
}

export function dshCookieName(authority) {
  return COOKIE_PREFIX + encodeBase64Url(createHash("sha256").update(authority).digest());
}

/**
 * Exact DSH 0.2.x `dsh-auth-<hash>` cookie encoding verified against
 * `@deepseek-ai/dsh-client-connection/lib/index.js`.
 */
export function signDshSessionCookie(secretBytes, authority, now = Date.now(), maxAgeMs = DEFAULT_MAX_AGE_MS) {
  const payload = {
    version: 1,
    authority,
    issuedAt: now,
    expiresAt: now + maxAgeMs,
  };
  const body = encodeBase64Url(Buffer.from(JSON.stringify(payload), "utf8"));
  const sig = createHmac("sha256", secretBytes).update(body).digest();
  return {
    name: dshCookieName(authority),
    value: `v1.${body}.${encodeBase64Url(sig)}`,
    authority,
    expiresAt: payload.expiresAt,
  };
}

/**
 * Try to obtain the DSH browser-session HMAC signing secret from `ctx.credentials`
 * (official Cordis seam) or fallback to `$DSH_HOME/.credentials.yaml`.
 */
export async function resolveDshCookieSecret(ctx) {
  try {
    const credentials = ctx?.get?.("credentials");
    if (credentials && typeof credentials.readRecord === "function") {
      const record = await credentials.readRecord(AUTH_RECORD_KEY);
      const raw = record?.payload?.secret;
      const decoded = decodeBase64Url(raw);
      if (decoded && decoded.byteLength === 32) return decoded;
    }
  } catch {
    // Fall through to file inspection.
  }

  try {
    const home = process.env.DSH_HOME?.trim() || join(homedir(), ".dsh");
    const credFile = join(home, ".credentials.yaml");
    if (existsSync(credFile)) {
      const text = readFileSync(credFile, "utf8");
      const sectionIdx = text.indexOf("client-connection/browser-session");
      if (sectionIdx >= 0) {
        const snippet = text.slice(sectionIdx, sectionIdx + 500);
        const match = /secret:\s*['"]?([A-Za-z0-9_-]{40,50})['"]?/.exec(snippet);
        if (match) {
          const decoded = decodeBase64Url(match[1]);
          if (decoded && decoded.byteLength === 32) return decoded;
        }
      }
    }
  } catch {
    // Ignore.
  }
  return null;
}

/**
 * Installs a strictly loopback-only, per-boot-secret internal admission hook on
 * `connection.requestRejection` for the optional Proxy fallback mode.
 * Unauthenticated requests (including dsh-go-bridge's `/dsh-go-guard-canary`)
 * NEVER carry this ephemeral header and remain strictly rejected.
 */
export function installLoopbackProxyGuardHook(ctx) {
  const internalSecret = encodeBase64Url(randomBytes(32));
  const internalBytes = Buffer.from(internalSecret, "utf8");
  let disposeFn = () => {};

  const attach = (connection) => {
    const rawConn = connection?.[ORIGINAL] ?? connection;
    if (!rawConn || typeof rawConn.requestRejection !== "function") return;
    const orig = rawConn.requestRejection.bind(rawConn);
    const wrapped = (req) => {
      const remoteAddr = req?.socket?.remoteAddress;
      const isLoopback = remoteAddr === "127.0.0.1" || remoteAddr === "::1" || remoteAddr === "::ffff:127.0.0.1";
      const headerVal = req?.headers?.[INTERNAL_HEADER];
      if (isLoopback && typeof headerVal === "string") {
        const actual = Buffer.from(headerVal, "utf8");
        if (actual.byteLength === internalBytes.byteLength && timingSafeEqual(actual, internalBytes)) {
          return undefined;
        }
      }
      return orig(req);
    };
    rawConn.requestRejection = wrapped;
    disposeFn = () => {
      if (rawConn.requestRejection === wrapped) {
        rawConn.requestRejection = orig;
      }
    };
  };

  const existing = ctx?.get?.("connection");
  if (existing) attach(existing);

  return {
    headerName: INTERNAL_HEADER,
    headerValue: internalSecret,
    attach,
    dispose: () => disposeFn(),
  };
}
