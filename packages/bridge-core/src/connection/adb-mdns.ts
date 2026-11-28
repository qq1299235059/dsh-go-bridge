import type { AdbMdnsService } from "../types.js";

/**
 * Parse `adb mdns services` stdout across Android platform-tools versions (Windows/Linux/macOS).
 * Typical lines:
 *   adb-R5CT12345-abc123\t_adb-tls-connect._tcp.\t192.168.1.50:41234
 *   adb-R5CT12345-xyz789   _adb-tls-pairing._tcp   192.168.1.50:37891
 *   adb-pixel-123          _adb-tls-connect._tcp   [fe80::1]:42001
 */
export function parseAdbMdnsServices(output: string): AdbMdnsService[] {
  const results: AdbMdnsService[] = [];
  const seen = new Set<string>();

  for (const rawLine of output.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("List of discovered") || line.startsWith("*")) continue;

    const parts = line.split(/\s+/);
    if (parts.length < 3) continue;

    const instanceName = parts[0];
    const serviceType = parts[1].replace(/\.$/, "");
    const rawEndpoint = parts[2];

    const parsedEndpoint = parseEndpointHostPort(rawEndpoint);
    if (!parsedEndpoint) continue;

    const kind: AdbMdnsService["kind"] = serviceType.includes("_adb-tls-connect.")
      ? "connect"
      : serviceType.includes("_adb-tls-pairing.")
        ? "pairing"
        : "other";

    const dedupeKey = `${kind}:${parsedEndpoint.endpoint}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    results.push({
      instanceName,
      serviceType,
      host: parsedEndpoint.host,
      port: parsedEndpoint.port,
      endpoint: parsedEndpoint.endpoint,
      kind,
    });
  }

  return results;
}

export function parseEndpointHostPort(raw: string): { host: string; port: number; endpoint: string } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("[")) {
    const closeIdx = trimmed.indexOf("]");
    if (closeIdx <= 1) return null;
    const host = trimmed.slice(1, closeIdx);
    const rest = trimmed.slice(closeIdx + 1);
    if (!rest.startsWith(":")) return null;
    const port = Number(rest.slice(1));
    if (!Number.isInteger(port) || port <= 0 || port > 65535) return null;
    return { host, port, endpoint: `[${host}]:${port}` };
  }

  const colonIdx = trimmed.lastIndexOf(":");
  if (colonIdx <= 0) return null;
  const host = trimmed.slice(0, colonIdx);
  const port = Number(trimmed.slice(colonIdx + 1));
  if (!host || !Number.isInteger(port) || port <= 0 || port > 65535) return null;
  return { host, port, endpoint: `${host}:${port}` };
}

export interface AdbMdnsQuerySource {
  listMdnsServices(): Promise<AdbMdnsService[]>;
}

export interface DiscoverConnectOptions {
  /** Prefer endpoints whose host IP matches this IP (e.g., extracted from pairing address). */
  preferredHost?: string;
  /** Prefer mDNS instance names containing this serial / fingerprint hint. */
  serialHint?: string;
  /** Maximum time to retry waiting for Android wireless debugging mDNS advertisement. */
  waitMs?: number;
  pollIntervalMs?: number;
}

/**
 * Discover Android 11+ wireless debugging `_adb-tls-connect._tcp` endpoints via `adb mdns services`.
 * Automatically sorts preferred IP / serial matches first and optionally polls briefly right after `adb pair`.
 */
export async function discoverMdnsConnectEndpoints(
  source: AdbMdnsQuerySource,
  options: DiscoverConnectOptions = {}
): Promise<AdbMdnsService[]> {
  const waitMs = Math.max(0, options.waitMs ?? 0);
  const pollIntervalMs = Math.max(100, options.pollIntervalMs ?? 350);
  const deadline = Date.now() + waitMs;
  const preferredHost = options.preferredHost?.trim();
  const serialHint = options.serialHint?.trim().toLowerCase();

  const score = (svc: AdbMdnsService): number => {
    let s = 0;
    if (preferredHost && svc.host === preferredHost) s += 100;
    if (serialHint && svc.instanceName.toLowerCase().includes(serialHint)) s += 50;
    // Prefer IPv4 over IPv6 link-local when both advertise the same device
    if (/^\d+\.\d+\.\d+\.\d+$/.test(svc.host)) s += 10;
    return s;
  };

  while (true) {
    let services: AdbMdnsService[] = [];
    try {
      services = (await source.listMdnsServices()).filter((s) => s.kind === "connect");
    } catch {
      services = [];
    }

    if (services.length > 0) {
      services.sort((a, b) => score(b) - score(a));
      // If preferredHost was requested, return immediately when matched; otherwise wait briefly until deadline
      if (!preferredHost || services.some((s) => s.host === preferredHost) || Date.now() >= deadline) {
        return services;
      }
    }

    if (Date.now() >= deadline) {
      return services;
    }

    await new Promise((r) => setTimeout(r, Math.min(pollIntervalMs, Math.max(50, deadline - Date.now()))));
  }
}
