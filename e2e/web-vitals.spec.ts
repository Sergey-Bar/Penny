import { expect, test } from "@playwright/test";
import { resetHousehold } from "./fixtures/reset";

// The empty test install would otherwise start at first-run onboarding.
test.beforeAll(async ({ playwright }) => {
  const base = `http://127.0.0.1:${process.env.PENNY_E2E_PORT ?? 3100}`;
  const api = await playwright.request.newContext({
    baseURL: base,
    extraHTTPHeaders: { origin: base },
  });
  await resetHousehold(api, base);
  const response = await api.put("/api/setup/onboarding", { data: { step: "complete" } });
  expect(response.ok()).toBe(true);
  await api.dispose();
});

const ROUTES = ["/", "/transactions", "/budget", "/overview", "/investments"];
const LCP_BUDGET_MS = 2_000;
const CLS_BUDGET = 0.1;
const INP_BUDGET_MS = 200;

type VitalsWindow = Window & {
  __pennyLcp: number;
  __pennyCls: number;
  __pennyEvents: number[];
};

test("@p0 LCP, CLS and INP stay inside the v2.2 bar on the five main screens", async ({ page }) => {
  await page.addInitScript(() => {
    const target = window as unknown as VitalsWindow;
    target.__pennyLcp = 0;
    target.__pennyCls = 0;
    target.__pennyEvents = [];
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries())
        target.__pennyLcp = Math.max(target.__pennyLcp, entry.startTime);
    }).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as (PerformanceEntry & {
        value?: number;
        hadRecentInput?: boolean;
      })[]) {
        if (!entry.hadRecentInput) target.__pennyCls += entry.value ?? 0;
      }
    }).observe({ type: "layout-shift", buffered: true });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) target.__pennyEvents.push(entry.duration);
    }).observe({
      type: "event",
      buffered: true,
      durationThreshold: 40,
    } as unknown as PerformanceObserverInit);
  });

  for (const route of ROUTES) {
    await page.goto(route, { waitUntil: "load" });
    await page.waitForTimeout(500);
    // Measure a real interaction after hydration settles, not load-time events.
    await page.evaluate(() => {
      (window as unknown as VitalsWindow).__pennyEvents = [];
    });
    await page.keyboard.press("Escape");
    await page.waitForTimeout(100);
    const vitals = await page.evaluate(() => {
      const target = window as unknown as VitalsWindow;
      return {
        lcp: target.__pennyLcp,
        cls: target.__pennyCls,
        inp: target.__pennyEvents.length ? Math.max(...target.__pennyEvents) : 0,
      };
    });
    expect(vitals.lcp, `${route} reported an LCP`).toBeGreaterThan(0);
    expect(vitals.lcp, `${route} LCP ${vitals.lcp}ms`).toBeLessThan(LCP_BUDGET_MS);
    expect(vitals.cls, `${route} CLS ${vitals.cls}`).toBeLessThanOrEqual(CLS_BUDGET);
    expect(vitals.inp, `${route} INP ${vitals.inp}ms`).toBeLessThanOrEqual(INP_BUDGET_MS);
  }
});
