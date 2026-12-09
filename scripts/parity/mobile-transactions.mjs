import { chromium } from "@playwright/test";

const base = process.argv[2] ?? "http://localhost:31234";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 375, height: 812 }, isMobile: true });
await page.goto(`${base}/transactions`, { waitUntil: "networkidle" });
console.log("url", page.url());
console.log((await page.locator("body").innerText()).slice(0, 400));
const rows = await page.locator("[data-transaction-row], table tbody tr, ul li").all();
console.log("rows", rows.length);
for (const [index, row] of rows.slice(0, 5).entries()) {
  const box = await row.boundingBox();
  if (box)
    console.log(
      index,
      Math.round(box.y),
      Math.round(box.height),
      (await row.innerText()).slice(0, 60),
    );
}
await page.screenshot({ path: "scripts/parity/mobile-transactions.png", fullPage: false });
await browser.close();
