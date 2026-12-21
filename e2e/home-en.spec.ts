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
    const INTENTIONAL =
      ".logo-track, .hub-chips, .hub-scene svg > rect[mask], .crop > *, .sr, #contributors :is(.project-links, .cta):not(:focus-within)";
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

const MOTION_SECTIONS = ["#how", "#automation", "#one-place", "#plan", "#privacy"];
test("reduced motion shows final states and no toggles", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(PAGE);
  await expect(page.locator(".motion-ctrl")).toHaveCount(0);
  for (const id of MOTION_SECTIONS)
    await expect(page.locator(`${id} button[aria-pressed]`)).toHaveCount(0);
  await expect(page.locator('#how [data-output-view="transactions"]')).toBeVisible();
  await expect(page.locator('#how [data-output-view="accounts"]')).toBeVisible();
  for (const check of await page.locator("#how [data-flow-check]").all())
    await expect(check).toHaveAttribute("data-state", "complete");
  await expect(page.locator("#plan .plan-preview-label strong")).toHaveText([
    "₪520",
    "₪18,833",
    "₪790",
  ]);
  await expect(page.locator("#privacy .lane-packet, #privacy .row-packet")).toHaveCount(0);
  // The hero: both options as plain links, with their words.
  await expect(page.locator(".ch-1 .start-go")).toBeHidden();
  await expect(page.locator(".ch-1 .opt-demo")).toHaveText("Try the demo");
  await expect(page.locator(".ch-1 .opt-download")).toHaveText("Free download");
});

const PRODUCT_SHOTS = "img[src*='shots/'], source[srcset*='shots/']";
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
    expect(urls.length).toBe(11);
    for (const url of urls) {
      expect(url, url).toMatch(/^\.\.\/assets\/shots\/en\//);
      if (colorScheme === "dark") expect(url, url).toContain("/dark/");
      else expect(url, url).not.toContain("/dark/");
    }
    await expect(page.locator("#privacy .desk-screen img")).toHaveAttribute(
      "src",
      colorScheme === "dark"
        ? /^\.\.\/assets\/shots\/en\/dark\/home\.webp$/
        : /^\.\.\/assets\/shots\/en\/home\.webp$/,
    );
    for (const url of urls)
      expect((await page.request.get(new URL(url, page.url()).href)).ok(), url).toBe(true);
  });
}

test("usage numbers are baked and survive a GitHub failure", async ({ page }) => {
  await page.route("https://api.github.com/**", (route) => route.abort());
  await page.goto(PAGE);
  await page.waitForLoadState("networkidle");
  const usage = page.locator('.hero-stats [data-usage="households30d"]');
  await expect(usage).toHaveText(/^(\d[\d,]*|early access)$/);
  // A metric with no number yet is hidden, never shown as a placeholder.
  for (const el of await page.locator("[data-usage]").all()) {
    const early = (await el.getAttribute("data-early")) !== null;
    await expect(el).toBeVisible({ visible: !early });
  }
});

test("the hero's call to action: hover opens two icon options and the whole group stays centred", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(PAGE);
  const cta = page.locator(".ch-1 .start-cta");
  const go = cta.locator(".start-go");
  const demo = cta.locator(".opt-demo");
  const download = cta.locator(".opt-download");
  await expect(go).toHaveText("Let's get started");
  await expect(demo).toBeHidden();
  const measure = () =>
    page.evaluate(() => {
      const go = document.querySelector(".ch-1 .start-go")!.getBoundingClientRect();
      const shown =
        getComputedStyle(document.querySelector(".ch-1 .start-options")!).visibility === "visible";
      const opts = shown
        ? [...document.querySelectorAll(".ch-1 .start-opt")].map((e) => e.getBoundingClientRect())
        : [];
      const boxes = [go, ...opts];
      return {
        boxes: boxes.length,
        goRight: go.right,
        optsLeft: Math.min(...opts.map((r) => r.left)),
        mid: (Math.min(...boxes.map((r) => r.left)) + Math.max(...boxes.map((r) => r.right))) / 2,
        centre: innerWidth / 2,
      };
    });
  const rest = await measure();
  expect(Math.abs(rest.mid - rest.centre)).toBeLessThanOrEqual(2);
  await go.hover();
  await expect(demo).toBeVisible();
  await expect(go).toHaveAttribute("aria-expanded", "true");
  await expect(demo).toHaveAttribute("href", DEMO_URL);
  await expect(demo).toHaveAccessibleName("Try the demo");
  await expect(download).toHaveAccessibleName("Free download");
  // Left to right, the options open at the button's right and the group stays centred.
  await expect
    .poll(async () => {
      const o = await measure();
      return o.boxes === 3 && Math.abs(o.mid - o.centre) <= 2 && o.optsLeft >= o.goRight - 1;
    })
    .toBe(true);
  await download.hover();
  await expect
    .poll(() => download.evaluate((el) => el.getBoundingClientRect().width))
    .toBeGreaterThan(100);
  await download.click();
  await expect(page.locator("#download-dialog")).toBeVisible();
});

test("the hero's call to action by keyboard: Tab reaches both options, Escape folds them", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(PAGE);
  const go = page.locator(".ch-1 .start-go");
  await go.focus();
  await expect(go).toHaveAttribute("aria-expanded", "true");
  for (const name of ["Try the demo", "Free download"]) {
    await page.keyboard.press("Tab");
    const focused = page.locator(":focus");
    await expect(focused).toHaveAccessibleName(name);
    await expect(focused).toBeVisible();
    await expect(focused.locator("span")).toBeVisible();
  }
  await page.keyboard.press("Escape");
  await expect(go).toBeFocused();
  await expect(go).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator(".ch-1 .opt-demo")).toBeHidden();
});

test("the phone hero: one tap turns the button into the two options in its own row", async ({
  browser,
}) => {
  const context = await browser.newContext({
    baseURL: origin,
    viewport: { width: 375, height: 812 },
    hasTouch: true,
    isMobile: true,
    locale: "en-US",
  });
  const page = await context.newPage();
  await page.route("https://api.github.com/**", (route) => route.abort());
  await page.goto(PAGE);
  const go = page.locator(".ch-1 .start-go");
  await expect(page.locator(".ch-1 .start-options")).toBeHidden();
  await go.tap();
  await expect(go).toBeHidden();
  await expect(page.locator(".ch-1 .opt-demo")).toBeFocused();
  const opts = await page.locator(".ch-1 .start-opt").evaluateAll((els) =>
    els.map((e) => ({
      r: e.getBoundingClientRect().toJSON(),
      label: e.querySelector("span")!.getBoundingClientRect().width,
    })),
  );
  expect(opts).toHaveLength(2);
  expect(Math.abs(opts[0].r.top - opts[1].r.top)).toBeLessThanOrEqual(1);
  expect(opts[0].r.left).toBeLessThan(opts[1].r.left); // Try me first, reading left to right
  for (const o of opts) {
    expect(o.label).toBeGreaterThan(20);
    expect(o.r.left).toBeGreaterThanOrEqual(0);
    expect(o.r.right).toBeLessThanOrEqual(375);
  }
  await page.locator(".ch-1 .opt-download").tap();
  await expect(page.locator("#download-dialog")).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(0);
  await context.close();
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
    ["Features", "Offers", "FAQ", "Guides"],
  );
  await expect(page.locator(".nav-links details:has(> summary:text-is('FAQ')) a")).toHaveText([
    "How it works",
    "How to install",
    "All questions",
  ]);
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

test("the download sheet leads with this machine's file, in English", async ({ page }) => {
  // site.js reads the latest release for the version and the file links; the size comes from that release's tag.
  const dl = "https://github.com/Sergey-Bar/Penny/releases/download/v1.2.0/";
  await page.route("https://api.github.com/repos/Sergey-Bar/Penny/releases/latest", (r) =>
    r.fulfill({
      json: {
        tag_name: "v1.2.0",
        assets: [
          "Penny-Setup-1.2.0.exe",
          "Penny-1.2.0-arm64.dmg",
          "Penny-1.2.0-x64.dmg",
          "SHA256SUMS.txt",
        ].map((name) => ({
          name,
          browser_download_url: dl + name,
        })),
      },
    }),
  );
  await page.route("https://api.github.com/repos/Sergey-Bar/Penny/releases/tags/**", (r) =>
    r.fulfill({ json: { assets: [{ name: "Penny-Setup-1.2.0.exe", size: 94371840 }] } }),
  );
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "userAgentData", { get: () => undefined });
    Object.defineProperty(navigator, "platform", { get: () => "Win32" });
  });
  await page.goto(PAGE);
  await page.waitForLoadState("networkidle");
  await page.locator(".ch-1 .start-go").hover();
  await page.locator(".ch-1 .opt-download").click();
  const dialog = page.locator("#download-dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.locator("#download-title")).toHaveText("Download Penny");
  const card = dialog.locator(".download-option.is-recommended");
  await expect(card).toHaveAttribute("data-os", "win");
  await expect(card.locator(".download-rec")).toHaveText("Right for your computer");
  await expect(card.locator(".download-cta")).toHaveText("Download for Windows");
  await expect(card.locator(".download-meta")).toHaveText("v1.2.0 · x64 · 90 MB");
  await expect(dialog.locator(".download-others")).toHaveText("Other systems");
});

test("the download sheet picks the Intel Mac file when Chromium reports x86", async ({ page }) => {
  await mockLatestRelease(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "userAgentData", {
      get: () => ({
        platform: "macOS",
        getHighEntropyValues: async () => ({ architecture: "x86" }),
      }),
    });
    Object.defineProperty(navigator, "platform", { get: () => "MacIntel" });
  });
  await page.goto(PAGE);
  await page.waitForLoadState("networkidle");
  await page.locator(".ch-1 .start-go").hover();
  await page.locator(".ch-1 .opt-download").click();
  const card = page.locator("#download-dialog .download-option.is-recommended");
  await expect(card).toHaveAttribute("data-os", "mac");
  await expect(card).toHaveAttribute("data-arch", "x64");
  await expect(card.locator(".download-rec")).toHaveText("Right for your computer");
  await expect(card.locator(".download-meta")).toHaveText("v1.2.0 · x64");
});

test("the download sheet calls Apple silicon the common Mac build when the chip is hidden", async ({
  page,
}) => {
  await mockLatestRelease(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "userAgentData", { get: () => undefined });
    Object.defineProperty(navigator, "platform", { get: () => "MacIntel" });
  });
  await page.goto(PAGE);
  await page.waitForLoadState("networkidle");
  await page.locator(".ch-1 .start-go").hover();
  await page.locator(".ch-1 .opt-download").click();
  const card = page.locator("#download-dialog .download-option.is-recommended");
  await expect(card).toHaveAttribute("data-os", "mac");
  await expect(card).toHaveAttribute("data-arch", "arm64");
  await expect(card.locator(".download-rec")).toHaveText("Most Macs");
  await expect(card.locator(".download-cta")).toHaveText("Download for macOS");
});

test("the install sheet puts the matching Mac chip first when the browser exposes it", async ({
  page,
}) => {
  await mockLatestRelease(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "userAgentData", {
      get: () => ({
        platform: "macOS",
        getHighEntropyValues: async () => ({ architecture: "x86" }),
      }),
    });
    Object.defineProperty(navigator, "platform", { get: () => "MacIntel" });
  });
  await page.goto("/en/install.html");
  await page.waitForLoadState("networkidle");
  await page.locator("[data-download-open]:visible").first().click();
  await expect
    .poll(() =>
      page.locator("#download-dialog .download-option").first().getAttribute("data-download-file"),
    )
    .toBe("mac-x64");
});

async function mockLatestRelease(page: Page) {
  const dl = "https://github.com/Sergey-Bar/Penny/releases/download/v1.2.0/";
  await page.route("https://api.github.com/repos/Sergey-Bar/Penny/releases/latest", (r) =>
    r.fulfill({
      json: {
        tag_name: "v1.2.0",
        assets: [
          "Penny-Setup-1.2.0.exe",
          "Penny-1.2.0-arm64.dmg",
          "Penny-1.2.0-x64.dmg",
          "SHA256SUMS.txt",
        ].map((name) => ({
          name,
          browser_download_url: dl + name,
        })),
      },
    }),
  );
  await page.route("https://api.github.com/repos/Sergey-Bar/Penny/releases/tags/**", (r) =>
    r.fulfill({ json: { assets: [] } }),
  );
}

test("motion controls: English labels, pause holds a demo, restart plays it again", async ({
  page,
}) => {
  await page.goto(PAGE);
  const section = page.locator("#automation");
  await section.scrollIntoViewIfNeeded();
  await page.waitForTimeout(1500);
  const toggle = section.locator("button[aria-pressed]");
  await expect(toggle).toHaveAttribute("aria-label", "Pause the demo");
  await expect(section.locator(".motion-restart")).toHaveAttribute(
    "aria-label",
    "Restart the demo",
  );
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  const plan = page.locator("#plan");
  await plan.locator(".plan-grid").scrollIntoViewIfNeeded();
  await expect(plan.locator(".plan-month")).not.toHaveText("January", { timeout: 8000 });
  await plan.locator(".motion-restart").click();
  await expect(plan.locator(".plan-month")).toHaveText("January");
  await expect(plan.locator(".plan-month")).toHaveText("February", { timeout: 8000 });
});

test("left to right: the data flows run from the inline start, and arrows point right", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(PAGE);
  // #how: each source curve starts at the rail's left edge (the sources) and ends at its right (the engine).
  const rail = page.locator("#how .ingest-rail-input .ingest-flow-desktop");
  await rail.scrollIntoViewIfNeeded();
  const ends = await rail.evaluate((svg) =>
    [...svg.querySelectorAll(".ingest-flow-tracks path")].map((p) => {
      const path = p as SVGPathElement;
      return [path.getPointAtLength(0).x, path.getPointAtLength(path.getTotalLength()).x];
    }),
  );
  expect(ends.length).toBe(6);
  for (const [a, b] of ends) expect(a).toBeLessThan(b);
  // #privacy: the computer sits at the left; every lane ends at its screen's right edge.
  const map = page.locator("#privacy .boundary-map");
  await map.scrollIntoViewIfNeeded();
  await expect(map).toHaveClass(/has-lanes/);
  const geo = await map.evaluate((m) => {
    const screen = m.querySelector(".desk-display")!.getBoundingClientRect();
    const svg = m.querySelector(".privacy-wires svg") as SVGSVGElement;
    const box = svg.getBoundingClientRect();
    const ports = [...svg.querySelectorAll(".lane-port")].map(
      (c) => box.left + Number(c.getAttribute("cx")),
    );
    return {
      right: screen.right,
      ports,
      services: m.querySelector(".privacy-services")!.getBoundingClientRect().left,
    };
  });
  expect(geo.ports.length).toBeGreaterThan(0);
  for (const x of geo.ports) expect(Math.abs(x - geo.right)).toBeLessThanOrEqual(2);
  expect(geo.services).toBeGreaterThan(geo.right);
  // A "more" arrow is mirrored to point forwards (right).
  expect(
    await page
      .locator(".vault-more svg.arw")
      .first()
      .evaluate((el) => getComputedStyle(el).scale),
  ).toBe("-1 1");
});
