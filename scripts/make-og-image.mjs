#!/usr/bin/env node
// The website's icon files (website/assets/{favicon,apple-touch-icon}.png, from favicon.svg) and its social preview
// (website/assets/og-{he,en}.{png,jpg}, 1200×630, from scripts/site/og-card.html and the home screenshot).
// Run after scripts/capture-site-shots.mjs: node scripts/make-og-image.mjs
// Chat apps cache the preview by address: when it changes, raise the ?v= of og-{he,en} across website/ and scripts/site/.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ASSETS = path.join(ROOT, "website", "assets");

const icon = fs.readFileSync(path.join(ASSETS, "favicon.svg"));
await sharp(icon, { density: 432 }).resize(96).png().toFile(path.join(ASSETS, "favicon.png"));
// iOS rounds the corners itself, so its icon is a full square.
const square = Buffer.from(icon.toString().replace(' rx="9.5"', ""));
await sharp(square, { density: 432 })
  .resize(180)
  .png()
  .toFile(path.join(ASSETS, "apple-touch-icon.png"));

const browser = await chromium.launch({ channel: process.env.CI ? undefined : "chrome" });
for (const lang of ["he", "en"]) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.goto(`${pathToFileURL(path.join(ROOT, "scripts/site/og-card.html"))}#${lang}`);
  await page.evaluate(() =>
    Promise.all([document.fonts.ready, ...[...document.images].map((img) => img.decode())]),
  );
  const shot = await page.screenshot();
  const out = path.join(ASSETS, `og-${lang}`);
  await sharp(shot).png({ palette: true, quality: 92 }).toFile(`${out}.png`);
  await sharp(shot).jpeg({ quality: 86, mozjpeg: true }).toFile(`${out}.jpg`);
  await page.close();
}
await browser.close();
