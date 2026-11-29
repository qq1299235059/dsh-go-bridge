import { PcBridgeService, type PcBridgeConfig } from "./pc-bridge-service.js";
import { mountPhoneSubagents } from "./phone-subagent.js";
import { mountPcBridgeWebRoutes } from "./web-routes.js";

export const name = "dsh-plugin-go-bridge-pc";

export function apply(
  ctx: {
    inject?: (deps: string[], cb: (scoped: Record<string, unknown>) => void) => void;
    get?: (name: string) => unknown;
    effect?: (cb: () => () => void, label?: string) => void;
    provide?: (name: string, service: unknown) => void;
  },
  config: PcBridgeConfig = {}
) {
  const service = new PcBridgeService(ctx, config);
  ctx.provide?.("dshGoBridge", service);

  const webRoutes = mountPcBridgeWebRoutes(ctx, service);
  const phoneSubagents = mountPhoneSubagents(ctx, service);
  service.start();

  ctx.effect?.(() => () => {
    phoneSubagents.dispose();
    webRoutes.dispose();
    void service.stop();
  }, "dsh-plugin-go-bridge-pc: service");

  return { service, controller: service, webRoutes, phoneSubagents };
}

export * from "./pc-bridge-service.js";
export * from "./phone-skill-bridge.js";
export * from "./phone-subagent.js";
export * from "./preset-mirror.js";
export * from "./preset-tools.js";
export * from "./reliable-tool-bus.js";
export * from "./web-routes.js";
