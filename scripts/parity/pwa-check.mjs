import { chromium } from "@playwright/test";

const base = process.argv[2] ?? "http://localhost:41235";
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
await page.goto(base, { waitUntil: "networkidle" });
const manifestHref = await page.getAttribute('link[rel="manifest"]', "href");
const manifest = manifestHref
  ? await page.evaluate(async (href) => (await fetch(href)).json(), manifestHref)
  : null;
const registration = await page.evaluate(async () => {
  if (!("serviceWorker" in navigator)) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return reg ? { scope: reg.scope, active: Boolean(reg.active) } : null;
});
const offline = await page.evaluate(async () => (await fetch("/offline.html")).status);
console.log(JSON.stringify({ manifestHref, manifest, registration, offline }, null, 2));
await browser.close();
