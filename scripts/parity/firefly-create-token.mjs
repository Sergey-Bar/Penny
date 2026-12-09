import { chromium } from "@playwright/test";
import fs from "node:fs";

const email = process.argv[2];
const password = process.argv[3];
const out = process.argv[4];
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();
await page.goto("http://localhost:8081/login", { waitUntil: "networkidle" });
await page.fill('input[name="email"]', email);
await page.fill('input[name="password"]', password);
await Promise.all([
  page.waitForNavigation({ waitUntil: "networkidle" }).catch(() => {}),
  page.click('button:has-text("Sign in")'),
]);
await page.goto("http://localhost:8081/profile/oauth", { waitUntil: "networkidle" });
await page.click("text=Create new token");
await page.waitForTimeout(500);
await page.fill('input[name="name"]', `penny-parity-${Date.now()}`);
await page.click('button:has-text("Create"):visible');
await page.waitForTimeout(1000);
const token = await page.inputValue("#token_box");
if (!token) throw new Error("token missing");
fs.writeFileSync(out, token, "utf8");
console.log("token length", token.length);
await browser.close();
