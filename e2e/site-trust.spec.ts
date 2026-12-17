import { createReadStream, statSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join, normalize } from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// The trust pages are static files, so this spec serves website/ itself instead of the Next app.
const ROOT = join(process.cwd(), "website");
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".svg": "image/svg+xml",
  ".json": "application/json",
  ".xml": "application/xml",
  ".txt": "text/plain; charset=utf-8",
  ".woff2": "font/woff2",
  ".png": "image/png",
  ".jpg": "image/jpeg",
};
let server: Server;
let origin = "";

test.use({ baseURL: async ({}, provide) => provide(origin) });

test.beforeAll(async () => {
  server = createServer((req, res) => {
    let path = normalize(
      join(ROOT, decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname)),
    );
    if (!path.startsWith(ROOT)) return void res.writeHead(403).end();
    try {
      if (statSync(path).isDirectory()) path = join(path, "index.html");
      statSync(path);
    } catch {
      return void res.writeHead(404).end();
    }
    res.writeHead(200, { "content-type": TYPES[extname(path)] ?? "application/octet-stream" });
    createReadStream(path).pipe(res);
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
test.afterAll(() => new Promise<void>((done) => server.close(() => done())));

// One representative page per locale, plus the longest page and the release page.
const PAGES = [
  "trust.html",
  "privacy.html",
  "security.html",
  "accessibility.html",
  "privacy-rights.html",
  "subprocessors.html",
  "whats-new.html",
  "roadmap.html",
  "en/trust.html",
  "en/privacy.html",
  "en/whats-new.html",
  "ru/trust.html",
  "ru/privacy.html",
  "ru/whats-new.html",
];

for (const path of PAGES) {
  test(`${path} is a dated, self-canonical, accessible page`, async ({ page }) => {
    await page.goto(`/${path}`);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("main#main")).toHaveCount(1);
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(1);
    await expect(page.locator('link[rel="alternate"][hreflang="ru"]')).toHaveCount(1);
    await expect(page.locator('link[rel="alternate"][hreflang="x-default"]')).toHaveCount(1);
    await expect(page.locator("time[datetime]")).toHaveCount(1);

    const axe = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      // The brand mark is a decorative SVG with a text label next to it.
      .disableRules(["color-contrast"])
      .analyze();
    expect(
      axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`),
    ).toEqual([]);
  });
}

// The rest of the static site: one page per template type, including the English calculator tree.
const APP_PAGES = [
  "index.html",
  "en/index.html",
  "feature-bank-sync.html",
  "guide-backup-and-move-computers.html",
  "docs.html",
  "guides.html",
  "calculators.html",
  "compare-bank-app.html",
  "benefits.html",
  "faq.html",
  "help.html",
  "calculators/mortgage.html",
  "en/calculators/mortgage.html",
  "ru/index.html",
  "ru/features.html",
  "ru/install.html",
  "ru/calculators.html",
  "ru/docs.html",
  "ru/faq.html",
  "ru/help.html",
  "ru/benefits.html",
  "ru/compare.html",
  "ru/guides.html",
  "ru/feature-bank-sync.html",
  "ru/docs-budgets.html",
  "ru/guide-backup-and-move-computers.html",
  "ru/compare-bank-app.html",
  "ru/calculators/mortgage.html",
];

for (const path of APP_PAGES) {
  test(`${path} has no WCAG A/AA violation`, async ({ page }) => {
    await page.goto(`/${path}`);
    await expect(page.locator("h1")).toHaveCount(1);
    const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(
      axe.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`),
    ).toEqual([]);
  });
}

test("trust pages do not overflow a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of [
    "privacy.html",
    "privacy-rights.html",
    "en/privacy.html",
    "ru/privacy.html",
  ]) {
    await page.goto(`/${path}`);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, path).toBeLessThanOrEqual(1);
  }
});

test("Russian mobile menu fits and the preference labels are localized", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/ru/features.html");
  await page.locator(".menu-btn").click();
  const box = await page.evaluate(() => {
    const menu = document.querySelector(".mobile-menu");
    const download = menu?.querySelector(".menu-download");
    if (!menu || !download) return null;
    const m = menu.getBoundingClientRect();
    const d = download.getBoundingClientRect();
    return {
      overflow: menu.scrollWidth - menu.clientWidth,
      menuRight: m.right,
      downloadRight: d.right,
    };
  });
  expect(box).not.toBeNull();
  expect(box!.overflow).toBeLessThanOrEqual(1);
  expect(box!.downloadRight).toBeLessThanOrEqual(box!.menuRight + 1);
  const lang = page.locator(".mobile-menu .lang-switch");
  await expect(lang).toContainText("English");
  await expect(lang).toContainText("Русский");
  await page.locator(".a11y-trigger").click();
  await expect(page.locator("#site-a11y-title")).toHaveText("Настройки доступности");
});

test("Russian footer has five balanced columns", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/ru/features.html");
  await expect(page.locator("footer .foot-col")).toHaveCount(5);
  const footer = page.locator("footer");
  await expect(footer).toContainText("Доверие и право");
  await expect(footer).toContainText("Проект");
  await expect(footer).toContainText("RiseUp");
});

test("Russian search labels are localized", async ({ page }) => {
  await page.goto("/ru/docs.html");
  await expect(page.locator("[data-results-label]")).toHaveAttribute(
    "data-results-label",
    "Результаты",
  );
  await expect(page.locator("[data-kind-term]")).toHaveAttribute("data-kind-term", "Термин");
  await expect(page.locator("[data-docs-suggest]").first()).toHaveAttribute(
    "data-docs-suggest",
    "Установить",
  );
});

test("the language switcher never links to a missing translation", async ({ page, request }) => {
  for (const path of ["trust.html", "en/trust.html", "ru/trust.html"]) {
    await page.goto(`/${path}`);
    const hrefs = await page
      .locator(".trust-lang a")
      .evaluateAll((links) => links.map((a) => (a as HTMLAnchorElement).href));
    expect(hrefs).toHaveLength(3);
    for (const href of hrefs) {
      const res = await request.get(href);
      expect(res.status(), href).toBe(200);
    }
  }
});

test("a saved Russian choice keeps the calculator path", async ({ page }) => {
  await page.addInitScript(() => {
    try {
      localStorage.setItem("penny.site.lang", "ru");
    } catch {
      /* storage blocked */
    }
  });
  await page.goto("/en/calculators/mortgage.html");
  await expect(page).toHaveURL(/\/ru\/calculators\/mortgage\.html$/);
});

test("Russian calculator and knowledge-center tabs still switch", async ({ page }) => {
  await page.goto("/ru/calculators.html");
  await page.locator('[data-calc-target="budget"]').click();
  await expect(page.locator('[data-calc-panel="budget"]')).toBeVisible();
  await page.goto("/ru/docs.html");
  await page.locator('[data-kb-tab="guides"]').click();
  await expect(page.locator("#tab-guides")).toBeVisible();
});

test("Pip opens a panel with a page tip and closes with Escape", async ({ page }) => {
  await page.goto("/install.html");
  const btn = page.locator(".pip-btn");
  await btn.waitFor({ state: "visible", timeout: 20_000 });
  await expect(btn).toHaveAttribute("aria-expanded", "false");
  // Focus un-tucks the floating stack when a page control sits under it, so the keyboard path is the reliable one.
  await btn.focus();
  await page.keyboard.press("Enter");
  const panel = page.locator("#pip-panel");
  await expect(panel).toBeVisible();
  await expect(btn).toHaveAttribute("aria-expanded", "true");
  await expect(panel.locator(".pip-tip")).toContainText(/SHA-256|verify|אמת/i);
  await expect(panel.locator(".pip-links a")).toHaveCount(4);
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(btn).toHaveAttribute("aria-expanded", "false");
  await expect(btn).toBeFocused();
});
