import { expect, test, type Page } from "@playwright/test";
import { RELEASE_ROUTES } from "./fixtures/release-routes";

// The 40 release-critical screens. Chromium desktop/mobile run in the PR tier; WebKit, iPhone and
// Firefox run when PENNY_BROWSER_MATRIX=1 (nightly/release). The smoke contract is deliberately
// small: the page renders, has one H1, does not scroll sideways and does not leak a framework error.
const ALLOWED = new Set([
  "desktop",
  "mobile",
  "desktop-webkit",
  "iphone-webkit",
  "desktop-firefox",
]);

async function expectHealthy(page: Page, route: string) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const response = await page.goto(route);
  expect(response?.status(), `${route} must return 200`).toBe(200);
  await expect(
    page.getByRole("heading", { level: 1 }),
    `${route} needs exactly one H1`,
  ).toHaveCount(1);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow, `${route} scrolls sideways by ${overflow}px`).toBeLessThanOrEqual(1);
  const body = await page.locator("body").innerText();
  expect(body, `${route} rendered a framework error`).not.toMatch(
    /Application error|Unhandled Runtime Error|missing required error components/i,
  );
  expect(errors, `${route} threw a page error`).toEqual([]);
}

test.beforeAll(async ({ playwright }) => {
  const base = `http://127.0.0.1:${process.env.PENNY_E2E_PORT ?? 3100}`;
  const api = await playwright.request.newContext({
    baseURL: base,
    extraHTTPHeaders: { origin: base },
  });
  const response = await api.put("/api/setup/onboarding", { data: { step: "complete" } });
  expect(response.ok()).toBe(true);
  await api.dispose();
});

test.describe.configure({ mode: "serial" });

test.describe("release routes", () => {
  test.beforeEach(({}, testInfo) => {
    test.skip(!ALLOWED.has(testInfo.project.name), "the browser matrix runs the release routes");
  });

  for (const route of RELEASE_ROUTES) {
    test(`@p0 ${route} renders without layout drift`, async ({ page }) => {
      test.slow();
      await expectHealthy(page, route);
    });
  }
});
