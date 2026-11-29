import { defineConfig } from "tsdown";

export default defineConfig({
  entry: { index: "src/index.ts", cdp: "src/cdp/index.ts" },
  format: ["esm", "cjs"],
  dts: true,
  clean: true,
  sourcemap: true,
  target: "es2020",
  platform: "browser",
  inputOptions: { platform: "browser" },
  outputOptions: { exports: "named" },
});
