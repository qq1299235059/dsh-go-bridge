export type ControlMode = "view-only" | "takeover";

/**
 * 4-way audio routing mode between phone and PC:
 * - `phone-only`: phone plays sound normally (`audio=false` on scrcpy, zero capture overhead)
 * - `pc-only`: phone muted, PC plays sound (`audio=true, audioSource="output", audioDup=false`)
 * - `both`: phone & PC play simultaneously (`audio=true, audioSource="playback", audioDup=true`, Android 13+)
 * - `mute-all`: both phone & PC muted (`audio=true, audioSource="output", audioDup=false`, host drops audio packets)
 */
export type AudioOutputMode = "phone-only" | "pc-only" | "both" | "mute-all";

export type AudioStreamState = "off" | "starting" | "streaming" | "unsupported" | "error";

export function normalizeAudioOutputMode(raw: unknown, fallback: AudioOutputMode = "phone-only"): AudioOutputMode {
  if (raw === "phone-only" || raw === "pc-only" || raw === "both" || raw === "mute-all") return raw;
  return fallback;
}

/**
 * 3-tier pure scrcpy quality presets (never silently downgrades to snapshot polling).
 * - `high`: 60fps / 1080p (16px aligned)
 * - `balanced`: 30fps / 720p (16px aligned)
 * - `low`: 15fps / 540p (16px aligned)
 */
export type QualityPreset = "high" | "balanced" | "low";

export type ToolScopeMode = "phone-only" | "collaborate";

/** Unified v2 screen transport: phone-hosted direct LAN scrcpy stream, scrcpy-server over ADB, or explicit ADB snapshot fallback. */
export type ScreenTransportKind = "phone-lan-scrcpy" | "adb-scrcpy" | "adb-snapshot";

/** Exactly 4 user-visible connection states (control plane). */
export type SupervisorState = "unpaired" | "disconnected" | "connecting" | "ready" | "revoked";

/** Independent on-demand media/screen (ADB + scrcpy) state. */
export type ScreenLinkState = "off" | "connecting" | "ready" | "adb-required" | "error";

export type ControlTransportKind = "lan" | "usb" | "wireless" | "remote";

export interface BridgeStructuredError {
  code: string;
  message: string;
  retryable: boolean;
  hint?: string;
}

export interface QualityProfile {
  id: QualityPreset;
  label: string;
  shortLabel: string;
  maxSize: number;
  maxFps: number;
  bitRate: number;
}

export const SCRCPY_QUALITY_PROFILES: Record<QualityPreset, QualityProfile> = {
  high: {
    id: "high",
    label: "高清 60fps",
    shortLabel: "60fps",
    maxSize: 1080,
    maxFps: 60,
    bitRate: 6_000_000,
  },
  balanced: {
    id: "balanced",
    label: "流畅 30fps",
    shortLabel: "30fps",
    maxSize: 720,
    maxFps: 30,
    bitRate: 2_500_000,
  },
  low: {
    id: "low",
    label: "省流 15fps",
    shortLabel: "15fps",
    maxSize: 540,
    maxFps: 15,
    bitRate: 1_000_000,
  },
};

export function normalizeQualityPreset(raw: unknown, fallback: QualityPreset = "balanced"): QualityPreset {
  if (raw === "high" || raw === "ultra" || raw === "60fps") return "high";
  if (raw === "balanced" || raw === "auto" || raw === "30fps") return "balanced";
  if (raw === "low" || raw === "low-bandwidth" || raw === "15fps") return "low";
  return fallback;
}

export type MirrorContentBlock =
  | { type: "text"; text: string }
  | { type: "image"; mediaType: string; base64: string; name?: string };

export type MirrorStreamEvent =
  | { type: "session"; phoneSessionId: string; deviceName?: string; provider?: string; model?: string }
  | { type: "step-start"; step: number }
  | { type: "assistant-stream"; frame: Record<string, unknown> }
  | {
      type: "assistant-message";
      step: number;
      message: Record<string, unknown>;
      usage?: Record<string, unknown>;
      stream?: unknown[];
      interrupted?: boolean;
    }
  | { type: "tool-call"; step: number; callId: string; name: string; arguments: string }
  | {
      type: "tool-result";
      step: number;
      callId: string;
      content: MirrorContentBlock[];
      isError?: boolean;
      error?: Record<string, unknown>;
      meta?: Record<string, unknown>;
    }
  | { type: "step-end"; step: number }
  | { type: "turn-end"; reason: Record<string, unknown> }
  | { type: "error"; message: string; code?: string };

export interface ConnectedDeviceSummary {
  deviceId: string;
  deviceName: string;
  deviceSlug: string;
  state: SupervisorState;
  controlState?: SupervisorState;
  screenState?: ScreenLinkState;
  serial: string | null;
  transport: ControlTransportKind | null;
  localBridgePort: number | null;
  health: PhoneHealth | null;
  rttMs: number | null;
  statusDetail: string | null;
  errorMessage: string | null;
  syncedToolsCount: number;
  syncedSkillsCount: number;
  isActive: boolean;
  manualDisconnected: boolean;
  phoneAdbStatus?: PhoneAdbStatus | null;
}

/**
 * Deterministically normalize a phone display name into a compact ASCII identifier slug
 * suitable for tool names (`dshgo__<slug>__*`) and subagent names (`phone_agent_<slug>`).
 */
export function slugifyDeviceName(deviceName: string, fallbackId: string, usedSlugs?: Set<string>): string {
  const cleaned = String(deviceName || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 20);
  const shortId = String(fallbackId || "dev")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 6) || "dev";
  const base = cleaned || `phone_${shortId}`;
  if (!usedSlugs) return base;
  if (!usedSlugs.has(base)) {
    usedSlugs.add(base);
    return base;
  }
  let idx = 2;
  while (usedSlugs.has(`${base}_${idx}`)) {
    idx += 1;
  }
  const unique = `${base}_${idx}`;
  usedSlugs.add(unique);
  return unique;
}

export interface AdbDeviceInfo {
  serial: string;
  state: "device" | "unauthorized" | "offline" | string;
  transport: "usb" | "wireless" | "remote";
  model?: string;
  product?: string;
  androidVersion?: string;
  apiLevel?: number;
  batteryLevel?: number;
  wlanIp?: string;
  roSerial?: string;
  androidId?: string;
}

export interface AdbMdnsService {
  instanceName: string;
  serviceType: string;
  host: string;
  port: number;
  endpoint: string;
  kind: "connect" | "pairing" | "other";
}

export interface DisplayInfo {
  id: number;
  name: string;
  width: number;
  height: number;
  densityDpi?: number;
  isVirtual: boolean;
  isDshBackground: boolean;
}

export interface PairUriPayload {
  code: string;
  hosts: string[];
  adbPort?: number;
  bridgePort?: number;
  bridgeInstanceId?: string;
  name?: string;
}

export interface PhoneAdbStatus {
  enabled: boolean;
  wirelessEnabled: boolean;
  usbEnabled: boolean;
  port: number | null;
  kind: "tls" | "tcpip" | "usb" | "none";
  endpoint: string | null;
  checkedAt: number;
}

export interface PhoneBeaconPayload {
  v: 1;
  bridgeInstanceId: string;
  clientId: string;
  deviceName?: string;
  ts: number;
  lanIps: string[];
  adbStatus: PhoneAdbStatus;
  pausedByPhone?: boolean;
  sig: string;
}

export interface PhoneDeviceSelfCheck {
  checkedAt: number;
  deviceModel?: string;
  androidVersion?: string;
  androidId?: string;
  roSerial?: string;
  lanIps: string[];
  vpnIps: string[];
  dshPort: number | null;
  bridgePort: number;
  phoneNativeControlReady?: boolean;
  adbStatus?: PhoneAdbStatus;
}

export interface EnsureWirelessAdbResult {
  ok: boolean;
  alreadyEnabled: boolean;
  needsUserAction: boolean;
  method: string;
  message: string;
  adbStatus: PhoneAdbStatus | null;
}

export interface PhoneHealth {
  v: number;
  ok: boolean;
  bridgeInstanceId: string;
  deviceName: string;
  pluginVersion: string;
  dshOrigin: string | null;
  dshPort: number | null;
  bridgePort: number;
  bindHost?: string;
  lanDirectEnabled?: boolean;
  screenStreamPort?: number | null;
  screenStreamSupported?: boolean;
  authModes: string[];
  pairingActive: boolean;
  pairedClientsCount: number;
  exposedToolsCount: number;
  pausedByPhone?: boolean;
  selfCheck?: PhoneDeviceSelfCheck;
}

export interface AuthorizedClientSummary {
  clientId: string;
  clientName: string;
  platform: string;
  createdAt: number;
  expiresAt: number | null;
  lastUsedAt: number;
  lastTransport?: string;
  online: boolean;
}

export interface DeviceFingerprint {
  bridgeInstanceId?: string;
  androidId?: string;
  roSerial?: string;
  serial?: string;
}

export interface StoredVaultEntry {
  bridgeInstanceId: string;
  deviceName: string;
  clientId: string;
  clientToken: string;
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
}

export interface PhoneToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  source?: string;
  isConcurrencySafe?: boolean;
}

export interface PhoneSkillSummary {
  name: string;
  description: string;
  whenToUse?: string;
  source?: string;
  provider?: string;
  invocation?: {
    modelInvocable: boolean;
    userInvocable: boolean;
  };
  resourceFiles?: string[];
}

export interface PhoneSkillDocument extends PhoneSkillSummary {
  content: string;
}

export interface PhoneSkillResourceDoc {
  ok: boolean;
  skillName: string;
  path: string;
  content: string;
  truncated?: boolean;
}

export interface PhoneToolContentBlock {
  type: "text" | "image";
  text?: string;
  mimeType?: string;
  data?: string;
}

export interface PhoneToolExecuteResult {
  ok: boolean;
  value?: unknown;
  blocks?: PhoneToolContentBlock[];
  error?: BridgeStructuredError;
}

export interface DshSessionGrant {
  mode: "direct-cookie" | "proxy";
  dshPort: number | null;
  cookie?: {
    name: string;
    value: string;
    authority: string;
    expiresAt: number;
  };
  proxyToken?: string;
  expiresAt?: number;
}

export type ScreenControlCommand =
  | { type: "touch-down"; pointerId: number; x: number; y: number; width: number; height: number }
  | { type: "touch-move"; pointerId: number; x: number; y: number; width: number; height: number }
  | { type: "touch-up"; pointerId: number; x: number; y: number; width: number; height: number }
  | { type: "scroll"; x: number; y: number; width: number; height: number; deltaX: number; deltaY: number }
  | { type: "key"; keyCode: number; action?: "down" | "up" | "press"; metaState?: number }
  | { type: "text"; text: string }
  | { type: "clipboard-set"; text: string; paste?: boolean }
  | { type: "screen-power"; on: boolean }
  | { type: "adb-action"; action: "tap" | "swipe" | "text" | "keyevent" | "launch"; params: Record<string, unknown> };

export interface InputGateDecision {
  allowed: boolean;
  code?: "CONTROL_MODE_VIEW_ONLY";
  message?: string;
}

export type VideoFramePacket =
  | {
      kind: "scrcpy-config";
      codec: "h264";
      width: number;
      height: number;
      displayId: number;
      data: Uint8Array;
    }
  | {
      kind: "scrcpy-frame";
      codec: "h264";
      keyframe: boolean;
      pts: bigint;
      displayId: number;
      data: Uint8Array;
    }
  | {
      kind: "snapshot";
      mimeType: "image/png" | "image/jpeg" | "image/webp";
      width: number;
      height: number;
      displayId: number;
      data: Uint8Array;
    }
  | {
      kind: "heartbeat";
      displayId: number;
    }
  | {
      kind: "scrcpy-audio";
      codec: "raw";
      sampleRate: number;
      channels: number;
      pts: bigint;
      data: Uint8Array;
    };
