import path from "node:path";
import { defineConfig } from "vitest/config";

// Mutation targets are server/lib modules. Running Vitest's multi-project config makes Stryker's
// perTest coverage attribution lose assertions from the unit project, so mutation uses one node
// project with every unit test and no component/fuzz projects.
export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    exclude: ["tests/components/**", "tests/fuzz/**"],
    environment: "node",
    setupFiles: ["tests/setup-data-dir.ts"],
    testTimeout: 60_000,
    hookTimeout: 60_000,
    alias: [
      { find: "@", replacement: path.resolve(__dirname, "src") },
      { find: /^server-only$/, replacement: path.resolve(__dirname, "tests/server-only-stub.ts") },
      { find: /^next-intl$/, replacement: path.resolve(__dirname, "tests/mocks/next-intl.tsx") },
      {
        find: /^next\/navigation$/,
        replacement: path.resolve(__dirname, "tests/mocks/next-navigation.ts"),
      },
    ],
  },
});
