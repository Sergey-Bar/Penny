import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const LEGACY_API = /^\/api\/(home|settings|suggestions|usage|preferences)(\/|$)/;

test("root redirects to /v3 and the shell exposes only v3 navigation", async ({
  page,
  isMobile,
}) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/v3$/);
  await expect(page.locator("header")).toContainText("Penny");
  if (isMobile) await page.getByRole("button", { name: "פתיחת הניווט" }).click();
  const nav = page
    .getByRole("navigation", { name: "ניווט Penny v3" })
    .filter({ visible: true })
    .first();
  await expect(nav).toBeVisible();
  const links = await nav
    .locator("a")
    .evaluateAll((anchors) => anchors.map((anchor) => anchor.getAttribute("href") ?? ""));
  expect(links.length).toBeGreaterThanOrEqual(15);
  expect(links.every((href) => href.startsWith("/v3"))).toBe(true);
  expect(links).toContain("/v3/settings");
  // No legacy "back" control inside the v3 shell.
  await expect(
    page.getByRole("link", { name: /Back to the current app|חזרה לאפליקציה/ }),
  ).toHaveCount(0);
  const current = nav.locator('a[aria-current="page"]');
  await expect(current).toHaveCount(1);
  await expect(current).toHaveAttribute("href", "/v3");
});

test("mobile navigation opens the sheet and marks the active page", async ({ page, isMobile }) => {
  test.skip(!isMobile, "mobile-only menu");
  await page.goto("/v3");
  await page.getByRole("button", { name: "פתיחת הניווט" }).click();
  const sheetNav = page.getByRole("navigation", { name: "ניווט Penny v3" }).last();
  await expect(sheetNav).toBeVisible();
  await expect(sheetNav.locator('a[aria-current="page"]')).toHaveAttribute("href", "/v3");
  await sheetNav.getByRole("link", { name: "כסף" }).click();
  await expect(page).toHaveURL(/\/v3\/money$/);
  await expect(page.locator('a[aria-current="page"]:visible').first()).toHaveAttribute(
    "href",
    "/v3/money",
  );
});

test("v3 pages never call legacy SQLite settings/home/usage endpoints", async ({ page }) => {
  const legacyCalls: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.origin === new URL(page.url() || "http://127.0.0.1:3210").origin) {
      if (LEGACY_API.test(url.pathname)) legacyCalls.push(`${request.method()} ${url.pathname}`);
    }
  });
  for (const path of [
    "/v3",
    "/v3/money",
    "/v3/settings",
    "/v3/data",
    "/v3/sync",
    "/v3/import",
    "/v3/pair",
    "/v3/planning",
  ]) {
    await page.goto(path, { waitUntil: "domcontentloaded" });
    await page.waitForLoadState("networkidle").catch(() => undefined);
    await expect(page.locator("main#main-content")).toBeVisible();
  }
  expect(legacyCalls).toEqual([]);
});

test("settings uses v3 store-independent endpoints and persists language/theme", async ({
  page,
}) => {
  const calls: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith("/api/")) calls.push(path);
  });
  await page.goto("/v3/settings");
  await expect(page.getByText("שפה ומראה")).toBeVisible();
  await expect(page.locator("#v3-language")).toHaveValue("he");
  await expect(page.getByRole("heading", { name: "ספירת שימוש" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "גרסאות חדשות" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(calls).toContain("/api/v3/usage");
  expect(calls).toContain("/api/v3/update");
  expect(calls.filter((path) => path === "/api/usage" || path === "/api/update")).toEqual([]);

  await page.locator("#v3-language").selectOption("en");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();

  const darkBefore = await page.evaluate(
    () => document.documentElement.dataset.theme ?? document.documentElement.className,
  );
  const themeButton = page.getByRole("button", { name: /Switch to (dark|light) theme/ }).first();
  await themeButton.click();
  const darkAfter = await page.evaluate(
    () => document.documentElement.dataset.theme ?? document.documentElement.className,
  );
  expect(darkAfter).not.toBe(darkBefore);
  await page.reload();
  const darkReloaded = await page.evaluate(
    () => document.documentElement.dataset.theme ?? document.documentElement.className,
  );
  expect(darkReloaded).toBe(darkAfter);
});

test("data page shows encrypted backup and restore for the admin", async ({ page }) => {
  await page.goto("/v3/data");
  await expect(page.getByRole("heading", { name: "גיבוי PostgreSQL מוצפן" })).toBeVisible();
  await expect(page.getByText("data/backups/v3", { exact: false }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "שחזור מגיבוי" })).toBeVisible();
  await expect(page.getByLabel("סיסמת הגיבוי").first()).toBeVisible();
  const list = await page.request.get("/api/v3/backup");
  expect(list.ok()).toBe(true);
  const body = (await list.json()) as { format: string; version: number };
  expect(body).toMatchObject({ format: "penny-v3-postgres-backup", version: 3 });
});

test("import and pair screens explain the v3 flow without legacy bank sync", async ({ page }) => {
  await page.goto("/v3/import");
  await expect(page.getByRole("heading", { name: "ייבוא והעברה" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "ייבוא דף חשבון מ-CSV" })).toBeVisible();
  await expect(page.getByText("v3:db:etl")).toBeVisible();
  await page.goto("/v3/pair");
  await expect(page.getByRole("heading", { name: "הצמדת מכשיר" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "יצירת טוקן הצמדה" })).toBeVisible();
});

test("v3 pages have no serious or critical axe violations", async ({ page }) => {
  for (const path of ["/v3", "/v3/settings", "/v3/data"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    const serious = results.violations.filter((v) =>
      ["serious", "critical"].includes(v.impact ?? ""),
    );
    expect(
      serious.map((v) => ({ id: v.id, nodes: v.nodes.slice(0, 3).map((n) => n.target) })),
      path,
    ).toEqual([]);
  }
});
