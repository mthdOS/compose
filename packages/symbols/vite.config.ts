import { defineConfig } from "vite-plus";

export default defineConfig({
  pack: {
    // One output file per source file, so `@compose/symbols/icons/<name>` resolves and
    // bundlers drop the icons an app never imports.
    entry: ["src/**/*.{ts,tsx}"],
    unbundle: true,
    format: ["esm"],
    platform: "neutral",
    outExtensions: () => ({ js: ".js", dts: ".d.ts" }),
    dts: true,
    target: "es2018",
    // 8,700 output files: print warnings only.
    logLevel: "warn",
  },
});
