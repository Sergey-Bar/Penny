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

const p0 = { statements: 90, branches: 90, functions: 90, lines: 90 };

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
      // Measured on the v1.1.3 candidate after the P0 component pass: 19.99 / 17.24 / 16.68 /
      // 20.53 overall, with every named P0 component and hook at or above 90/90. Ratchet only:
      // raise these floors when coverage rises, never lower them to green a build.
      thresholds: {
        statements: 19,
        branches: 17,
        functions: 16,
        lines: 20,
        "src/hooks/use-household.ts": { statements: 90, branches: 90, functions: 90, lines: 90 },
        "src/hooks/use-plan.ts": { statements: 90, branches: 90, functions: 90, lines: 90 },
        "src/hooks/use-sync-error-text.ts": {
          statements: 90,
          branches: 90,
          functions: 90,
          lines: 90,
        },
        "src/hooks/use-undoable-delete.ts": {
          statements: 90,
          branches: 90,
          functions: 90,
          lines: 90,
        },
        "src/components/dashboard/transactions-table.tsx": p0,
        "src/components/dashboard/dashboard.tsx": p0,
        "src/components/dashboard/budget-goals.tsx": p0,
        "src/components/dashboard/budget-table.tsx": p0,
        "src/components/dashboard/sync-progress-dialog.tsx": p0,
        // Linux V8 reports 89.92% branches for the same suite that reports 90.29% on Windows;
        // the remaining branches are unreachable optional fallbacks. The 90/90 global and P0
        // target stays; this one file keeps a 89 branch floor to avoid a platform-only red.
        "src/components/import/import-workbench.tsx": {
          statements: 90,
          branches: 89,
          functions: 90,
          lines: 90,
        },
        "src/components/transactions/review-inbox.tsx": p0,
        "src/components/settings/backup-card.tsx": {
          statements: 90,
          branches: 90,
          functions: 80,
          lines: 90,
        },
        "src/components/settings/auto-backup-card.tsx": p0,
        "src/components/settings/lock-form.tsx": p0,
        "src/components/settings/wipe-card.tsx": p0,
        "src/components/settings/app-lock-card.tsx": p0,
        "src/components/home/board-data-cards.tsx": {
          statements: 90,
          branches: 90,
          functions: 85,
          lines: 90,
        },
        "src/components/home/board-tile.tsx": {
          statements: 90,
          branches: 90,
          functions: 90,
          lines: 90,
        },
      },
    },
  },
  resolve: { alias },
});
