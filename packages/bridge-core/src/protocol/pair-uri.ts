import type { PairUriPayload } from "../types.js";

const BARE_CODE_RE = /^[A-Z2-9]{4}-?[A-Z2-9]{4}$/;

export function normalizePairingCode(raw: string): string | null {
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (cleaned.length !== 8) return null;
  const formatted = `${cleaned.slice(0, 4)}-${cleaned.slice(4)}`;
  return BARE_CODE_RE.test(formatted) ? formatted : null;
}

export function encodePairUri(payload: PairUriPayload): string {
  const code = normalizePairingCode(payload.code) ?? payload.code.trim().toUpperCase();
  const params = new URLSearchParams();
  params.set("code", code);
  if (payload.hosts.length > 0) params.set("hosts", payload.hosts.join(","));
  if (payload.adbPort) params.set("adbPort", String(payload.adbPort));
  if (payload.bridgePort) params.set("bridgePort", String(payload.bridgePort));
  if (payload.bridgeInstanceId) params.set("id", payload.bridgeInstanceId);
  if (payload.name) params.set("name", payload.name);
  return `dshbridge://pair?${params.toString()}`;
}

export function parsePairUri(input: string): PairUriPayload | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const bare = normalizePairingCode(trimmed);
  if (bare) {
    return { code: bare, hosts: [] };
  }

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return null;
  }
  if (url.protocol !== "dshbridge:" || (url.hostname !== "pair" && url.pathname !== "//pair" && url.pathname !== "/pair")) {
    return null;
  }

  const rawCode = url.searchParams.get("code");
  if (!rawCode) return null;
  const code = normalizePairingCode(rawCode);
  if (!code) return null;

  const hostsRaw = url.searchParams.get("hosts") ?? "";
  const hosts = hostsRaw
    .split(",")
    .map((h) => h.trim())
    .filter((h) => h.length > 0 && h.length <= 128);

  const adbPortNum = Number(url.searchParams.get("adbPort"));
  const bridgePortNum = Number(url.searchParams.get("bridgePort"));
  const bridgeInstanceId = url.searchParams.get("id")?.trim() || undefined;
  const name = url.searchParams.get("name")?.trim() || undefined;

  return {
    code,
    hosts,
    adbPort: Number.isInteger(adbPortNum) && adbPortNum > 0 && adbPortNum <= 65535 ? adbPortNum : undefined,
    bridgePort: Number.isInteger(bridgePortNum) && bridgePortNum > 0 && bridgePortNum <= 65535 ? bridgePortNum : undefined,
    bridgeInstanceId,
    name,
  };
}
