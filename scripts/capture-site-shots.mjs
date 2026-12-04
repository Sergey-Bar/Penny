#!/usr/bin/env node
// Captures the website's product screenshots (website/assets/shots/{he,en}) from the demo household, so the site
// always shows the current app. Desktop shots are the top of each screen at 1440×900; phone shots are 375×812 at 1.5×.
// 1. npm run demo     2. node scripts/capture-site-shots.mjs [base-url] [--dark]
// --dark shoots only the dark set, in the app's own dark theme, into {he,en}/dark/ (same names and sizes).
// Never point it at your own data: it screenshots whatever the server shows.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DARK = process.argv.includes("--dark");
const BASE = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? `http://127.0.0.1:${process.env.PENNY_DEMO_PORT ?? 3000}`;
const OUT = path.join(ROOT, "website", "assets", "shots");
const theme = DARK ? "dark" : "light";

const DESKTOP = {
  home: "/",
  transactions: "/transactions",
  budget: "/budget",
  summary: "/overview",
  ahead: "/overview?tab=ahead",
  investments: "/investments",
  fi: "/fi",
  calculators: "/calculators",
  mortgage: "/calculators/mortgage",
  learn: "/learn",
  life: "/life",
  wellbeing: "/wellbeing",
  recap: "/recap",
  a11y: "/settings/accessibility",
};
const PHONE = {
  "m-home": "/",
  "m-budget": "/budget",
  "m-transactions": "/transactions",
  "m-future": "/fi",
  "m-more": "/more",
};

if (!(await fetch(`${BASE}/api/health`).catch(() => null))?.ok) {
  console.error(`No app at ${BASE}. Start the demo first: npm run demo`);
  process.exit(1);
}
// CHROME points at a specific browser binary (for machines without a Chrome install).
const browser = await chromium.launch({
  channel: process.env.CI || process.env.CHROME ? undefined : "chrome",
  executablePath: process.env.CHROME || undefined,
});
for (const lang of ["he", "en"]) {
  for (const [shots, viewport, scale] of [
    [DESKTOP, { width: 1440, height: 900 }, 1],
    [PHONE, { width: 375, height: 812 }, 1.5],
  ]) {
    const phone = viewport.width < 500;
    const ctx = await browser.newContext({
      viewport,
      deviceScaleFactor: scale,
      isMobile: phone,
      hasTouch: phone,
      colorScheme: theme,
      locale: lang === "he" ? "he-IL" : "en-US",
      reducedMotion: "reduce",
    });
    // home_view: the pictures show the detailed dashboard, which is no longer what Home opens on.
    await ctx.addCookies([
      { name: "NEXT_LOCALE", value: lang, url: BASE },
      { name: "home_view", value: "detailed", url: BASE },
    ]);
    // The app keeps its theme in localStorage "theme" (src/app/layout.tsx applies it before first paint).
    await ctx.addInitScript((t) => localStorage.setItem("theme", t), theme);
    const page = await ctx.newPage();
    page.on("dialog", (d) => void d.accept()); // the guide asks "hide for good?"
    await page.goto(`${BASE}/profiles`);
    await page
      .getByRole("button", { name: lang === "he" ? "דנה" : /Dana|דנה/ })
      .first()
      .click();
    await page.waitForURL((u) => !u.pathname.startsWith("/profiles"));
    // The first-run guide is real but covers the home screen; hide it for good in the demo before shooting.
    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    await page
      .getByRole("button", { name: /להסתיר לצמיתות|Dismiss permanently/ })
      .first()
      .click({ timeout: 3000 })
      .catch(() => {});
    // Home's map tile needs the full width: in a narrow slot its labels overlap, so the shot widens it.
    await page.evaluate(async () => {
      const who = { "x-profile-id": localStorage.getItem("penny.activeProfileId") ?? "" }; // preferences are per profile
      const { revision, value } = await (await fetch("/api/preferences?key=home-board", { headers: who })).json();
      const res = await fetch("/api/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json", ...who },
        body: JSON.stringify({ key: "home-board", value: { ...value, width: { ...value?.width, map: "full" } }, revision }),
      });
      if (!res.ok) throw new Error(`home-board preference: ${res.status}`);
    });
    const dir = path.join(OUT, lang, DARK ? "dark" : "");
    fs.mkdirSync(dir, { recursive: true });
    for (const [name, url] of Object.entries(shots)) {
      await page.goto(`${BASE}${url}`, { waitUntil: "networkidle" });
      await page.waitForTimeout(1200);
      // Close any first-run guide or toast so the shot shows the screen itself.
      await page.keyboard.press("Escape").catch(() => {});
      await page.evaluate(() => window.scrollTo(0, 0));
      const isDark = await page.evaluate(() => document.documentElement.classList.contains("dark"));
      if (isDark !== DARK) throw new Error(`${lang} ${name}: the app rendered ${isDark ? "dark" : "light"}, expected ${theme}`);
      const png = await page.screenshot();
      await sharp(png)
        .webp({ quality: 80 })
        .toFile(path.join(dir, `${name}.webp`));
      process.stdout.write(`${lang} ${theme} ${name}\n`);
    }
    await ctx.close();
  }
}
await browser.close();
console.log(`Done: ${OUT}`);
