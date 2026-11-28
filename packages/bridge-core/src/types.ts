export type ControlMode = "view-only" | "takeover";

export type QualityPreset = "ultra" | "balanced" | "low-bandwidth" | "snapshot";

export type QualityMode = "auto" | QualityPreset;

export type EndpointMode = "pc" | "phone";

export type ToolScopeMode = "phone-only" | "collaborate";

export type ScreenTransportKind =
  | "shizuku-h264"
  | "shizuku-snapshot"
  | "phone-tool-snapshot"
  | "adb-scrcpy"
  | "adb-snapshot";

export interface PhoneLlmReasoningEffort {
  id: string;
  name: string;
  description?: string;
}

export interface PhoneLlmModelInfo {
  id: string;
  name: string;
  provider?: string;
  modelId?: string;
  description?: string;
  inputModalities?: string[];
  contextWindow?: number;
  defaultMaxTokens?: number;
  reasoning?: {
    efforts: PhoneLlmReasoningEffort[];
    defaultEffort?: string;
  };
}

export type PhoneLlmStreamChunk =
  | { type: "block-start"; index: number; blockType: "text" | "reasoning" | "tool-call" }
  | { type: "text-delta"; index?: number; text: string }
  | { type: "reasoning-delta"; index?: number; text: string }
  | { type: "tool-call-delta"; index?: number; id: string; name?: string; argumentsDelta: string }
  | { type: "block-end"; index: number; block: Record<string, unknown> }
  | { type: "usage"; usage: Record<string, unknown> }
  | { type: "finish"; reason?: string | Record<string, unknown> }
  | { type: "error"; message: string; code?: string };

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

export interface LanDiscoveredPhone {
  bridgeInstanceId: string;
  name: string;
  lanIp: string;
  vpnIps: string[];
  adbTcpPort: number | null;
  bridgePort: number;
  dshPort: number;
  lastSeenAt: number;
  shizukuStreamReady?: boolean;
}

export interface PairUriPayload {
  code: string;
  hosts: string[];
  adbPort?: number;
  bridgePort?: number;
  bridgeInstanceId?: string;
  name?: string;
}

export interface AdbShizukuSelfCheck {
  checkedAt: number;
  adbdRunning: boolean;
  usbConnected: boolean;
  adbTcpPort: number | null;
  adbTcpListening: boolean;
  wirelessDebugConfigured: boolean;
  lanIps: string[];
  vpnIps: string[];
  shizukuStatus: "rish-ready" | "detected-no-rish" | "unavailable";
  shizukuDetail: string;
  dshPort: number | null;
  bridgePort: number;
  shizukuStreamReady?: boolean;
  phoneNativeControlReady?: boolean;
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
  authModes: string[];
  pairingActive: boolean;
  pairedClientsCount: number;
  exposedToolsCount: number;
  selfCheck?: AdbShizukuSelfCheck;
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

export interface StoredVaultEntry {
  bridgeInstanceId: string;
  deviceName: string;
  clientId: string;
  clientToken: string;
  createdAt: number;
  expiresAt: number | null;
  lastUsedAt: number;
  lastSerial?: string;
  lastHost?: string;
  lastBridgePort?: number;
  lastAdbEndpoint?: string;
}

export interface PhoneToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  source?: string;
  isConcurrencySafe?: boolean;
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
  error?: { code: string; message: string };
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

export interface QualityProfile {
  id: QualityPreset;
  label: string;
  shortLabel: string;
  transport: "scrcpy" | "snapshot";
  maxSize: number;
  maxFps: number;
  bitRate: number;
  snapshotIntervalMs?: number;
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

export interface TelemetrySample {
  rttMs: number;
  droppedFrames?: number;
  decodeQueueDepth?: number;
  scrcpyFailed?: boolean;
}

export interface AdaptiveStreamState {
  mode: QualityMode;
  activePreset: QualityPreset;
  profile: QualityProfile;
  lastRttMs: number | null;
  reason: string | null;
  changedAt: number;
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
    };
