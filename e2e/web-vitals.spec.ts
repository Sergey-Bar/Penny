import { expect, test } from "@playwright/test";

// The empty test install would otherwise start at first-run onboarding.
test.beforeAll(async ({ playwright }) => {
  const base = `http://127.0.0.1:${process.env.PENNY_E2E_PORT ?? 3100}`;
  const api = await playwright.request.newContext({ baseURL: base });
  await api.put("/api/setup/onboarding", { data: { step: "complete" } });
  await api.dispose();
});

const ROUTES = ["/", "/transactions", "/budget"];
const LCP_BUDGET_MS = 2500;

test("@p0 LCP stays under 2.5s on the core routes", async ({ page }) => {
  await page.addInitScript(() => {
    const target = window as unknown as { __pennyLcp: number };
    target.__pennyLcp = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries())
        target.__pennyLcp = Math.max(target.__pennyLcp, entry.startTime);
    }).observe({ type: "largest-contentful-paint", buffered: true });
  });

  for (const route of ROUTES) {
    await page.goto(route, { waitUntil: "load" });
    await page.waitForTimeout(500);
    const lcp = await page.evaluate(() => (window as unknown as { __pennyLcp: number }).__pennyLcp);
    expect(lcp, `${route} reported an LCP`).toBeGreaterThan(0);
    expect(lcp, `${route} LCP`).toBeLessThan(LCP_BUDGET_MS);
  }
});
