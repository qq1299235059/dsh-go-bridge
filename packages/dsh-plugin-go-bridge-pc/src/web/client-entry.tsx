import React from "react";
import { BridgePanel } from "./BridgePanel.js";
import { injectMistGlassStyles } from "./mist-glass-theme.js";

export const name = "dsh-go-bridge";

const TAB_ID = "dsh-go-bridge";
const TAB_KIND = "dsh-go-bridge";

interface SlotRegistryLike {
  register?: (options: Record<string, unknown>, Component: React.ComponentType<any>) => unknown;
  inject?: (slotName: string, factoryOrSpec: (() => unknown) | Record<string, unknown>) => (() => void) | void;
}

interface SidebarRightLike {
  openTab?: (kind: string, options?: Record<string, unknown>) => void;
}

interface SidebarRightTabsLike {
  register?: (spec: Record<string, unknown>) => (() => void) | void;
}

interface DshWebClientContext {
  inject?: (deps: string[], cb: (scoped: Record<string, unknown>) => void) => void;
  get?: (key: string) => unknown;
  effect?: (cb: () => (() => void) | void, label?: string) => void;
  slots?: SlotRegistryLike;
  sidebarRight?: SidebarRightLike;
  sidebarRightTabs?: SidebarRightTabsLike;
}

function PhoneGuideIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <rect x="6" y="2.5" width="12" height="19" rx="3" />
      <line x1="10" y1="18.2" x2="14" y2="18.2" strokeLinecap="round" />
    </svg>
  );
}

function BridgeSidebarTabBody() {
  return <BridgePanel layout="sidebar" />;
}

function BridgeSidebarTabTitle() {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
      <span aria-hidden="true">📱</span>
      <span>DSH Go 手机</span>
    </span>
  );
}

function createFooterOpenButton(getSidebarRight: () => SidebarRightLike | undefined) {
  return function FooterBridgeButton() {
    return (
      <button
        type="button"
        title="打开 DSH Go 手机桥接面板"
        onClick={() => {
          const sr = getSidebarRight();
          if (typeof sr?.openTab === "function") {
            try {
              sr.openTab(TAB_KIND);
              return;
            } catch {
              // Fall back to standalone studio if no active session is open.
            }
          }
          window.open("/dsh-go-bridge/studio", "_blank", "noopener");
        }}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          padding: "5px 10px",
          borderRadius: 8,
          border: "1px solid rgba(126,131,141,0.28)",
          background: "transparent",
          color: "inherit",
          fontSize: 12.5,
          cursor: "pointer",
        }}
      >
        <span aria-hidden="true">📱</span>
        <span>DSH Go 手机</span>
      </button>
    );
  };
}

function SettingsBridgeCard() {
  return (
    <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 10 }}>
      <h3 style={{ margin: 0, fontSize: 15 }}>DSH Go Bridge (手机跨设备桥接)</h3>
      <p style={{ margin: 0, fontSize: 13, opacity: 0.8 }}>
        支持一次性配对码授权（持久令牌可复用，手机端撤销立即失效）、PC/手机双 API 接入点无感切换、动态挂载全部手机
        dsh-Go 工具，以及跨网自适应降级投屏与零闪烁「仅查看 / 接管操作」双模式。
      </p>
      <div style={{ display: "flex", gap: 8 }}>
        <button
          type="button"
          onClick={() => window.open("/dsh-go-bridge/studio", "_blank", "noopener")}
          style={{
            padding: "7px 14px",
            borderRadius: 10,
            border: "none",
            background: "#4B67B4",
            color: "#fff",
            cursor: "pointer",
            fontWeight: 600,
          }}
        >
          打开 Mist Glass 独立工作台 ↗
        </button>
      </div>
    </div>
  );
}

/**
 * PC `dsh web` client plugin entry (compatible with DSH 0.2.2-rc.1 `slots.register` + `sidebarRightTabs`).
 */
export function apply(ctx: DshWebClientContext) {
  injectMistGlassStyles();
  const disposers: Array<() => void> = [];
  const track = (dispose: unknown) => {
    if (typeof dispose === "function") disposers.push(dispose as () => void);
  };

  const getSidebarRight = (): SidebarRightLike | undefined =>
    (ctx.get?.("sidebarRight") ?? ctx.sidebarRight) as SidebarRightLike | undefined;

  const mountTabs = (sidebarRightTabs: SidebarRightTabsLike) => {
    if (typeof sidebarRightTabs.register !== "function") return;
    track(
      sidebarRightTabs.register({
        id: TAB_ID,
        kind: TAB_KIND,
        multiple: false,
        title: () => "DSH Go 手机",
        keepMounted: true,
        guide: [
          {
            id: "open",
            order: 40,
            title: () => "DSH Go 手机桥接",
            description: () => "实时看屏、丝滑切换仅查看/接管操作，并用 PC 已配模型调用手机全部工具",
            icon: PhoneGuideIcon,
          },
        ],
      })
    );
  };

  const FooterBridgeButton = createFooterOpenButton(getSidebarRight);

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
    registerSlot("sidebar.footer.action", { id: "dsh-go-bridge-open", order: 50 }, FooterBridgeButton);
    registerSlot(
      "settings.plugins.tab",
      { id: "dsh-go-bridge", order: 60, label: () => "DSH Go Bridge" },
      SettingsBridgeCard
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

export default { name, apply };
