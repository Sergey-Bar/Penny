#!/usr/bin/env node
// Captures the real product screens used as sources for the video studio.
// The images come from the public demo household only, never from a real install.
//
// Start the pinned read-only demo:
//   PENNY_DEMO_PORT=3100 PENNY_DEMO_NOW=2026-12-21 npm run demo:readonly
// Then:
//   PENNY_DEMO_NOW=2026-12-21 node scripts/video/capture-shots.mjs http://127.0.0.1:3100
//
// Output: scripts/video/shots/{he,en}/*.webp and scripts/video/shots/shotlog.json
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const OUT = path.join(ROOT, "scripts", "video", "shots");
const BASE = process.argv[2];
const DAY = process.env.PENNY_DEMO_NOW;
if (!BASE || !/^http:\/\/127\.0\.0\.1:\d+$/.test(BASE) || !/^\d{4}-\d{2}-\d{2}$/.test(DAY ?? "")) {
  console.error(
    "Usage: PENNY_DEMO_NOW=YYYY-MM-DD node scripts/video/capture-shots.mjs http://127.0.0.1:<demo port>",
  );
  process.exit(1);
}

const ROUTES = {
  home: "/",
  transactions: "/transactions",
  budget: "/budget",
  overview: "/overview",
  ahead: "/overview?tab=ahead",
  investments: "/investments",
  pension: "/pension",
  optimizations: "/optimizations",
  accounts: "/accounts",
  privacy: "/settings/privacy",
  connections: "/settings/bank",
  data: "/settings/data",
  rules: "/rules",
  ai: "/settings/ai",
  telegram: "/settings/telegram",
  profiles: "/profiles",
};
const VIEWPORT = { width: 1440, height: 900 };

const guard = async () => {
  const diag = await fetch(`${BASE}/api/diagnostics`, { signal: AbortSignal.timeout(5000) }).then(
    (r) => (r.ok ? r.json() : null),
    () => null,
  );
  if (diag?.app?.demo !== true)
    throw new Error(
      `${BASE} is not the demo (or not running). Start it: PENNY_DEMO_NOW=${DAY} npm run demo:readonly`,
    );
  if (!String(diag.generatedAt).startsWith(DAY))
    throw new Error(
      `The demo's today is ${diag.generatedAt}, not ${DAY}: restart it with PENNY_DEMO_NOW=${DAY}.`,
    );
  return diag;
};

const diag = await guard();
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "penny-video-shots-"));
process.on("exit", () => {
  try {
    fs.rmSync(TMP, { recursive: true, force: true });
  } catch {}
});

const browser = await chromium.launch({ headless: true });
const log = {
  capturedAt: new Date().toISOString(),
  day: DAY,
  base: BASE,
  appVersion: diag.app.version,
  release: diag.app.version,
  demo: true,
  viewport: VIEWPORT,
  theme: "light",
  routes: ROUTES,
  files: [],
};

const findAlerts = (page) =>
  page
    .locator(
      '[role="alert"], [data-sonner-toast], [role="status"]:has-text("שגיאה"), [role="status"]:has-text("error")',
    )
    .evaluateAll((els) =>
      els
        .filter(
          (el) =>
            el.getBoundingClientRect().width > 4 &&
            el.textContent.trim() &&
            getComputedStyle(el).visibility !== "hidden",
        )
        .map((el) => el.textContent.trim().slice(0, 80)),
    );

for (const lang of ["he", "en"]) {
  await guard();
  const ctx = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: 1,
    colorScheme: "light",
    locale: lang === "he" ? "he-IL" : "en-US",
    reducedMotion: "reduce",
  });
  await ctx.addCookies([
    { name: "NEXT_LOCALE", value: lang, url: BASE },
    { name: "home_view", value: "detailed", url: BASE },
  ]);
  await ctx.addInitScript(() => {
    localStorage.setItem("theme", "light");
    localStorage.setItem("penny.pwa.install.dismissed", "1");
  });
  const page = await ctx.newPage();
  page.on("dialog", (d) => void d.accept());
  await page.goto(`${BASE}/profiles`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await page
    .getByRole("button", { name: lang === "he" ? "דנה" : /Dana|דנה/ })
    .first()
    .click({ timeout: 30_000 });
  await page.waitForURL((u) => !u.pathname.startsWith("/profiles"));
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await page
    .getByRole("button", { name: /להסתיר לצמיתות|Dismiss permanently/ })
    .first()
    .click({ timeout: 2500 })
    .catch(() => {});

  const dir = path.join(TMP, lang);
  fs.mkdirSync(dir, { recursive: true });
  for (const [name, route] of Object.entries(ROUTES)) {
    await guard();
    await page.goto(`${BASE}${route}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await page.waitForTimeout(1600);
    await page.keyboard.press("Escape").catch(() => {});
    await page.evaluate(() => window.scrollTo(0, 0));
    const isTransient = (text) =>
      /התעבורה ברשת הביתית|HTTP לא מוצפן|Traffic on your home network|unencrypted|insecure/i.test(
        text,
      );
    const findErrors = async () => (await findAlerts(page)).filter((text) => !isTransient(text));
    let alerts = await findErrors(page);
    for (let t = 0; alerts.length && t < 30; t++) {
      await page.waitForTimeout(500);
      alerts = await findErrors(page);
    }
    if (alerts.length)
      console.warn(`capture: ${lang} ${name}: dismissed after wait: ${alerts.join(" | ")}`);
    // Sonner toasts can linger on a read-only demo; hide them before the still is taken.
    await page.evaluate(() => {
      document
        .querySelectorAll("[data-sonner-toaster], [data-sonner-toast]")
        .forEach((el) => el.remove());
    });
    const png = await page.screenshot();
    const file = path.join(dir, `${name}.webp`);
    await sharp(png).webp({ quality: 82 }).toFile(file);
    const meta = await sharp(file).metadata();
    log.files.push({
      lang,
      name,
      route,
      bytes: fs.statSync(file).size,
      dimensions: `${meta.width}x${meta.height}`,
      sha256: crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex"),
    });
    process.stdout.write(`${lang} ${name}\n`);
  }
  await ctx.close();
}
await browser.close();

for (const lang of ["he", "en"]) {
  const dir = path.join(OUT, lang);
  fs.mkdirSync(dir, { recursive: true });
  for (const entry of fs.readdirSync(dir)) fs.rmSync(path.join(dir, entry), { force: true });
  fs.cpSync(path.join(TMP, lang), dir, { recursive: true });
}
fs.writeFileSync(path.join(OUT, "shotlog.json"), `${JSON.stringify(log, null, 2)}\n`);
console.log(`video: ${log.files.length} demo shots in ${OUT}`);
