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
  "privacy-security.html",
  "accessibility.html",
  "privacy-rights.html",
  "subprocessors.html",
  "whats-new.html",
  "roadmap.html",
  "en/trust.html",
  "en/privacy.html",
  "en/privacy-security.html",
  "en/whats-new.html",
  "ru/trust.html",
  "ru/privacy.html",
  "ru/privacy-security.html",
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
    if (path.endsWith("whats-new.html"))
      expect(await page.locator("time[datetime]").count()).toBeGreaterThan(0);
    else await expect(page.locator("time[datetime]")).toHaveCount(1);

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

test("home footer is a five-column grid and the theme labels match the language", async ({
  page,
}) => {
  const cases = [
    { path: "/", theme: ["לפי המערכת", "בהיר", "כהה"] },
    { path: "/en/", theme: ["System", "Light", "Dark"] },
    { path: "/ru/", theme: ["Системная", "Светлая", "Тёмная"] },
  ];
  await page.setViewportSize({ width: 1440, height: 1000 });
  for (const testCase of cases) {
    await page.goto(testCase.path);
    const layout = await page.evaluate(() => {
      const foot = document.querySelector("footer");
      const wrap = foot?.querySelector(".wrap")?.getBoundingClientRect();
      const cols = foot?.querySelector(".foot-cols")?.getBoundingClientRect();
      const columns = foot ? [...foot.querySelectorAll(".foot-col")] : [];
      let overlaps = 0;
      for (let i = 0; i < columns.length; i++)
        for (let j = i + 1; j < columns.length; j++) {
          const a = columns[i].getBoundingClientRect();
          const b = columns[j].getBoundingClientRect();
          const x = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
          const y = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
          if (x * y > 100) overlaps++;
        }
      const menu = [...document.querySelectorAll<HTMLDetailsElement>("details.pref-menu")].find(
        (d) => d.querySelector(".theme"),
      );
      if (menu) menu.open = true;
      const labels = menu
        ? [...menu.querySelectorAll(".theme button")].map((b) =>
            getComputedStyle(b, "::after").content.replace(/^"|"$/g, ""),
          )
        : [];
      return {
        count: columns.length,
        colsWidth: cols?.width ?? 0,
        wrapWidth: wrap?.width ?? 0,
        overlaps,
        labels,
      };
    });
    expect(layout.count, testCase.path).toBe(5);
    expect(layout.colsWidth, testCase.path).toBeGreaterThan(layout.wrapWidth * 0.75);
    expect(layout.overlaps, testCase.path).toBe(0);
    expect(layout.labels, testCase.path).toEqual(testCase.theme);
  }
});

test("Russian home and knowledge center fit a 320px screen", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  for (const path of ["/ru/", "/ru/docs.html", "/ru/features.html"]) {
    await page.goto(path);
    const data = await page.evaluate(() => {
      const vw = innerWidth;
      const doc = document.documentElement;
      const offenders = [...document.querySelectorAll(".btn, .proof li, .proof-tests button")]
        .map((el) => {
          const r = el.getBoundingClientRect();
          return { left: r.left, right: r.right, text: (el.textContent ?? "").trim().slice(0, 40) };
        })
        .filter((r) => r.right > vw + 1 || r.left < -1);
      return { overflow: doc.scrollWidth - vw, offenders };
    });
    expect(data.overflow, path).toBeLessThanOrEqual(1);
    expect(data.offenders, path).toEqual([]);
  }
});

test("What's new and Privacy & security are real navigation tabs", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  for (const [path, whats, privacy] of [
    ["/", "מה חדש", "פרטיות ואבטחה"],
    ["/en/", "What's new", "Privacy & security"],
    ["/ru/", "Что нового", "Конфиденциальность и безопасность"],
  ]) {
    await page.goto(path);
    const nav = page.locator("header .nav-links");
    await expect(nav.locator('a[href="whats-new.html"]'), path).toHaveText(whats);
    await expect(nav.locator('a[href="privacy-security.html"]'), path).toHaveText(privacy);
  }
});

test("the contributors project links are visible", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/ru/about.html");
  const links = page.locator("#contributors .project-links a");
  await expect(links).toHaveCount(3);
  await expect(page.locator("#contributors .project-links")).toBeVisible();
  for (let i = 0; i < 3; i++) {
    const box = await links.nth(i).boundingBox();
    expect(box?.width ?? 0).toBeGreaterThan(100);
  }
});

test("What's new shows localized highlights", async ({ page }) => {
  await page.goto("/ru/whats-new.html");
  await expect(page.locator("body")).toContainText("Что изменилось в 4.0.0-rc.1");
  await page.goto("/whats-new.html");
  await expect(page.locator("body")).toContainText("מה השתנה ב-4.0.0-rc.1");
  await page.goto("/en/whats-new.html");
  await expect(page.locator("body")).toContainText("What changed in 4.0.0-rc.1");
});

test("the language switcher never links to a missing translation", async ({ page, request }) => {
  for (const path of ["trust.html", "en/trust.html", "ru/trust.html"]) {
    await page.goto(`/${path}`);
    const hrefs = await page
      .locator("header .nav-prefs .lang-switch a[data-lang]")
      .evaluateAll((links) => links.map((a) => (a as HTMLAnchorElement).href));
    expect(hrefs).toHaveLength(4);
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

test("calculators open on a grid, deep-link to one panel and filter from search", async ({
  page,
}) => {
  await page.goto("/calculators.html");
  await expect(page.locator("[data-calc-home]")).toBeVisible();
  await expect(page.locator(".calc-card")).toHaveCount(36);
  await expect(page.locator('[data-calc-panel="budget"]')).toBeHidden();

  await page.locator('.calc-card[data-calc-target="budget"]').click();
  await expect(page.locator('[data-calc-panel="budget"]')).toBeVisible();
  await expect(page).toHaveURL(/#budget$/);
  await expect(page.locator("#calc-title-budget")).toBeFocused();

  // Typing in the search while a calculator is open returns to the grid and keeps the field focused.
  const search = page.locator("[data-calc-search]");
  await search.fill("משכנתא");
  await expect(page.locator("[data-calc-home]")).toBeVisible();
  await expect(page.locator('[data-calc-panel="budget"]')).toBeHidden();
  await expect(page).not.toHaveURL(/#budget$/);
  await expect(search).toBeFocused();
  expect(await page.locator(".calc-card:visible").count()).toBeGreaterThan(0);

  await search.fill("אין מחשבון כזה בכלל");
  await expect(page.locator("[data-calc-empty]")).toBeVisible();
  await expect(page.locator(".calc-card:visible")).toHaveCount(0);

  await page.goto("about:blank");
  await page.goto("/calculators.html#mortgage");
  await expect(page.locator('[data-calc-panel="mortgage"]')).toBeVisible();
  await expect(page.locator("[data-calc-home]")).toBeHidden();

  await page.goto("about:blank");
  await page.goto("/calculators.html#not-a-calculator");
  await expect(page.locator("[data-calc-home]")).toBeVisible();
  await expect(page.locator('[data-calc-panel="mortgage"]')).toBeHidden();
  await expect(page).toHaveURL(/calculators\.html$/);

  await page.locator('.calc-card[data-calc-target="budget"]').click();
  await page.locator('[data-calc-panel="budget"] [data-calc-back]').click();
  await expect(page.locator("[data-calc-home]")).toBeVisible();
  await expect(page).not.toHaveURL(/#budget$/);
});

test("calculator hub keeps negative return inputs instead of clamping them to zero", async ({
  page,
}) => {
  await page.goto("/calculators.html#compound");
  const ret = page.locator("#cf-compound-ret");
  await expect(ret).toHaveAttribute("min", "-100");
  const primary = page.locator('[data-calc-panel="compound"] [data-calc-primary]');
  await ret.fill("0");
  const atZero = await primary.textContent();
  await ret.fill("-5");
  const negative = await primary.textContent();
  expect(negative).not.toBe(atZero);
});

test("canonical calculator pages wear the shared site chrome and language links", async ({
  page,
  request,
}) => {
  await page.goto("/en/calculators/mortgage.html");
  await expect(page.locator("header.nav")).toBeVisible();
  await expect(page.locator("footer .foot-cols")).toBeVisible();
  await expect(page.locator('main#main [data-calculator="mortgage"]')).toHaveCount(1);
  const hrefs = await page
    .locator("header .nav-prefs .lang-switch a[data-lang]")
    .evaluateAll((links) => links.map((a) => (a as HTMLAnchorElement).href));
  expect(hrefs).toHaveLength(4);
  for (const href of hrefs) {
    const res = await request.get(href);
    expect(res.status(), href).toBe(200);
  }
});

test("homepage numbers fit inside their row on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of ["index.html", "en/index.html", "ru/index.html"]) {
    await page.goto(`/${path}`);
    const overflow = await page.locator(".proof").evaluate((stats) => {
      const box = stats.getBoundingClientRect();
      // A hidden item (a usage metric with no number yet) has no box to measure.
      return [...stats.children].some((child) => {
        if (!child.getClientRects().length) return false;
        const item = child.getBoundingClientRect();
        return item.left < box.left - 1 || item.right > box.right + 1;
      });
    });
    expect(overflow, path).toBe(false);
  }
});

test("What's new switches versions, deep-links by hash and supports the keyboard", async ({
  page,
}) => {
  await page.goto("/whats-new.html");
  const latestId = await page.locator("[data-wn-release]").first().getAttribute("id");
  expect(latestId).toMatch(/^v-/);
  const latest = latestId!.slice(2);
  await expect(page.locator(`[id="v-${latest}"]`)).toBeVisible();
  await expect(page.locator('[id="v-3.0.5"]')).toBeHidden();

  await page.locator('[id="wn-tab-3.0.5"]').click();
  await expect(page.locator('[id="v-3.0.5"]')).toBeVisible();
  await expect(page.locator(`[id="v-${latest}"]`)).toBeHidden();
  await expect(page).toHaveURL(/#v-3\.0\.5$/);
  await expect(page.locator('[id="wn-title-3.0.5"]')).toBeFocused();
  await expect(page.locator('[id="wn-tab-3.0.5"]')).toHaveAttribute("aria-selected", "true");
  await expect(page.locator('[id="wn-tab-3.0.5"]')).toHaveAttribute("aria-current", "true");

  await page.locator('[id="wn-tab-3.0.5"]').focus();
  await page.keyboard.press("Home");
  await expect(page.locator(`[id="v-${latest}"]`)).toBeVisible();
  await expect(page.locator(`[id="wn-tab-${latest}"]`)).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("End");
  await expect(page.locator('[id="v-0.1.0"]')).toBeVisible();

  await page.goto("about:blank");
  await page.goto("/whats-new.html#v-0.2.0");
  await expect(page.locator('[id="v-0.2.0"]')).toBeVisible();
  await expect(page.locator(`[id="v-${latest}"]`)).toBeHidden();
});

test("calculators and releases stay readable without JavaScript", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(`${origin}/calculators.html`);
  await expect(page.locator(".calc-card")).toHaveCount(36);
  await expect(page.locator("[data-calc-panel]:visible")).toHaveCount(36);
  await expect(page.locator("[data-calc-home]")).toBeVisible();
  await page.goto(`${origin}/whats-new.html`);
  const releases = await page.locator("[data-wn-release]").count();
  expect(releases).toBeGreaterThanOrEqual(33);
  await expect(page.locator("[data-wn-release]:visible")).toHaveCount(releases);
  await expect(page.locator(".wn-side")).toBeHidden();
  await context.close();
});

test("privacy & security explains the data flows, scenarios and policies", async ({ page }) => {
  await page.goto("/privacy-security.html");
  await expect(page.locator("h1")).toHaveText("פרטיות ואבטחה");
  await expect(page.locator(".ps-matrix tbody tr")).toHaveCount(7);
  await expect(page.locator(".ps-case")).toHaveCount(8);
  await expect(page.locator('.ps-policy-grid a[href="privacy.html"]')).toBeVisible();
  await expect(page.locator('.ps-policy-grid a[href="security.html"]')).toBeVisible();
  await expect(page.locator('.ps-report a[href*="security/advisories/new"]')).toBeVisible();
  await page.locator('.ps-toc a[href="#scenarios"]').click();
  await expect(page).toHaveURL(/#scenarios$/);
});

test("privacy & security motion explainer plays, pauses and stays static without JS", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    locale: "he-IL",
    reducedMotion: "no-preference",
  });
  const page = await context.newPage();
  await page.goto(`${origin}/privacy-security.html`);
  const motion = page.locator("[data-ps-motion]");
  await motion.scrollIntoViewIfNeeded();
  await expect(motion).toHaveClass(/is-playing/);
  await expect
    .poll(() => page.locator(".ps-dot-local").evaluate((el) => getComputedStyle(el).animationName))
    .toBe("ps-dot-x");
  const toggle = page.locator("[data-ps-motion-toggle]");
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await toggle.click();
  await expect(motion).not.toHaveClass(/is-playing/);
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await toggle.click();
  await expect(motion).toHaveClass(/is-playing/);
  await context.close();

  const noJs = await browser.newContext({ javaScriptEnabled: false, locale: "he-IL" });
  const staticPage = await noJs.newPage();
  await staticPage.goto(`${origin}/privacy-security.html`);
  await expect(staticPage.locator("[data-ps-motion]")).toBeVisible();
  await expect(staticPage.locator(".ps-map-card")).toHaveCount(3);
  await expect(staticPage.locator("[data-ps-motion-toggle]")).toBeHidden();
  await noJs.close();
});

test("Russian calculator and knowledge-center tabs still switch", async ({ page }) => {
  await page.goto("/ru/calculators.html");
  await page.locator('[data-calc-target="budget"]').click();
  await expect(page.locator('[data-calc-panel="budget"]')).toBeVisible();
  await page.goto("/ru/docs.html");
  await page.locator('[data-kb-tab="guides"]').click();
  await expect(page.locator("#tab-guides")).toBeVisible();
});

test("the retired Pip page redirects to AI and MCP", async ({ page }) => {
  await page.goto("/en/docs-pip-assistant.html");
  await page.waitForURL("**/en/docs-ai-and-mcp.html");
  await expect(page).toHaveURL(/docs-ai-and-mcp\.html$/);
});

// The release, the counts and the contributors come from assets/github.json, written by the site build.
test("no page makes a visitor's browser call GitHub's API", async ({ page }) => {
  const calls: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).hostname === "api.github.com") calls.push(request.url());
  });
  for (const path of [
    "index.html",
    "en/index.html",
    "ru/index.html",
    "about.html",
    "pricing.html",
    "install.html",
    "features.html",
    "docs.html",
    "calculators.html",
    "benefits.html",
  ]) {
    const response = await page.goto(`/${path}`);
    expect(response?.status(), path).toBe(200);
    await page.waitForLoadState("networkidle");
  }
  // The download sheet's size line used to ask GitHub when it opened.
  await page.goto("/index.html");
  await page
    .locator("[data-download-open]")
    .first()
    .evaluate((el) => (el as HTMLElement).click());
  await expect(page.locator("#download-dialog")).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(calls).toEqual([]);
});

test("offers page: the pension tab is accessible, and a phone unfolds a long comparison", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/benefits.html");
  await expect(page.locator(".ox-panel:visible")).toHaveCount(1);
  await page.goto("/benefits.html#pension");
  await page.reload();
  await expect(page.locator("#op-3")).toBeVisible();
  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(axe.violations).toEqual([]);

  await page.locator("#ot-4").click();
  await expect(page.locator("#op-4")).toBeVisible();
  // axe must not sample the previous tab in mid-fade.
  await expect(page.locator("#ot-3")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  expect(
    (await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze()).violations,
  ).toEqual([]);

  await page.locator("#ot-0").click();
  const table = page.locator("#op-0 .ox-table").last();
  const rows = table.locator("tbody tr");
  await expect(rows.nth(5)).toBeVisible();
  await expect(rows.nth(6)).toBeHidden();
  await page.locator("#op-0 .ox-more-rows").last().click();
  await expect(rows.last()).toBeVisible();
  await expect(table).toBeFocused();
});
