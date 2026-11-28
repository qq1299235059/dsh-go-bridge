import type { DisplayInfo } from "../types.js";

/**
 * Parse `adb shell dumpsys display` output to list logical displays, highlighting
 * Display 0 (main screen) and dsh-Go's offscreen background virtual display (`dsh-background`).
 */
export function parseDumpsysDisplays(dumpsysOutput: string): DisplayInfo[] {
  const byId = new Map<number, DisplayInfo>();

  // Pattern 1: LogicalDisplay blocks (Android 10-16)
  // e.g. DisplayDeviceInfo{"Built-in Screen": uniqueId="local:...", 1080 x 2400, ...}
  // and Display Id=2 / mDisplayId=2 + DisplayInfo{"dsh-background", displayId 2, ... real 720 x 1600 ... density 320 ...}
  const displayInfoRe =
    /DisplayInfo\{"([^"]+)",\s*displayId\s+(\d+)[^}]*?\breal\s+(\d+)\s*x\s*(\d+)[^}]*?(?:\bdensity\s+(\d+))?[^}]*\}/g;

  for (const match of dumpsysOutput.matchAll(displayInfoRe)) {
    const name = match[1].trim();
    const id = Number(match[2]);
    const width = Number(match[3]);
    const height = Number(match[4]);
    const densityDpi = match[5] ? Number(match[5]) : undefined;
    if (!Number.isInteger(id) || width <= 0 || height <= 0) continue;
    const isDshBackground = /dsh[-_ ]?background/i.test(name);
    const isVirtual = id !== 0 || isDshBackground || /virtual/i.test(name);
    byId.set(id, {
      id,
      name: id === 0 ? "主屏幕" : isDshBackground ? "dsh-Go 后台虚拟屏" : name,
      width,
      height,
      densityDpi,
      isVirtual,
      isDshBackground,
    });
  }

  // Pattern 2: VirtualDisplayAdapter entries if DisplayInfo line was truncated/formatted differently
  const vdRe = /VirtualDisplayDevice:[\s\S]{0,600}?mName=([^\r\n]+)[\s\S]{0,400}?mDisplayId=(\d+)[\s\S]{0,400}?(\d+)\s*x\s*(\d+)/g;
  for (const match of dumpsysOutput.matchAll(vdRe)) {
    const rawName = match[1].trim();
    const id = Number(match[2]);
    const width = Number(match[3]);
    const height = Number(match[4]);
    if (!Number.isInteger(id) || byId.has(id)) continue;
    const isDshBackground = /dsh[-_ ]?background/i.test(rawName);
    byId.set(id, {
      id,
      name: isDshBackground ? "dsh-Go 后台虚拟屏" : rawName,
      width,
      height,
      isVirtual: true,
      isDshBackground,
    });
  }

  // Pattern 3: fallback single main display from DisplayDeviceInfo if DisplayInfo absent
  if (!byId.has(0)) {
    const fallback = /DisplayDeviceInfo\{"([^"]+)":[^}]*?(\d+)\s*x\s*(\d+)/.exec(dumpsysOutput);
    if (fallback) {
      byId.set(0, {
        id: 0,
        name: "主屏幕",
        width: Number(fallback[2]),
        height: Number(fallback[3]),
        isVirtual: false,
        isDshBackground: false,
      });
    }
  }

  return [...byId.values()].sort((a, b) => a.id - b.id);
}
