import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@penny/contracts": path.resolve(__dirname, "../packages/contracts/src/index.ts"),
    },
  },
  test: {
    environment: "node",
    include: ["../tests/mobile-pure.test.ts"],
  },
});
