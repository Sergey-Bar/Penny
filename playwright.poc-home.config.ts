import { defineConfig, devices } from "@playwright/test";

// The homepage POC is a static page: the spec serves website/ itself, so no Next server is started.
// Run: npx playwright test --config playwright.poc-home.config.ts
const CHANNEL = process.env.PENNY_E2E_CHANNEL === "chromium" ? undefined : ("chrome" as const);

export default defineConfig({
  testDir: "e2e",
  testMatch: "poc-home.spec.ts",
  timeout: 60_000,
  reporter: [["list"]],
  use: { locale: "he-IL", trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], channel: CHANNEL } }],
});
