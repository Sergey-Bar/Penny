import path from "path";
import { defineConfig } from "vitest/config";

// Separate coverage report for the PostgreSQL-backed v3 server. The unit project excludes these
// modules from its floor because they need a live database; this config reports and ratchets them
// on their own run (`npm run test:coverage:v3` in the v3-db CI job).
const alias = [
  { find: "@", replacement: path.resolve(__dirname, "src") },
  { find: /^server-only$/, replacement: path.resolve(__dirname, "tests/server-only-stub.ts") },
  { find: /^next-intl$/, replacement: path.resolve(__dirname, "tests/mocks/next-intl.tsx") },
  {
    find: /^next\/navigation$/,
    replacement: path.resolve(__dirname, "tests/mocks/next-navigation.ts"),
  },
];

export default defineConfig({
  test: {
    include: ["tests/v3/**/*.test.ts"],
    environment: "node",
    setupFiles: ["tests/setup-data-dir.ts"],
    testTimeout: 180_000,
    hookTimeout: 180_000,
    fileParallelism: false,
    coverage: {
      provider: "v8",
      reporter: ["text-summary", "lcov", "json-summary"],
      reportsDirectory: "coverage/v3",
      include: ["src/server/v3/**/*.{ts,tsx}"],
      exclude: ["src/**/*.d.ts"],
      // Measured with tests/v3 on the 4.0.0-rc.2 candidate: 42.08 statements / 42.61 branches /
      // 40.68 functions / 44.07 lines across src/server/v3/**. Ratchet only: raise these floors
      // when coverage rises, never lower them to green a build. Unit-covered modules such as
      // backup.ts and multipart-upload.ts also sit in the main unit coverage gate.
      thresholds: {
        statements: 41,
        branches: 41,
        functions: 39,
        lines: 43,
      },
    },
  },
  resolve: { alias },
});
