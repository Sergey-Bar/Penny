import { defineConfig, devices } from "@playwright/test";

// The homepage is a static page: the spec serves website/ itself, so no Next server is started.
// Run: npx playwright test --config playwright.home.config.ts
// Two projects: the Hebrew page (he-IL) and its English twin, en/index.html (en-US).
const CHANNEL = process.env.PENNY_E2E_CHANNEL === "chromium" ? undefined : ("chrome" as const);

export default defineConfig({
  testDir: "e2e",
  testMatch: /home(-en)?\.spec\.ts/,
  timeout: 60_000,
  reporter: [["list"]],
  use: { trace: "retain-on-failure" },
  projects: [
    { name: "chromium", testMatch: "home.spec.ts", use: { ...devices["Desktop Chrome"], channel: CHANNEL, locale: "he-IL" } },
    { name: "chromium-en", testMatch: "home-en.spec.ts", use: { ...devices["Desktop Chrome"], channel: CHANNEL, locale: "en-US" } },
  ],
});
