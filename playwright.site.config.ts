import { defineConfig, devices } from "@playwright/test";

// The trust/legal pages are plain static files: the spec serves website/ itself, so no Next server starts.
// Run: npx playwright test --config playwright.site.config.ts
const CHANNEL = process.env.PENNY_E2E_CHANNEL === "chromium" ? undefined : ("chrome" as const);

export default defineConfig({
  testDir: "e2e",
  testMatch: /site-trust\.spec\.ts/,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["junit", { outputFile: "test-results/site-junit.xml" }]],
  use: {
    ...devices["Desktop Chrome"],
    channel: CHANNEL,
    locale: "he-IL",
    reducedMotion: "reduce",
    trace: "retain-on-failure",
  },
});
