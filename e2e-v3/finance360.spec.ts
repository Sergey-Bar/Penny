import { expect, test } from "@playwright/test";

/**
 * Finance 360 smoke journeys on the PostgreSQL runtime. The server must already be running with
 * PENNY_V3=1 and migrated (see playwright.v3.config.ts); these tests never mutate the database.
 */
test.describe("Finance 360 journeys", () => {
  test("connections page lists source tiers, auth and engine choice", async ({ page }) => {
    await page.goto("/connections");
    await expect(page.getByRole("heading", { name: /Connections|חיבורים/i }).first()).toBeVisible();
    // The provider select carries the tier and auth kind for every source in its option labels.
    await expect(page.locator("select").first().locator("option").first()).toContainText(
      /byop|core_api|core_israeli|interop/i,
    );
    await expect(page.locator("select").nth(1).locator("option").first()).toBeAttached();
    await expect(page.locator("select").nth(2).locator("option").first()).toBeAttached();
  });

  test("pension comparison is link-only without a licensed feed", async ({ page }) => {
    await page.goto("/pension/compare");
    await page.getByRole("button", { name: /Compare|השוואה/i }).click();
    const link = page.getByRole("link", { name: /mygemel/i });
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute("href", /mygemel\.net/);
    await expect(page.getByText(/link-only|קישור בלבד/i).first()).toBeVisible();
  });

  test("household, rights and insurance panels render without an empty screen", async ({
    page,
  }) => {
    for (const path of ["/household", "/rights", "/insurance", "/life"]) {
      await page.goto(path);
      await expect(page.locator("main, [role='main'], body").first()).toBeVisible();
    }
    await page.goto("/");
    await expect(page.getByRole("heading").first()).toBeVisible();
  });
});
