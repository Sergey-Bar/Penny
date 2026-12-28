import { defineConfig, devices } from "@playwright/test";

// PENNY_E2E_PORT: run beside another checkout's test server.
// Specs that reset the household, change the lock or replace the database are kept out of the
// stateless projects and run in an ordered chain after them.
const SHARED_STATE =
  /(profiles|passkey|a11y|onboarding|manual-entry|lan-http|import-text|backup|visual|auth)\.spec\.ts$/;
// The static homepage specs serve website/ themselves and run only under playwright.home.config.ts.
const SITE = /(home(-en)?|site-trust)\.spec\.ts$/;
const PORT = Number(process.env.PENNY_E2E_PORT ?? 3100);
// Local runs use the installed Chrome; CI sets PENNY_E2E_CHANNEL=chromium and uses the browser
// bundled with the pinned Playwright image, so the visual baselines are reproducible.
const CHANNEL = process.env.PENNY_E2E_CHANNEL === "chromium" ? undefined : ("chrome" as const);
// npm sets the script name on every platform, so the tier does not depend on shell quoting.
const SCRIPT = process.env.npm_lifecycle_event;
// The second PR invocation runs immediately after the first built the same commit.
const BUILD = process.env.PENNY_E2E_SKIP_BUILD === "1" ? "" : "npx next build && ";
// The 3-browser release matrix is opt-in: local PR runs stay Chromium-only and cheap.
const MATRIX = process.env.PENNY_BROWSER_MATRIX === "1";
const A11Y_MATRIX = process.env.PENNY_A11Y_MATRIX === "1";
const ZOOM = process.env.PENNY_ZOOM === "1";

// Runs against a production server with its own empty data folder, so tests never touch your real database.
// Project order is a dependency chain, not a preference:
//   desktop/mobile/a11y (read-only) -> flows (onboarding) -> imports (text import) -> lock (changes
//   the app lock) -> profiles (adds a second profile) -> backup (restores a whole database) ->
//   visual (resets and seeds, skipped unless PENNY_VISUAL=1) -> auth (leaves app_users behind, so
//   it must be last).
export default defineConfig({
  testDir: "e2e",
  grep: SCRIPT === "e2e:p0" ? /@p0/ : undefined,
  grepInvert: SCRIPT === "e2e:rest" ? /@p0/ : undefined,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  // One worker runs the projects in the order below. A failure in one spec must not silently skip
  // the rest (Playwright's project dependencies do exactly that), so no project depends on another;
  // every stateful spec resets or completes the state it needs before it runs.
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  // Nightly treats a retry that only passed the second time as a failure, so a flake is visible.
  failOnFlakyTests: process.env.PENNY_E2E_FAIL_ON_FLAKY === "1",
  reporter: [
    ["list"],
    ["junit", { outputFile: "test-results/junit.xml" }],
    ["json", { outputFile: "test-results/results.json" }],
  ],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    // System Chrome locally; CI uses bundled Chromium from the pinned Playwright image.
    channel: CHANNEL,
    locale: "he-IL",
    // The app is Israel-time; the browser must agree, especially around midnight/weekends.
    timezoneId: "Asia/Jerusalem",
    trace: "retain-on-failure",
  },
  // Tests that change shared data (a second profile, the app lock, a restore or a user account)
  // run last and alone, so they can't send the other tests to the profile picker or the lock screen.
  projects: [
    {
      name: "desktop",
      testIgnore: [SHARED_STATE, SITE],
      use: { ...devices["Desktop Chrome"], channel: CHANNEL },
    },
    {
      name: "mobile",
      testIgnore: [SHARED_STATE, SITE],
      use: { ...devices["Pixel 7"], channel: CHANNEL },
    },
    {
      name: "a11y",
      testMatch: /a11y\.spec\.ts$/,
      use: { ...devices["Desktop Chrome"], channel: CHANNEL },
    },
    {
      // Manual entry writes rows; it completes onboarding itself.
      name: "manual",
      testMatch: /manual-entry\.spec\.ts$/,
      use: { ...devices["Desktop Chrome"], channel: CHANNEL },
    },
    {
      // The LAN-over-HTTP journey also writes a row and completes onboarding.
      name: "lan",
      testMatch: /lan-http\.spec\.ts$/,
      use: { ...devices["Desktop Chrome"], channel: CHANNEL },
    },
    {
      // Onboarding resets household data in beforeEach.
      name: "flows",
      testMatch: /onboarding\.spec\.ts$/,
      use: { ...devices["Desktop Chrome"], channel: CHANNEL },
    },
    {
      name: "imports",
      testMatch: /import-text\.spec\.ts$/,
      use: { ...devices["Desktop Chrome"], channel: CHANNEL },
    },
    {
      name: "lock",
      testMatch: /passkey\.spec\.ts$/,
      use: { ...devices["Desktop Chrome"], channel: CHANNEL },
    },
    {
      name: "profiles",
      testMatch: /profiles\.spec\.ts$/,
      use: { ...devices["Desktop Chrome"], channel: CHANNEL },
    },
    {
      // A restore replaces the database; it resets its own household first.
      name: "backup",
      testMatch: /backup\.spec\.ts$/,
      use: { ...devices["Desktop Chrome"], channel: CHANNEL },
    },
    {
      // Baselines are Linux-generated in the pinned Playwright image; the spec skips on a machine
      // that has no baselines unless PENNY_VISUAL=1.
      name: "visual",
      testMatch: /visual\.spec\.ts$/,
      use: { ...devices["Desktop Chrome"], channel: CHANNEL },
    },
    {
      // auth runs last because it leaves app_users behind; the next invocation deletes e2e/.data.
      // The single worker keeps it after every other project without a blocking dependency.
      name: "auth",
      testMatch: /auth\.spec\.ts$/,
      use: { ...devices["Desktop Chrome"], channel: CHANNEL },
    },
    ...(MATRIX
      ? [
          {
            name: "desktop-webkit",
            testMatch: /release-routes\.spec\.ts$/,
            use: { ...devices["Desktop Safari"], channel: undefined },
          },
          {
            name: "iphone-webkit",
            testMatch: /release-routes\.spec\.ts$/,
            use: { ...devices["iPhone 13"], channel: undefined },
          },
          {
            name: "desktop-firefox",
            testMatch: /release-routes\.spec\.ts$/,
            use: { ...devices["Desktop Firefox"], channel: undefined },
          },
        ]
      : []),
    ...(A11Y_MATRIX
      ? [
          {
            name: "a11y-webkit",
            testMatch: /a11y\.spec\.ts$/,
            use: { ...devices["Desktop Safari"], channel: undefined },
          },
          {
            name: "a11y-firefox",
            testMatch: /a11y\.spec\.ts$/,
            use: { ...devices["Desktop Firefox"], channel: undefined },
          },
        ]
      : []),
    ...(ZOOM
      ? [
          {
            name: "desktop-zoom",
            testMatch: /zoom\.spec\.ts$/,
            use: {
              ...devices["Desktop Chrome"],
              channel: CHANNEL,
              viewport: { width: 720, height: 450 },
            },
          },
        ]
      : []),
  ],
  webServer: {
    // A production build: dev mode recompiles and reloads pages mid-test. Each invocation starts
    // from a freshly migrated PostgreSQL database and an empty legacy SQLite data folder.
    command: `node scripts/qa/e2e-prepare.mjs && node -e "require('fs').rmSync('e2e/.data', { recursive: true, force: true })" && ${BUILD}npx next start -H 127.0.0.1 -p ${PORT}`,
    url: `http://127.0.0.1:${PORT}/api/health`,
    timeout: 180_000,
    // Never attach to a server this test did not start: it could hold a developer's real data.
    reuseExistingServer: false,
    // PENNY_E2E enables the guarded reset endpoint used by e2e/fixtures/reset.ts. It is scoped to
    // this isolated data folder and still refuses a non-loopback host.
    env: { PENNY_DATA_DIR: "e2e/.data", PENNY_UPDATE_CHECK: "0", PENNY_E2E: "1" },
  },
});
