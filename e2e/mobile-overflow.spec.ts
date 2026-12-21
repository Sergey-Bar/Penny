import { expect, test } from "@playwright/test";

// The empty test install would otherwise start at first-run onboarding.
test.beforeAll(async ({ playwright }) => {
  const base = `http://127.0.0.1:${process.env.PENNY_E2E_PORT ?? 3100}`;
  const api = await playwright.request.newContext({
    baseURL: base,
    extraHTTPHeaders: { origin: base },
  });
  await api.put("/api/setup/onboarding", { data: { step: "complete" } });
  // One real expense so the mobile fold check has a money row to find.
  const seeded = await api.post("/api/transactions/manual", {
    data: {
      kind: "expense",
      amount: 42,
      date: new Date().toISOString().slice(0, 10),
      description: "fold-check",
    },
  });
  expect(seeded.ok(), await seeded.text()).toBe(true);
  await api.dispose();
});

test.use({ viewport: { width: 375, height: 812 } });

test("@p0 the first money answer is above the 375x812 fold", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("heading", { level: 1 }).waitFor();
  const first = page.locator("main bdi").first();
  await expect(first).toBeVisible();
  const box = await first.boundingBox();
  expect(box, "home has a money figure").not.toBeNull();
  expect(box!.y, "first money figure must not need a scroll").toBeLessThan(812);
});

test("@p0 the table screens do not scroll the page sideways at 375px", async ({ page }) => {
  for (const path of [
    "/budget",
    "/accounts",
    "/investments",
    "/reports",
    "/v3/household/legacy",
    "/fi",
    "/inbox",
    "/benefits",
  ]) {
    await page.goto(path);
    await page.getByRole("heading", { level: 1 }).waitFor();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, path).toBeLessThanOrEqual(1);
  }
});
