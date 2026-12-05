import { defineConfig, devices } from "@playwright/test";

// The homepage POC is a static page: the spec serves website/ itself, so no Next server is started.
// Run: npx playwright test --config playwright.poc-home.config.ts
// Two projects: the Hebrew page (he-IL) and its English twin, en/poc-home.html (en-US).
const CHANNEL = process.env.PENNY_E2E_CHANNEL === "chromium" ? undefined : ("chrome" as const);

export default defineConfig({
  testDir: "e2e",
  testMatch: /poc-home(-en)?\.spec\.ts/,
  timeout: 60_000,
  reporter: [["list"]],
  use: { trace: "retain-on-failure" },
  projects: [
    { name: "chromium", testMatch: "poc-home.spec.ts", use: { ...devices["Desktop Chrome"], channel: CHANNEL, locale: "he-IL" } },
    { name: "chromium-en", testMatch: "poc-home-en.spec.ts", use: { ...devices["Desktop Chrome"], channel: CHANNEL, locale: "en-US" } },
  ],
});
