export type DshAccentId = "mist" | "daiqing" | "dusk" | "turquoise" | "amber" | "graphite";
export type DshThemeMode = "light" | "dark";

export interface DshAccentPreset {
  id: DshAccentId;
  label: string;
  seed: string;
  pressed: string;
  container: string;
  onContainer: string;
  glow: string;
  haze: string;
  seedDark: string;
  pressedDark: string;
  onSeedDark: string;
  containerDark: string;
  onContainerDark: string;
  glowDark: string;
  hazeDark: string;
}

/**
 * Exact OKLCH-calibrated accent presets replicated from `ccch1mneyyy/dsh-Go`
 * (`app/lib/ui/theme/accent.dart` & `palette.dart`).
 */
export const DSH_ACCENTS: Record<DshAccentId, DshAccentPreset> = {
  mist: {
    id: "mist",
    label: "雾蓝",
    seed: "#4B67B4",
    pressed: "#3D569D",
    container: "#DEE8FF",
    onContainer: "#213262",
    glow: "#ABC3FC",
    haze: "#D5CBEB",
    seedDark: "#97B1F0",
    pressedDark: "#859EDC",
    onSeedDark: "#121C34",
    containerDark: "#2E3C5F",
    onContainerDark: "#D8E1F6",
    glowDark: "#51679D",
    hazeDark: "#514765",
  },
  daiqing: {
    id: "daiqing",
    label: "黛青",
    seed: "#236185",
    pressed: "#145071",
    container: "#DBEAF5",
    onContainer: "#123950",
    glow: "#A2CAE5",
    haze: "#C7D0EC",
    seedDark: "#8CB9D7",
    pressedDark: "#79A6C4",
    onSeedDark: "#0D1F2B",
    containerDark: "#274152",
    onContainerDark: "#D5E3ED",
    glowDark: "#466E88",
    hazeDark: "#444C66",
  },
  dusk: {
    id: "dusk",
    label: "暮紫",
    seed: "#726291",
    pressed: "#61517D",
    container: "#EAE5F4",
    onContainer: "#392F4C",
    glow: "#C8BDE1",
    haze: "#E6C7D7",
    seedDark: "#B8ABD2",
    pressedDark: "#A598BF",
    onSeedDark: "#1F1A29",
    containerDark: "#40394F",
    onContainerDark: "#E2DEEC",
    glowDark: "#6D6284",
    hazeDark: "#5F4353",
  },
  turquoise: {
    id: "turquoise",
    label: "松石",
    seed: "#34766F",
    pressed: "#296760",
    container: "#DBECE9",
    onContainer: "#123D39",
    glow: "#A3CEC8",
    haze: "#B9D7E3",
    seedDark: "#8DBEB7",
    pressedDark: "#7BABA4",
    onSeedDark: "#0D211F",
    containerDark: "#274340",
    onContainerDark: "#D6E5E2",
    glowDark: "#47726D",
    hazeDark: "#34525E",
  },
  amber: {
    id: "amber",
    label: "琥珀",
    seed: "#8D6636",
    pressed: "#7A5528",
    container: "#F2E6D9",
    onContainer: "#483011",
    glow: "#DCBE9D",
    haze: "#EAC8C1",
    seedDark: "#CCAC87",
    pressedDark: "#B99975",
    onSeedDark: "#271A0C",
    containerDark: "#4C3A25",
    onContainerDark: "#EADFD3",
    glowDark: "#7F6343",
    hazeDark: "#64443D",
  },
  graphite: {
    id: "graphite",
    label: "石墨",
    seed: "#2C2E32",
    pressed: "#1D1F23",
    container: "#E3E6EC",
    onContainer: "#2C2E32",
    glow: "#BBBEC3",
    haze: "#D8DCE4",
    seedDark: "#E5E8ED",
    pressedDark: "#CED1D6",
    onSeedDark: "#191B1E",
    containerDark: "#3B3D41",
    onContainerDark: "#DEE1E7",
    glowDark: "#686D76",
    hazeDark: "#3E424A",
  },
};

export function themeCssVars(mode: DshThemeMode, accentId: DshAccentId): Record<string, string> {
  const a = DSH_ACCENTS[accentId] ?? DSH_ACCENTS.mist;
  if (mode === "dark") {
    return {
      "--dshgb-bg-top": "#1D222C",
      "--dshgb-bg-bottom": "#1B1C23",
      "--dshgb-surface": "rgba(35, 39, 48, 0.72)",
      "--dshgb-surface-strong": "rgba(45, 50, 60, 0.88)",
      "--dshgb-surface-pill": "rgba(255, 255, 255, 0.06)",
      "--dshgb-ink": "#E6E9F0",
      "--dshgb-ink-muted": "#B6BBC5",
      "--dshgb-ink-faint": "#9A9EA9",
      "--dshgb-rule": "rgba(255, 255, 255, 0.10)",
      "--dshgb-shadow": "0 10px 28px rgba(3, 6, 13, 0.42)",
      "--dshgb-primary": a.seedDark,
      "--dshgb-primary-pressed": a.pressedDark,
      "--dshgb-on-primary": a.onSeedDark,
      "--dshgb-container": a.containerDark,
      "--dshgb-on-container": a.onContainerDark,
      "--dshgb-glow": a.glowDark,
      "--dshgb-haze": a.hazeDark,
      "--dshgb-danger": "#E69089",
      "--dshgb-danger-bg": "rgba(84, 44, 41, 0.72)",
      "--dshgb-good": "#7BD8A8",
    };
  }
  return {
    "--dshgb-bg-top": "#EBF1FE",
    "--dshgb-bg-bottom": "#F6F7FC",
    "--dshgb-surface": "rgba(251, 252, 255, 0.78)",
    "--dshgb-surface-strong": "rgba(255, 255, 255, 0.92)",
    "--dshgb-surface-pill": "rgba(75, 103, 180, 0.08)",
    "--dshgb-ink": "#1E232E",
    "--dshgb-ink-muted": "#4F5562",
    "--dshgb-ink-faint": "#646974",
    "--dshgb-rule": "rgba(126, 131, 141, 0.22)",
    "--dshgb-shadow": "0 8px 24px rgba(11, 21, 45, 0.08)",
    "--dshgb-primary": a.seed,
    "--dshgb-primary-pressed": a.pressed,
    "--dshgb-on-primary": "#FFFFFF",
    "--dshgb-container": a.container,
    "--dshgb-on-container": a.onContainer,
    "--dshgb-glow": a.glow,
    "--dshgb-haze": a.haze,
    "--dshgb-danger": "#A54743",
    "--dshgb-danger-bg": "#FFE2E0",
    "--dshgb-good": "#2B7A54",
  };
}

export const MIST_GLASS_STYLES = `
.dshgb-root {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  width: 100%;
  overflow: hidden;
  color: var(--dshgb-ink);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
  font-size: 13px;
  line-height: 1.45;
  background:
    radial-gradient(circle at 12% 92%, color-mix(in srgb, var(--dshgb-haze) 36%, transparent) 0%, transparent 52%),
    radial-gradient(circle at 88% 8%, color-mix(in srgb, var(--dshgb-glow) 24%, transparent) 0%, transparent 48%),
    linear-gradient(180deg, var(--dshgb-bg-top) 0%, var(--dshgb-bg-bottom) 100%);
  box-sizing: border-box;
}
.dshgb-root *, .dshgb-root *::before, .dshgb-root *::after { box-sizing: border-box; }

.dshgb-glass {
  background: var(--dshgb-surface);
  border: 1px solid var(--dshgb-rule);
  backdrop-filter: blur(18px) saturate(140%);
  -webkit-backdrop-filter: blur(18px) saturate(140%);
  box-shadow: var(--dshgb-shadow);
}

.dshgb-card {
  border-radius: 16px;
  padding: 12px 14px;
}

.dshgb-pill-group {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 3px;
  border-radius: 999px;
  background: var(--dshgb-surface-pill);
  border: 1px solid var(--dshgb-rule);
}

.dshgb-pill-btn {
  border: 0;
  background: transparent;
  color: var(--dshgb-ink-muted);
  font-size: 12px;
  font-weight: 500;
  padding: 5px 11px;
  border-radius: 999px;
  cursor: pointer;
  transition: background 180ms cubic-bezier(0.22, 1, 0.36, 1), color 180ms ease, transform 120ms ease;
  white-space: nowrap;
}
.dshgb-pill-btn:hover { color: var(--dshgb-ink); }
.dshgb-pill-btn.active {
  background: var(--dshgb-primary);
  color: var(--dshgb-on-primary);
  box-shadow: 0 2px 8px color-mix(in srgb, var(--dshgb-primary) 34%, transparent);
}

.dshgb-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border: 1px solid var(--dshgb-rule);
  background: var(--dshgb-surface-strong);
  color: var(--dshgb-ink);
  font-size: 12px;
  font-weight: 500;
  padding: 6px 12px;
  border-radius: 12px;
  cursor: pointer;
  transition: transform 120ms ease, background 160ms ease, border-color 160ms ease;
}
.dshgb-btn:hover:not(:disabled) {
  border-color: color-mix(in srgb, var(--dshgb-primary) 50%, var(--dshgb-rule));
}
.dshgb-btn:active:not(:disabled) { transform: scale(0.97); }
.dshgb-btn:disabled { opacity: 0.45; cursor: default; }

.dshgb-btn-primary {
  border-color: transparent;
  background: var(--dshgb-primary);
  color: var(--dshgb-on-primary);
}
.dshgb-btn-primary:hover:not(:disabled) {
  background: var(--dshgb-primary-pressed);
}
.dshgb-btn-danger {
  border-color: transparent;
  background: var(--dshgb-danger-bg);
  color: var(--dshgb-danger);
}

.dshgb-input, .dshgb-select {
  width: 100%;
  border: 1px solid var(--dshgb-rule);
  background: var(--dshgb-surface-strong);
  color: var(--dshgb-ink);
  font-size: 12.5px;
  padding: 7px 11px;
  border-radius: 12px;
  outline: none;
  transition: border-color 160ms ease, box-shadow 160ms ease;
}
.dshgb-input:focus, .dshgb-select:focus {
  border-color: var(--dshgb-primary);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--dshgb-primary) 18%, transparent);
}

.dshgb-screen-stage {
  position: relative;
  flex: 1 1 auto;
  min-height: 240px;
  border-radius: 22px;
  overflow: hidden;
  background: #0d1017;
  border: 1.5px solid var(--dshgb-rule);
  transition: border-color 220ms ease, box-shadow 260ms ease;
  display: flex;
  align-items: center;
  justify-content: center;
}

.dshgb-screen-stage.view-only {
  border-color: color-mix(in srgb, var(--dshgb-primary) 26%, var(--dshgb-rule));
}

/* Replicates dsh-Go EdgeBeam gentle takeover glow */
.dshgb-screen-stage.takeover {
  border-color: var(--dshgb-primary);
  box-shadow:
    0 0 0 1px color-mix(in srgb, var(--dshgb-primary) 45%, transparent),
    0 0 24px color-mix(in srgb, var(--dshgb-glow) 45%, transparent),
    inset 0 0 18px color-mix(in srgb, var(--dshgb-primary) 22%, transparent);
}

.dshgb-dock {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 6px;
  padding: 8px 10px;
  border-radius: 18px;
  transition: opacity 180ms ease, transform 200ms cubic-bezier(0.22, 1, 0.36, 1), max-height 220ms ease;
}
.dshgb-dock.collapsed {
  opacity: 0;
  pointer-events: none;
  transform: translateY(6px);
  max-height: 0;
  padding-top: 0;
  padding-bottom: 0;
  border-width: 0;
  overflow: hidden;
}

.dshgb-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  background: var(--dshgb-container);
  color: var(--dshgb-on-container);
}

.dshgb-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: var(--dshgb-ink-faint);
}
.dshgb-dot.online { background: var(--dshgb-good); box-shadow: 0 0 8px var(--dshgb-good); }
.dshgb-dot.warn { background: #e3a23c; }
.dshgb-dot.danger { background: var(--dshgb-danger); }

.dshgb-scroll {
  overflow-y: auto;
  scrollbar-width: thin;
}
`;

export function injectMistGlassStyles(): void {
  if (typeof document === "undefined") return;
  if (document.getElementById("dshgb-mist-glass-css")) return;
  const style = document.createElement("style");
  style.id = "dshgb-mist-glass-css";
  style.textContent = MIST_GLASS_STYLES;
  document.head.appendChild(style);
}
