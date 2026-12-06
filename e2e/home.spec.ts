import { createReadStream, readFileSync, statSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join, normalize } from "node:path";
import { expect, test } from "@playwright/test";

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

test.describe("no-js render", () => {
  test.use({ javaScriptEnabled: false });

  test("no-js: the hero shows both of its options as plain links with their words", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.locator(".ch-1 .start-go")).toBeHidden();
    const demo = page.locator(".ch-1 .opt-demo");
    const download = page.locator(".ch-1 .opt-download");
    await expect(demo).toBeVisible();
    await expect(demo).toHaveText("נסו אותי");
    await expect(demo).toHaveAttribute("href", "https://penny-finance-demo.vercel.app/");
    await expect(download).toBeVisible();
    await expect(download).toHaveText("הורדה בחינם");
    await expect(download).toHaveAttribute("href", "install.html");
  });

  test("no-js render shows every heading", async ({ page }) => {
    await page.goto("/");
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
    await page.goto("/");
    const btns = page.locator("#start .btn");
    await expect(btns).toHaveCount(2);
    for (const btn of await btns.all()) {
      await expect(btn).toBeVisible();
      // Against the first opaque background: the button's own, or the brand panel behind an outline button.
      const { fg, bg } = await btn.evaluate((el) => {
        let bg = "rgba(0, 0, 0, 0)";
        for (
          let n: Element | null = el;
          n && /rgba\(0, 0, 0, 0\)|transparent/.test(bg);
          n = n.parentElement
        )
          bg = getComputedStyle(n).backgroundColor;
        return { fg: getComputedStyle(el).color, bg };
      });
      expect(contrast(fg, bg), `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
  });
}

test("hero facts keep static numbers when GitHub fails", async ({ page }) => {
  await page.route("https://api.github.com/**", (route) => route.abort());
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  for (const key of ["stars", "downloads", "contributors"]) {
    const el = page.locator(`.hero-stats [data-gh="${key}"]`);
    await expect(el).toBeVisible();
    await expect(el).toHaveText(/^\d[\d,]*$/);
  }
});

test("map is enhanced", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".hero-board")).toHaveClass(/\bis-enhanced\b/, { timeout: 3000 });
  await expect(page.locator(".hub-scene svg")).toHaveCount(1);
  // The centre tile names the whole; the island keeps its own name.
  await expect(page.locator(".hub-scene .hub-vault-label")).toHaveText("הכספת");
  await expect(page.locator(".hub-scene .hub-source-label")).toBeHidden();
});

test("a failed map script brings back the plain cards, not an empty block", async ({ page }) => {
  await page.route(/hub-map\.js/, (route) => route.abort());
  await page.goto("/");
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

// The coverage organisations, counted from the page's own markup (a logo each; a sister bank that shares its group's
// mark shows a text monogram instead).
const indexLogos = () => {
  const html = readFileSync(join(ROOT, "index.html"), "utf8");
  const start = html.indexOf('id="coverage"');
  return (html.slice(start, html.indexOf("</section>", start)).match(/class="org-logo[" ]/g) ?? [])
    .length;
};

test("logo wall copies are hidden from assistive tech", async ({ page }) => {
  const expected = indexLogos();
  expect(expected).toBeGreaterThan(20);
  await page.goto("/");
  const wall = page.locator("#coverage .coverage-grid");
  await expect(wall.locator(".logo-track")).toHaveCount(2);
  const { total, shown } = await wall.evaluate((el) => {
    const orgs = [...el.querySelectorAll("li:has(.org-logo)")];
    return {
      total: orgs.length,
      shown: orgs.filter((li) => !li.closest('[aria-hidden="true"]')).length,
    };
  });
  expect(shown).toBe(expected);
  expect(total).toBe(expected * 2); // every copy sits under aria-hidden="true"
});

test("under reduced motion chapter 2 rests: static logos, settled pipeline, no tour autoplay", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator("#coverage .logo-track")).toHaveCount(0);
  await expect(page.locator("#coverage li:has(.org-logo)")).toHaveCount(indexLogos());
  await expect(page.locator('#how [data-output-view="transactions"]')).toBeVisible();
  await expect(page.locator("#how [data-flow-check]")).toHaveCount(4);
  for (const check of await page.locator("#how [data-flow-check]").all())
    await expect(check).toHaveAttribute("data-state", "complete");
  await expect(page.locator("#demo .tour-progress")).toHaveCount(0);
});

test("chat and Q&A end complete", async ({ page, context }) => {
  // Every bubble and answer of today's index.html, read from that page itself.
  const BUBBLES = "#telegram .chat-body > :is(.day, .msg, .chat-typing), #ai .ai-q, #ai .ai-a";
  const index = await context.newPage();
  await index.goto("/index.html");
  // Source indentation differs; and this page writes money and separators as the bot itself does (src/server/bot:
  // "₪3,240", " · "), where index.html has "3,240 ₪" and ", ", so both sides are read in the bot's format.
  const squash = (texts: string[]) =>
    texts.map((t) =>
      t
        .replace(/\s+/g, " ")
        .trim()
        .replace(/(\d[\d,.]*) ₪/g, "₪$1")
        .replace(/, (₪[\d,.]+), /g, " · $1 · ")
        .replace(/(₪[\d,.]+), /g, "$1 · "),
    );
  const expected = squash(await index.locator(BUBBLES).allTextContents());
  await index.close();
  expect(expected.length).toBeGreaterThan(6);

  await page.goto("/");
  // The chat plays once when it shows, then rests on the whole thread.
  await page.locator("#telegram .chat").scrollIntoViewIfNeeded();
  await expect(page.locator("#telegram .motion-toggle")).toBeVisible();
  await expect(page.locator("#telegram .motion-toggle")).toBeHidden({ timeout: 30_000 });
  await page.locator("#ai .ai-demo").scrollIntoViewIfNeeded();
  await page.waitForTimeout(2000);
  const bubbles = page.locator(BUBBLES);
  expect(squash(await bubbles.allTextContents())).toEqual(expected);
  for (const el of await bubbles.all()) {
    await expect(el).toBeVisible();
    expect(await el.evaluate((node) => getComputedStyle(node).opacity)).toBe("1");
  }
  // The bot writes money as "₪86.00", never a number followed by " ₪". (The visitor's own message is a forwarded card
  // SMS and keeps the card company's format.)
  for (const text of await page
    .locator("#telegram :is(.chat-pinned, .msg:not(.me), .copy, .head-center)")
    .allInnerTexts())
    expect(text).not.toMatch(/\d ₪/);
  // The live region was off during the moment and is back on, so a click on another example is announced.
  await expect(page.locator("#ai .ai-conversation")).toHaveAttribute("aria-live", "polite");
});

test("answer sentences split only at sentence ends, not inside numbers", async ({ page }) => {
  await page.goto("/");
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
    await page.goto("/");
    // Each p and li against the first opaque background behind it: the ink stage, or the light compare card on it.
    const pairs = await page.locator(".ch-4").evaluate((stage) =>
      [...stage.querySelectorAll("p, li")].map((el) => {
        let bg = "rgba(0, 0, 0, 0)";
        for (
          let n: Element | null = el;
          n && /rgba\(0, 0, 0, 0\)|transparent/.test(bg);
          n = n.parentElement
        )
          bg = getComputedStyle(n).backgroundColor;
        return {
          text: (el.textContent ?? "").trim().slice(0, 40),
          fg: getComputedStyle(el).color,
          bg,
        };
      }),
    );
    expect(pairs.length).toBeGreaterThan(50);
    for (const { text, fg, bg } of pairs)
      expect(contrast(fg, bg), `"${text}": ${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
    // The stage itself is ink in both page themes.
    const stage = await page
      .locator(".ch-4")
      .evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(contrast(stage, "rgb(0, 0, 0)")).toBeLessThan(1.3);
  });
}

test("contributors: a heading and a sub-line, then photos only, each named", async ({ page }) => {
  await page.route("https://api.github.com/**", (route) => route.abort());
  await page.goto("/");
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
  ]);
  const imgs = section.locator("img");
  expect(await imgs.count()).toBeGreaterThan(0);
  for (const img of await imgs.all()) {
    await expect(img).toBeVisible();
    expect((await img.getAttribute("alt"))?.trim()).toBeTruthy();
  }
});

test("under reduced motion chapter 4 rests: lines drawn, every step lit", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator("#privacy .boundary-map")).not.toHaveClass(/will-draw/);
  await expect(page.locator("#architecture")).not.toHaveClass(/will-light/);
  expect(
    await page
      .locator("#privacy .lane-in")
      .first()
      .evaluate((el) => getComputedStyle(el).strokeDashoffset),
  ).toBe("0px");
});

const MOTION_SECTIONS = ["#how", "#automation", "#one-place", "#plan", "#telegram", "#privacy"];
// Everything a demo can change: its markup (text, classes, inline styles) and the clock of each running animation.
const snapshot = (el: Element) =>
  JSON.stringify([
    el.innerHTML,
    el
      .getAnimations({ subtree: true })
      .filter((a) => a.playState === "running")
      .map((a) => a.currentTime),
  ]);

test("motion sections have a pause control", async ({ page }) => {
  await page.goto("/");
  for (const id of MOTION_SECTIONS) {
    const section = page.locator(id);
    await section.scrollIntoViewIfNeeded();
    await page.waitForTimeout(2500); // the demo is under way
    const toggle = section.locator("button[aria-pressed]");
    await expect(toggle).toHaveCount(1);
    await expect(toggle).toBeVisible();
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await expect(toggle).toHaveAttribute("aria-label", "השהיית ההדגמה"); // fixed label; aria-pressed carries the state
    await expect(section.locator(".motion-restart")).toHaveAttribute(
      "aria-label",
      "הפעלה מחדש של ההדגמה",
    );
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(toggle).toHaveAttribute("aria-label", "השהיית ההדגמה"); // fixed label; aria-pressed carries the state
    await page.mouse.move(0, 0); // no hover transitions in the samples
    await page.waitForTimeout(400);
    const before = await section.evaluate(snapshot);
    await page.waitForTimeout(1500);
    expect(await section.evaluate(snapshot), `${id} still changes while paused`).toBe(before);
    // Play carries on from where it was.
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
  }
});

// Every demo plays once, then rests: the pause button goes, the restart button stays, nothing moves any more.
test("a demo plays once and settles", async ({ page }) => {
  await page.goto("/");
  const map = page.locator("#privacy .boundary-map");
  await map.scrollIntoViewIfNeeded();
  await expect(map.locator(".motion-toggle")).toBeVisible();
  await expect(map.locator(".lane-packet").first()).toBeAttached({ timeout: 8000 });
  await expect(map.locator(".motion-toggle")).toBeHidden({ timeout: 20_000 });
  await expect(map.locator(".motion-restart")).toBeVisible();
  await expect(map.locator(".lane-packet")).toHaveCount(0);
  const before = await map.evaluate(snapshot);
  await page.waitForTimeout(1500);
  expect(await map.evaluate(snapshot)).toBe(before);
});

test("restart plays a demo again from the start", async ({ page }) => {
  await page.goto("/");
  const plan = page.locator("#plan");
  await plan.locator(".plan-grid").scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);
  // Mid-way: a later month shows. Restart: January again, then the months play.
  await expect(plan.locator(".plan-month")).not.toHaveText("ינואר", { timeout: 8000 });
  await plan.locator(".motion-restart").click();
  await expect(plan.locator(".plan-month")).toHaveText("ינואר");
  await expect(plan.locator(".motion-toggle")).toBeVisible();
  await expect(plan.locator(".plan-month")).toHaveText("פברואר", { timeout: 8000 });
});

// The board's own figures: what the map ends on, and what reduced motion, motion off and no animation show.
const MAP_END = { worth: "₪80,000", left: "₪5,700", used: "72%" };
const mapFigures = (scene: import("@playwright/test").Locator) =>
  scene.evaluate((s) => ({
    worth: s.querySelector(".t-val-a")!.textContent,
    left: s.querySelector(".t-val-b")!.textContent,
    used: s.querySelector(".t-val-c")!.textContent,
  }));

test("the hero map: data packets travel each hairline into the vault once, with no amounts, and the board lands on its own figures", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const scene = page.locator(".hub-scene");
  // The islands show their names only: no amount under any of them.
  await expect(scene.locator(".island-sum")).toHaveCount(0);
  for (const label of await scene.locator(".island-label").allTextContents())
    expect(label).not.toMatch(/\d/);
  // Under way: plain packets, no words or amounts, each moving towards the vault (the map's centre, 0 0).
  const routes = await scene.locator(".hub-route .link[data-route-for]").count();
  const seen = new Map<string, number[]>(); // island → its packet's distances from the centre, in order
  let most = 0;
  const started = Date.now();
  while (Date.now() - started < 10_000) {
    const now = await scene.locator(".map-flow").evaluate((lane) => ({
      text: lane.textContent,
      at: [...lane.querySelectorAll(".map-packet")].map((g) => {
        const m = (g as SVGGElement).transform.baseVal.consolidate()?.matrix;
        return [(g as SVGGElement).dataset.from!, m ? Math.hypot(m.e, m.f) : NaN] as const;
      }),
    }));
    expect(now.text).toBe("");
    most = Math.max(most, now.at.length);
    for (const [from, d] of now.at) seen.set(from, [...(seen.get(from) ?? []), d]);
    if (most && !now.at.length) break;
    await page.waitForTimeout(40);
  }
  expect(routes).toBeGreaterThan(1);
  expect(most).toBeGreaterThan(1); // staggered: several on their way at once
  expect(most).toBeLessThanOrEqual(routes);
  expect(seen.size).toBe(routes); // one from every island
  for (const [from, ds] of seen) {
    const d = ds.filter(Number.isFinite);
    expect(d.at(-1)!, from).toBeLessThan(d[0]);
  } // inward
  await expect(page.locator(".hub-scene-wrap .motion-toggle")).toBeHidden({ timeout: 15_000 });
  await expect(scene.locator(".map-packet")).toHaveCount(0);
  expect(await mapFigures(scene)).toEqual(MAP_END);
  // Restart: the figures begin a little below and ease up to the same final values as the data arrives.
  await page.locator(".hub-scene-wrap .motion-restart").click();
  await expect.poll(() => mapFigures(scene).then((f) => f.worth)).toBe("₪76,000");
  await expect(scene.locator(".map-packet").first()).toBeAttached({ timeout: 5000 });
  await expect.poll(() => mapFigures(scene), { timeout: 15_000 }).toEqual(MAP_END);
});
test("the hero map rests on its final figures under reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const scene = page.locator(".hub-scene");
  await expect(scene.locator(".t-val-a")).toHaveText(MAP_END.worth);
  expect(await mapFigures(scene)).toEqual(MAP_END);
  await expect(scene.locator(".map-packet, .island-sum")).toHaveCount(0);
});

test("the hero map's restart sits inside the map frame's top start corner", async ({ browser }) => {
  for (const width of [375, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, locale: "he-IL" });
    const page = await context.newPage();
    await page.goto("/");
    const { ctrl, frame, hub } = await page.evaluate(() => {
      const r = (s: string) => document.querySelector(s)!.getBoundingClientRect().toJSON();
      return {
        ctrl: r(".hub-scene-wrap > .motion-ctrl"),
        frame: r(".hub-scene-wrap"),
        hub: r(".ch-1 .hub"),
      };
    });
    // In the frame (the panel that holds map, chips and card), near its top and its right (start) edge.
    expect(ctrl.top - hub.top).toBeGreaterThanOrEqual(8);
    expect(ctrl.top - frame.top).toBeLessThan(32);
    expect(hub.right - ctrl.right).toBeGreaterThanOrEqual(8);
    expect(hub.right - ctrl.right).toBeLessThan(32);
    await context.close();
  }
});

test("#how: a packet leaves every source row, the stages take the focus in turn, all three end complete", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const flow = page.locator("#how .incoming-flow");
  const story = flow.locator(".ingest-story");
  await flow.scrollIntoViewIfNeeded();
  await expect(story).toHaveAttribute("data-stage", "input");
  // Every source row has a logo mark, and no bare count heads the list.
  const rows = flow.locator(".ingest-input-row");
  expect(await rows.count()).toBeGreaterThanOrEqual(6);
  for (const row of await rows.all()) {
    await expect(row.locator("img")).toHaveCount(1);
    await expect(row).not.toHaveText(/\d/); // just the business name with its mark: no amount, no raw descriptor
  }
  await expect(flow.locator(".ingest-count")).toHaveCount(0);
  // One rail per row, and at least one packet on the way.
  expect(await flow.locator(".ingest-rail-input .ingest-flow-tracks path").count()).toBe(
    await rows.count(),
  );
  await expect(flow.locator(".flow-packet").first()).toBeAttached({ timeout: 6000 });
  await expect(story).toHaveAttribute("data-stage", "engine");
  await expect(story).toHaveAttribute("data-stage", "output", { timeout: 15_000 });
  await expect(flow.locator(".motion-toggle")).toBeHidden({ timeout: 15_000 });
  await expect(story).not.toHaveAttribute("data-stage", /./);
  for (const check of await flow.locator("[data-flow-check]").all())
    await expect(check).toHaveAttribute("data-state", "complete");
  await expect(flow.locator('[data-output-view="transactions"]')).toBeVisible();
  await expect(flow.locator('[data-output-view="accounts"]')).toBeVisible();
  // The three stages are one size.
  await expect(flow.locator(".ingest-panel")).toHaveCount(3);
  const sizes = await flow.locator(".ingest-panel").evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      return [Math.round(r.width), Math.round(r.height)];
    }),
  );
  for (const [w, h] of sizes) {
    expect(Math.abs(w - sizes[0][0])).toBeLessThanOrEqual(2);
    expect(Math.abs(h - sizes[0][1])).toBeLessThanOrEqual(2);
  }
});

test("the tour's own pause and restart act at once, under the pointer and under keyboard focus", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const tour = page.locator(".ch-2 .product-tour");
  await tour.scrollIntoViewIfNeeded();
  const tabs = tour.locator('[role="tab"]');
  const restart = tour.locator(".motion-restart");
  // Mouse: ↻ with the pointer left resting on it; the demo still moves on to the next tab.
  await restart.waitFor();
  await restart.hover();
  await restart.click();
  await expect(tabs.nth(0)).toHaveAttribute("aria-selected", "true");
  await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true", { timeout: 10_000 });
  // Keyboard: focus on pause, pause, then play again; the demo moves on while focus stays on the control.
  await page.mouse.move(5, 5);
  const pause = tour.locator(".motion-toggle");
  await pause.focus();
  await page.keyboard.press("Enter");
  await expect(pause).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Enter");
  await expect(pause).toHaveAttribute("aria-pressed", "false");
  await expect(tabs.nth(2)).toHaveAttribute("aria-selected", "true", { timeout: 10_000 });
});

// Every progress or loading line stays inside its own element, ends included: no line poking past a rounded edge.
const inside = (
  a: DOMRect | { left: number; top: number; right: number; bottom: number },
  b: { left: number; top: number; right: number; bottom: number },
) =>
  a.left >= b.left - 1 && a.right <= b.right + 1 && a.top >= b.top - 1 && a.bottom <= b.bottom + 1;
for (const width of [375, 1440]) {
  test(`progress indicators stay inside their containers (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const rect = (sel: string) =>
      page
        .locator(sel)
        .first()
        .evaluate((el) => el.getBoundingClientRect().toJSON());
    // The tour: a fill inside the chosen pill, clipped to its rounded shape.
    await page.locator("#demo .product-tour").scrollIntoViewIfNeeded();
    await page.waitForTimeout(2500);
    const track = page.locator("#demo .tour-progress");
    const style = await track.evaluate((el) => ({
      overflow: getComputedStyle(el).overflow,
      radius: parseFloat(getComputedStyle(el).borderTopLeftRadius),
      h: el.getBoundingClientRect().height,
    }));
    expect(style.overflow).toBe("hidden");
    expect(style.radius).toBeGreaterThanOrEqual(style.h / 2);
    const fill = await rect("#demo .tour-progress i");
    expect(fill.width).toBeGreaterThan(2); // under way
    expect(inside(fill, await rect("#demo .tour-progress"))).toBe(true);
    expect(
      inside(
        await rect("#demo .tour-progress"),
        await rect('#demo [role="tab"][aria-selected="true"]'),
      ),
    ).toBe(true);
    expect(inside(await rect("#demo .tour-progress"), await rect("#demo .tabs"))).toBe(true);
    // The vault's scene line, the import engine's line and the plan's bars.
    await page.locator("#sample-vault").scrollIntoViewIfNeeded();
    expect(inside(await rect(".vault-progress"), await rect(".vault-scenes"))).toBe(true);
    await page.locator("#how .ingest-progress").scrollIntoViewIfNeeded();
    expect(inside(await rect("#how .ingest-progress i"), await rect("#how .ingest-progress"))).toBe(
      true,
    );
    await page.locator("#plan .plan-bars").scrollIntoViewIfNeeded();
    for (const bar of await page.locator("#plan .plan-bars i").all())
      expect(
        inside(
          await bar.evaluate((el) => el.getBoundingClientRect().toJSON()),
          await rect("#plan .plan-bars"),
        ),
      ).toBe(true);
  });
}

// The hero's one call to action. With a mouse its two options open on hover or focus, icon-only, each widening to its
// words; on touch the first tap opens them with their words; without JS or under reduced motion both show as plain
// links with their words. The demo keeps today's address and the download its dialog hook.
const DEMO_URL = "https://penny-finance-demo.vercel.app/";
async function openHeroDownload(page: import("@playwright/test").Page) {
  await page.locator(".ch-1 .start-go").hover();
  await page.locator(".ch-1 .opt-download").click();
}

test("the hero's call to action: hover opens two icon options and the whole group stays centred", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const cta = page.locator(".ch-1 .start-cta");
  const go = cta.locator(".start-go");
  const demo = cta.locator(".opt-demo");
  const download = cta.locator(".opt-download");
  await expect(go).toHaveText("בואו נתחיל");
  await expect(go).toHaveAttribute("aria-expanded", "false");
  await expect(demo).toBeHidden();
  await expect(download).toBeHidden();
  // The visible group (the button, plus the options once open) against the hero's centre line, in page coordinates.
  const measure = () =>
    page.evaluate(() => {
      const go = document.querySelector(".ch-1 .start-go")!.getBoundingClientRect();
      const shown =
        getComputedStyle(document.querySelector(".ch-1 .start-options")!).visibility === "visible";
      const boxes = [
        go,
        ...(shown
          ? [...document.querySelectorAll(".ch-1 .start-opt")].map((e) => e.getBoundingClientRect())
          : []),
      ];
      const hero = document.querySelector(".ch-1 .hero-stats")!.getBoundingClientRect();
      return {
        boxes: boxes.length,
        go: { top: go.top + scrollY, height: go.height },
        stats: hero.top + scrollY,
        mid: (Math.min(...boxes.map((r) => r.left)) + Math.max(...boxes.map((r) => r.right))) / 2,
        centre: innerWidth / 2,
      };
    });
  const rest = await measure();
  expect(Math.abs(rest.mid - rest.centre)).toBeLessThanOrEqual(2);
  await go.hover();
  await expect(demo).toBeVisible();
  await expect(download).toBeVisible();
  await expect(go).toHaveAttribute("aria-expanded", "true");
  await expect(demo).toHaveAttribute("href", DEMO_URL);
  await expect(demo).toHaveAccessibleName("נסו אותי");
  await expect(download).toHaveAttribute("data-download-open", "");
  await expect(download).toHaveAttribute("aria-controls", "download-dialog");
  await expect(download).toHaveAccessibleName("הורדה בחינם");
  // Icon-only until hovered; then the option widens to its words.
  const width = (l: typeof demo) => l.evaluate((el) => el.getBoundingClientRect().width);
  await expect.poll(() => width(demo)).toBeLessThanOrEqual(56);
  await download.hover();
  await expect.poll(() => width(download)).toBeGreaterThan(100);
  await expect(download.locator("span")).toBeVisible();
  // Open, the whole group (button and options) is centred; the row height and the line under it did not move.
  await expect
    .poll(async () => {
      const o = await measure();
      return o.boxes === 3 && Math.abs(o.mid - o.centre) <= 2;
    })
    .toBe(true);
  const open = await measure();
  expect(open.go.top).toBeCloseTo(rest.go.top, 0);
  expect(open.stats).toBeCloseTo(rest.stats, 0);
  await download.click();
  await expect(page.locator("#download-dialog")).toBeVisible();
});

test("the hero's call to action by keyboard: Tab reaches both options, Escape folds them", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const go = page.locator(".ch-1 .start-go");
  await go.focus();
  await expect(go).toBeFocused();
  await expect(go).toHaveAttribute("aria-expanded", "true");
  for (const name of ["נסו אותי", "הורדה בחינם"]) {
    await page.keyboard.press("Tab");
    const focused = page.locator(":focus");
    await expect(focused).toHaveAccessibleName(name);
    await expect(focused).toBeVisible();
    // A visible focus ring, and the option shows its words.
    expect(await focused.evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe("none");
    await expect(focused.locator("span")).toBeVisible();
  }
  await page.keyboard.press("Escape");
  await expect(go).toBeFocused();
  await expect(go).toHaveAttribute("aria-expanded", "false");
  await expect(page.locator(".ch-1 .opt-demo")).toBeHidden();
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`the phone hero: one tap turns the button into the two options in its own row, and the stats pill is one card (${colorScheme})`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 375, height: 812 },
      hasTouch: true,
      isMobile: true,
      locale: "he-IL",
      colorScheme,
    });
    const page = await context.newPage();
    await page.route("https://api.github.com/**", (route) => route.abort());
    await page.goto("/");
    const go = page.locator(".ch-1 .start-go");
    await expect(go).toBeVisible();
    await expect(page.locator(".ch-1 .start-options")).toBeHidden();
    const goBox = (await go.boundingBox())!;
    expect(goBox.height).toBeGreaterThanOrEqual(44);
    expect(goBox.height).toBeLessThanOrEqual(48);
    const goTop = goBox.y + (await page.evaluate(() => scrollY));
    await go.tap();
    await expect(go).toHaveAttribute("aria-expanded", "true");
    // The button gives way to the options in the same row; the focus moves on to the first of them.
    await expect(go).toBeHidden();
    await expect(page.locator(".ch-1 .opt-demo")).toBeFocused();
    await expect
      .poll(() =>
        page.locator(".ch-1 .start-options").evaluate((el) => getComputedStyle(el).opacity),
      )
      .toBe("1");
    const opts = await page.locator(".ch-1 .start-opt").evaluateAll((els) =>
      els.map((e) => ({
        r: e.getBoundingClientRect().toJSON(),
        label: e.querySelector("span")!.getBoundingClientRect().width,
      })),
    );
    expect(opts).toHaveLength(2);
    const scrolled = await page.evaluate(() => scrollY);
    for (const o of opts) {
      expect(Math.abs(o.r.top + scrolled - goTop)).toBeLessThanOrEqual(2);
      expect(Math.abs(o.r.height - goBox.height)).toBeLessThanOrEqual(2);
    }
    expect(Math.abs(opts[0].r.top - opts[1].r.top)).toBeLessThanOrEqual(1); // one compact row
    expect(Math.abs(opts[0].r.width - opts[1].r.width)).toBeLessThanOrEqual(1);
    for (const o of opts) {
      expect(o.label).toBeGreaterThan(20); // the words show: nothing hover-only on touch
      expect(o.r.height).toBeGreaterThanOrEqual(44);
      expect(o.r.height).toBeLessThanOrEqual(48);
      expect(o.r.left).toBeGreaterThanOrEqual(0);
      expect(o.r.right).toBeLessThanOrEqual(375);
    }
    await expect(page.locator(".ch-1 .opt-demo")).toHaveAttribute("href", DEMO_URL);
    await page.locator(".ch-1 .opt-download").tap();
    await expect(page.locator("#download-dialog")).toBeVisible();
    // The stats pill: "קוד פתוח" as quiet text over an even row of three counts; "חינם" moved into the download.
    const facts = await page.locator(".hero-stats .hero-fact > span").evaluateAll((els) =>
      els.map((e) => ({
        text: e.textContent,
        r: e.getBoundingClientRect().toJSON(),
        bg: getComputedStyle(e).backgroundColor,
      })),
    );
    expect(facts.map((f) => f.text)).toEqual(["קוד פתוח"]);
    expect(facts[0].bg).toBe("rgba(0, 0, 0, 0)");
    const counts = await page
      .locator(".hero-stats li:not(.hero-fact)")
      .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
    expect(counts).toHaveLength(3);
    for (const c of counts) {
      expect(Math.abs(c.top - counts[0].top)).toBeLessThanOrEqual(1);
      expect(Math.abs(c.width - counts[0].width)).toBeLessThanOrEqual(1);
      expect(c.top).toBeGreaterThan(facts[0].r.bottom);
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    ).toBeLessThanOrEqual(0);
    await context.close();
  });
}

test("under reduced motion the hero shows both options as plain links with their words", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator(".ch-1 .start-go")).toBeHidden();
  await expect(page.locator(".ch-1 .opt-demo")).toHaveText("נסו אותי");
  await expect(page.locator(".ch-1 .opt-download")).toHaveText("הורדה בחינם");
  for (const l of await page.locator(".ch-1 .start-opt").all()) await expect(l).toBeVisible();
});

// #privacy: the whole computer (screen, chin, stand and its shadow) sits inside its own box, and the lanes still end on
// its screen's edge.
for (const width of [375, 768, 1440]) {
  test(`the privacy computer fits inside its box (${width})`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    const device = page.locator("#privacy .privacy-device");
    await device.scrollIntoViewIfNeeded();
    const { box, desk, parts } = await device.evaluate((el) => ({
      box: el.getBoundingClientRect().toJSON(),
      desk: el.querySelector(".desk")!.getBoundingClientRect().toJSON(),
      parts: [...el.querySelectorAll(".desk-display, .desk-chin, .desk-stand")].map((p) =>
        p.getBoundingClientRect().toJSON(),
      ),
    }));
    expect(inside(desk, box)).toBe(true);
    for (const p of parts) expect(inside(p, box)).toBe(true);
    expect(desk.left - box.left).toBeGreaterThanOrEqual(16); // comfortable padding
    expect(box.right - desk.right).toBeGreaterThanOrEqual(16);
    if (width === 1440) {
      const display = await rect(page, "#privacy .desk-display");
      const ports = await page.locator("#privacy .lane-port").evaluateAll((els) =>
        els.map((e) => {
          const r = e.getBoundingClientRect();
          return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        }),
      );
      expect(ports.length).toBeGreaterThan(0);
      for (const p of ports) {
        expect(Math.abs(p.x - display.left)).toBeLessThanOrEqual(2);
        expect(p.y).toBeGreaterThan(display.top);
        expect(p.y).toBeLessThan(display.bottom);
      }
    }
  });
}
const rect = (page: import("@playwright/test").Page, sel: string) =>
  page
    .locator(sel)
    .first()
    .evaluate((el) => el.getBoundingClientRect().toJSON());

// A demo's first play must not move the page. The visitor has scrolled on so that only the lower part of the demo (or
// of the window's height of it) still shows: the browser's scroll anchoring would pick a node inside the demo there,
// and every message or row the demo adds would drag the page (seen on #telegram). Scroll position and the footer
// stay put, to the pixel, for the whole first play.
test.describe("first plays do not move the page", () => {
  test.describe.configure({ mode: "parallel" });
  for (const key of [
    "financial-map",
    "sample-vault",
    "demo",
    "how",
    "automation",
    "one-place",
    "plan",
    "telegram",
    "ai",
    "privacy",
  ]) {
    test(`no shift: ${key}`, async ({ page }) => {
      test.setTimeout(90_000);
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto("/");
      await page.evaluate(() => document.fonts.ready);
      const ctrl = page.locator(`.motion-ctrl[data-motion-key="${key}"]`);
      await expect(ctrl).toHaveCount(1);
      // About 40% of the demo (at most 40% of a window) still in view, its top above the window.
      // Scrolled there the way a visitor does, a wheel step at a time: the demo starts on the way, as it does for them.
      const target = await ctrl.evaluate((c) => {
        const r = c.parentElement!.getBoundingClientRect();
        return (
          scrollY +
          r.top +
          r.height -
          Math.max(Math.min(r.height, innerHeight) * 0.4, innerHeight * 0.3)
        );
      });
      for (let y = 120; y < target + 120; y += 120) {
        await page.evaluate((top) => scrollTo({ top, behavior: "instant" }), Math.min(y, target));
        await page.waitForTimeout(25);
      }
      await page.waitForTimeout(400);
      const where = () =>
        page.evaluate(() => ({
          y: Math.round(scrollY),
          footer: Math.round(document.querySelector("footer")!.getBoundingClientRect().top),
        }));
      const before = await where();
      await expect(ctrl.locator(".motion-toggle")).toBeVisible({ timeout: 5000 }); // it plays
      await expect(ctrl.locator(".motion-toggle")).toBeHidden({ timeout: 70_000 }); // and has ended
      const after = await where();
      expect(Math.abs(after.y - before.y), "scrollY").toBeLessThanOrEqual(1);
      expect(Math.abs(after.footer - before.footer), "content below").toBeLessThanOrEqual(1);
    });
  }
});

test("reduced motion shows final states and no toggles", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.locator(".motion-ctrl")).toHaveCount(0);
  for (const id of MOTION_SECTIONS)
    await expect(page.locator(`${id} button[aria-pressed]`)).toHaveCount(0);
  // #how: the sorted rows and the updated account, every step done.
  await expect(page.locator('#how [data-output-view="transactions"]')).toBeVisible();
  await expect(page.locator('#how [data-output-view="accounts"]')).toBeVisible();
  for (const check of await page.locator("#how [data-flow-check]").all())
    await expect(check).toHaveAttribute("data-state", "complete");
  // #plan: the page's own figures.
  await expect(page.locator("#plan .plan-preview-label strong")).toHaveText([
    "₪520",
    "₪18,833",
    "₪790",
  ]);
  // #telegram: the whole thread.
  for (const el of await page.locator("#telegram .chat-body > :is(.day, .msg, .chat-typing)").all())
    await expect(el).toBeVisible();
  // #privacy: lanes drawn, no packets.
  await expect(page.locator("#privacy .lane-packet, #privacy .row-packet")).toHaveCount(0);
});

// The floating stack (Pip, back to top) never rests on a call to action or a pause control: they step aside where they
// would. The accessibility button lives in the top bar on every page and every width, and never hides.
const FLOATING = [".a11y-trigger", ".pip-btn", ".back-to-top"]; // checked against main's controls, so a docked button in the bar counts too
const floatingBoxes = (page: import("@playwright/test").Page) =>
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
    await page.route("https://api.github.com/**", (route) => route.abort());
    await page.goto("/");
    await expect(page.locator(".pip-btn")).toHaveCount(1, { timeout: 8000 }); // Pip arrives when the page is idle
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
    // The first screen: the accessibility button shows in the bar, clear of every CTA. At 1440 Pip shows in the side
    // margin (back to top waits for the first scroll); at 375 the map's chips fill the bottom corners, so Pip steps aside.
    const a11y = page.locator(".nav .a11y-trigger");
    await expect(a11y).toBeVisible();
    expect(
      await a11y.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return r.top >= 0 && r.bottom <= innerHeight && getComputedStyle(el).opacity === "1";
      }),
    ).toBe(true);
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

test("the page shows no Pip rename, colour or shape controls", async ({ page }) => {
  await page.goto("/");
  const pip = page.locator(".pip-pet");
  await expect(pip).toHaveCount(1, { timeout: 8000 });
  await page.locator(".pip-btn").click();
  await expect(page.locator(".pip-bubble")).toBeVisible();
  // The bubble offers only "hide"; the customizer (name, colour, size, look, head shape) is not on the page at all.
  await expect(page.locator(".pip-bubble .pip-link")).toHaveCount(1);
  await expect(
    page.locator(
      ".pip-panel, .pip-swatches, .pip-color, .pip-seg, input[name^='pip-'], select[name^='pip-']",
    ),
  ).toHaveCount(0);
  // Pip takes the theme's colour, not a saved one.
  await page.evaluate(() =>
    localStorage.setItem("penny.site.pip", JSON.stringify({ name: "X", color: "#ff0000" })),
  );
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
  for (const summary of await prefs.all())
    expect((await summary.boundingBox())!.width).toBeLessThanOrEqual(40);
  await expect(page.locator(".nav-links > li > a, .nav-links > li > details > summary")).toHaveText(
    ["פיצ'רים", "הטבות", "שאלות נפוצות", "מדריכים"],
  );
  await expect(
    page.locator(".nav-links details:has(> summary:text-is('שאלות נפוצות')) a"),
  ).toHaveText(["איך זה עובד", "איך מתקינים", "כל השאלות"]);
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
    for (const where of [".ch-1 .cta", "#start .cta", "footer", "#mobile-menu"])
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
    r.fulfill({
      json: {
        assets: [
          { name: "Penny-Setup-1.2.0.exe", size: 94371840 },
          { name: "Penny-1.2.0-arm64.dmg", size: 120586240 },
          { name: "Penny-1.2.0-x64.dmg", size: 125829120 },
        ],
      },
    }),
  );
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "userAgentData", { get: () => undefined });
    Object.defineProperty(navigator, "platform", { get: () => "Win32" });
  });
  const sizeCalls: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/releases/tags/")) sizeCalls.push(r.url());
  });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  expect(sizeCalls).toEqual([]); // the size is asked for only once the sheet opens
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
  await page.goto("/#architecture");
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
  await page.goto("/");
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
  await fresh.goto("/#architecture");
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

// Product screenshots: the dark set under the dark theme, the light set under the light one, including a live switch
// from the theme control and the preview dialog. Without JS (fail-open) they are the light ones.
const PRODUCT_SHOTS = "img[src*='shots/'], img[src^='demo/'], source[srcset*='shots/']";
const shotUrls = (page: import("@playwright/test").Page) =>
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
    expect(urls.length).toBe(11); // 6 screenshots (tour, net worth, portfolio), 4 phone variants, the computer's screen
    for (const url of urls) {
      if (colorScheme === "dark") expect(url, url).toContain("/dark/");
      else expect(url, url).not.toContain("/dark/");
    }
    await expect(page.locator("#privacy .desk-screen img")).toHaveAttribute(
      "src",
      colorScheme === "dark" ? /\/dark\/home\.webp$/ : /^assets\/shots\/he\/home\.webp$/,
    );
    // Every picture really loads: the images this viewport shows decode, and each phone variant's file is there.
    const widths = await page.evaluate(() =>
      Promise.all(
        [...document.querySelectorAll<HTMLImageElement>('img[src*="assets/shots/"]')].map(
          async (img) => {
            img.loading = "eager";
            await img.decode().catch(() => {});
            return [img.currentSrc, img.naturalWidth] as const;
          },
        ),
      ),
    );
    for (const [src, width] of widths) expect(width, src).toBeGreaterThan(0);
    for (const url of urls)
      expect((await page.request.get(new URL(url, page.url()).href)).ok(), url).toBe(true);
  });
}

test("screenshots switch with the theme control, preview included", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await page.locator("#one-place .shot").first().click();
  const preview = page.locator("#shot-dialog img");
  await expect(page.locator("#shot-dialog")).toBeVisible();
  await expect(preview).not.toHaveAttribute("src", /\/dark\//);
  // The theme changes under the open preview (another tab, or the OS while on System): the preview follows.
  await page.evaluate(() => {
    document.documentElement.dataset.theme = "dark";
  });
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
  const people = Array.from({ length: 55 }, (_, i) => ({
    login: `person${i + 1}`,
    type: "User",
    contributions: 60 - i,
    avatar_url: `http://127.0.0.1:9/a${i}.png?v=4`,
  }));
  await page.route("https://api.github.com/repos/Sergey-Bar/Penny/contributors**", (r) =>
    r.fulfill({ json: people }),
  );
  await page.route("https://api.github.com/repos/Sergey-Bar/Penny", (r) => r.abort());
  await page.route("https://api.github.com/repos/Sergey-Bar/Penny/releases**", (r) => r.abort());
  await page.goto("/");
  const list = page.locator("#contributors .people");
  await expect(list.locator('a[href$="/person55"]')).toHaveCount(1);
  await expect(list.locator("li")).toHaveCount(60); // the 55 and the 5 snapshot people the mock leaves out: cap 59 + 1
  await expect(list.locator(".people-more")).toHaveCount(0);
  await expect(list.locator("li:not([hidden])")).toHaveCount(60);
  await expect(list).toHaveAttribute("data-layout", "grid");
});

test("contributors: many people end in one quiet +N tile", async ({ page }) => {
  const people = Array.from({ length: 70 }, (_, i) => ({
    login: `person${i + 1}`,
    type: "User",
    contributions: 80 - i,
    avatar_url: `http://127.0.0.1:9/a${i}.png?v=4`,
  }));
  await page.route("https://api.github.com/repos/Sergey-Bar/Penny/contributors**", (r) =>
    r.fulfill({ json: people }),
  );
  await page.route("https://api.github.com/repos/Sergey-Bar/Penny", (r) => r.abort());
  await page.route("https://api.github.com/repos/Sergey-Bar/Penny/releases**", (r) => r.abort());
  await page.goto("/");
  const list = page.locator("#contributors .people");
  await expect(list.locator('a[href$="/person70"]')).toHaveCount(1); // the live list is in
  const total = await list.locator("li:not(.people-more)").count(); // gh-stats keeps snapshot people the API missed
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
    await page.route("https://api.github.com/**", (route) => route.abort());
    await page.goto("/");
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
    // scroller, mask or crop: the drifting logo rows, the phone's scrolling row of map chips, the map's masked grid,
    // the cropped screenshots (the full image behind a panel-sized frame) and words kept only for assistive tech.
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
      .filter((el) => !el.closest(".shot-zoom-label")) // a hover/focus hint on pointer devices, not motion-gated content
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
  // Lockstep with the motion amendment: no motion controls at all.
  await expect(page.locator(".motion-ctrl")).toHaveCount(0);
  for (const id of MOTION_SECTIONS)
    await expect(page.locator(`${id} button[aria-pressed]`)).toHaveCount(0);
});

// Artifacts for review, not baselines: test-results/home/{width}-{scheme}.png. Reduced motion, so every demo is
// shot in its designed final state rather than wherever its loop happened to be.
for (const colorScheme of ["light", "dark"] as const) {
  test(`screenshot matrix (${colorScheme})`, async ({ page }) => {
    await page.route("https://api.github.com/**", (route) => route.abort());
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
          [...document.images].every((i) => i.complete && (i.naturalWidth > 0 || !i.currentSrc)),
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

// A slow map script used to paint the short fallback first and then swap in the map (CLS 0.44), and the stats count-up
// used to reflow its line. With the script held back 1.5s, the page must still not shift.
test("the page does not shift while it loads", async ({ page }) => {
  await page.setViewportSize({ width: 1350, height: 940 });
  await page.route(/hub-map\.js/, async (route) => {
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
  await expect(page.locator(".hero-board")).toHaveClass(/\bis-enhanced\b/, { timeout: 5000 });
  await page.waitForTimeout(2000); // the count-up ends
  expect(await page.evaluate(() => (window as unknown as { cls: number }).cls)).toBeLessThan(0.01);
});
