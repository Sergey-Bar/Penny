import { chromium } from "@playwright/test";

const base = process.argv[2] ?? "http://localhost:41235";
const pages = ["/", "/budget", "/transactions", "/settings/legacy", "/settings/currencies"];
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
const out = [];
for (const path of pages) {
  await page.goto(`${base}${path}`, { waitUntil: "networkidle" });
  const stops = [];
  for (let i = 0; i < 15; i++) {
    await page.keyboard.press("Tab");
    stops.push(
      await page.evaluate(() => {
        const el = document.activeElement;
        if (!el || el === document.body) return null;
        return {
          tag: el.tagName.toLowerCase(),
          role: el.getAttribute("role"),
          label:
            el.getAttribute("aria-label") ??
            el.getAttribute("title") ??
            (el.textContent ?? "").trim().slice(0, 40),
        };
      }),
    );
  }
  const focusable = stops.filter(Boolean);
  out.push({
    path,
    stops: focusable.length,
    first: focusable.slice(0, 3),
    stuck: focusable.length === 0,
  });
  console.log(path, focusable.length, JSON.stringify(focusable.slice(0, 3)));
}
const ok = out.every((row) => !row.stuck);
console.log(JSON.stringify({ ok, pages: out }, null, 2));
await browser.close();
if (!ok) process.exitCode = 1;
