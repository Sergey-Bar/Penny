import { expect, test } from "@playwright/test";

test.beforeAll(async ({ playwright }) => {
  const base = `http://127.0.0.1:${process.env.PENNY_E2E_PORT ?? 3100}`;
  const api = await playwright.request.newContext({
    baseURL: base,
    extraHTTPHeaders: { origin: base },
  });
  await api.put("/api/setup/onboarding", { data: { step: "complete" } });
  await api.dispose();
});

test.describe("benefits", () => {
  test("@p0 shows the catalogue, disclosure and the All filter", async ({ page }) => {
    await page.goto("/benefits");
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    await expect(page.getByText(/שותפים|affiliate/i).first()).toBeVisible();

    const filters = page.getByRole("group", { name: /סינון הטבות|filter benefits/i });
    await filters.getByRole("button").nth(1).click();
    await expect(page.getByRole("article").first()).toBeVisible();

    const cta = page.getByRole("link", { name: /לאתר השותף|open the partner site/i }).first();
    await expect(cta).toHaveAttribute("target", "_blank");
    await expect(cta).toHaveAttribute("rel", /sponsored/);
    await expect(cta).toHaveAttribute("rel", /noopener/);
  });

  test("does not scroll sideways at 375px", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/benefits?filter=all");
    await page.getByRole("heading", { level: 1 }).waitFor();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
  });

  test("turning personalized matching off hides matches but keeps the catalogue", async ({
    page,
  }) => {
    await page.goto("/settings/general");
    const toggle = page.getByRole("switch", {
      name: /התאמות אישיות|personalized matches/i,
    });
    await expect(toggle).toBeVisible();
    async function setToggle(on: boolean) {
      if ((await toggle.getAttribute("aria-checked")) === String(on)) return;
      const saved = page.waitForResponse(
        (response) =>
          response.url().includes("/api/settings") && response.request().method() === "PUT",
      );
      await toggle.click();
      await saved;
    }
    await setToggle(true);
    await setToggle(false);

    await page.goto("/benefits?filter=forYou");
    await expect(
      page.getByText(/התאמות אישיות כבויות|personalized matching is off/i),
    ).toBeVisible();
    await page
      .getByRole("button", { name: /הכול|all/i })
      .first()
      .click();
    await expect(page.getByRole("article").first()).toBeVisible();

    await page.goto("/settings/general");
    await setToggle(true);
  });

  test("loads without browser console errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(`console: ${message.text()}`);
    });
    page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
    await page.goto("/benefits?filter=all");
    await page.getByRole("heading", { level: 1 }).waitFor();
    await page.waitForLoadState("networkidle");
    expect(errors).toEqual([]);
  });
});
