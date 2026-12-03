import react from "@vitejs/plugin-react";
import path from "path";
import { defineConfig } from "vitest/config";

// Measurement config for the L2 component layer. It runs only tests/components and reports
// coverage for the product components and hooks. It is deliberately not part of the blocking
// qa:all gate yet: the business components are far from the 90/85 floor, and adding a floor
// before the tests exist would only mean lowering the server-side floors in vitest.config.ts.
// Promote these floors here as component coverage rises.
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
  plugins: [react()],
  test: {
    include: ["tests/components/**/*.test.tsx"],
    environment: "happy-dom",
    setupFiles: ["tests/setup-data-dir.ts", "tests/setup-components.ts"],
    testTimeout: 60_000,
    hookTimeout: 60_000,
    coverage: {
      provider: "v8",
      reporter: ["text-summary", "lcov", "json-summary"],
      reportsDirectory: "coverage/components",
      include: ["src/components/**/*.{ts,tsx}", "src/hooks/**/*.{ts,tsx}"],
      exclude: [
        "src/**/*.d.ts",
        // Vendored shadcn primitives: covered through the business components and E2E.
        "src/components/ui/**",
      ],
      // Measured on 2026-12-02 after the sheet-import capability test: 6.96 / 4.93 / 4.82 / 7.35.
      // Ratchet only: raise these floors when coverage rises, never lower them to green a build.
      thresholds: {
        statements: 6,
        branches: 4,
        functions: 4,
        lines: 7,
        // The four P0 hooks are now fully exercised; a large component cannot hide behind them.
        "src/hooks/use-household.ts": { statements: 90, branches: 85, functions: 90, lines: 90 },
        "src/hooks/use-plan.ts": { statements: 90, branches: 85, functions: 90, lines: 90 },
        "src/hooks/use-sync-error-text.ts": { statements: 90, branches: 85, functions: 90, lines: 90 },
        "src/hooks/use-undoable-delete.ts": { statements: 90, branches: 85, functions: 90, lines: 90 },
        "src/components/dashboard/sync-progress-dialog.tsx": {
          statements: 90,
          branches: 85,
          functions: 90,
          lines: 90,
        },
      },
    },
  },
  resolve: { alias },
});
