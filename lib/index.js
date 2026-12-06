// Auto-generated universal entry for dsh-go-bridge (PC & Android dsh-Go)
import { existsSync } from "node:fs";
import { apply as applyPhoneHost } from "./phone-host.js";

export const name = "dsh-go-bridge";

/**
 * Detect Android dsh-Go runtime accurately even inside Linux chroot/tawcroot/proot
 * where `process.platform` reports `"linux"` instead of `"android"`.
 */
export function isPhoneDshGoRuntime() {
  return (
    process.platform === "android" ||
    Boolean(process.env.DSH_GO_RUNTIME_ROOT) ||
    Boolean(process.env.DSH_APP_SIWC_SOCKET_SECRET) ||
    existsSync("/var/lib/dsh-app/phone/bridge.json") ||
    existsSync("/opt/dsh-app/phone/phone.patch.yml")
  );
}

// Never load PC-only host dependencies (@yume-chan/adb, ws, etc.) inside Android dsh-Go.
const pcHostMod = isPhoneDshGoRuntime() ? null : await import("./pc-host.js");

/**
 * Automatically selects the Phone Bridge plugin on Android (dsh-Go) or the PC Bridge plugin on desktop,
 * allowing both devices to install directly from the same GitHub repository URL.
 * Override explicitly via `config.role = "phone" | "pc"`.
 */
export function apply(ctx, config = {}) {
  const opts = typeof config === "object" && config !== null ? config : {};
  const role = opts.role === "phone" || opts.role === "pc"
    ? opts.role
    : isPhoneDshGoRuntime()
      ? "phone"
      : "pc";

  if (role === "phone" || !pcHostMod) {
    return applyPhoneHost(ctx, opts);
  }
  return pcHostMod.apply(ctx, opts);
}
