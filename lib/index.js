// Auto-generated universal entry for dsh-go-bridge (PC & Android dsh-Go)
import { apply as applyPcHost } from "./pc-host.js";
import { apply as applyPhoneHost } from "./phone-host.js";

export const name = "dsh-go-bridge";

/**
 * Automatically selects the Phone Bridge plugin on Android (dsh-Go) or the PC Bridge plugin on desktop,
 * allowing both devices to install directly from the same GitHub repository URL.
 * Override explicitly via `config.role = "phone" | "pc"`.
 */
export function apply(ctx, config = {}) {
  const opts = typeof config === "object" && config !== null ? config : {};
  const role = opts.role === "phone" || opts.role === "pc"
    ? opts.role
    : process.platform === "android"
      ? "phone"
      : "pc";

  if (role === "phone") {
    return applyPhoneHost(ctx, opts);
  }
  return applyPcHost(ctx, opts);
}

export * from "./pc-host.js";
