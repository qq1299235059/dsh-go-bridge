import React from "react";
import { BridgePanel } from "./BridgePanel.js";
import { injectMistGlassStyles } from "./mist-glass-theme.js";

export const name = "dsh-plugin-go-bridge-pc";

const TAB_ID = "dsh-go-bridge";
const TAB_KIND = "dsh-go-bridge";

interface DshWebClientContext {
  inject?: (deps: string[], cb: (scoped: Record<string, unknown>) => void) => void;
  get?: (key: string) => unknown;
  effect?: (cb: () => () => void, label?: string) => void;
  slots?: {
    inject?: (slotName: string, spec: Record<string, unknown>) => () => void;
  };
  sidebarRightTabs?: {
    register?: (spec: Record<string, unknown>) => () => void;
    open?: (spec: Record<string, unknown>) => void;
  };
}

function openBridgeTab(ctx: DshWebClientContext) {
  const tabs = (ctx.get?.("sidebarRightTabs") ?? ctx.sidebarRightTabs) as
    | { open?: (spec: Record<string, unknown>) => void; activate?: (id: string) => void }
    | undefined;
  if (tabs?.open) {
    tabs.open({ id: TAB_ID, kind: TAB_KIND, title: "DSH Go 手机" });
    return;
  }
  if (tabs?.activate) {
    tabs.activate(TAB_ID);
    return;
  }
  window.open("/dsh-go-bridge/studio", "_blank", "noopener");
}

function SettingsBridgeCard() {
  return (
    <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 10 }}>
      <h3 style={{ margin: 0, fontSize: 15 }}>DSH Go Bridge (手机跨设备桥接)</h3>
      <p style={{ margin: 0, fontSize: 13, opacity: 0.8 }}>
        支持一次性配对码授权（持久令牌可复用，手机端撤销立即失效）、PC/手机双 API 接入点无感切换、动态挂载全部手机 dsh-Go
        工具，以及跨网自适应降级投屏与零闪烁「仅查看 / 接管操作」双模式。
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
 * PC `dsh web` client plugin entry.
 * Mounts Mist Glass BridgePanel in the right sidebar tab, footer quick action, and plugin settings tab.
 */
export function apply(ctx: DshWebClientContext) {
  injectMistGlassStyles();
  const disposers: Array<() => void> = [];

  const mountTabs = (sidebarRightTabs: NonNullable<DshWebClientContext["sidebarRightTabs"]>) => {
    if (typeof sidebarRightTabs.register === "function") {
      const dispose = sidebarRightTabs.register({
        id: TAB_ID,
        kind: TAB_KIND,
        title: "DSH Go 手机",
        multiple: false,
        guide: [
          {
            title: "DSH Go 手机桥接",
            description: "在电脑端实时看屏、切换仅查看/接管操作，并用 PC 已配 API 调用手机全部工具。",
          },
        ],
      });
      if (typeof dispose === "function") disposers.push(dispose);
    }
  };

  const mountSlots = (slots: NonNullable<DshWebClientContext["slots"]>) => {
    if (typeof slots.inject !== "function") return;

    const d1 = slots.inject("sidebar.right.pane.tab", {
      id: "dsh-go-bridge-pane",
      match: (props: { tab?: { kind?: string } }) => props?.tab?.kind === TAB_KIND,
      render: () => <BridgePanel layout="sidebar" />,
    });
    if (typeof d1 === "function") disposers.push(d1);

    const d2 = slots.inject("sidebar.right.pane.tab.title", {
      id: "dsh-go-bridge-title",
      match: (props: { tab?: { kind?: string } }) => props?.tab?.kind === TAB_KIND,
      render: () => <span>📱 DSH Go 手机</span>,
    });
    if (typeof d2 === "function") disposers.push(d2);

    const d3 = slots.inject("sidebar.footer.action", {
      id: "dsh-go-bridge-footer-btn",
      order: 50,
      render: () => (
        <button
          type="button"
          title="打开 DSH Go 手机桥接面板"
          onClick={() => openBridgeTab(ctx)}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 5,
            padding: "4px 9px",
            borderRadius: 999,
            border: "1px solid rgba(126,131,141,0.28)",
            background: "transparent",
            color: "inherit",
            fontSize: 12,
            cursor: "pointer",
          }}
        >
          <span>📱</span>
          <span>DSH Go</span>
        </button>
      ),
    });
    if (typeof d3 === "function") disposers.push(d3);

    const d4 = slots.inject("settings.plugins.tab", {
      id: "dsh-go-bridge-settings",
      title: "DSH Go Bridge",
      render: () => <SettingsBridgeCard />,
    });
    if (typeof d4 === "function") disposers.push(d4);
  };

  if (typeof ctx.inject === "function") {
    ctx.inject(["sidebarRightTabs"], (scoped) => {
      if (scoped.sidebarRightTabs) {
        mountTabs(scoped.sidebarRightTabs as NonNullable<DshWebClientContext["sidebarRightTabs"]>);
      }
    });
    ctx.inject(["slots"], (scoped) => {
      if (scoped.slots) {
        mountSlots(scoped.slots as NonNullable<DshWebClientContext["slots"]>);
      }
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
  }, "dsh-plugin-go-bridge-pc: web client");
}

export default { name, apply };
