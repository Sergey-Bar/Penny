#!/usr/bin/env node
// Captures the website's product screenshots (website/assets/shots/{he,en}) from the demo household, so the site
// always shows the current app. Desktop shots are the top of each screen at 1440×900; phone shots are 375×812 at 1.5×.
// 1. PENNY_DEMO_PORT=3100 PENNY_DEMO_NOW=2026-12-18 npm run demo
// 2. PENNY_DEMO_NOW=2026-12-18 node scripts/capture-site-shots.mjs http://127.0.0.1:3100
// One run shoots the light set ({he,en}/) and the dark set ({he,en}/dark/, the app's own dark theme, same names and
// sizes) from the same data. PENNY_DEMO_NOW pins "today" on the server (scripts/demo-clock.cjs) and in the browser,
// so budgets are mid-month and every run shows the same numbers.
// It refuses to run unless the server says it is the demo: it changes a preference and screenshots whatever it shows.
// The guard runs again before every context and every preference write, and shots land in website/assets/shots only
// once the whole run has succeeded (a failed run leaves the committed set untouched).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASE = process.argv[2];
const OUT = path.join(ROOT, "website", "assets", "shots");
const DAY = process.env.PENNY_DEMO_NOW;
if (!BASE || !/^http:\/\/127\.0\.0\.1:\d+$/.test(BASE) || !/^\d{4}-\d{2}-\d{2}$/.test(DAY ?? "")) {
  console.error(
    "Usage: PENNY_DEMO_NOW=YYYY-MM-DD node scripts/capture-site-shots.mjs http://127.0.0.1:<demo port>",
  );
  process.exit(1);
}
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "penny-shots-"));
process.on("exit", () => fs.rmSync(TMP, { recursive: true, force: true })); // success or failure, the temp set goes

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

// The demo guard, before any write and any shot: the server must report demo mode and the pinned day.
const guard = async () => {
  const diag = await fetch(`${BASE}/api/diagnostics`, { signal: AbortSignal.timeout(5000) }).then(
    (r) => (r.ok ? r.json() : null),
    () => null,
  );
  if (diag?.app?.demo !== true)
    throw new Error(
      `${BASE} is not the demo (or not running). Start it: PENNY_DEMO_NOW=${DAY} npm run demo`,
    );
  if (!String(diag.generatedAt).startsWith(DAY))
    throw new Error(
      `The demo's today is ${diag.generatedAt}, not ${DAY}: restart it with PENNY_DEMO_NOW=${DAY}.`,
    );
};
try {
  await guard();
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
// CHROME points at a specific browser binary (for machines without a Chrome install).
const browser = await chromium.launch({
  channel: process.env.CI || process.env.CHROME ? undefined : "chrome",
  executablePath: process.env.CHROME || undefined,
});
for (const theme of ["light", "dark"])
  for (const lang of ["he", "en"]) {
    const DARK = theme === "dark";
    for (const [shots, viewport, scale] of [
      [DESKTOP, { width: 1440, height: 900 }, 1],
      [PHONE, { width: 375, height: 812 }, 1.5],
    ]) {
      const phone = viewport.width < 500;
      await guard();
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
      await page.clock.install({ time: new Date(`${DAY}T12:00:00Z`) }); // the browser's today matches the server's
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
      await guard();
      await page.evaluate(async () => {
        const who = { "x-profile-id": localStorage.getItem("penny.activeProfileId") ?? "" }; // preferences are per profile
        const { revision, value } = await (
          await fetch("/api/preferences?key=home-board", { headers: who })
        ).json();
        const res = await fetch("/api/preferences", {
          method: "PUT",
          headers: { "Content-Type": "application/json", ...who },
          body: JSON.stringify({
            key: "home-board",
            value: { ...value, width: { ...value?.width, map: "full" } },
            revision,
          }),
        });
        if (!res.ok) throw new Error(`home-board preference: ${res.status}`);
      });
      const dir = path.join(TMP, lang, DARK ? "dark" : "");
      fs.mkdirSync(dir, { recursive: true });
      for (const [name, url] of Object.entries(shots)) {
        await page.goto(`${BASE}${url}`, { waitUntil: "networkidle" });
        await page.waitForTimeout(1200);
        // Close any first-run guide or toast so the shot shows the screen itself.
        await page.keyboard.press("Escape").catch(() => {});
        await page.evaluate(() => window.scrollTo(0, 0));
        // No toast, alert or error banner in a product picture (Next's empty, 1px route announcer is role=alert too).
        // A toast gets 10s to close on its own; still there after that, the run fails.
        const findAlerts = () =>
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
        let alerts = await findAlerts();
        for (let t = 0; alerts.length && t < 20; t++) {
          await page.waitForTimeout(500);
          alerts = await findAlerts();
        }
        if (alerts.length === 0) await page.waitForTimeout(400); // the closing toast's own fade
        if (alerts.length)
          throw new Error(`${lang} ${theme} ${name}: error UI on screen: ${alerts.join(" | ")}`);
        const isDark = await page.evaluate(() =>
          document.documentElement.classList.contains("dark"),
        );
        if (isDark !== DARK)
          throw new Error(
            `${lang} ${name}: the app rendered ${isDark ? "dark" : "light"}, expected ${theme}`,
          );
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
fs.cpSync(TMP, OUT, { recursive: true }); // every shot was taken: only now replace the committed set
console.log(`Done: ${OUT}`);
