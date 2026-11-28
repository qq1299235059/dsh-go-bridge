import { PcBridgeController, type PcBridgeConfig } from "./bridge-controller.js";
import { mountPhoneLlmAdapter } from "./phone-llm-adapter.js";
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
  ctx.provide?.("dshGoBridge", controller);

  const webRoutes = mountPcBridgeWebRoutes(ctx, controller);
  const phoneLlm = mountPhoneLlmAdapter(ctx, controller);
  controller.start();

  ctx.effect?.(() => () => {
    phoneLlm.dispose();
    webRoutes.dispose();
    void controller.stop();
  }, "dsh-plugin-go-bridge-pc: controller");

  return { controller, webRoutes, phoneLlm };
}

export * from "./bridge-controller.js";
export * from "./phone-llm-adapter.js";
export * from "./preset-tools.js";
export * from "./remote-tool-registrar.js";
export * from "./web-routes.js";
