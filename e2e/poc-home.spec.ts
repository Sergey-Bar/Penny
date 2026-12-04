import { createReadStream, readFileSync, statSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join, normalize } from "node:path";
import { expect, test } from "@playwright/test";

// The POC is plain static files, so it gets a tiny server of its own instead of the Next app.
const ROOT = join(process.cwd(), "website");
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml",
  ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2", ".json": "application/json", ".webm": "video/webm",
};
let server: Server;
let origin = "";
// Every test resolves relative URLs against the server started in beforeAll.
test.use({ baseURL: async ({}, provide) => provide(origin) });

test.beforeAll(async () => {
  server = createServer((req, res) => {
    let path = normalize(join(ROOT, decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname)));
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

test.describe("no-js render", () => {
  test.use({ javaScriptEnabled: false });

  test("no-js render shows every heading", async ({ page }) => {
    await page.goto("/poc-home.html");
    // Closed dialogs, and the deep dive collapsed under its own name, live inside <main> but are hidden by design.
    const headings = page.locator("main h2:not(dialog h2, details:not([open]) h2)");
    expect(await headings.count()).toBeGreaterThan(10);
    for (const h of await headings.all()) {
      await expect(h).toBeVisible();
      expect(await h.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
    }
  });
});

// WCAG relative luminance contrast; accepts rgb()/rgba() and color(srgb ...) computed values.
const contrast = (a: string, b: string) => {
  const lum = (c: string) => {
    const nums = (c.match(/[\d.]+/g) ?? []).map(Number);
    const rgb = c.startsWith("color(") ? nums.slice(0, 3) : nums.slice(0, 3).map((n) => n / 255);
    const [r, g, bl] = rgb.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

for (const colorScheme of ["light", "dark"] as const) {
  test(`ch-5 buttons are readable (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/poc-home.html");
    const btns = page.locator("#start .btn");
    await expect(btns).toHaveCount(2);
    for (const btn of await btns.all()) {
      await expect(btn).toBeVisible();
      // Against the first opaque background: the button's own, or the brand panel behind an outline button.
      const { fg, bg } = await btn.evaluate((el) => {
        let bg = "rgba(0, 0, 0, 0)";
        for (let n: Element | null = el; n && /rgba\(0, 0, 0, 0\)|transparent/.test(bg); n = n.parentElement) bg = getComputedStyle(n).backgroundColor;
        return { fg: getComputedStyle(el).color, bg };
      });
      expect(contrast(fg, bg), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
  });
}

test("hero facts keep static numbers when GitHub fails", async ({ page }) => {
  await page.route("https://api.github.com/**", (route) => route.abort());
  await page.goto("/poc-home.html");
  await page.waitForLoadState("networkidle");
  for (const key of ["stars", "downloads", "contributors"]) {
    const el = page.locator(`.hero-stats [data-gh="${key}"]`);
    await expect(el).toBeVisible();
    await expect(el).toHaveText(/^\d[\d,]*$/);
  }
});

test("map is enhanced", async ({ page }) => {
  await page.goto("/poc-home.html");
  await expect(page.locator(".hero-board")).toHaveClass(/\bis-enhanced\b/, { timeout: 3000 });
  await expect(page.locator(".hub-scene svg")).toHaveCount(1);
  // The centre tile names the whole; the island keeps its own name.
  await expect(page.locator(".hub-scene .hub-vault-label")).toHaveText("הכספת");
  await expect(page.locator(".hub-scene .hub-source-label")).toBeHidden();
});

test("a failed map script brings back the plain cards, not an empty block", async ({ page }) => {
  await page.route(/hub-map\.js/, (route) => route.abort());
  await page.goto("/poc-home.html");
  await page.waitForLoadState("load");
  const cards = page.locator(".hero-board .board-fallback .fallback-card");
  await expect(cards).toHaveCount(4);
  for (const card of await cards.all()) await expect(card).toBeVisible();
  await expect(page.locator(".hero-board .hub-wrap")).toBeHidden();
  // The board is no taller than its cards: no reserved, empty map space.
  const { board, fallback } = await page.evaluate(() => ({
    board: document.querySelector(".hero-board")!.getBoundingClientRect().height,
    fallback: document.querySelector(".hero-board .board-fallback")!.getBoundingClientRect().height,
  }));
  expect(board - fallback).toBeLessThan(40);
});

// The coverage organisations of today's index.html, counted from its own markup (one logo each there; on this page a
// sister bank that shares its group's mark shows a text monogram instead).
const indexLogos = () => {
  const html = readFileSync(join(ROOT, "index.html"), "utf8");
  const start = html.indexOf('id="coverage"');
  return (html.slice(start, html.indexOf("</section>", start)).match(/class="org-logo"><img/g) ?? []).length;
};

test("logo wall copies are hidden from assistive tech", async ({ page }) => {
  const expected = indexLogos();
  expect(expected).toBeGreaterThan(20);
  await page.goto("/poc-home.html");
  const wall = page.locator("#coverage .coverage-grid");
  await expect(wall.locator(".logo-track")).toHaveCount(2);
  const { total, shown } = await wall.evaluate((el) => {
    const orgs = [...el.querySelectorAll("li:has(.org-logo)")];
    return { total: orgs.length, shown: orgs.filter((li) => !li.closest('[aria-hidden="true"]')).length };
  });
  expect(shown).toBe(expected);
  expect(total).toBe(expected * 2); // every copy sits under aria-hidden="true"
});

test("under reduced motion chapter 2 rests: static logos, settled pipeline, no tour autoplay", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/poc-home.html");
  await expect(page.locator("#coverage .logo-track")).toHaveCount(0);
  await expect(page.locator("#coverage li:has(.org-logo)")).toHaveCount(indexLogos());
  await expect(page.locator('#how [data-output-view="transactions"]')).toBeVisible();
  await expect(page.locator("#how [data-flow-check]")).toHaveCount(4);
  for (const check of await page.locator("#how [data-flow-check]").all()) await expect(check).toHaveAttribute("data-state", "complete");
  await expect(page.locator("#demo .tour-progress")).toHaveCount(0);
});

test("chat and Q&A end complete", async ({ page, context }) => {
  // Every bubble and answer of today's index.html, read from that page itself.
  const BUBBLES = "#telegram .chat-body > :is(.day, .msg, .chat-typing), #ai .ai-q, #ai .ai-a";
  const index = await context.newPage();
  await index.goto("/index.html");
  // Source indentation differs; and this page writes money and separators as the bot itself does (src/server/bot:
  // "₪3,240", " · "), where index.html has "3,240 ₪" and ", ", so both sides are read in the bot's format.
  const squash = (texts: string[]) => texts.map((t) => t.replace(/\s+/g, " ").trim().replace(/(\d[\d,.]*) ₪/g, "₪$1").replace(/, (₪[\d,.]+), /g, " · $1 · ").replace(/(₪[\d,.]+), /g, "$1 · "));
  const expected = squash(await index.locator(BUBBLES).allTextContents());
  await index.close();
  expect(expected.length).toBeGreaterThan(6);

  await page.goto("/poc-home.html");
  // The chat loops while on screen; paused, it shows the whole thread.
  await page.locator("#telegram .chat").scrollIntoViewIfNeeded();
  await page.waitForTimeout(1500);
  await page.locator("#telegram .motion-toggle").click();
  await page.locator("#ai .ai-demo").scrollIntoViewIfNeeded();
  await page.waitForTimeout(2000);
  const bubbles = page.locator(BUBBLES);
  expect(squash(await bubbles.allTextContents())).toEqual(expected);
  for (const el of await bubbles.all()) {
    await expect(el).toBeVisible();
    expect(await el.evaluate((node) => getComputedStyle(node).opacity)).toBe("1");
  }
  // The live region was off during the moment and is back on, so a click on another example is announced.
  await expect(page.locator("#ai .ai-conversation")).toHaveAttribute("aria-live", "polite");
});

test("answer sentences split only at sentence ends, not inside numbers", async ({ page }) => {
  await page.goto("/poc-home.html");
  const parts = await page.evaluate(async () => {
    const url = "/poc-home.js"; // the page's own module instance, already loaded
    const { splitSentences } = await import(url);
    return splitSentences("חיוב בסך 86.00 ₪ בארומה. נשארו ₪2,800.");
  });
  expect(parts).toEqual(["חיוב בסך 86.00 ₪ בארומה. ", "נשארו ₪2,800."]);
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`dark stage text contrast (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/poc-home.html");
    // Each p and li against the first opaque background behind it: the ink stage, or the light compare card on it.
    const pairs = await page.locator(".ch-4").evaluate((stage) =>
      [...stage.querySelectorAll("p, li")].map((el) => {
        let bg = "rgba(0, 0, 0, 0)";
        for (let n: Element | null = el; n && /rgba\(0, 0, 0, 0\)|transparent/.test(bg); n = n.parentElement) bg = getComputedStyle(n).backgroundColor;
        return { text: (el.textContent ?? "").trim().slice(0, 40), fg: getComputedStyle(el).color, bg };
      }),
    );
    expect(pairs.length).toBeGreaterThan(50);
    for (const { text, fg, bg } of pairs) expect(contrast(fg, bg), `"${text}": ${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
    // The stage itself is ink in both page themes.
    const stage = await page.locator(".ch-4").evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(contrast(stage, "rgb(0, 0, 0)")).toBeLessThan(1.3);
  });
}

test("contributors show photos only, each named", async ({ page }) => {
  await page.route("https://api.github.com/**", (route) => route.abort());
  await page.goto("/poc-home.html");
  const section = page.locator("#contributors");
  await expect(section.locator("h2")).toHaveText("הקוד פתוח לכולם"); // kept for the anchor and screen readers
  const shown = await section.evaluate((root) => {
    const visible: string[] = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let t = walker.nextNode(); t; t = walker.nextNode()) {
      if (!t.textContent?.trim()) continue;
      let hidden = false;
      for (let el = t.parentElement; el && !hidden; el = el === root ? null : el.parentElement) {
        const s = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        hidden = s.display === "none" || s.visibility === "hidden" || s.clipPath === "inset(50%)" || r.width * r.height <= 1;
      }
      if (!hidden) visible.push(t.textContent.trim());
    }
    return visible;
  });
  expect(shown).toEqual([]);
  const imgs = section.locator("img");
  expect(await imgs.count()).toBeGreaterThan(0);
  for (const img of await imgs.all()) {
    await expect(img).toBeVisible();
    expect((await img.getAttribute("alt"))?.trim()).toBeTruthy();
  }
});

test("under reduced motion chapter 4 rests: lines drawn, every step lit", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/poc-home.html");
  await expect(page.locator("#privacy .boundary-map")).not.toHaveClass(/will-draw/);
  await expect(page.locator("#architecture")).not.toHaveClass(/will-light/);
  expect(await page.locator("#privacy .wire-in path").first().evaluate((el) => getComputedStyle(el).strokeDashoffset)).toBe("0px");
});

const MOTION_SECTIONS = ["#how", "#automation", "#one-place", "#plan", "#telegram", "#privacy"];
// Everything a demo can change: its markup (text, classes, inline styles) and the clock of each running animation.
const snapshot = (el: Element) => JSON.stringify([el.innerHTML, el.getAnimations({ subtree: true }).filter((a) => a.playState === "running").map((a) => a.currentTime)]);

test("motion sections have a pause control", async ({ page }) => {
  await page.goto("/poc-home.html");
  for (const id of MOTION_SECTIONS) {
    const section = page.locator(id);
    await section.scrollIntoViewIfNeeded();
    await page.waitForTimeout(2500); // the demo is under way
    const toggle = section.locator("button[aria-pressed]");
    await expect(toggle).toHaveCount(1);
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await expect(toggle).toHaveAttribute("aria-label", "השהיית ההדגמה"); // fixed label; aria-pressed carries the state
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(toggle).toHaveAttribute("aria-label", "השהיית ההדגמה"); // fixed label; aria-pressed carries the state
    await page.mouse.move(0, 0); // no hover transitions in the samples
    await page.waitForTimeout(1000); // the settle transitions end
    const before = await section.evaluate(snapshot);
    await page.waitForTimeout(1500);
    expect(await section.evaluate(snapshot), `${id} still changes while paused`).toBe(before);
  }
});

test("reduced motion shows final states and no toggles", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/poc-home.html");
  await expect(page.locator(".motion-toggle")).toHaveCount(0);
  for (const id of MOTION_SECTIONS) await expect(page.locator(`${id} button[aria-pressed]`)).toHaveCount(0);
  // #how: the sorted rows and the updated account, every step done.
  await expect(page.locator('#how [data-output-view="transactions"]')).toBeVisible();
  await expect(page.locator('#how [data-output-view="accounts"]')).toBeVisible();
  for (const check of await page.locator("#how [data-flow-check]").all()) await expect(check).toHaveAttribute("data-state", "complete");
  // #plan: the page's own figures.
  await expect(page.locator("#plan .plan-preview-label strong")).toHaveText(["₪520", "₪18,833", "₪790"]);
  // #telegram: the whole thread.
  for (const el of await page.locator("#telegram .chat-body > :is(.day, .msg, .chat-typing)").all()) await expect(el).toBeVisible();
  // #privacy: lines drawn, no packets.
  await expect(page.locator("#privacy .pk")).toHaveCount(0);
});

// The floating stack (accessibility, Pip, back to top) never rests on a call to action or a pause control. Pip and back
// to top step aside where they would; the accessibility button never hides (under 1344px it is docked in the bar).
const FLOATING = [".a11y-trigger", ".pip-btn", ".back-to-top"]; // checked against main's controls, so a docked button in the bar counts too
const floatingBoxes = (page: import("@playwright/test").Page) =>
  page.evaluate((sels) => {
    const shown = (el: Element) => {
      for (let n: Element | null = el; n; n = n.parentElement) if (Number(getComputedStyle(n).opacity) < 0.5 || getComputedStyle(n).visibility === "hidden") return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.bottom > 0 && r.top < innerHeight;
    };
    const box = (el: Element) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, name: el.className || el.tagName }; };
    const floating = sels.flatMap((s) => [...document.querySelectorAll(s)]).filter(shown).map(box);
    // Controls that have scrolled under the sticky bar are not on screen.
    const barBottom = document.querySelector(".nav")?.getBoundingClientRect().bottom ?? 0;
    const targets = [...document.querySelectorAll("main a.btn, main button")].filter((el) => shown(el) && el.getBoundingClientRect().bottom > barBottom).map(box)
      .map((t) => (t.y < barBottom ? { ...t, h: t.h - (barBottom - t.y), y: barBottom } : t)); // only the part below the bar shows
    return { floating, targets };
  }, FLOATING);
const overlap = (a: { x: number; y: number; w: number; h: number }, b: typeof a) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

// 1024 is in the range (641-1343px) where the side margin is too narrow for the stack: there the accessibility button is docked in the bar.
for (const width of [1440, 1024, 375]) {
  test(`floating buttons never overlap (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.route("https://api.github.com/**", (route) => route.abort());
    await page.goto("/poc-home.html");
    await expect(page.locator(".pip-btn")).toHaveCount(1, { timeout: 8000 }); // Pip arrives when the page is idle
    await page.waitForTimeout(400);
    const check = async (where: string) => {
      const { floating, targets } = await floatingBoxes(page);
      for (let i = 0; i < floating.length; i++)
        for (let j = i + 1; j < floating.length; j++) expect(overlap(floating[i], floating[j]), `${where}: ${floating[i].name} on ${floating[j].name}`).toBe(false);
      for (const f of floating) for (const t of targets) expect(overlap(f, t), `${where}: ${f.name} on ${t.name}`).toBe(false);
      return floating.length;
    };
    // The first screen: the accessibility button always shows, clear of every CTA. At 1440 Pip shows beside it in the
    // side margin (back to top waits for the first scroll); at 375 the map's chips fill the bottom corners, so Pip steps aside.
    const a11y = page.locator(".a11y-trigger");
    await expect(a11y).toBeVisible();
    expect(await a11y.evaluate((el) => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && getComputedStyle(el).opacity === "1"; })).toBe(true);
    const first = await check("first viewport");
    if (width === 1440) expect(first).toBe(2);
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
    expect(most, "the whole stack shows somewhere down the page").toBe(3);
  });
}

test("the page shows no Pip rename, colour or shape controls", async ({ page }) => {
  await page.goto("/poc-home.html");
  const pip = page.locator(".pip-pet");
  await expect(pip).toHaveCount(1, { timeout: 8000 });
  await page.locator(".pip-btn").click();
  await expect(page.locator(".pip-bubble")).toBeVisible();
  // The bubble offers only "hide"; the customizer (name, colour, size, look, head shape) is not on the page at all.
  await expect(page.locator(".pip-bubble .pip-link")).toHaveCount(1);
  await expect(page.locator(".pip-panel, .pip-swatches, .pip-color, .pip-seg, input[name^='pip-'], select[name^='pip-']")).toHaveCount(0);
  // Pip takes the theme's colour, not a saved one.
  await page.evaluate(() => localStorage.setItem("penny.site.pip", JSON.stringify({ name: "X", color: "#ff0000" })));
  await page.reload();
  await expect(page.locator(".pip-btn")).toHaveCount(1, { timeout: 8000 });
  await expect(page.locator(".pip-btn")).not.toHaveAttribute("aria-label", /^X,/);
  const faceColor = await page.locator("boop-face").getAttribute("color");
  expect(faceColor).not.toBe("#ff0000");
});

test("nav is minimal", async ({ page, context }) => {
  // Every link of today's index.html header, read from that page itself.
  const index = await context.newPage();
  await index.goto("/index.html");
  const original = await index.locator("header.nav a[href]").evaluateAll((els) => [...new Set(els.map((a) => a.getAttribute("href")))]);
  await index.close();
  expect(original.length).toBeGreaterThan(10);

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/poc-home.html");
  const items = page.locator(".nav-links > li");
  const visible = await items.evaluateAll((els) => els.filter((el) => el.getBoundingClientRect().width > 0).length);
  expect(visible).toBeGreaterThan(0);
  expect(visible).toBeLessThanOrEqual(4);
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
  for (const summary of await prefs.all()) expect((await summary.boundingBox())!.width).toBeLessThanOrEqual(40);
  await expect(page.locator(".nav-end [data-download-open]")).toHaveText("הורדה");
  const hrefs = await page.locator("[href]").evaluateAll((els) => els.map((a) => a.getAttribute("href")));
  for (const href of original) expect(hrefs, `nav link ${href}`).toContain(href);
  for (const hook of ["[data-download-open]", "[data-theme-control]", "[data-lang-control]"]) expect(await page.locator(`header ${hook}`).count(), hook).toBeGreaterThan(0);
});

test("architecture is collapsed", async ({ page }) => {
  await page.goto("/poc-home.html");
  const hood = page.locator("details:has(#architecture)");
  await expect(hood).toHaveCount(1);
  await expect(hood).not.toHaveAttribute("open", "");
  await expect(page.locator("#architecture h2")).toBeHidden();
  // Every step heading of the section is still there, and the footer links to it.
  await expect(page.locator("#architecture h3.tech-h")).toHaveCount(7);
  await page.locator('footer a[href="#architecture"]').click();
  await expect(hood).toHaveAttribute("open", "");
  await expect(page.locator("#architecture h2")).toBeInViewport();
  // Arriving by address opens it too.
  const fresh = await page.context().newPage();
  await fresh.goto("/poc-home.html#architecture");
  await expect(fresh.locator("details:has(#architecture)")).toHaveAttribute("open", "");
  await expect(fresh.locator("#architecture h2")).toBeInViewport();
  await fresh.close();
});

test("a malformed address hash does not stop the page", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.goto("/poc-home.html#%E0%A4%A");
  // The parts that start last still ran: the accessibility button is docked in the bar, and the download sheet opens.
  await expect(page.locator(".nav .a11y-trigger")).toBeVisible();
  await page.locator(".nav-end [data-download-open]").click();
  await expect(page.locator("#download-dialog")).toBeVisible();
  expect(errors).toEqual([]);
});

// Product screenshots: the dark set under the dark theme, the light set under the light one, including a live switch
// from the theme control and the preview dialog. Without JS (fail-open) they are the light ones.
const PRODUCT_SHOTS = "img[src*='shots/'], img[src^='demo/'], source[srcset*='shots/']";
const shotUrls = (page: import("@playwright/test").Page) =>
  page.locator(PRODUCT_SHOTS).evaluateAll((els) => els.map((el) => el.getAttribute(el.matches("source") ? "srcset" : "src") ?? ""));
for (const colorScheme of ["light", "dark"] as const) {
  test(`screenshots follow theme (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto("/poc-home.html");
    await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
    const urls = await shotUrls(page);
    expect(urls.length).toBe(11); // 6 screenshots (tour, net worth, portfolio), 4 phone variants, the computer's screen
    for (const url of urls) {
      if (colorScheme === "dark") expect(url, url).toContain("/dark/");
      else expect(url, url).not.toContain("/dark/");
    }
    await expect(page.locator("#privacy .desk-screen img")).toHaveAttribute("src", colorScheme === "dark" ? /\/dark\/home\.webp$/ : /^assets\/shots\/he\/home\.webp$/);
    // Every picture really loads: the images this viewport shows decode, and each phone variant's file is there.
    const widths = await page.evaluate(() =>
      Promise.all(
        [...document.querySelectorAll<HTMLImageElement>('img[src*="assets/shots/"]')].map(async (img) => {
          img.loading = "eager";
          await img.decode().catch(() => {});
          return [img.currentSrc, img.naturalWidth] as const;
        }),
      ),
    );
    for (const [src, width] of widths) expect(width, src).toBeGreaterThan(0);
    for (const url of urls) expect((await page.request.get(new URL(url, page.url()).href)).ok(), url).toBe(true);
  });
}

test("screenshots switch with the theme control, preview included", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/poc-home.html");
  await page.locator("#one-place .shot").first().click();
  const preview = page.locator("#shot-dialog img");
  await expect(page.locator("#shot-dialog")).toBeVisible();
  await expect(preview).not.toHaveAttribute("src", /\/dark\//);
  // The theme changes under the open preview (another tab, or the OS while on System): the preview follows.
  await page.evaluate(() => { document.documentElement.dataset.theme = "dark"; });
  await expect(preview).toHaveAttribute("src", /\/dark\/fi\.webp$/);
  await page.keyboard.press("Escape");
  for (const url of await shotUrls(page)) expect(url, url).toContain("/dark/");
  // And back to light from the bar's own control.
  await page.locator(".nav-prefs .pref-menu:has([data-theme-control]) > summary").click();
  await page.locator('.nav-prefs [data-theme-control] [data-set="light"]').click();
  for (const url of await shotUrls(page)) expect(url, url).not.toContain("/dark/");
  // A light preview image now opens.
  await page.locator("#one-place .shot").first().click();
  await expect(preview).toHaveAttribute("src", /\/assets\/shots\/he\/fi\.webp$/);
});

test("contributors: one over the cap shows everyone, no +1 tile", async ({ page }) => {
  const people = Array.from({ length: 44 }, (_, i) => ({ login: `person${i + 1}`, type: "User", contributions: 60 - i, avatar_url: `http://127.0.0.1:9/a${i}.png?v=4` }));
  await page.route("https://api.github.com/repos/Sergey-Bar/Penny/contributors**", (r) => r.fulfill({ json: people }));
  await page.route("https://api.github.com/repos/Sergey-Bar/Penny", (r) => r.abort());
  await page.route("https://api.github.com/repos/Sergey-Bar/Penny/releases**", (r) => r.abort());
  await page.goto("/poc-home.html");
  const list = page.locator("#contributors .people");
  await expect(list.locator('a[href$="/person44"]')).toHaveCount(1);
  await expect(list.locator("li")).toHaveCount(48); // the 44 and the 4 snapshot people the mock leaves out: cap 47 + 1
  await expect(list.locator(".people-more")).toHaveCount(0);
  await expect(list.locator("li:not([hidden])")).toHaveCount(48);
});

test("contributors: many people end in one quiet +N tile", async ({ page }) => {
  const people = Array.from({ length: 60 }, (_, i) => ({ login: `person${i + 1}`, type: "User", contributions: 60 - i, avatar_url: `http://127.0.0.1:9/a${i}.png?v=4` }));
  await page.route("https://api.github.com/repos/Sergey-Bar/Penny/contributors**", (r) => r.fulfill({ json: people }));
  await page.route("https://api.github.com/repos/Sergey-Bar/Penny", (r) => r.abort());
  await page.route("https://api.github.com/repos/Sergey-Bar/Penny/releases**", (r) => r.abort());
  await page.goto("/poc-home.html");
  const list = page.locator("#contributors .people");
  await expect(list.locator('a[href$="/person60"]')).toHaveCount(1); // the live list is in
  const total = await list.locator("li:not(.people-more)").count(); // gh-stats keeps snapshot people the API missed
  expect(total).toBeGreaterThanOrEqual(60);
  await expect(list.locator("li:not([hidden])")).toHaveCount(48); // 47 photos and the tile
  const more = list.locator(".people-more a");
  await expect(more).toHaveText(`+${total - 47}`);
  await expect(more).toHaveAttribute("aria-label", `ועוד ${total - 47} תורמים בגיטהאב`);
  // Every shown photo is named, and the names are not doubled by a title tooltip.
  for (const img of await list.locator("li:not([hidden]) img").all()) {
    expect(await img.getAttribute("alt")).toMatch(/^person\d+$/);
    expect(await img.getAttribute("title")).toBeNull();
  }
});

for (const width of [375, 768, 1440]) {
  test(`no page wider than viewport (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/poc-home.html");
    await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 30)); } });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    // main clips its overflow (overflow-x: clip), so the page width alone cannot see a box that sticks out inside it.
    // Every rendered box must sit within the window (±1px), except content that is meant to run past it inside its own
    // scroller, mask or crop: the drifting logo rows, the phone's scrolling row of map chips, the map's masked grid,
    // the cropped screenshots (the full image behind a panel-sized frame) and words kept only for assistive tech.
    const INTENTIONAL = ".logo-track, .hub-chips, .hub-scene svg > rect[mask], .crop > *, .sr, #contributors :is(.project-links, .cta)";
    const out = await page.evaluate((skip) =>
      [...document.querySelectorAll("main *, footer *")]
        .filter((el) => !el.closest(skip) && !el.closest("dialog, details:not([open])") && el.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
        .map((el) => ({ el, r: el.getBoundingClientRect() }))
        .filter(({ r }) => r.width > 0 && r.height > 0 && (r.left < -1 || r.right > innerWidth + 1))
        .map(({ el, r }) => `${el.tagName}.${el.getAttribute("class") ?? ""} [${Math.round(r.left)}, ${Math.round(r.right)}]`), INTENTIONAL);
    expect(out).toEqual([]);
  });
}

test("reduced motion leaves nothing hidden", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/poc-home.html");
  await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 30)); } });
  await page.waitForTimeout(500);
  // Every rendered element in main that carries its own text is fully opaque, counting every ancestor up to <main>
  // (closed dialogs and details are not rendered): a faded wrapper hides its words as surely as their own opacity.
  const faded = await page.evaluate(() =>
    [...document.querySelectorAll("main *")]
      .filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()) && el.checkVisibility({ visibilityProperty: true }))
      .filter((el) => !el.closest(".shot-zoom-label")) // a hover/focus hint on pointer devices, not motion-gated content
      .map((el) => {
        let opacity = 1;
        for (let n: Element | null = el; n && n.tagName !== "MAIN"; n = n.parentElement) opacity *= +getComputedStyle(n).opacity;
        return { el, opacity };
      })
      .filter(({ opacity }) => opacity < 1)
      .map(({ el, opacity }) => `${el.tagName}.${el.className}: ${opacity}`),
  );
  expect(faded).toEqual([]);
  expect(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").length)).toBe(0);
  // Lockstep with the motion amendment: no pause/play toggles at all.
  await expect(page.locator(".motion-toggle")).toHaveCount(0);
  for (const id of MOTION_SECTIONS) await expect(page.locator(`${id} button[aria-pressed]`)).toHaveCount(0);
});

// Artifacts for review, not baselines: test-results/poc-home/{width}-{scheme}.png. Reduced motion, so every demo is
// shot in its designed final state rather than wherever its loop happened to be.
for (const colorScheme of ["light", "dark"] as const) {
  test(`screenshot matrix (${colorScheme})`, async ({ page }) => {
    await page.route("https://api.github.com/**", (route) => route.abort());
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    for (const width of [375, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/poc-home.html");
      // Walk the page once so lazy images load and every chapter has met the viewport.
      await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 400) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } scrollTo(0, 0); });
      await page.waitForFunction(() => [...document.images].every((i) => i.complete && (i.naturalWidth > 0 || !i.currentSrc)), null, { timeout: 15_000 });
      await page.waitForTimeout(500);
      // Chrome repeats content past a 16384px capture, so the page is saved as numbered 8000px bands, top to bottom.
      const height = await page.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0, n = 1; y < height; y += 8000, n++) {
        const clip = { x: 0, y, width, height: Math.min(8000, height - y) };
        await page.screenshot({ path: `test-results/poc-home/${width}-${colorScheme}-${n}.png`, fullPage: true, clip, animations: "disabled" });
      }
    }
  });
}

// A slow map script used to paint the short fallback first and then swap in the map (CLS 0.44), and the stats count-up
// used to reflow its line. With the script held back 1.5s, the page must still not shift.
test("the page does not shift while it loads", async ({ page }) => {
  await page.setViewportSize({ width: 1350, height: 940 });
  await page.route(/hub-map\.js/, async (route) => { await new Promise((r) => setTimeout(r, 1500)); await route.continue(); });
  await page.addInitScript(() => {
    (window as unknown as { cls: number }).cls = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!e.hadRecentInput) (window as unknown as { cls: number }).cls += e.value;
    }).observe({ type: "layout-shift", buffered: true });
  });
  await page.goto("/poc-home.html");
  await expect(page.locator(".hero-board")).toHaveClass(/\bis-enhanced\b/, { timeout: 5000 });
  await page.waitForTimeout(2000); // the count-up ends
  expect(await page.evaluate(() => (window as unknown as { cls: number }).cls)).toBeLessThan(0.01);
});
