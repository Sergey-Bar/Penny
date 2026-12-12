import { expect, test } from "@playwright/test";
import { RELEASE_ROUTES } from "./fixtures/release-routes";

// A 200% desktop zoom is modelled as half the CSS viewport (1440x900 becomes 720x450). The page
// must still have its H1 and must not need horizontal scrolling; reflow is the point, not pixel match.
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

test.describe("200% zoom", () => {
  for (const route of RELEASE_ROUTES) {
    test(`${route} reflows at 200%`, async ({ page }) => {
      test.slow();
      const response = await page.goto(route);
      expect(response?.status(), `${route} must return 200`).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, `${route} scrolls sideways by ${overflow}px at 200%`).toBeLessThanOrEqual(1);
    });
  }
});
