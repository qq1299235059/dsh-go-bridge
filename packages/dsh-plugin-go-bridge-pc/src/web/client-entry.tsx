import React from "react";
import { BridgeOverlayHost } from "./BridgeOverlayHost.js";
import { BridgePanel } from "./BridgePanel.js";
import { BridgeSettingsTab } from "./BridgeSettingsTab.js";
import { injectDshNativeStyles } from "./dsh-native-styles.js";

export const name = "dsh-go-bridge";

const TAB_ID = "dsh-go-bridge";
const TAB_KIND = "dsh-go-bridge";
const DSH_GO_PRESET_IDS = new Set(["dsh-go", "dsh-go-mirror"]);

interface SlotRegistryLike {
  register?: (options: Record<string, unknown>, Component: React.ComponentType<any>) => unknown;
  inject?: (slotName: string, factoryOrSpec: (() => unknown) | Record<string, unknown>) => (() => void) | void;
}

interface SidebarRightLike {
  openTab?: (kind: string, options?: Record<string, unknown>) => void;
  tabsIn?: (sessionId: string) => Array<{ kind?: string }>;
  isExpanded?: () => boolean;
  mounted?: {
    getSnapshot: () => string | undefined;
    subscribe?: (listener: () => void) => () => void;
  };
}

interface SidebarRightTabsLike {
  register?: (spec: Record<string, unknown>) => (() => void) | void;
}

interface SessionSummaryLike {
  id: string;
  blank?: boolean;
  retainedBy?: Record<string, number>;
  projectionValues?: Record<string, unknown>;
}

interface SessionsServiceLike {
  list: {
    getSnapshot: () => { byId: Record<string, SessionSummaryLike | undefined> };
    subscribe: (listener: () => void) => () => void;
  };
}

interface UiSessionLike {
  adapter?: {
    current?: {
      getSnapshot: () => { key?: string };
      subscribe: (listener: () => void) => () => void;
    };
  };
}

export interface DshWebClientContext {
  inject?: (deps: string[], cb: (scoped: Record<string, unknown>) => void) => void;
  get?: (key: string) => unknown;
  effect?: (cb: () => (() => void) | void, label?: string) => void;
  slots?: SlotRegistryLike;
  sidebarRight?: SidebarRightLike;
  sidebarRightTabs?: SidebarRightTabsLike;
  sessions?: SessionsServiceLike;
  uiSession?: UiSessionLike;
}

function PhoneOutlineIcon({ size = 15 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="4.25" y="1.75" width="7.5" height="12.5" rx="1.75" />
      <line x1="7" y1="12" x2="9" y2="12" />
    </svg>
  );
}

function PhoneGuideIcon({ size = 22 }: { size?: number }) {
  return <PhoneOutlineIcon size={size} />;
}

function BridgeSidebarTabBody() {
  return <BridgePanel layout="sidebar" />;
}

function BridgeSidebarTabTitle() {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
      <PhoneOutlineIcon size={14} />
      <span>手机屏幕</span>
    </span>
  );
}

export function isDshGoPresetId(preset: unknown): boolean {
  return typeof preset === "string" && DSH_GO_PRESET_IDS.has(preset);
}

function isSessionDshGo(sessions: SessionsServiceLike | undefined, sessionId: string): boolean {
  const summary = sessions?.list?.getSnapshot?.().byId?.[sessionId];
  return isDshGoPresetId(summary?.projectionValues?.agentPreset);
}

/**
 * Watches the active session's `agentPreset` and automatically opens the right-sidebar
 * `dsh-go-bridge` tab once per session when entering `dsh-go` or `dsh-go-mirror` mode.
 */
function installDshGoAutoOpenPane(ctx: DshWebClientContext): () => void {
  const disposers: Array<() => void> = [];
  const autoOpenedSessions = new Set<string>();

  const attach = (sidebarRight: SidebarRightLike, sessions: SessionsServiceLike) => {
    const getUiSession = (): UiSessionLike | undefined =>
      (ctx.get?.("uiSession") ?? ctx.uiSession) as UiSessionLike | undefined;

    const currentSessionId = (): string | undefined => {
      const fromUiSession = getUiSession()?.adapter?.current?.getSnapshot?.()?.key;
      if (fromUiSession) return fromUiSession;
      const byId = sessions.list?.getSnapshot?.().byId ?? {};
      return Object.values(byId).find((s) => s && (s.retainedBy?.mainView ?? 0) > 0)?.id;
    };

    const sync = () => {
      const sessionId = currentSessionId();
      if (!sessionId) return;
      if (!isSessionDshGo(sessions, sessionId)) return;
      if (autoOpenedSessions.has(sessionId)) return;

      if (sidebarRight.mounted && sidebarRight.mounted.getSnapshot() !== sessionId) {
        return;
      }

      const existingTabs = sidebarRight.tabsIn?.(sessionId) ?? [];
      const alreadyOpen =
        existingTabs.some((tab) => tab.kind === TAB_KIND) &&
        (sidebarRight.isExpanded ? sidebarRight.isExpanded() : true);
      if (alreadyOpen) {
        autoOpenedSessions.add(sessionId);
        return;
      }

      if (typeof sidebarRight.openTab === "function") {
        try {
          sidebarRight.openTab(TAB_KIND);
          autoOpenedSessions.add(sessionId);
        } catch {
          // Sidebar store for this session may not be adopted yet; mounted/list subscription will retry.
        }
      }
    };

    if (typeof sessions.list?.subscribe === "function") {
      disposers.push(sessions.list.subscribe(sync));
    }
    const uiCur = getUiSession()?.adapter?.current;
    if (uiCur && typeof uiCur.subscribe === "function") {
      disposers.push(uiCur.subscribe(sync));
    }
    if (sidebarRight.mounted && typeof sidebarRight.mounted.subscribe === "function") {
      disposers.push(sidebarRight.mounted.subscribe(sync));
    }
    sync();
  };

  if (typeof ctx.inject === "function") {
    ctx.inject(["sidebarRight", "sessions"], (scoped) => {
      if (scoped.sidebarRight && scoped.sessions) {
        attach(scoped.sidebarRight as SidebarRightLike, scoped.sessions as SessionsServiceLike);
      }
    });
  } else {
    const sidebarRight = (ctx.get?.("sidebarRight") ?? ctx.sidebarRight) as SidebarRightLike | undefined;
    const sessions = (ctx.get?.("sessions") ?? ctx.sessions) as SessionsServiceLike | undefined;
    if (sidebarRight && sessions) {
      attach(sidebarRight, sessions);
    }
  }

  return () => {
    for (const dispose of disposers) {
      try {
        dispose();
      } catch {
        // Ignore.
      }
    }
    disposers.length = 0;
  };
}

/**
 * PC `dsh web` client plugin entry (multi-device phone pane, `dsh-go` & `dsh-go-mirror` auto-open,
 * floating/PiP window, 4-mode audio, and settings tab — without any `dsh-go-phone` LLM passthrough).
 */
export function apply(ctx: DshWebClientContext) {
  injectDshNativeStyles();
  const disposers: Array<() => void> = [];
  const track = (dispose: unknown) => {
    if (typeof dispose === "function") disposers.push(dispose as () => void);
  };

  const mountTabs = (sidebarRightTabs: SidebarRightTabsLike) => {
    if (typeof sidebarRightTabs.register !== "function") return;
    track(
      sidebarRightTabs.register({
        id: TAB_ID,
        kind: TAB_KIND,
        multiple: false,
        title: () => "手机屏幕",
        keepMounted: true,
        guide: [
          {
            id: "open",
            order: 40,
            title: () => "手机屏幕",
            description: () => "实时查看与接管多台 Android 手机屏幕",
            icon: PhoneGuideIcon,
          },
        ],
      })
    );
  };

  const mountSlots = (slots: SlotRegistryLike) => {
    if (typeof slots.inject !== "function") return;
    const registerSlot = (slotName: string, options: Record<string, unknown>, Component: React.ComponentType<any>) => {
      if (typeof slots.register === "function") {
        track(slots.inject!(slotName, () => slots.register!({ name: slotName, ...options }, Component)));
      } else {
        track(slots.inject!(slotName, { ...options, render: () => <Component /> }));
      }
    };

    registerSlot("sidebar.right.pane.tab", { key: TAB_ID }, BridgeSidebarTabBody);
    registerSlot("sidebar.right.pane.tab.title", { key: TAB_ID }, BridgeSidebarTabTitle);
    registerSlot("shell.overlay", { id: `${TAB_ID}-overlay`, order: 50 }, BridgeOverlayHost);
    registerSlot(
      "settings.plugins.tab",
      { id: TAB_ID, order: 60, label: () => "DSH Go" },
      BridgeSettingsTab
    );
  };

  if (typeof ctx.inject === "function") {
    ctx.inject(["sidebarRightTabs"], (scoped) => {
      if (scoped.sidebarRightTabs) mountTabs(scoped.sidebarRightTabs as SidebarRightTabsLike);
    });
    ctx.inject(["slots"], (scoped) => {
      if (scoped.slots) mountSlots(scoped.slots as SlotRegistryLike);
    });
  } else {
    if (ctx.sidebarRightTabs) mountTabs(ctx.sidebarRightTabs);
    if (ctx.slots) mountSlots(ctx.slots);
  }

  track(installDshGoAutoOpenPane(ctx));

  ctx.effect?.(() => () => {
    for (const d of disposers) {
      try {
        d();
      } catch {
        // Ignore.
      }
    }
    disposers.length = 0;
  }, "dsh-go-bridge: web client");
}

export default { name, apply, isDshGoPresetId };
