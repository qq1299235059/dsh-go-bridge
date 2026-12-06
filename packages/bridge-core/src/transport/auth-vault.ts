import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import type { DeviceFingerprint, StoredVaultEntry } from "../types.js";

export interface VaultCipher {
  readonly scheme: string;
  encrypt(plaintext: string): string;
  decrypt(ciphertext: string): string;
}

interface DiskVaultEntry {
  bridgeInstanceId: string;
  deviceName: string;
  clientId: string;
  encryptedToken: string;
  createdAt: number;
  expiresAt: number | null;
  lastUsedAt: number;
  androidId?: string;
  roSerial?: string;
  lastSerial?: string;
  lastWlanIp?: string;
  lastWirelessEndpoint?: string;
  lastBridgeHost?: string;
  lastBridgePort?: number;
  pinTcpipPort?: number;
  // Legacy v1 compatibility fields (read-only migration)
  lastHost?: string;
  lastAdbEndpoint?: string;
}

interface DiskVaultFile {
  v: 1 | 2;
  cipher: string;
  entries: Record<string, DiskVaultEntry>;
}

/**
 * Uses Windows DPAPI (CurrentUser scope) via PowerShell .NET ProtectedData so tokens
 * on disk are bound to the current Windows user account without storing a raw key file.
 */
export class WindowsDpapiCipher implements VaultCipher {
  readonly scheme = "win-dpapi-v1";

  encrypt(plaintext: string): string {
    const b64 = Buffer.from(plaintext, "utf8").toString("base64");
    const script =
      "Add-Type -AssemblyName System.Security; " +
      "$raw=[Convert]::FromBase64String($env:DSH_VAULT_IN); " +
      "$enc=[System.Security.Cryptography.ProtectedData]::Protect($raw,$null,[System.Security.Cryptography.DataProtectionScope]::CurrentUser); " +
      "[Console]::Out.Write([Convert]::ToBase64String($enc))";
    return execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], {
      env: { ...process.env, DSH_VAULT_IN: b64 },
      encoding: "utf8",
      windowsHide: true,
      timeout: 8000,
    }).trim();
  }

  decrypt(ciphertext: string): string {
    const script =
      "Add-Type -AssemblyName System.Security; " +
      "$enc=[Convert]::FromBase64String($env:DSH_VAULT_IN); " +
      "$raw=[System.Security.Cryptography.ProtectedData]::Unprotect($enc,$null,[System.Security.Cryptography.DataProtectionScope]::CurrentUser); " +
      "[Console]::Out.Write([Convert]::ToBase64String($raw))";
    const b64 = execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], {
      env: { ...process.env, DSH_VAULT_IN: ciphertext },
      encoding: "utf8",
      windowsHide: true,
      timeout: 8000,
    }).trim();
    return Buffer.from(b64, "base64").toString("utf8");
  }
}

/** Fallback cipher for non-Windows or restricted environments (relies on 0600 OS file ACL). */
export class PlainFileCipher implements VaultCipher {
  readonly scheme = "plain-0600-v1";

  encrypt(plaintext: string): string {
    return Buffer.from(plaintext, "utf8").toString("base64");
  }

  decrypt(ciphertext: string): string {
    return Buffer.from(ciphertext, "base64").toString("utf8");
  }
}

export function defaultVaultPath(): string {
  return join(homedir(), ".dsh-go-bridge", "vault.json");
}

function createDefaultCipher(): VaultCipher {
  if (process.platform === "win32") {
    try {
      const dpapi = new WindowsDpapiCipher();
      const probe = dpapi.encrypt("dsh-bridge-probe");
      if (dpapi.decrypt(probe) === "dsh-bridge-probe") return dpapi;
    } catch {
      // Fall back cleanly when DPAPI is unavailable (e.g. sandboxed CI).
    }
  }
  return new PlainFileCipher();
}

export interface AuthVaultOptions {
  filePath?: string;
  cipher?: VaultCipher;
}

/**
 * Persistent device fingerprint & auth token store (`androidId` / `roSerial` /
 * `bridgeInstanceId` / `clientToken`). Supports seamless USB <-> wireless mDNS <->
 * tcpip:5555 switching without ever re-pairing.
 */
export class AuthVault {
  readonly filePath: string;
  private readonly cipher: VaultCipher;
  private cache: Map<string, StoredVaultEntry> | null = null;

  constructor(options: AuthVaultOptions = {}) {
    this.filePath = options.filePath ?? defaultVaultPath();
    this.cipher = options.cipher ?? createDefaultCipher();
  }

  private load(): Map<string, StoredVaultEntry> {
    if (this.cache) return this.cache;
    const map = new Map<string, StoredVaultEntry>();
    if (!existsSync(this.filePath)) {
      this.cache = map;
      return map;
    }
    try {
      const parsed = JSON.parse(readFileSync(this.filePath, "utf8")) as DiskVaultFile;
      if ((parsed?.v === 1 || parsed?.v === 2) && parsed.entries && typeof parsed.entries === "object") {
        const reader =
          parsed.cipher === this.cipher.scheme
            ? this.cipher
            : parsed.cipher === "plain-0600-v1"
              ? new PlainFileCipher()
              : parsed.cipher === "win-dpapi-v1" && process.platform === "win32"
                ? new WindowsDpapiCipher()
                : this.cipher;

        for (const [id, rec] of Object.entries(parsed.entries)) {
          if (!rec || typeof rec.encryptedToken !== "string") continue;
          try {
            const clientToken = reader.decrypt(rec.encryptedToken);
            if (!clientToken) continue;
            const lastWlanIp = rec.lastWlanIp || rec.lastHost;
            const lastWirelessEndpoint = rec.lastWirelessEndpoint || rec.lastAdbEndpoint;
            map.set(id, {
              bridgeInstanceId: rec.bridgeInstanceId || id,
              deviceName: rec.deviceName || "Android Phone",
              clientId: rec.clientId,
              clientToken,
              createdAt: rec.createdAt,
              expiresAt: rec.expiresAt ?? null,
              lastUsedAt: rec.lastUsedAt ?? rec.createdAt,
              ...(typeof rec.androidId === "string" && rec.androidId ? { androidId: rec.androidId } : {}),
              ...(typeof rec.roSerial === "string" && rec.roSerial ? { roSerial: rec.roSerial } : {}),
              ...(typeof rec.lastSerial === "string" && rec.lastSerial ? { lastSerial: rec.lastSerial } : {}),
              ...(typeof lastWlanIp === "string" && lastWlanIp ? { lastWlanIp } : {}),
              ...(typeof lastWirelessEndpoint === "string" && lastWirelessEndpoint ? { lastWirelessEndpoint } : {}),
              ...(typeof rec.lastBridgeHost === "string" && rec.lastBridgeHost ? { lastBridgeHost: rec.lastBridgeHost } : {}),
              ...(typeof rec.lastBridgePort === "number" && Number.isFinite(rec.lastBridgePort) && rec.lastBridgePort > 0
                ? { lastBridgePort: rec.lastBridgePort }
                : {}),
              ...(typeof rec.pinTcpipPort === "number" && Number.isFinite(rec.pinTcpipPort) && rec.pinTcpipPort > 0
                ? { pinTcpipPort: rec.pinTcpipPort }
                : {}),
            });
          } catch {
            // Skip unreadable entry rather than corrupting other devices.
          }
        }
      }
    } catch {
      // Ignore corrupt file; next save rewrites cleanly.
    }
    this.cache = map;
    return map;
  }

  private save(): void {
    const map = this.load();
    const dir = dirname(this.filePath);
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const entries: Record<string, DiskVaultEntry> = {};
    for (const [id, item] of map.entries()) {
      entries[id] = {
        bridgeInstanceId: item.bridgeInstanceId,
        deviceName: item.deviceName,
        clientId: item.clientId,
        encryptedToken: this.cipher.encrypt(item.clientToken),
        createdAt: item.createdAt,
        expiresAt: item.expiresAt,
        lastUsedAt: item.lastUsedAt,
        ...(item.androidId ? { androidId: item.androidId } : {}),
        ...(item.roSerial ? { roSerial: item.roSerial } : {}),
        ...(item.lastSerial ? { lastSerial: item.lastSerial } : {}),
        ...(item.lastWlanIp ? { lastWlanIp: item.lastWlanIp } : {}),
        ...(item.lastWirelessEndpoint ? { lastWirelessEndpoint: item.lastWirelessEndpoint } : {}),
        ...(item.lastBridgeHost ? { lastBridgeHost: item.lastBridgeHost } : {}),
        ...(typeof item.lastBridgePort === "number" && item.lastBridgePort > 0
          ? { lastBridgePort: item.lastBridgePort }
          : {}),
        ...(typeof item.pinTcpipPort === "number" && item.pinTcpipPort > 0
          ? { pinTcpipPort: item.pinTcpipPort }
          : {}),
      };
    }
    const payload: DiskVaultFile = {
      v: 2,
      cipher: this.cipher.scheme,
      entries,
    };
    const tmp = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;
    writeFileSync(tmp, JSON.stringify(payload, null, 2) + "\n", { encoding: "utf8", mode: 0o600 });
    try {
      chmodSync(tmp, 0o600);
    } catch {
      // Best-effort on Windows.
    }
    renameSync(tmp, this.filePath);
  }

  get(bridgeInstanceId: string, now = Date.now()): StoredVaultEntry | undefined {
    const entry = this.load().get(bridgeInstanceId);
    if (!entry) return undefined;
    if (entry.expiresAt !== null && now >= entry.expiresAt) {
      this.remove(bridgeInstanceId);
      return undefined;
    }
    return { ...entry };
  }

  findByFingerprint(fp: DeviceFingerprint, now = Date.now()): StoredVaultEntry | undefined {
    if (fp.bridgeInstanceId) {
      const direct = this.get(fp.bridgeInstanceId, now);
      if (direct) return direct;
    }
    const all = this.list(now);
    if (fp.androidId) {
      const hit = all.find((e) => e.androidId && e.androidId === fp.androidId);
      if (hit) return hit;
    }
    if (fp.roSerial) {
      const hit = all.find((e) => e.roSerial && e.roSerial === fp.roSerial);
      if (hit) return hit;
    }
    if (fp.serial) {
      const hit = all.find(
        (e) =>
          (e.lastSerial && e.lastSerial === fp.serial) ||
          (e.roSerial && e.roSerial === fp.serial) ||
          (e.lastWirelessEndpoint && e.lastWirelessEndpoint === fp.serial)
      );
      if (hit) return hit;
    }
    return undefined;
  }

  getPrimary(now = Date.now()): StoredVaultEntry | undefined {
    const entries = this.list(now).sort((a, b) => b.lastUsedAt - a.lastUsedAt);
    return entries[0];
  }

  set(entry: StoredVaultEntry): void {
    this.load().set(entry.bridgeInstanceId, { ...entry });
    this.save();
  }

  updateMetadata(
    bridgeInstanceId: string,
    patch: Partial<
      Pick<
        StoredVaultEntry,
        | "deviceName"
        | "androidId"
        | "roSerial"
        | "lastSerial"
        | "lastWlanIp"
        | "lastWirelessEndpoint"
        | "lastBridgeHost"
        | "lastBridgePort"
        | "pinTcpipPort"
      >
    >,
    now = Date.now()
  ): void {
    const entry = this.load().get(bridgeInstanceId);
    if (!entry) return;
    entry.lastUsedAt = now;
    if (patch.deviceName) entry.deviceName = patch.deviceName;
    if (patch.androidId) entry.androidId = patch.androidId;
    if (patch.roSerial) entry.roSerial = patch.roSerial;
    if (patch.lastSerial) entry.lastSerial = patch.lastSerial;
    if (patch.lastWlanIp) entry.lastWlanIp = patch.lastWlanIp;
    if (patch.lastWirelessEndpoint) entry.lastWirelessEndpoint = patch.lastWirelessEndpoint;
    if (patch.lastBridgeHost) entry.lastBridgeHost = patch.lastBridgeHost;
    if (typeof patch.lastBridgePort === "number" && Number.isFinite(patch.lastBridgePort) && patch.lastBridgePort > 0) {
      entry.lastBridgePort = patch.lastBridgePort;
    }
    if (typeof patch.pinTcpipPort === "number" && Number.isFinite(patch.pinTcpipPort) && patch.pinTcpipPort > 0) {
      entry.pinTcpipPort = patch.pinTcpipPort;
    }
    this.save();
  }

  remove(bridgeInstanceId: string): boolean {
    const existed = this.load().delete(bridgeInstanceId);
    if (existed) this.save();
    return existed;
  }

  list(now = Date.now()): StoredVaultEntry[] {
    const map = this.load();
    const out: StoredVaultEntry[] = [];
    for (const [id, entry] of [...map.entries()]) {
      if (entry.expiresAt !== null && now >= entry.expiresAt) {
        map.delete(id);
        this.save();
        continue;
      }
      out.push({ ...entry });
    }
    return out;
  }

  reload(): void {
    this.cache = null;
    this.load();
  }
}

export { AuthVault as TokenVault };
