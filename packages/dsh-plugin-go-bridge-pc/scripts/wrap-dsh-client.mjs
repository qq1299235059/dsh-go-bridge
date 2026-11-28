import { readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

function argVal(flag, fallback) {
  const prefix = `${flag}=`;
  const hit = process.argv.find((a) => a.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : fallback;
}

const moduleId = argVal("--id", "dsh-plugin-go-bridge-pc");
const rawPath = resolve(argVal("--in", resolve(import.meta.dirname, "../lib/client.raw.js")));
const outPath = resolve(argVal("--out", resolve(import.meta.dirname, "../lib/client.js")));
const keepRaw = process.argv.includes("--keep-raw");

const rawCode = readFileSync(rawPath, "utf8");

// Wrap esbuild IIFE bundle into the DSH web module loader envelope.
// External `react` and `react/jsx-runtime` resolve directly against `factory`'s `require` parameter.
const wrapped = `window.__ModuleLoader__.load({
  id: ${JSON.stringify(moduleId)},
  factory: (require) => {
    const module = { exports: {} };
    const exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
${rawCode}
    if (typeof __DshGoBridgeClientBundle === "object" && __DshGoBridgeClientBundle !== null) {
      Object.assign(exports, __DshGoBridgeClientBundle);
    }
    return module.exports;
  },
});
`;

writeFileSync(outPath, wrapped, "utf8");
if (!keepRaw) unlinkSync(rawPath);
console.log(`Wrapped DSH web client bundle (${moduleId}):`, outPath, `(${Buffer.byteLength(wrapped, "utf8")} bytes)`);
