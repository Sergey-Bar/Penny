import { createReadStream, statSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join, normalize } from "node:path";
import { expect, test, type Page } from "@playwright/test";

// The homepage is plain static files, so it gets a tiny server of its own instead of the Next app.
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
  ".webm": "video/webm",
};
let server: Server;
let origin = "";
// Every test resolves relative URLs against the server started in beforeAll.
// A 1x1 png for the hotlinked contributor avatars.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
// Hermetic by default: no live GitHub. Tests that need GitHub data register their own routes after this one, and the last registered wins.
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
const DEMO_URL = "https://penny-demo-wdzc.onrender.com/";
const openHeroDownload = (page: Page) => page.locator("#top [data-download-open]").click();
/** Brings a section into view the way a reader does, without smooth scrolling. */
const show = (page: Page, selector: string) =>
  page
    .locator(selector)
    .evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));

test.describe("no-js render", () => {
  test.use({ javaScriptEnabled: false });

  test("no-js: the hero links to the download page and to the live demo", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("#top .btn-primary")).toHaveAttribute("href", "install.html");
    await expect(page.locator("#top .cta-sub a")).toHaveAttribute("href", DEMO_URL);
    await expect(page.locator("#top .motion")).toBeHidden(); // a motion switch without motion has nothing to do
  });

  test("no-js render shows every heading, and every life stage", async ({ page }) => {
    await page.goto("/");
    // Closed dialogs live inside <main> but are hidden by design.
    const headings = page.locator("main h2:not(dialog h2)");
    expect(await headings.count()).toBeGreaterThan(6);
    for (const h of await headings.all()) {
      await expect(h).toBeVisible();
      expect(await h.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
    }
    for (const panel of await page.locator("#life [role=tabpanel]").all())
      await expect(panel).toBeVisible();
  });
});

test("the closing numbers stay when the snapshot file fails", async ({ page }) => {
  await page.route("**/assets/github.json", (route) => route.abort());
  await page.goto("/");
  await expect(page.locator('#start [data-gh="downloads"]')).toHaveText(/^\d[\d,]*$/);
  await expect(page.locator('#start [data-gh="contributors"]')).toHaveText(/^\d+$/);
});

test("the vault draws, and without WebGL the flat mark takes its place", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/no-gl/);
  await expect(page.locator("#top .fallback i").first()).toBeVisible();
  await expect(page.locator("#top h1")).toBeVisible();
  expect(errors).toEqual([]);
});

test("scrolling the stage opens the vault on the app", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const screen = page.locator("#top .screen");
  await expect(screen).toBeHidden();
  await page.evaluate(() => {
    const stage = document.querySelector("#top")!;
    scrollTo({ top: stage.clientHeight - innerHeight, behavior: "instant" });
  });
  await expect(screen).toBeVisible();
  await expect(screen).toBeInViewport({ ratio: 0.9 });
});

test("the fee calculator adds up", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const read = async (id: string) =>
    Number((await page.locator(id).innerText()).replace(/[^\d.]/g, ""));
  const lost = page.locator("#fees .lost");
  const check = async (balance: number, fee: number, years: number) => {
    const gross = balance * 1.04 ** years;
    const net = balance * (1.04 - fee / 100) ** years;
    expect(await read("#o-g")).toBe(Math.round(gross));
    expect(await read("#o-n")).toBe(Math.round(net));
    expect(Number((await lost.innerText()).replace(/\D/g, ""))).toBe(Math.round(gross - net));
  };
  await check(300_000, 0.5, 25);
  const [balance, fee, years] = await page.locator("#fees input[type=range]").all();
  await balance.fill("500000");
  await fee.fill("1");
  await years.fill("30");
  await check(500_000, 1, 30);
  await expect(page.locator("#o-b")).toHaveText("₪500,000");
  await expect(page.locator("#o-f")).toHaveText("1.00%");
});

test("life stages: a tab list for the keyboard, one checklist at a time, each with a real link", async ({
  page,
}) => {
  await page.goto("/");
  const tabs = page.locator("#life [role=tab]");
  const panels = page.locator("#life [role=tabpanel]");
  await expect(tabs).toHaveText([
    "לבד",
    "זוגות ונשואים",
    "הורים",
    "הורים יחידים",
    "עצמאים",
    "לקראת פרישה",
  ]);
  await expect(panels.filter({ visible: true })).toHaveCount(1);
  await tabs.first().focus();
  await page.keyboard.press("ArrowDown");
  await expect(tabs.nth(1)).toBeFocused();
  await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("End");
  await expect(tabs.last()).toBeFocused();
  await page.keyboard.press("ArrowDown"); // wraps
  await expect(tabs.first()).toBeFocused();
  for (const [i, tab] of (await tabs.all()).entries()) {
    await tab.click();
    await expect(panels.filter({ visible: true })).toHaveCount(1);
    await expect(panels.nth(i)).toBeVisible();
    expect(await panels.nth(i).locator("li").count()).toBeGreaterThan(2);
    const link = panels.nth(i).locator("a.link");
    const href = new URL((await link.getAttribute("href"))!, page.url()).href;
    expect((await page.request.get(href)).ok(), href).toBe(true);
  }
});

test("the forecast follows the reader's hand and says the day and the sum", async ({ page }) => {
  await page.goto("/");
  await show(page, "#day");
  const day = page.locator("#day");
  await day.fill("0");
  await expect(day).toHaveAttribute("aria-valuetext", /₪24,680$/);
  await expect(page.locator(".tip b")).toHaveText("₪24,680");
  await day.press("End");
  await expect(page.locator(".tip b")).toHaveText("₪54,591");
});

test("the price settles on zero and the bars match the numbers beside them", async ({ page }) => {
  await page.goto("/");
  await show(page, "#price .zero");
  await expect(page.locator("#price .zero .n")).toHaveText("0", { timeout: 10_000 });
  await expect(page.locator("#price .prices")).toHaveClass(/\bgo\b/);
  const rows = await page.locator("#price .prices li").evaluateAll((lis) =>
    lis.map((li) => ({
      price: Number(li.querySelector("b, strong")!.textContent!.replace(/[^\d.]/g, "")),
      width: li.querySelector("i")!.getBoundingClientRect().width,
    })),
  );
  expect(rows.length).toBe(5);
  for (let i = 1; i < rows.length; i++) {
    expect(rows[i].price).toBeLessThan(rows[i - 1].price);
    expect(rows[i].width).toBeLessThan(rows[i - 1].width);
  }
});

test("the pause button stops the page's motion and starts it again", async ({ page }) => {
  await page.goto("/");
  const root = page.locator("html");
  const toggle = page.locator("#top .motion");
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await expect(root).not.toHaveClass(/\bintro\b/, { timeout: 5000 }); // until then the button is still rising
  await page.waitForTimeout(300);
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(root).toHaveClass(/\bcalm\b/);
  await expect(page.locator("#top .screen")).toBeVisible(); // everything is laid out, nothing waits for a scroll
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await expect(root).not.toHaveClass(/\bcalm\b/);
});

test("the opening doors play once a visit", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).not.toHaveClass(/\bintro\b/, { timeout: 5000 });
  await page.reload();
  await expect(page.locator(".doors")).toBeHidden();
});

test("contributors: a heading and a sub-line, then photos only, each named", async ({ page }) => {
  await page.route("**/assets/github.json", (route) => route.abort());
  await page.goto("/about.html");
  const section = page.locator("#contributors");
  await expect(section.locator("h2")).toHaveText("האנשים שבונים את זה");
  const shown = await section.evaluate((root) => {
    const visible: string[] = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
      if (!t.textContent?.trim()) continue;
      let hidden = false;
      for (let el = t.parentElement; el && !hidden; el = el === root ? null : el.parentElement) {
        const s = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        hidden =
          s.display === "none" ||
          s.visibility === "hidden" ||
          s.clipPath === "inset(50%)" ||
          r.width * r.height <= 1;
      }
      if (!hidden) visible.push(t.textContent.trim());
    }
    return visible;
  });
  expect(shown).toEqual([
    "האנשים שבונים את זה",
    "ב־GitHub אפשר לעיין בקוד, לראות מה השתנה בכל גרסה ולהציע תיקון.",
    "עיינו בקוד",
    "הקוד המלא ב־GitHub",
    "גרסאות ועדכונים",
    "מה השתנה בכל גרסה",
    "השתתפו בפיתוח",
    "דווחו על בעיה או הציעו שינוי",
    "הצטרפות לערוץ הטלגרם של הקהילה",
    "הצטרפות לערוץ הדיסקורד של הקהילה",
    "כל התורמים בגיטהאב",
  ]);
  const imgs = section.locator("img");
  expect(await imgs.count()).toBeGreaterThan(0);
  for (const img of await imgs.all()) {
    await expect(img).toBeVisible();
    expect((await img.getAttribute("alt"))?.trim()).toBeTruthy();
  }
});
test("under reduced motion the about page's deep dive rests: every step lit", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/about.html");
  await expect(page.locator("#architecture")).not.toHaveClass(/will-light/);
});
// The floating stack (back to top) never rests on a call to action or a pause control: it steps aside where it
// would. The accessibility button lives in the top bar on every page and every width, and never hides.
const FLOATING = [".a11y-trigger", ".back-to-top"]; // checked against main's controls, so a docked button in the bar counts too
const floatingBoxes = (page: Page) =>
  page.evaluate((sels) => {
    const shown = (el: Element) => {
      for (let n: Element | null = el; n; n = n.parentElement)
        if (
          Number(getComputedStyle(n).opacity) < 0.5 ||
          getComputedStyle(n).visibility === "hidden"
        )
          return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.bottom > 0 && r.top < innerHeight;
    };
    const box = (el: Element) => {
      const r = el.getBoundingClientRect();
      return { x: r.left, y: r.top, w: r.width, h: r.height, name: el.className || el.tagName };
    };
    const floating = sels
      .flatMap((s) => [...document.querySelectorAll(s)])
      .filter(shown)
      .map(box);
    // Controls that have scrolled under the sticky bar are not on screen.
    const barBottom = document.querySelector(".nav")?.getBoundingClientRect().bottom ?? 0;
    const targets = [...document.querySelectorAll("main a.btn, main button")]
      .filter((el) => shown(el) && el.getBoundingClientRect().bottom > barBottom)
      .map(box)
      .map((t) => (t.y < barBottom ? { ...t, h: t.h - (barBottom - t.y), y: barBottom } : t)); // only the part below the bar shows
    return { floating, targets };
  }, FLOATING);
const overlap = (a: { x: number; y: number; w: number; h: number }, b: typeof a) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

// 1024 is in the range (641-1343px) where the side margin is too narrow for the stack.
for (const width of [1440, 1024, 375]) {
  test(`floating buttons never overlap (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.route("**/assets/github.json", (route) => route.abort());
    await page.goto("/");
    await page.waitForTimeout(400);
    const check = async (where: string) => {
      const { floating, targets } = await floatingBoxes(page);
      for (let i = 0; i < floating.length; i++)
        for (let j = i + 1; j < floating.length; j++)
          expect(
            overlap(floating[i], floating[j]),
            `${where}: ${floating[i].name} on ${floating[j].name}`,
          ).toBe(false);
      for (const f of floating)
        for (const t of targets)
          expect(overlap(f, t), `${where}: ${f.name} on ${t.name}`).toBe(false);
      return floating.length;
    };
    // The first screen: the accessibility button shows in the bar, clear of every CTA; back to top waits for the
    // first scroll.
    const a11y = page.locator(".nav .a11y-trigger");
    await expect(a11y).toBeVisible();
    expect(
      await a11y.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return r.top >= 0 && r.bottom <= innerHeight && getComputedStyle(el).opacity === "1";
      }),
    ).toBe(true);
    const first = await check("first viewport");
    expect(first).toBe(1);
    // Down the page, back to top joins; wherever the stack would sit on a control, it steps aside.
    const max = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    let most = first;
    for (let y = 600; y < max; y += 700) {
      await page.evaluate((top) => scrollTo({ top, behavior: "instant" }), y);
      await page.waitForTimeout(120);
      most = Math.max(most, await check(`scrollY ${y}`));
      await expect(a11y, `accessibility button at scrollY ${y}`).toBeVisible();
      expect(await a11y.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
    }
    expect(most, "the whole stack shows somewhere down the page").toBe(2);
  });
}

// Phone, as on the subpages: the menu sheet is modal, the accessibility button stays in the bar, and the footer's folded
// summaries are plain buttons (aria-level only goes with role="heading", which comes back on widening).
test("phone: modal menu, accessibility in the bar, footer headings only when wide", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  const summary = page.locator("footer .foot-col > summary").first();
  await expect(summary).not.toHaveAttribute("role", /./);
  await expect(summary).not.toHaveAttribute("aria-level", /./);
  await page.locator(".menu-btn").click();
  expect(
    await page.evaluate(() => [
      document.querySelector("main")!.inert,
      document.querySelector("footer")!.inert,
    ]),
  ).toEqual([true, true]);
  await page.locator(".menu-btn").click(); // closes the sheet
  expect(await page.evaluate(() => document.querySelector("main")!.inert)).toBe(false);
  await page.locator(".nav .a11y-trigger").click();
  await expect(page.locator("#site-a11y-panel")).toBeVisible();
  await page.setViewportSize({ width: 1024, height: 812 });
  await expect(summary).toHaveAttribute("role", "heading");
  await expect(summary).toHaveAttribute("aria-level", "2");
});

test("the public site has no Pip widget on the homepage", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".pip-pet, .pip-btn, .pip-bubble, .pip-panel, boop-face")).toHaveCount(
    0,
  );
});

test("nav is minimal", async ({ page, context }) => {
  // Every link of today's index.html header, read from that page itself.
  const index = await context.newPage();
  await index.goto("/index.html");
  const original = await index
    .locator("header.nav a[href]")
    .evaluateAll((els) => [...new Set(els.map((a) => a.getAttribute("href")))]);
  await index.close();
  expect(original.length).toBeGreaterThan(10);

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const items = page.locator(".nav-links > li");
  const visible = await items.evaluateAll(
    (els) => els.filter((el) => el.getBoundingClientRect().width > 0).length,
  );
  expect(visible).toBeGreaterThan(0);
  expect(visible).toBeLessThanOrEqual(6);
  // The centre set sits in the middle of the bar.
  const { centre, bar } = await page.evaluate(() => {
    const r = document.querySelector(".nav-links")!.getBoundingClientRect();
    const b = document.querySelector(".nav-bar")!.getBoundingClientRect();
    return { centre: r.left + r.width / 2, bar: b.left + b.width / 2 };
  });
  expect(Math.abs(centre - bar)).toBeLessThan(2);
  // Language and appearance are icon buttons: no visible words in the bar besides the brand, the items and the call to action.
  const prefs = page.locator(".nav-prefs .pref-menu > summary");
  await expect(prefs).toHaveCount(2);
  for (const summary of await prefs.all())
    expect((await summary.boundingBox())!.width).toBeLessThanOrEqual(40);
  await expect(page.locator(".nav-links > li > a, .nav-links > li > details > summary")).toHaveText(
    ["פיצ'רים", "הטבות", "מרכז מידע", "מחשבונים", "מה חדש", "פרטיות ואבטחה"],
  );
  const hrefs = await page
    .locator("[href]")
    .evaluateAll((els) => els.map((a) => a.getAttribute("href")));
  for (const href of original) expect(hrefs, `nav link ${href}`).toContain(href);
  for (const hook of ["[data-theme-control]", "[data-lang-control]"])
    expect(await page.locator(`header ${hook}`).count(), hook).toBeGreaterThan(0);
});

// The bar holds the brand, the nav, appearance and language: no download and no demo, at any width. Download stays in the
// hero, the closing call to action, the footer and the phone's menu sheet.
for (const [width, touch] of [
  [1440, false],
  [375, true],
] as const) {
  test(`the top bar has no download or demo button (${width})`, async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width, height: 812 },
      hasTouch: touch,
      isMobile: touch,
      locale: "he-IL",
    });
    const page = await context.newPage();
    await page.goto("/");
    const bar = page.locator(".nav-bar");
    for (const y of [0, 2000]) {
      await page.evaluate((top) => scrollTo(0, top), y);
      await expect(
        bar.locator("[data-download-open], a[href*='demo'], a[href*='vercel']"),
      ).toHaveCount(0);
      const words = await bar.evaluate((el) =>
        [...el.querySelectorAll("a, button, summary")]
          .filter((e) => e.checkVisibility() && !e.closest(".mobile-menu"))
          .map((e) => (e as HTMLElement).innerText.trim())
          .filter(Boolean),
      );
      expect(words.filter((w) => /הורדה|דמו|נסו/.test(w))).toEqual([]);
    }
    for (const where of ["#top .cta", "#start", "footer", "#mobile-menu"])
      expect(await page.locator(`${where} [data-download-open]`).count(), where).toBeGreaterThan(0);
    if (touch) {
      await page.locator(".menu-btn").click();
      const dl = page.locator("#mobile-menu .menu-download");
      await expect(dl).toBeVisible();
      await dl.click();
      await expect(page.locator("#download-dialog")).toBeVisible();
      await expect(page.locator("#mobile-menu")).toBeHidden();
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    ).toBeLessThanOrEqual(0);
    await context.close();
  });
}

test("wide footer columns stay open: their headings are not tab stops and do not fold", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const col = page.locator("footer .foot-col").first();
  const summary = col.locator("> summary");
  await expect(col).toHaveAttribute("open", "");
  await expect(summary).toHaveAttribute("tabindex", "-1");
  await summary.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Space");
  await expect(col).toHaveAttribute("open", "");
  await summary.dispatchEvent("click");
  await expect(col).toHaveAttribute("open", "");
  // Narrow, they fold again and take focus.
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(col).not.toHaveAttribute("open", "");
  await expect(summary).not.toHaveAttribute("tabindex", "-1");
});

test("the download sheet leads with this machine's file as a large card", async ({ page }) => {
  // site.js reads the latest release from the site's own snapshot file: the version, the file links and the sizes.
  const dl = "https://github.com/Sergey-Bar/Penny/releases/download/v1.2.0/";
  const sizes: Record<string, number> = {
    "Penny-1.2.0-installer-win32-x64.exe": 94371840,
    "Penny-1.2.0-installer-darwin-arm64.tar.gz": 120586240,
    "Penny-1.2.0-installer-darwin-x64.tar.gz": 125829120,
  };
  await page.route("**/assets/github.json", (r) =>
    r.fulfill({
      json: {
        stars: 1,
        downloads: 1,
        contributors: [],
        latest: {
          tag_name: "v1.2.0",
          assets: [
            "Penny-1.2.0-installer-win32-x64.exe",
            "Penny-1.2.0-installer-darwin-arm64.tar.gz",
            "Penny-1.2.0-installer-darwin-x64.tar.gz",
            "SHA256SUMS.txt",
          ].map((name) => ({ name, browser_download_url: dl + name, size: sizes[name] })),
        },
      },
    }),
  );
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "userAgentData", { get: () => undefined });
    Object.defineProperty(navigator, "platform", { get: () => "Win32" });
  });
  const sizeCalls: string[] = [];
  page.on("request", (r) => {
    if (new URL(r.url()).hostname === "api.github.com") sizeCalls.push(r.url());
  });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  expect(sizeCalls).toEqual([]); // the page reads its own snapshot file, never GitHub
  await openHeroDownload(page);
  const dialog = page.locator("#download-dialog");
  await expect(dialog).toBeVisible();
  const card = dialog.locator(".download-option.is-recommended");
  await expect(card).toHaveCount(1);
  await expect(card).toHaveAttribute("data-os", "win");
  await expect(card.locator(".download-cta")).toHaveText("הורדה ל-Windows");
  await expect(card.locator(".download-meta")).toHaveText("v1.2.0 · x64 · 90 MB");
  await expect(dialog.locator(".download-others")).toHaveText("מערכות אחרות");
  await expect(dialog.locator('.download-foot a[href$="/SHA256SUMS.txt"]')).toHaveCount(1);
  await expect(
    dialog.locator('.download-foot a[href="https://github.com/Sergey-Bar/Penny/releases"]'),
  ).toHaveCount(1);
  await page.setViewportSize({ width: 375, height: 812 });
  expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
});

test("the hood: a centred title, the system map, and the seven test layers as a pyramid", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/about.html#architecture");
  const title = page.locator(".hood > summary .hood-title");
  const t = (await title.boundingBox())!;
  const s = (await page.locator(".hood > summary").boundingBox())!;
  expect(Math.abs(t.x + t.width / 2 - (s.x + s.width / 2))).toBeLessThan(2);
  await expect(page.locator("#architecture .arch-svg-wide")).toBeVisible();
  await expect(page.locator("#architecture .arch-svg-narrow")).toBeHidden();
  await expect(page.locator("#architecture .arch-svg-wide .arch-node")).toHaveCount(13);
  // L0 is the base: the lowest band and the widest; each band up is narrower.
  const bands = await page.locator("#architecture .test-tiers > li").evaluateAll((lis) =>
    lis.map((li) => {
      const r = li.getBoundingClientRect();
      return {
        label: li.querySelector(".tier")!.textContent,
        top: r.top,
        width: parseFloat(getComputedStyle(li, "::before").width),
      };
    }),
  );
  expect(bands.map((b) => b.label)).toEqual(["L0", "L1", "L2", "L3", "L4", "L5", "L6"]);
  for (let i = 1; i < bands.length; i++) {
    expect(bands[i].top).toBeLessThan(bands[i - 1].top);
    expect(bands[i].width).toBeLessThan(bands[i - 1].width);
  }
  await page.locator("#architecture [data-tests-open]").click();
  await expect(page.locator("#tests-dialog")).toBeVisible();
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(page.locator("#architecture .arch-svg-narrow")).toBeVisible();
  await expect(page.locator("#architecture .arch-svg-wide")).toBeHidden();
});

test("architecture is collapsed", async ({ page }) => {
  await page.goto("/about.html");
  const hood = page.locator("details:has(#architecture)");
  await expect(hood).toHaveCount(1);
  await expect(hood).not.toHaveAttribute("open", "");
  await expect(page.locator("#architecture h2")).toBeHidden();
  // Every step heading of the section is still there, and the footer links to it.
  await expect(page.locator("#architecture h3.tech-h")).toHaveCount(7);
  await page.locator('footer a[href="about.html#architecture"]').click();
  await expect(hood).toHaveAttribute("open", "");
  await expect(page.locator("#architecture h2")).toBeInViewport();
  // Arriving by address opens it too.
  const fresh = await page.context().newPage();
  await fresh.goto("/about.html#architecture");
  await expect(fresh.locator("details:has(#architecture)")).toHaveAttribute("open", "");
  await expect(fresh.locator("#architecture h2")).toBeInViewport();
  await fresh.close();
});

test("a malformed address hash does not stop the page", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.goto("/#%E0%A4%A");
  // The parts that start last still ran: the accessibility button is in the bar, and the download sheet opens.
  await expect(page.locator(".nav .a11y-trigger")).toBeVisible();
  await openHeroDownload(page);
  await expect(page.locator("#download-dialog")).toBeVisible();
  expect(errors).toEqual([]);
});

// The product screenshot: the dark one under the dark theme, the light one under the light theme, including a live switch.
const PRODUCT_SHOTS = "main img[src*='shots/'], main source[srcset*='shots/']";
const shotUrls = (page: Page) =>
  page
    .locator(PRODUCT_SHOTS)
    .evaluateAll((els) =>
      els.map((el) => el.getAttribute(el.matches("source") ? "srcset" : "src") ?? ""),
    );
for (const colorScheme of ["light", "dark"] as const) {
  test(`screenshots follow theme (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
    const urls = await shotUrls(page);
    expect(urls.length).toBe(2); // the wide one and the phone's
    for (const url of urls) {
      if (colorScheme === "dark") expect(url, url).toContain("/dark/");
      else expect(url, url).not.toContain("/dark/");
      expect((await page.request.get(new URL(url, page.url()).href)).ok(), url).toBe(true);
    }
  });
}

test("screenshots switch with the theme control", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  for (const url of await shotUrls(page)) expect(url, url).toContain("/dark/");
  await page.locator(".nav-prefs .pref-menu:has([data-theme-control]) > summary").click();
  await page.locator('.nav-prefs [data-theme-control] [data-set="light"]').click();
  for (const url of await shotUrls(page)) expect(url, url).not.toContain("/dark/");
});

test("contributors: one over the cap shows everyone, no +1 tile", async ({ page }) => {
  const people = Array.from({ length: 51 }, (_, i) => ({
    login: `person${i + 1}`,
    count: 60 - i,
    avatar: `http://127.0.0.1:9/a${i}.png?v=4`,
  }));
  await page.route("**/assets/github.json", (r) =>
    r.fulfill({ json: { contributors: people, latest: { tag_name: "v1.2.0", assets: [] } } }),
  );
  await page.goto("/about.html");
  const list = page.locator("#contributors .people");
  await expect(list.locator('a[href$="/person51"]')).toHaveCount(1);
  await expect(list.locator("li")).toHaveCount(60); // the 51 and the 9 snapshot people the mock leaves out: cap 59 + 1
  await expect(list.locator(".people-more")).toHaveCount(0);
  await expect(list.locator("li:not([hidden])")).toHaveCount(60);
  await expect(list).toHaveAttribute("data-layout", "grid");
});

test("contributors: many people end in one quiet +N tile", async ({ page }) => {
  const people = Array.from({ length: 70 }, (_, i) => ({
    login: `person${i + 1}`,
    count: 80 - i,
    avatar: `http://127.0.0.1:9/a${i}.png?v=4`,
  }));
  await page.route("**/assets/github.json", (r) =>
    r.fulfill({ json: { contributors: people, latest: { tag_name: "v1.2.0", assets: [] } } }),
  );
  await page.goto("/about.html");
  const list = page.locator("#contributors .people");
  await expect(list.locator('a[href$="/person70"]')).toHaveCount(1); // the live list is in
  const total = await list.locator("li:not(.people-more)").count(); // gh-stats keeps the page's people the snapshot file missed
  expect(total).toBeGreaterThanOrEqual(70);
  await expect(list.locator("li:not([hidden])")).toHaveCount(60); // 59 photos and the tile
  const more = list.locator(".people-more a");
  await expect(more).toHaveText(`+${total - 59}`);
  await expect(more).toHaveAttribute("aria-label", `ועוד ${total - 59} תורמים בגיטהאב`);
  // Every shown photo is named, and the names are not doubled by a title tooltip.
  for (const img of await list.locator("li:not([hidden]) img").all()) {
    expect(await img.getAttribute("alt")).toMatch(/^person\d+$/);
    expect(await img.getAttribute("title")).toBeNull();
  }
});

// The layout follows the head count: a row of larger photos for a few, a dense grid for many, and a "+N" tile past
// the cap. The list is swapped in the page the way gh-stats.js swaps in the live one (no GitHub call needed).
for (const [count, layout, shown] of [
  [1, "few", 1],
  [4, "few", 4],
  [30, "grid", 30],
  [200, "more", 60],
] as const) {
  test(`contributors: ${count} people`, async ({ page }) => {
    await page.route("**/assets/github.json", (route) => route.abort());
    await page.goto("/about.html");
    const list = page.locator("#contributors .people");
    await list.evaluate((ul, n) => {
      ul.replaceChildren(
        ...Array.from({ length: n }, (_, i) => {
          const li = document.createElement("li");
          li.innerHTML = `<a href="https://github.com/p${i}"><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="64" height="64" alt=""><b>p${i}</b><small>1</small></a>`;
          return li;
        }),
      );
    }, count);
    await expect(list).toHaveAttribute("data-layout", layout);
    await expect(list.locator("li:not([hidden])")).toHaveCount(shown);
    if (layout === "more")
      await expect(list.locator(".people-more a")).toHaveText(`+${count - 59}`);
    else await expect(list.locator(".people-more")).toHaveCount(0);
    const size = await list
      .locator("li a")
      .first()
      .evaluate((a) => a.getBoundingClientRect().width);
    if (layout === "few") expect(size).toBeGreaterThanOrEqual(64);
    else expect(size).toBeLessThan(50);
    const box = await list.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(1280);
  });
}

for (const width of [375, 768, 1440]) {
  test(`no page wider than viewport (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += 600) {
        scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 30));
      }
    });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    ).toBeLessThanOrEqual(0);
    // main clips its overflow (overflow-x: clip), so the page width alone cannot see a box that sticks out inside it.
    // Every rendered box must sit within the window (±1px), except content that is meant to run past it inside its own
    // scroller or crop, and words kept only for assistive tech. The banks slide in from the sides, and the budget bars fill inside their tracks.
    const INTENTIONAL =
      ".sr, .stage h1 *, .tiles *, .p-left i, #contributors :is(.project-links, .cta):not(:focus-within)";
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

test("reduced motion leaves nothing hidden", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 600) {
      scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 30));
    }
  });
  await page.waitForTimeout(500);
  // Every rendered element in main that carries its own text is fully opaque, counting every ancestor up to <main>
  // (closed dialogs and details are not rendered): a faded wrapper hides its words as surely as their own opacity.
  const faded = await page.evaluate(() =>
    [...document.querySelectorAll("main *")]
      .filter(
        (el) =>
          [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()) &&
          el.checkVisibility({ visibilityProperty: true }),
      )
      .filter((el) => !el.matches(".names s")) // the bank's raw text, replaced by the clean name on the same line
      .map((el) => {
        let opacity = 1;
        for (let n: Element | null = el; n && n.tagName !== "MAIN"; n = n.parentElement)
          opacity *= +getComputedStyle(n).opacity;
        return { el, opacity };
      })
      .filter(({ opacity }) => opacity < 1)
      .map(({ el, opacity }) => `${el.tagName}.${el.className}: ${opacity}`),
  );
  expect(faded).toEqual([]);
  expect(
    await page.evaluate(
      () => document.getAnimations().filter((a) => a.playState === "running").length,
    ),
  ).toBe(0);
  await expect(page.locator("#top .motion")).toHaveAttribute("aria-pressed", "true");
});

// Artifacts for review, not baselines: test-results/home/{width}-{scheme}.png. Reduced motion, so every demo is
// shot in its designed final state rather than wherever its loop happened to be.
for (const colorScheme of ["light", "dark"] as const) {
  test(`screenshot matrix (${colorScheme})`, async ({ page }) => {
    await page.route("**/assets/github.json", (route) => route.abort());
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    for (const width of [375, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/");
      // Walk the page once so lazy images load and every chapter has met the viewport.
      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += 400) {
          scrollTo(0, y);
          await new Promise((r) => setTimeout(r, 60));
        }
        scrollTo(0, 0);
      });
      await page.waitForFunction(
        () =>
          // An image in a block this width hides never loads; it is not on the page to wait for.
          [...document.images].every(
            (i) =>
              !i.getClientRects().length || (i.complete && (i.naturalWidth > 0 || !i.currentSrc)),
          ),
        null,
        { timeout: 15_000 },
      );
      await page.waitForTimeout(500);
      // Chrome repeats content past a 16384px capture, so the page is saved as numbered 8000px bands, top to bottom.
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0, n = 1; y < height; y += 8000, n++) {
        const clip = { x: 0, y, width, height: Math.min(8000, height - y) };
        await page.screenshot({
          path: `test-results/home/${width}-${colorScheme}-${n}.png`,
          fullPage: true,
          clip,
          animations: "disabled",
        });
      }
    }
  });
}
test("the page does not shift while it loads", async ({ page }) => {
  await page.setViewportSize({ width: 1350, height: 940 });
  await page.route(/site-home-scene\.js/, async (route) => {
    await new Promise((r) => setTimeout(r, 1500));
    await route.continue();
  });
  await page.addInitScript(() => {
    (window as unknown as { cls: number }).cls = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[])
        if (!e.hadRecentInput) (window as unknown as { cls: number }).cls += e.value;
    }).observe({ type: "layout-shift", buffered: true });
  });
  await page.goto("/");
  await page.waitForTimeout(4000); // the doors, the held-back scene and the coins
  expect(await page.evaluate(() => (window as unknown as { cls: number }).cls)).toBeLessThan(0.01);
});
