import { readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const rawPath = resolve(import.meta.dirname, "../lib/client.raw.js");
const outPath = resolve(import.meta.dirname, "../lib/client.js");
const rawCode = readFileSync(rawPath, "utf8");

// Wrap esbuild IIFE bundle into the DSH web module loader envelope.
// External `react` and `react/jsx-runtime` resolve directly against `factory`'s `require` parameter.
const wrapped = `window.__ModuleLoader__.load({
  id: "dsh-plugin-go-bridge-pc",
  factory: (require) => {
    const module = { exports: {} };
    const exports = module.exports;
${rawCode}
    if (typeof __DshGoBridgeClientBundle === "object" && __DshGoBridgeClientBundle !== null) {
      Object.assign(exports, __DshGoBridgeClientBundle);
    }
    return module.exports;
  },
});
`;

writeFileSync(outPath, wrapped, "utf8");
unlinkSync(rawPath);
console.log("Wrapped DSH web client bundle:", outPath, `(${Buffer.byteLength(wrapped, "utf8")} bytes)`);
