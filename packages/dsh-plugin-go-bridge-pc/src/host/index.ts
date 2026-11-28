import { PcBridgeController, type PcBridgeConfig } from "./bridge-controller.js";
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
  const controller = new PcBridgeController(ctx, config);
  const webRoutes = mountPcBridgeWebRoutes(ctx, controller);
  controller.start();

  ctx.effect?.(() => () => {
    webRoutes.dispose();
    void controller.stop();
  }, "dsh-plugin-go-bridge-pc: controller");

  return { controller, webRoutes };
}

export * from "./bridge-controller.js";
export * from "./remote-tool-registrar.js";
export * from "./reverse-api-relay.js";
export * from "./web-routes.js";
