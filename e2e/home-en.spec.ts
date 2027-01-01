import { createReadStream, statSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join, normalize } from "node:path";
import { expect, test, type Page } from "@playwright/test";

// The English homepage (website/en/index.html): the key behaviours of home.spec.ts, left to right.
// Runs in the "chromium-en" project (locale en-US) of playwright.home.config.ts.
const ROOT = join(process.cwd(), "website");
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".woff2": "font/woff2",
  ".json": "application/json",
};
const PAGE = "/en/";
const DEMO_URL = "https://penny-demo-wdzc.onrender.com/";
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
let server: Server;
let origin = "";
// On the context, so pages a test opens itself are hermetic too; a test's own page.route still wins.
test.beforeEach(async ({ context }) => {
  await context.route(
    (url) => url.hostname !== "127.0.0.1",
    (route) => route.abort(),
  );
  await context.route("https://avatars.githubusercontent.com/**", (route) =>
    route.fulfill({ contentType: "image/png", body: PNG }),
  );
});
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

test("the English page is English, left to right, and its language switch links the Hebrew homepage", async ({
  page,
}) => {
  await page.goto(PAGE);
  await expect(page).toHaveURL(/\/en\/$/); // lang.js does not bounce an English visitor
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  const body = await page.locator("body").innerText();
  // Only the language switch speaks Hebrew.
  expect(body.replace(/עברית/g, "")).not.toMatch(/[֐-׿]/);
  for (const a of await page.locator('[data-lang-control] a[data-lang="he"]').all())
    await expect(a).toHaveAttribute("href", "../");
  for (const a of await page.locator('[data-lang-control] a[data-lang="en"]').all())
    await expect(a).toHaveAttribute("href", "./");
});

for (const width of [375, 1440]) {
  test(`no page wider than viewport (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(PAGE);
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 600) {
        scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 30));
      }
    });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    ).toBeLessThanOrEqual(0);
    // The banks slide in from the sides, and the budget bars fill inside their tracks.
    const INTENTIONAL = ".sr, .stage h1 *, .tiles *, .p-left i";
    const out = await page.evaluate(
      (skip) =>
        [...document.querySelectorAll("main *, footer *")]
          .filter(
            (el) =>
              !el.closest(skip) &&
              !el.closest("dialog") &&
              !(el.closest("details:not([open])") && !el.closest("summary")) &&
              el.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
          )
          .map((el) => ({ el, r: el.getBoundingClientRect() }))
          .filter(
            ({ r }) => r.width > 0 && r.height > 0 && (r.left < -1 || r.right > innerWidth + 1),
          )
          .map(
            ({ el, r }) =>
              `${el.tagName}.${el.getAttribute("class") ?? ""} [${Math.round(r.left)}, ${Math.round(r.right)}]`,
          ),
      INTENTIONAL,
    );
    expect(out).toEqual([]);
  });
}

test("the hero offers the download and the live demo, and motion rests when asked", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(PAGE);
  await expect(page.locator("#top .btn-primary")).toHaveText("Free download");
  await expect(page.locator("#top .cta-sub a")).toHaveAttribute("href", DEMO_URL);
  await expect(page.locator("#top .motion")).toHaveAttribute("aria-pressed", "true");
});

// The scenes are one file for both directions: the first half of the headline leaves towards the reading start.
test("the headline parts the English way", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(PAGE);
  await page.evaluate(() => scrollTo({ top: innerHeight * 0.5, behavior: "instant" }));
  await expect
    .poll(() =>
      page.locator("#top .wa").evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).e),
    )
    .toBeLessThan(-20);
});

const PRODUCT_SHOTS = "main img[src*='shots/'], main source[srcset*='shots/']";
const shotUrls = (page: Page) =>
  page
    .locator(PRODUCT_SHOTS)
    .evaluateAll((els) =>
      els.map((el) => el.getAttribute(el.matches("source") ? "srcset" : "src") ?? ""),
    );
for (const colorScheme of ["light", "dark"] as const) {
  test(`screenshots are the English ones and follow theme (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto(PAGE);
    await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
    const urls = await shotUrls(page);
    expect(urls.length).toBe(2);
    for (const url of urls) {
      expect(url, url).toMatch(/^\.\.\/assets\/shots\/en\//);
      if (colorScheme === "dark") expect(url, url).toContain("/dark/");
      else expect(url, url).not.toContain("/dark/");
    }
    for (const url of urls)
      expect((await page.request.get(new URL(url, page.url()).href)).ok(), url).toBe(true);
  });
}

test("usage numbers are baked and survive a GitHub failure", async ({ page }) => {
  await page.route("**/assets/github.json", (route) => route.abort());
  await page.goto(PAGE);
  await page.waitForLoadState("networkidle");
  const usage = page.locator('.proof [data-usage="households30d"]');
  await expect(usage).toHaveText(/^(\d[\d,]*|no data yet)$/);
  // A metric with no number yet is hidden, never shown as a placeholder.
  for (const el of await page.locator("[data-usage]").all()) {
    const early = (await el.getAttribute("data-early")) !== null;
    await expect(el).toBeVisible({ visible: !early });
  }
});

test("nav is minimal and keeps every link of the English index header", async ({
  page,
  context,
}) => {
  const index = await context.newPage();
  await index.goto("/en/index.html");
  const original = await index
    .locator("header.nav a[href]")
    .evaluateAll((els) => [...new Set(els.map((a) => a.getAttribute("href")))]);
  await index.close();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(PAGE);
  await expect(page.locator(".nav-links > li > a, .nav-links > li > details > summary")).toHaveText(
    ["Features", "Offers", "Knowledge", "Calculators", "What's new", "Privacy & security"],
  );
  const { centre, bar } = await page.evaluate(() => {
    const r = document.querySelector(".nav-links")!.getBoundingClientRect();
    const b = document.querySelector(".nav-bar")!.getBoundingClientRect();
    return { centre: r.left + r.width / 2, bar: b.left + b.width / 2 };
  });
  expect(Math.abs(centre - bar)).toBeLessThan(2);
  const hrefs = await page
    .locator("[href]")
    .evaluateAll((els) => els.map((a) => a.getAttribute("href")));
  // Download lives in the hero and the sheet, not in the bar.
  for (const href of original) expect(hrefs, `nav link ${href}`).toContain(href);
  await expect(
    page.locator(".nav-bar [data-download-open], .nav-bar a[href*='vercel']"),
  ).toHaveCount(0);
});

test("the download sheet leads with the Windows installer, in English", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(PAGE);
  await page.waitForLoadState("networkidle");
  await page.locator("#top [data-download-open]").click();
  const dialog = page.locator("#download-dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.locator("#download-title")).toHaveText("Download Penny");
  const options = dialog.locator(".download-option");
  await expect(options).toHaveCount(3);
  await expect(options.nth(0)).toHaveAttribute("data-os", "win");
  await expect(options.nth(0)).toHaveAttribute("data-download-file", "win");
  await expect(options.nth(0)).toHaveAttribute(
    "href",
    "https://github.com/Sergey-Bar/Penny/releases/tag/installer-v1",
  );
  await expect(options.nth(0)).toContainText("Windows");
  await expect(dialog.locator('.download-options [data-os="mac"]')).toHaveCount(0);
});

test("the download sheet offers only Windows and Linux, never a macOS build", async ({ page }) => {
  await page.goto(PAGE);
  await page.waitForLoadState("networkidle");
  await page.locator("#top [data-download-open]").click();
  const options = page.locator("#download-dialog .download-option");
  await expect(options).toHaveCount(3);
  await expect(page.locator('#download-dialog .download-option[data-os="mac"]')).toHaveCount(0);
  await expect(options.nth(1)).toHaveAttribute("data-download-file", "linux");
  await expect(options.nth(1)).toContainText("Linux");
  await expect(options.nth(2)).toHaveAttribute("data-download-file", "deb");
  await expect(options.nth(2)).toContainText("Linux (.deb)");
});

test("the download sheet links every option to the canonical installer page", async ({ page }) => {
  await page.goto(PAGE);
  await page.waitForLoadState("networkidle");
  await page.locator("#top [data-download-open]").click();
  const options = page.locator("#download-dialog .download-option");
  for (let i = 0; i < 3; i++) {
    await expect(options.nth(i)).toHaveAttribute(
      "href",
      "https://github.com/Sergey-Bar/Penny/releases/tag/installer-v1",
    );
  }
});

test("the install sheet shows the same canonical Windows and Linux options", async ({ page }) => {
  await page.goto("/en/install.html");
  await page.waitForLoadState("networkidle");
  await page.locator("[data-download-open]:visible").first().click();
  const dialog = page.locator("#download-dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.locator(".download-option")).toHaveCount(3);
  await expect(dialog.locator(".download-option").first()).toHaveAttribute(
    "data-download-file",
    "win",
  );
  await expect(dialog.locator('.download-option[data-os="mac"]')).toHaveCount(0);
});
