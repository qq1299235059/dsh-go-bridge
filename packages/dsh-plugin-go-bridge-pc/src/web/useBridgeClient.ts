import { useCallback, useEffect, useState } from "react";
import type {
  AdaptiveStreamState,
  AdbDeviceInfo,
  ControlMode,
  DisplayInfo,
  LanDiscoveredPhone,
  PhoneHealth,
  QualityMode,
  ScreenControlCommand,
} from "@dsh-go-bridge/core";

export const API_BASE = "/dsh-go-bridge/api";
export const WS_PATH = "/dsh-go-bridge/ws";

export type ConnectionPhase =
  | "idle"
  | "connecting"
  | "plugin-missing"
  | "needs-pairing"
  | "authorized"
  | "revoked"
  | "error";

export type ScreenTransportKind =
  | "shizuku-h264"
  | "shizuku-snapshot"
  | "phone-tool-snapshot"
  | "adb-scrcpy"
  | "adb-snapshot";

export type ToolScopeMode = "phone-only" | "collaborate";

export interface PairedDeviceSummary {
  bridgeInstanceId: string;
  deviceName: string;
  clientId?: string;
  createdAt?: number;
  lastUsedAt?: number;
  lastSerial?: string;
  lastHost?: string;
  lastBridgePort?: number;
}

export interface SyncedProxyToolSummary {
  proxyName: string;
  remoteName?: string;
  description?: string;
  source?: string;
}

export interface PhoneLlmModelSummary {
  id: string;
  name: string;
}

export type LanPhoneItem = LanDiscoveredPhone & {
  shizukuStreamReady?: boolean;
};

export type PhoneHealthSummary = PhoneHealth & {
  selfCheck?: PhoneHealth["selfCheck"] & {
    shizukuStreamReady?: boolean;
    phoneNativeControlReady?: boolean;
  };
};

export interface BridgeSnapshotState {
  phase: ConnectionPhase;
  errorMessage: string | null;
  activeSerial: string | null;
  activeHost: string | null;
  activeBridgePort: number | null;
  activeTransport: ScreenTransportKind | null;
  devices: AdbDeviceInfo[];
  lanPhones: LanPhoneItem[];
  health: PhoneHealthSummary | null;
  displays: DisplayInfo[];
  activeDisplayId: number;
  toolScope: ToolScopeMode;
  controlMode: ControlMode;
  streamState: AdaptiveStreamState;
  syncedTools: SyncedProxyToolSummary[];
  phoneLlmModels: PhoneLlmModelSummary[];
  handoffAlert: { reason: string; at: number } | null;
  scrcpyAvailable: boolean;
  statusBanner: { level: "info" | "warn" | "error"; message: string } | null;
  pairedDevices: PairedDeviceSummary[];
}

export async function apiGet<T = Record<string, unknown>>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, { cache: "no-store" });
  const data = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } };
  if (!res.ok) {
    throw new Error(data?.error?.message || `请求失败 (${res.status})`);
  }
  return data;
}

export async function apiPost<T = Record<string, unknown>>(
  path: string,
  body: Record<string, unknown> = {}
): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: { message?: string } };
  if (!res.ok) {
    throw new Error(data?.error?.message || `请求失败 (${res.status})`);
  }
  return data;
}

let sharedState: BridgeSnapshotState | null = null;
let wsConnectedState = false;
let activeWs: WebSocket | null = null;
let reconnectTimer: number | null = null;
let refCount = 0;

const stateListeners = new Set<() => void>();
const frameHandlers = new Set<(buf: ArrayBuffer) => void>();
const rejectionListeners = new Set<(msg: string) => void>();

function notifyStateListeners(): void {
  for (const listener of stateListeners) {
    listener();
  }
}

export function setSharedBridgeState(next: BridgeSnapshotState): void {
  sharedState = next;
  notifyStateListeners();
}

function openSharedWs(): void {
  if (typeof window === "undefined" || refCount <= 0) return;
  if (activeWs && (activeWs.readyState === WebSocket.OPEN || activeWs.readyState === WebSocket.CONNECTING)) {
    return;
  }

  const proto = location.protocol === "https:" ? "wss:" : "ws:";
  const ws = new WebSocket(`${proto}//${location.host}${WS_PATH}`);
  ws.binaryType = "arraybuffer";
  activeWs = ws;

  ws.onopen = () => {
    wsConnectedState = true;
    notifyStateListeners();
  };

  ws.onmessage = (ev) => {
    if (ev.data instanceof ArrayBuffer) {
      for (const handler of frameHandlers) {
        handler(ev.data);
      }
      return;
    }
    if (typeof ev.data === "string") {
      try {
        const msg = JSON.parse(ev.data) as {
          type?: string;
          state?: BridgeSnapshotState;
          message?: string;
        };
        if (msg.type === "state" && msg.state) {
          sharedState = msg.state;
          notifyStateListeners();
        } else if (msg.type === "control-rejected" && msg.message) {
          for (const listener of rejectionListeners) {
            listener(msg.message);
          }
        }
      } catch {
        // Ignore malformed WS messages.
      }
    }
  };

  ws.onclose = () => {
    if (activeWs === ws) activeWs = null;
    wsConnectedState = false;
    notifyStateListeners();
    if (refCount > 0 && reconnectTimer === null) {
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = null;
        openSharedWs();
      }, 1500);
    }
  };

  ws.onerror = () => {
    ws.close();
  };
}

function retainSharedConnection(): () => void {
  refCount += 1;
  if (refCount === 1) {
    void apiGet<BridgeSnapshotState>("/state")
      .then((next) => {
        sharedState = next;
        notifyStateListeners();
      })
      .catch(() => {
        // WS reconnect will populate state.
      });
    openSharedWs();
  }
  return () => {
    refCount = Math.max(0, refCount - 1);
    if (refCount === 0) {
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      activeWs?.close();
      activeWs = null;
      wsConnectedState = false;
    }
  };
}

export function registerBridgeFrameHandler(fn: (buf: ArrayBuffer) => void): () => void {
  frameHandlers.add(fn);
  return () => {
    frameHandlers.delete(fn);
  };
}

export interface UseBridgeClientOptions {
  onControlRejected?: (message: string) => void;
}

export function useBridgeClient(options: UseBridgeClientOptions = {}) {
  const [state, setState] = useState<BridgeSnapshotState | null>(sharedState);
  const [wsConnected, setWsConnected] = useState<boolean>(wsConnectedState);
  const { onControlRejected } = options;

  useEffect(() => {
    const sync = () => {
      setState(sharedState);
      setWsConnected(wsConnectedState);
    };
    stateListeners.add(sync);
    sync();
    const release = retainSharedConnection();
    return () => {
      stateListeners.delete(sync);
      release();
    };
  }, []);

  useEffect(() => {
    if (!onControlRejected) return;
    rejectionListeners.add(onControlRejected);
    return () => {
      rejectionListeners.delete(onControlRejected);
    };
  }, [onControlRejected]);

  const refreshState = useCallback(async () => {
    const next = await apiGet<BridgeSnapshotState>("/state");
    setSharedBridgeState(next);
    return next;
  }, []);

  const refreshDevices = useCallback(async () => {
    const res = await apiPost<{ state?: BridgeSnapshotState }>("/refresh-devices");
    if (res.state) setSharedBridgeState(res.state);
    return res.state ?? null;
  }, []);

  const sendControl = useCallback((command: ScreenControlCommand) => {
    if (activeWs && activeWs.readyState === WebSocket.OPEN) {
      activeWs.send(JSON.stringify({ type: "control", command }));
    }
  }, []);

  const switchControlMode = useCallback(async (nextMode: ControlMode) => {
    if (sharedState) {
      setSharedBridgeState({
        ...sharedState,
        controlMode: nextMode,
        handoffAlert: nextMode === "takeover" ? null : sharedState.handoffAlert,
      });
    }
    if (activeWs && activeWs.readyState === WebSocket.OPEN) {
      activeWs.send(JSON.stringify({ type: "set-control-mode", mode: nextMode }));
    } else {
      await apiPost("/control-mode", { mode: nextMode });
    }
  }, []);

  const setToolScope = useCallback(async (scope: ToolScopeMode) => {
    const res = await apiPost<{ state?: BridgeSnapshotState }>("/tool-scope", { scope });
    if (res.state) {
      setSharedBridgeState(res.state);
    } else if (sharedState) {
      setSharedBridgeState({ ...sharedState, toolScope: scope });
    }
  }, []);

  const setQualityMode = useCallback(async (mode: QualityMode) => {
    const res = await apiPost<{ streamState?: AdaptiveStreamState }>("/quality-mode", { mode });
    if (res.streamState && sharedState) {
      setSharedBridgeState({ ...sharedState, streamState: res.streamState });
    }
  }, []);

  const setActiveDisplay = useCallback(async (displayId: number) => {
    await apiPost("/display", { displayId });
    if (sharedState) {
      setSharedBridgeState({ ...sharedState, activeDisplayId: displayId });
    }
  }, []);

  const connectSerial = useCallback(async (serial: string, bridgePort?: number) => {
    const next = await apiPost<BridgeSnapshotState>("/connect", {
      serial,
      ...(bridgePort !== undefined ? { bridgePort } : {}),
    });
    setSharedBridgeState(next);
    return next;
  }, []);

  const connectDirect = useCallback(async (host: string, port?: number, code?: string) => {
    const next = await apiPost<BridgeSnapshotState>("/connect-direct", {
      host,
      ...(port !== undefined ? { port } : {}),
      ...(code ? { code } : {}),
    });
    setSharedBridgeState(next);
    return next;
  }, []);

  const quickConnect = useCallback(async (input: string, serial?: string) => {
    const trimmed = input.trim();
    const currentState = sharedState;
    if (/^\d{8}$/.test(trimmed) && (currentState?.activeSerial || currentState?.activeHost)) {
      const next = await apiPost<BridgeSnapshotState>("/pair", { code: trimmed });
      setSharedBridgeState(next);
      return next;
    }
    const next = await apiPost<BridgeSnapshotState>("/quick-connect", {
      input: trimmed,
      ...(serial ? { serial } : {}),
    });
    setSharedBridgeState(next);
    return next;
  }, []);

  const unpair = useCallback(async (opts: { revokeOnPhone?: boolean; bridgeInstanceId?: string } = {}) => {
    const next = await apiPost<BridgeSnapshotState>("/unpair", {
      revokeOnPhone: opts.revokeOnPhone ?? true,
      ...(opts.bridgeInstanceId ? { bridgeInstanceId: opts.bridgeInstanceId } : {}),
    });
    setSharedBridgeState(next);
    return next;
  }, []);

  return {
    state,
    wsConnected,
    registerFrameHandler: registerBridgeFrameHandler,
    refreshState,
    refreshDevices,
    sendControl,
    switchControlMode,
    setToolScope,
    setQualityMode,
    setActiveDisplay,
    connectSerial,
    connectDirect,
    quickConnect,
    unpair,
  };
}
