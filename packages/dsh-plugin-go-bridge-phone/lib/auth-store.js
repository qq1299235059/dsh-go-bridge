import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { createHash, randomBytes, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { homedir, hostname } from "node:os";
import { dirname, join } from "node:path";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_TTL_MS = 10 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 60 * 1000;

function sha256Hex(value) {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function encodeBase64Url(buf) {
  return buf.toString("base64").replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/u, "");
}

function safeEqualText(a, b) {
  const ba = Buffer.from(String(a), "utf8");
  const bb = Buffer.from(String(b), "utf8");
  return ba.byteLength === bb.byteLength && timingSafeEqual(ba, bb);
}

export function normalizeCode(raw) {
  const cleaned = String(raw ?? "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (cleaned.length !== 8) return null;
  return `${cleaned.slice(0, 4)}-${cleaned.slice(4)}`;
}

export function defaultAuthStorePath() {
  const home = process.env.DSH_HOME?.trim() || join(homedir(), ".dsh");
  return join(home, "dsh-go-pc-bridge", "auth.json");
}

/**
 * Manages the phone's stable `bridgeInstanceId`, strict single-use one-time pairing codes,
 * and revocable persistent client auth tokens (stored as SHA-256 hashes only, mode 0600).
 */
export class PhoneAuthStore {
  constructor(options = {}) {
    this.filePath = options.filePath ?? defaultAuthStorePath();
    this.tokenTtlDays = Number.isFinite(options.tokenTtlDays) ? Math.max(0, options.tokenTtlDays) : 0;
    this.deviceName = options.deviceName || process.env.DSH_GO_DEVICE_NAME || hostname() || "Android dsh-Go";
    this.onChange = typeof options.onChange === "function" ? options.onChange : null;
    this.onRevoke = typeof options.onRevoke === "function" ? options.onRevoke : null;

    this.state = this.loadOrInit();
    /** Ephemeral in-memory one-time pairing code (never written to disk or stdout). */
    this.activePairing = null;
    this.failedAttempts = 0;
    this.lockedUntil = 0;
  }

  get bridgeInstanceId() {
    return this.state.bridgeInstanceId;
  }

  loadOrInit() {
    if (existsSync(this.filePath)) {
      try {
        const parsed = JSON.parse(readFileSync(this.filePath, "utf8"));
        if (parsed && parsed.v === 1 && typeof parsed.bridgeInstanceId === "string" && parsed.bridgeInstanceId) {
          return {
            v: 1,
            bridgeInstanceId: parsed.bridgeInstanceId,
            deviceName: typeof parsed.deviceName === "string" && parsed.deviceName ? parsed.deviceName : this.deviceName,
            clients: Array.isArray(parsed.clients) ? parsed.clients : [],
          };
        }
      } catch {
        // Re-initialize cleanly if corrupt.
      }
    }
    const fresh = {
      v: 1,
      bridgeInstanceId: randomUUID(),
      deviceName: this.deviceName,
      clients: [],
    };
    this.persist(fresh);
    return fresh;
  }

  persist(nextState = this.state) {
    const dir = dirname(this.filePath);
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const tmp = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
    writeFileSync(tmp, JSON.stringify(nextState, null, 2) + "\n", { encoding: "utf8", mode: 0o600 });
    try {
      chmodSync(tmp, 0o600);
    } catch {
      // Best-effort on non-POSIX filesystems.
    }
    renameSync(tmp, this.filePath);
  }

  setDeviceName(name) {
    if (typeof name === "string" && name.trim()) {
      this.state.deviceName = name.trim().slice(0, 64);
      this.persist();
    }
  }

  /** Generate a fresh strict single-use 8-char pairing code. */
  generatePairingCode(now = Date.now(), ttlMs = CODE_TTL_MS) {
    let chars = "";
    for (let i = 0; i < 8; i++) {
      chars += CODE_ALPHABET[randomInt(0, CODE_ALPHABET.length)];
    }
    const code = `${chars.slice(0, 4)}-${chars.slice(4)}`;
    this.activePairing = {
      code,
      createdAt: now,
      expiresAt: now + ttlMs,
    };
    this.failedAttempts = 0;
    this.lockedUntil = 0;
    this.onChange?.();
    return { ...this.activePairing };
  }

  getActivePairing(now = Date.now()) {
    if (!this.activePairing) return null;
    if (now >= this.activePairing.expiresAt) {
      this.activePairing = null;
      return null;
    }
    return { ...this.activePairing };
  }

  /**
   * Atomically validate and consume the one-time pairing code.
   * On success, destroys the code immediately and persists a hashed reusable auth token.
   */
  consumePairingCode(rawCode, meta = {}, now = Date.now()) {
    if (now < this.lockedUntil) {
      const waitSec = Math.ceil((this.lockedUntil - now) / 1000);
      return { ok: false, status: 429, code: "pairing_locked", message: `配对失败次数过多，请在 ${waitSec} 秒后重新生成配对码` };
    }
    const active = this.getActivePairing(now);
    if (!active) {
      return { ok: false, status: 400, code: "pairing_not_active", message: "手机端尚未生成一次性配对码或已过期，请在 dsh-Go「PC 桥接」面板点击生成" };
    }
    const normalized = normalizeCode(rawCode);
    if (!normalized || !safeEqualText(normalized, active.code)) {
      this.failedAttempts++;
      if (this.failedAttempts >= MAX_FAILED_ATTEMPTS) {
        this.activePairing = null;
        this.lockedUntil = now + LOCKOUT_MS;
        this.onChange?.();
        return { ok: false, status: 429, code: "pairing_locked", message: "连续输错 5 次，当前配对码已作废并锁定 60 秒" };
      }
      return {
        ok: false,
        status: 401,
        code: "invalid_pairing_code",
        message: `一次性配对码不正确（剩余 ${MAX_FAILED_ATTEMPTS - this.failedAttempts} 次机会）`,
      };
    }

    // Strict single-use consumption: destroy pairing code before issuing token.
    this.activePairing = null;
    this.failedAttempts = 0;

    const clientId = `pc_${randomBytes(6).toString("hex")}`;
    const clientToken = `dshgb_v1_${encodeBase64Url(randomBytes(32))}`;
    const tokenHash = sha256Hex(clientToken);
    const expiresAt = this.tokenTtlDays > 0 ? now + this.tokenTtlDays * 24 * 60 * 60 * 1000 : null;
    const record = {
      clientId,
      clientName: String(meta.clientName || "PC DSH").trim().slice(0, 64) || "PC DSH",
      platform: String(meta.platform || "unknown").trim().slice(0, 32) || "unknown",
      tokenHash,
      createdAt: now,
      expiresAt,
      lastUsedAt: now,
      lastTransport: String(meta.transport || "adb").slice(0, 32),
    };
    this.state.clients.push(record);
    this.persist();
    this.onChange?.();

    return {
      ok: true,
      result: {
        bridgeInstanceId: this.state.bridgeInstanceId,
        deviceName: this.state.deviceName,
        clientId,
        clientToken,
        createdAt: now,
        expiresAt,
      },
    };
  }

  /** Verify a persistent Bearer token; updates `lastUsedAt` and rejects expired/revoked tokens. */
  verifyToken(rawToken, now = Date.now()) {
    if (typeof rawToken !== "string" || !rawToken.startsWith("dshgb_v1_")) return null;
    const candidateHash = sha256Hex(rawToken);
    let matched = null;
    for (const rec of this.state.clients) {
      if (typeof rec.tokenHash === "string" && safeEqualText(rec.tokenHash, candidateHash)) {
        matched = rec;
        break;
      }
    }
    if (!matched) return null;
    if (matched.expiresAt !== null && now >= matched.expiresAt) {
      this.revokeClient(matched.clientId);
      return null;
    }
    // Debounce disk writes for lastUsedAt (at most once per 30s)
    if (now - (matched.lastUsedAt || 0) >= 30_000) {
      matched.lastUsedAt = now;
      this.persist();
    } else {
      matched.lastUsedAt = now;
    }
    return {
      clientId: matched.clientId,
      clientName: matched.clientName,
      platform: matched.platform,
      createdAt: matched.createdAt,
      expiresAt: matched.expiresAt,
      lastUsedAt: matched.lastUsedAt,
      lastTransport: matched.lastTransport,
    };
  }

  revokeClient(clientId) {
    const before = this.state.clients.length;
    this.state.clients = this.state.clients.filter((c) => c.clientId !== clientId);
    if (this.state.clients.length === before) return false;
    this.persist();
    this.onRevoke?.([clientId]);
    this.onChange?.();
    return true;
  }

  revokeAll() {
    const ids = this.state.clients.map((c) => c.clientId);
    if (ids.length === 0) return 0;
    this.state.clients = [];
    this.persist();
    this.onRevoke?.(ids);
    this.onChange?.();
    return ids.length;
  }

  listClients(onlineClientIds = new Set()) {
    return this.state.clients.map((c) => ({
      clientId: c.clientId,
      clientName: c.clientName,
      platform: c.platform,
      createdAt: c.createdAt,
      expiresAt: c.expiresAt,
      lastUsedAt: c.lastUsedAt,
      lastTransport: c.lastTransport,
      online: onlineClientIds.has(c.clientId),
    }));
  }
}
