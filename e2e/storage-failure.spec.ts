import { expect, test } from "@playwright/test";

// A fresh test install starts at first-run onboarding; this spec only checks the read path.
test.beforeAll(async ({ playwright }) => {
  const base = `http://127.0.0.1:${process.env.PENNY_E2E_PORT ?? 3100}`;
  const api = await playwright.request.newContext({ baseURL: base });
  await api.put("/api/setup/onboarding", { data: { step: "complete" } });
  await api.dispose();
});

test("@p0 the app still renders when Safari enforces its storage quota", async ({ page }) => {
  await page.addInitScript(() => {
    const fail = () => {
      throw new DOMException("QuotaExceededError", "QuotaExceededError");
    };
    Storage.prototype.getItem = fail;
    Storage.prototype.setItem = fail;
    Storage.prototype.removeItem = fail;
  });

  await page.goto("/", { waitUntil: "load" });
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("main")).toBeVisible();
});
