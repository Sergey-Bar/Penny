import { chromium } from "@playwright/test";

const base = process.argv[2] ?? "http://localhost:41235";
const pages = [
  "/",
  "/transactions",
  "/budget",
  "/accounts",
  "/investments",
  "/pension",
  "/tax",
  "/household",
  "/settings",
  "/insights",
];
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const results = [];
for (const path of pages) {
  const started = performance.now();
  await page.goto(`${base}${path}`, { waitUntil: "domcontentloaded" });
  const contentAt = await page
    .waitForFunction(
      () => {
        const el = document.querySelector(".page-in");
        if (!el) return true;
        return Number(getComputedStyle(el).opacity) >= 0.99;
      },
      { timeout: 15000 },
    )
    .then(() => performance.now())
    .catch(() => null);
  results.push({ path, ms: contentAt == null ? null : Math.round(contentAt - started) });
  console.log(path, results.at(-1).ms);
}
await browser.close();
const measured = results.filter((row) => row.ms != null).map((row) => row.ms);
measured.sort((a, b) => a - b);
const p95 = measured[Math.min(measured.length - 1, Math.ceil(measured.length * 0.95) - 1)];
const doc = {
  generatedAt: new Date().toISOString(),
  base,
  pages: results,
  p50: measured[Math.floor(measured.length / 2)] ?? null,
  p95: p95 ?? null,
  budgetMs: 2000,
  pass: results.every((row) => row.ms != null && row.ms <= 2000),
};
console.log(JSON.stringify(doc, null, 2));
if (!doc.pass) process.exitCode = 1;
