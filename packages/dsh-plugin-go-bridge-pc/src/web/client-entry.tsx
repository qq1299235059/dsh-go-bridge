import React from "react";
import { BridgePanel } from "./BridgePanel.js";
import { BridgeSettingsTab } from "./BridgeSettingsTab.js";
import { injectDshNativeStyles } from "./dsh-native-styles.js";

export const name = "dsh-go-bridge";

const TAB_ID = "dsh-go-bridge";
const TAB_KIND = "dsh-go-bridge";
const PHONE_PROVIDER_ID = "dsh-go-phone";
const DSH_GO_PRESET_ID = "dsh-go";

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

interface ModelGroupLike {
  id: string;
  name: string;
  models: Array<{ id: string; name: string; provider?: string; [key: string]: unknown }>;
  [key: string]: unknown;
}

interface ModelDirectorySnapshotLike {
  current: { provider: string; model: string; reasoningEffort?: string } | null;
  routable: boolean | null;
  groups: ModelGroupLike[];
  failures: unknown[];
  status: string;
  pending: unknown;
  error: string | null;
  retainedEffort?: string;
}

interface ModelDirectoryLike {
  sessionId?: string;
  disposed?: boolean;
  store: {
    getSnapshot: () => ModelDirectorySnapshotLike;
    subscribe: (listener: () => void) => () => void;
  };
  load: () => Promise<ModelDirectorySnapshotLike>;
  select?: (selection: { provider: string; model: string; reasoningEffort?: string }) => Promise<unknown>;
  syncInputs?: () => void;
  resetConnected?: () => void;
  dispose?: () => void;
  [key: string]: unknown;
}

interface ModelDirectoriesLike {
  directoryFor: (sessionId: string) => ModelDirectoryLike;
  live?: {
    directories?: {
      values?: Iterable<ModelDirectoryLike>;
    };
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
  modelDirectories?: ModelDirectoriesLike;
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

function isSessionDshGo(sessions: SessionsServiceLike | undefined, sessionId: string): boolean {
  const summary = sessions?.list?.getSnapshot?.().byId?.[sessionId];
  return summary?.projectionValues?.agentPreset === DSH_GO_PRESET_ID;
}

function filterDirectorySnapshot(
  raw: ModelDirectorySnapshotLike,
  isDshGo: boolean
): ModelDirectorySnapshotLike {
  if (isDshGo) return raw;

  const filteredGroups = raw.groups
    .filter((group) => group.id !== PHONE_PROVIDER_ID)
    .map((group) => {
      const hasPhoneModels = group.models.some((model) => model.provider === PHONE_PROVIDER_ID);
      if (!hasPhoneModels) return group;
      return {
        ...group,
        models: group.models.filter((model) => model.provider !== PHONE_PROVIDER_ID),
      };
    })
    .filter((group) => group.models.length > 0 || raw.groups.some((orig) => orig.id === group.id && orig.models.length === 0));

  const routable =
    raw.routable === null
      ? null
      : raw.current !== null &&
        filteredGroups.some(
          (group) =>
            group.id === raw.current!.provider &&
            group.models.some((model) => model.id === raw.current!.model)
        );

  return {
    ...raw,
    groups: filteredGroups,
    routable,
  };
}

const patchedDirectoryResolvers = new WeakSet<object>();
const patchedDirectories = new WeakSet<object>();

/**
 * Installs per-session `ModelDirectory` filtering so `dsh-go-phone` (`手机 dsh-Go`)
 * is strictly visible ONLY when `session.projectionValues.agentPreset === "dsh-go"`.
 * Patches existing and future `ModelDirectory` instances in-place so pre-captured
 * `rawDir.store` references and prototype methods (`this` bindings) remain intact.
 * Exported cleanly for unit testing.
 */
export function installDshGoModelFilter(ctx: DshWebClientContext): () => void {
  const disposers: Array<() => void> = [];

  const attach = (modelDirectories: ModelDirectoriesLike, sessions: SessionsServiceLike) => {
    if (!modelDirectories || typeof modelDirectories.directoryFor !== "function") return;
    if (patchedDirectoryResolvers.has(modelDirectories)) return;
    patchedDirectoryResolvers.add(modelDirectories);

    const originalDirectoryFor = modelDirectories.directoryFor.bind(modelDirectories);
    const fallbackAttempts = new Set<string>();

    const patchDirectoryInPlace = (sessionId: string, rawDir: ModelDirectoryLike): ModelDirectoryLike => {
      if (!rawDir || !rawDir.store || patchedDirectories.has(rawDir)) return rawDir;
      patchedDirectories.add(rawDir);

      const origGetSnapshot = rawDir.store.getSnapshot.bind(rawDir.store);
      const origSubscribe = rawDir.store.subscribe.bind(rawDir.store);
      const hasOwnLoad = Object.prototype.hasOwnProperty.call(rawDir, "load");
      const origLoad = typeof rawDir.load === "function" ? rawDir.load.bind(rawDir) : undefined;
      const subscribers = new Set<() => void>();

      let cachedRaw: ModelDirectorySnapshotLike | undefined;
      let cachedIsDshGo: boolean | undefined;
      let cachedFiltered: ModelDirectorySnapshotLike | undefined;

      const getFilteredSnapshot = (): ModelDirectorySnapshotLike => {
        const rawSnap = origGetSnapshot();
        const dshGo = isSessionDshGo(sessions, sessionId);
        if (cachedFiltered !== undefined && cachedRaw === rawSnap && cachedIsDshGo === dshGo) {
          return cachedFiltered;
        }
        cachedRaw = rawSnap;
        cachedIsDshGo = dshGo;
        cachedFiltered = filterDirectorySnapshot(rawSnap, dshGo);
        return cachedFiltered;
      };

      const maybeFallbackBlankSession = () => {
        const summary = sessions.list?.getSnapshot?.().byId?.[sessionId];
        if (!summary?.blank || isSessionDshGo(sessions, sessionId)) return;
        const rawSnap = origGetSnapshot();
        if (rawSnap.current?.provider !== PHONE_PROVIDER_ID) return;
        const filtered = getFilteredSnapshot();
        const firstGroup = filtered.groups.find((g) => g.models.length > 0);
        const firstModel = firstGroup?.models[0];
        if (!firstGroup || !firstModel || typeof rawDir.select !== "function") return;
        const attemptKey = `${sessionId}:${rawSnap.current.provider}/${rawSnap.current.model}`;
        if (fallbackAttempts.has(attemptKey)) return;
        fallbackAttempts.add(attemptKey);
        void rawDir.select({ provider: firstGroup.id, model: firstModel.id }).catch(() => {
          // Ignore fallback errors.
        });
      };

      rawDir.store.getSnapshot = getFilteredSnapshot;
      rawDir.store.subscribe = (listener: () => void) => {
        subscribers.add(listener);
        const offOrig = origSubscribe(listener);
        return () => {
          subscribers.delete(listener);
          offOrig();
        };
      };

      if (origLoad) {
        rawDir.load = async () => {
          await origLoad();
          return getFilteredSnapshot();
        };
      }

      let lastDshGo = isSessionDshGo(sessions, sessionId);
      const offSessions =
        typeof sessions.list?.subscribe === "function"
          ? sessions.list.subscribe(() => {
              const nextDshGo = isSessionDshGo(sessions, sessionId);
              if (nextDshGo !== lastDshGo) {
                lastDshGo = nextDshGo;
                maybeFallbackBlankSession();
                if (typeof rawDir.syncInputs === "function" && !rawDir.disposed) {
                  rawDir.syncInputs();
                } else {
                  for (const fn of subscribers) fn();
                }
              }
            })
          : () => {};

      const hasOwnDispose = Object.prototype.hasOwnProperty.call(rawDir, "dispose");
      const origDispose = typeof rawDir.dispose === "function" ? rawDir.dispose.bind(rawDir) : undefined;
      if (origDispose) {
        rawDir.dispose = () => {
          offSessions();
          origDispose();
        };
      }

      disposers.push(() => {
        offSessions();
        rawDir.store.getSnapshot = origGetSnapshot;
        rawDir.store.subscribe = origSubscribe;
        if (origLoad) {
          if (hasOwnLoad) rawDir.load = origLoad;
          else delete (rawDir as Record<string, unknown>).load;
        }
        if (origDispose) {
          if (hasOwnDispose) rawDir.dispose = origDispose;
          else delete (rawDir as Record<string, unknown>).dispose;
        }
        patchedDirectories.delete(rawDir);
        if (typeof rawDir.syncInputs === "function" && !rawDir.disposed) {
          rawDir.syncInputs();
        }
      });

      return rawDir;
    };

    // Patch any already-created ModelDirectory instances (e.g. initial active session before plugin load).
    const existingDirs = modelDirectories.live?.directories?.values;
    if (existingDirs && typeof existingDirs[Symbol.iterator] === "function") {
      for (const rawDir of existingDirs) {
        if (rawDir && typeof rawDir.sessionId === "string") {
          patchDirectoryInPlace(rawDir.sessionId, rawDir);
          if (typeof rawDir.syncInputs === "function" && !rawDir.disposed) {
            rawDir.syncInputs();
          }
        }
      }
    }

    modelDirectories.directoryFor = (sessionId: string) => {
      const rawDir = originalDirectoryFor(sessionId);
      return patchDirectoryInPlace(sessionId, rawDir);
    };

    disposers.push(() => {
      modelDirectories.directoryFor = originalDirectoryFor;
      patchedDirectoryResolvers.delete(modelDirectories);
    });
  };

  if (typeof ctx.inject === "function") {
    ctx.inject(["modelDirectories", "sessions"], (scoped) => {
      if (scoped.modelDirectories && scoped.sessions) {
        attach(scoped.modelDirectories as ModelDirectoriesLike, scoped.sessions as SessionsServiceLike);
      }
    });
  } else {
    const modelDirectories = (ctx.get?.("modelDirectories") ?? ctx.modelDirectories) as ModelDirectoriesLike | undefined;
    const sessions = (ctx.get?.("sessions") ?? ctx.sessions) as SessionsServiceLike | undefined;
    if (modelDirectories && sessions) {
      attach(modelDirectories, sessions);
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
 * Watches the active session's `agentPreset` and automatically opens the right-sidebar
 * `dsh-go-bridge` tab once per session when entering `dsh-go` mode.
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
 * PC `dsh web` client plugin entry (compatible with DSH 0.2.2-rc.1 `slots.register`,
 * `sidebarRightTabs`, `modelDirectories` per-session filtering, and `settings.plugins.tab`).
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
            description: () => "实时查看与接管 Android 手机屏幕",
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

  track(installDshGoModelFilter(ctx));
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

export default { name, apply, installDshGoModelFilter };
