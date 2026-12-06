import { useCallback, useEffect, useState } from "react";
import type {
  AdbDeviceInfo,
  AudioOutputMode,
  AudioStreamState,
  ConnectedDeviceSummary,
  ControlMode,
  ControlTransportKind,
  DisplayInfo,
  PhoneHealth,
  QualityPreset,
  QualityProfile,
  ScreenControlCommand,
  ScreenLinkState,
  ScreenTransportKind,
  SupervisorState,
  ToolScopeMode,
} from "@dsh-go-bridge/core";

export const API_BASE = "/dsh-go-bridge/api";
export const WS_PATH = "/dsh-go-bridge/ws";

export type {
  AudioOutputMode,
  AudioStreamState,
  ConnectedDeviceSummary,
  ControlMode,
  QualityPreset,
  ScreenTransportKind,
  SupervisorState,
  ToolScopeMode,
};

export interface PairedDeviceSummary {
  bridgeInstanceId: string;
  deviceName: string;
  lastUsedAt?: number;
  lastSerial?: string;
  lastWlanIp?: string;
  lastWirelessEndpoint?: string;
}

export interface SyncedProxyToolSummary {
  proxyName: string;
  originalName?: string;
  description?: string;
  source?: string;
  readOnly?: boolean;
}

export interface PhoneLlmModelSummary {
  id: string;
  name: string;
}

export interface BridgeSnapshotState {
  state: SupervisorState;
  controlState?: SupervisorState;
  screenState?: ScreenLinkState;
  activeDeviceId?: string | null;
  connectedDevices?: ConnectedDeviceSummary[];
  errorMessage: string | null;
  statusDetail: string | null;
  activeSerial: string | null;
  activeLinkTransport: ControlTransportKind | null;
  activeScreenTransport: ScreenTransportKind | null;
  localBridgePort: number | null;
  devices: AdbDeviceInfo[];
  health: PhoneHealth | null;
  displays: DisplayInfo[];
  activeDisplayId: number;
  toolScope: ToolScopeMode;
  controlMode: ControlMode;
  qualityPreset: QualityPreset;
  qualityProfile: QualityProfile;
  audioMode?: AudioOutputMode;
  audioState?: AudioStreamState;
  audioError?: string | null;
  rttMs: number | null;
  syncedTools: SyncedProxyToolSummary[];
  handoffAlert: { reason: string; at: number } | null;
  displayFallbackAlert: { reason: string; at: number } | null;
  scrcpyAvailable: boolean;
  scrcpyServerPath?: string;
  scrcpyAvailableReason?: string | null;
  screenStarted?: boolean;
  screenError?: string | null;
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

// Browser-side latest video frame cache so switching docked <-> floating <-> PiP renders in 0ms
// without black-screen flashes or unnecessary server pipeline restarts.
let cachedConfigFrame: ArrayBuffer | null = null;
let cachedKeyframeFrame: ArrayBuffer | null = null;
let cachedSnapshotFrame: ArrayBuffer | null = null;
let cachedCacheKey = "";

const stateListeners = new Set<() => void>();
const frameHandlers = new Set<(buf: ArrayBuffer) => void>();
const rejectionListeners = new Set<(msg: string) => void>();

function clearCachedFrames(): void {
  cachedConfigFrame = null;
  cachedKeyframeFrame = null;
  cachedSnapshotFrame = null;
}

function syncCacheKeyForState(next: BridgeSnapshotState | null): void {
  if (!next || next.state !== "ready") {
    if (cachedCacheKey !== "") {
      cachedCacheKey = "";
      clearCachedFrames();
    }
    return;
  }
  const key = `${next.activeDeviceId ?? ""}:${next.activeDisplayId ?? 0}:${next.activeScreenTransport ?? ""}`;
  if (key !== cachedCacheKey) {
    cachedCacheKey = key;
    clearCachedFrames();
  }
}

function recordIncomingFrameForCache(buf: ArrayBuffer): void {
  if (buf.byteLength <= 14) return;
  const view = new DataView(buf);
  const kind = view.getUint8(0);
  if (kind === 1) {
    cachedConfigFrame = buf.slice(0);
    cachedKeyframeFrame = null;
    cachedSnapshotFrame = null;
  } else if (kind === 2) {
    const flags = view.getUint8(13);
    if ((flags & 1) !== 0) {
      cachedKeyframeFrame = buf.slice(0);
      cachedSnapshotFrame = null;
    }
  } else if (kind === 3) {
    cachedSnapshotFrame = buf.slice(0);
  }
}

function notifyStateListeners(): void {
  for (const listener of stateListeners) {
    listener();
  }
}

export function setSharedBridgeState(next: BridgeSnapshotState): void {
  sharedState = next;
  syncCacheKeyForState(next);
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
      recordIncomingFrameForCache(ev.data);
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
          syncCacheKeyForState(msg.state);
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
      }, 1200);
    }
  };

  ws.onerror = () => {
    ws.close();
  };
}

function softReconnectSharedWs(): void {
  if (activeWs) {
    try {
      activeWs.close();
    } catch {
      // Ignore.
    }
    activeWs = null;
  }
  openSharedWs();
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
        // WS will populate state once connected.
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
  // Synchronously replay latest browser-cached SPS/PPS + IDR (or snapshot) so freshly mounted
  // docked / floating / PiP canvases paint instantaneously without dropping or restarting the stream.
  if (cachedConfigFrame) {
    try {
      fn(cachedConfigFrame);
    } catch {
      // Ignore handler error.
    }
    if (cachedKeyframeFrame) {
      try {
        fn(cachedKeyframeFrame);
      } catch {
        // Ignore handler error.
      }
    }
  } else if (cachedSnapshotFrame) {
    try {
      fn(cachedSnapshotFrame);
    } catch {
      // Ignore handler error.
    }
  }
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

  const connect = useCallback(async (deviceId?: string) => {
    const next = await apiPost<BridgeSnapshotState>("/connect", deviceId ? { deviceId } : {});
    setSharedBridgeState(next);
    return next;
  }, []);

  const disconnect = useCallback(async (deviceId?: string) => {
    const next = await apiPost<BridgeSnapshotState>("/disconnect", deviceId ? { deviceId } : {});
    setSharedBridgeState(next);
    return next;
  }, []);

  const switchActiveDevice = useCallback(async (deviceId: string) => {
    const next = await apiPost<BridgeSnapshotState>("/active-device", { deviceId });
    setSharedBridgeState(next);
    return next;
  }, []);

  const reconnect = useCallback(async () => {
    const next = await apiPost<BridgeSnapshotState>("/reconnect");
    setSharedBridgeState(next);
    return next;
  }, []);

  const retryScreen = useCallback(async () => {
    const next = await apiPost<BridgeSnapshotState>("/screen/retry");
    setSharedBridgeState(next);
    return next;
  }, []);

  const startScreen = useCallback(async (deviceId?: string) => {
    const next = await apiPost<BridgeSnapshotState & { adbResult?: { ok?: boolean; message?: string } }>("/screen/start", {
      ...(deviceId ? { deviceId } : {}),
    });
    setSharedBridgeState(next);
    return next;
  }, []);

  const stopScreen = useCallback(async (deviceId?: string) => {
    const next = await apiPost<BridgeSnapshotState>("/screen/stop", {
      ...(deviceId ? { deviceId } : {}),
    });
    setSharedBridgeState(next);
    return next;
  }, []);

  const endPhoneRun = useCallback(async (completion = "other") => {
    return apiPost<{ ok: boolean; ended?: boolean; reason?: string }>("/phone-run-end", { completion });
  }, []);

  const pairUsb = useCallback(async (serial?: string, enableWireless = true) => {
    const next = await apiPost<BridgeSnapshotState>("/pair/usb", {
      ...(serial ? { serial } : {}),
      enableWireless,
    });
    setSharedBridgeState(next);
    return next;
  }, []);

  const pairWireless = useCallback(async (pairAddress: string, pairingCode: string) => {
    const next = await apiPost<BridgeSnapshotState>("/pair/wireless", {
      pairAddress: pairAddress.trim(),
      pairingCode: pairingCode.trim(),
    });
    setSharedBridgeState(next);
    return next;
  }, []);

  const pairLan = useCallback(async (host: string, pairingCode: string) => {
    const next = await apiPost<BridgeSnapshotState>("/pair/lan", {
      host: host.trim(),
      pairingCode: pairingCode.trim(),
    });
    setSharedBridgeState(next);
    return next;
  }, []);

  const connectEndpoint = useCallback(async (endpoint: string, deviceId?: string) => {
    const next = await apiPost<BridgeSnapshotState>("/connect-endpoint", {
      endpoint: endpoint.trim(),
      ...(deviceId ? { deviceId } : {}),
    });
    setSharedBridgeState(next);
    return next;
  }, []);

  const unpair = useCallback(async (opts: { revokeOnPhone?: boolean; bridgeInstanceId?: string; deviceId?: string } = {}) => {
    const next = await apiPost<BridgeSnapshotState>("/unpair", {
      revokeOnPhone: opts.revokeOnPhone ?? true,
      ...(opts.bridgeInstanceId ? { bridgeInstanceId: opts.bridgeInstanceId } : {}),
      ...(opts.deviceId ? { deviceId: opts.deviceId } : {}),
    });
    setSharedBridgeState(next);
    return next;
  }, []);

  const sendControl = useCallback((command: ScreenControlCommand) => {
    if (activeWs && activeWs.readyState === WebSocket.OPEN) {
      activeWs.send(JSON.stringify({ type: "control", command }));
    }
  }, []);

  const requestKeyframe = useCallback(() => {
    if (activeWs && activeWs.readyState === WebSocket.OPEN) {
      activeWs.send(JSON.stringify({ type: "request-keyframe" }));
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

  const setQualityPreset = useCallback(async (preset: QualityPreset) => {
    const res = await apiPost<{ state?: BridgeSnapshotState }>("/quality", { preset });
    if (res.state) {
      setSharedBridgeState(res.state);
    }
  }, []);

  const setAudioMode = useCallback(async (mode: AudioOutputMode) => {
    if (sharedState) {
      setSharedBridgeState({ ...sharedState, audioMode: mode, audioError: null });
    }
    const res = await apiPost<{ state?: BridgeSnapshotState }>("/audio", { mode });
    if (res.state) {
      setSharedBridgeState(res.state);
    }
  }, []);

  const setActiveDisplay = useCallback(async (displayId: number) => {
    await apiPost("/display", { displayId });
    if (sharedState) {
      setSharedBridgeState({ ...sharedState, activeDisplayId: displayId, displayFallbackAlert: null });
    }
  }, []);

  return {
    state,
    wsConnected,
    registerFrameHandler: registerBridgeFrameHandler,
    refreshState,
    connect,
    connectEndpoint,
    disconnect,
    switchActiveDevice,
    reconnect,
    retryScreen,
    startScreen,
    stopScreen,
    endPhoneRun,
    pairUsb,
    pairWireless,
    pairLan,
    unpair,
    sendControl,
    requestKeyframe,
    softReconnectWs: softReconnectSharedWs,
    switchControlMode,
    setToolScope,
    setQualityPreset,
    setAudioMode,
    setActiveDisplay,
  };
}
