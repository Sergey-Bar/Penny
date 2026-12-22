import { defineConfig, devices } from "@playwright/test";

// Read-only smoke for a running v3 (PostgreSQL) deployment:
//   PENNY_E2E_V3_URL=http://127.0.0.1:3210 npx playwright test --config playwright.v3.config.ts
// Start the server with PENNY_V3=1 and a migrated/seeded database first; this config never starts
// or mutates the database except through the UI/API checks themselves.
const CHANNEL = process.env.PENNY_E2E_CHANNEL === "chromium" ? undefined : ("chrome" as const);

export default defineConfig({
  testDir: "e2e-v3",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: process.env.PENNY_E2E_V3_URL ?? "http://127.0.0.1:3210",
    channel: CHANNEL,
    locale: "he-IL",
    timezoneId: "Asia/Jerusalem",
    // The offline shell has its own CSP spec; here the service worker would only mask network
    // assertions and race multi-page navigation tests.
    serviceWorkers: "block",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "v3-desktop",
      use: { ...devices["Desktop Chrome"], channel: CHANNEL },
    },
    {
      name: "v3-mobile",
      use: { ...devices["Pixel 7"], channel: CHANNEL },
    },
  ],
});
