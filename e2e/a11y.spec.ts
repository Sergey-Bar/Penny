import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { RELEASE_ROUTES } from "./fixtures/release-routes";
import { resetHousehold } from "./fixtures/reset";

// L4 accessibility sweep in a real browser. Colour contrast is covered by
// tests/theme-contrast.test.ts against the token pairs, because axe needs painted layout and the
// app switches themes through next-themes. Every other serious or critical rule runs here.

// The empty test install would otherwise start at first-run onboarding instead of the route under test.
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

for (const theme of ["light", "dark"] as const) {
  test.describe(`a11y ${theme}`, () => {
    test.use({ colorScheme: theme });

    for (const route of RELEASE_ROUTES) {
      test(`${route} has no serious or critical violations`, async ({ page }) => {
        const response = await page.goto(route);
        expect(response?.status(), `${route} must render, not redirect to an error page`).toBe(200);
        await page.getByRole("heading", { level: 1 }).waitFor();
        // Wait for data and hydration instead of a fixed pause: no busy card or skeleton may remain.
        await expect
          .poll(() => page.locator('[aria-busy="true"], [data-slot="skeleton"]').count(), {
            timeout: 15_000,
          })
          .toBe(0);
        // A switch gets its label when the page hydrates, which WebKit does later than the first paint. One that
        // never gets a name still fails here.
        await expect(
          page.locator('[data-slot="switch"]:not([aria-labelledby], [aria-label])'),
        ).toHaveCount(0);
        // Two frames let the committed client tree paint before axe reads it.
        await page.evaluate(
          () =>
            new Promise<void>((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
            ),
        );

        const results = await new AxeBuilder({ page }).disableRules(["color-contrast"]).analyze();
        const blocking = results.violations.filter((violation) =>
          ["serious", "critical"].includes(violation.impact ?? ""),
        );

        expect(
          blocking.map(
            (violation) =>
              `${violation.id}: ${violation.help} ${violation.nodes
                .map((node) => node.html)
                .join(" | ")}`,
          ),
          `axe violations on ${route} (${theme})`,
        ).toEqual([]);
      });
    }
  });
}

test.describe("keyboard contract", () => {
  test("the first Tab reaches a visible control and Escape closes a dialog", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("heading", { level: 1 }).waitFor();
    let focused = "BODY";
    for (let i = 0; i < 3 && focused === "BODY"; i++) {
      await page.keyboard.press("Tab");
      focused = await page.evaluate(() => document.activeElement?.tagName ?? "");
    }
    expect(focused).not.toBe("BODY");

    await page.goto("/transactions?add=1");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });

  test("a goal opens from the keyboard, edits and returns focus on Escape", async ({ page }) => {
    const base = `http://127.0.0.1:${process.env.PENNY_E2E_PORT ?? 3100}`;
    const categories = await page.request.get(`${base}/api/categories?kind=expense&leavesOnly=1`);
    let list = (await categories.json()) as { id: number }[];
    if (list.length === 0) {
      const created = await page.request.post(`${base}/api/categories`, {
        headers: { origin: base },
        data: { name: "E2E Keyboard", kind: "expense" },
      });
      expect(created.ok(), await created.text()).toBe(true);
      list = [await created.json()];
    }
    expect(list.length).toBeGreaterThan(0);
    const seeded = await page.request.put(`${base}/api/budgets`, {
      headers: { origin: base },
      data: { categoryId: list[0].id, amount: 500 },
    });
    expect(seeded.ok(), await seeded.text()).toBe(true);

    await page.goto("/budget/goals");
    await page.getByRole("heading", { level: 1 }).waitFor();
    const trigger = page.getByRole("button", { name: /עריכת היעד של/ }).first();
    await trigger.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();

    await page.keyboard.press("Tab");
    await page.keyboard.type("600");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(1);
  });

  test("the add-transaction dialog returns focus to its trigger", async ({ page }) => {
    await page.goto("/transactions");
    await page.getByRole("heading", { level: 1 }).waitFor();
    const trigger = page.getByRole("button", { name: "הוספת תנועה" });
    await trigger.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();

    await page.keyboard.press("Tab");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });
});

test.describe("RTL and LTR on the five main screens", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  for (const locale of ["he", "en"] as const) {
    test(`${locale} keeps the five screens inside the viewport`, async ({ page, context }) => {
      const base = `http://127.0.0.1:${process.env.PENNY_E2E_PORT ?? 3100}`;
      await context.addCookies([{ name: "NEXT_LOCALE", value: locale, url: base }]);
      for (const route of ["/", "/transactions", "/budget", "/investments", "/calculators"]) {
        await page.goto(route);
        await page.getByRole("heading", { level: 1 }).waitFor();
        await expect(page.locator("html")).toHaveAttribute("dir", locale === "he" ? "rtl" : "ltr");
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow, `${locale} ${route} sideways overflow`).toBeLessThanOrEqual(1);
      }
    });
  }
});

test.describe("200% zoom on a desktop", () => {
  // A 1280px window at 200% zoom has a 640px CSS viewport; this catches the reflow the 375px phone
  // test cannot.
  test.use({ viewport: { width: 640, height: 450 } });

  for (const route of RELEASE_ROUTES) {
    test(`${route} reflows without a sideways page scroll`, async ({ page }) => {
      const response = await page.goto(route);
      expect(response?.status(), `${route} must render`).toBe(200);
      await page.getByRole("heading", { level: 1 }).waitFor();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `${route} sideways overflow at 200%`).toBeLessThanOrEqual(1);
    });
  }
});
