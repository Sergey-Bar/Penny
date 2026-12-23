#!/usr/bin/env node
// Renders the pictures at the top of the site's pages (website/assets/hero/*.webp) from the homepage's own 3D scene
// (website/assets/site-home-scene.js), so the vault and its coins are the same objects on every page. Transparent, so one
// file serves light and dark. Run after the scene changes: node scripts/capture-site-vault.mjs
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "website", "assets", "hero");
const W = 1600;
const H = 1200;
const REST = { t: 2, cx: W / 2, cy: 500, side: 720, burst: 0, pull: 0, glow: 0, shine: 0.5 };
const VAULT = {
  "vault-closed": { yaw: -0.5, pitch: 0.13, split: -0.012 },
  "vault-open": { yaw: -0.42, pitch: 0.12, split: 0.13, glow: 1 },
  "vault-front": { yaw: 0, pitch: 0.05, split: -0.012 },
};
// With the vault's leaves parted far out of view, only the coins are left: where each one stands in that frame.
const COINS = { ...REST, side: 700, cy: 600, burst: 1, shine: 0, yaw: 0, pitch: 0, split: 9 };
const COIN_BOX = {
  "coin-gold": [24, 510, 244, 248],
  "coin-tilt": [1306, 406, 228, 226],
  "coin-silver": [1162, 832, 146, 176],
};

const scene = fs.readFileSync(path.join(ROOT, "website/assets/site-home-scene.js"));
const server = http.createServer((req, res) => {
  const js = req.url === "/scene.js";
  res.setHeader("content-type", js ? "text/javascript" : "text/html");
  res.end(
    js
      ? scene
      : `<!doctype html><body style="margin:0"><canvas style="width:${W}px;height:${H}px">`,
  );
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const browser = await chromium.launch({
  channel: process.env.CI ? undefined : "chrome",
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({
  viewport: { width: W, height: H },
  reducedMotion: "reduce",
});
const draw = async (view) => {
  const url = `http://127.0.0.1:${server.address().port}/`;
  await page.goto(url);
  await page.evaluate(
    async ([v, scene]) => {
      const { makeVault } = await import(scene);
      const vault = makeVault(document.querySelector("canvas"), () => {});
      if (!vault) throw new Error("WebGL is not available in this browser");
      vault.resize();
      vault.draw(v);
      await new Promise((done) => setTimeout(done, 400));
      vault.draw(v);
    },
    [view, `${url}scene.js`],
  );
  return page.screenshot({ omitBackground: true });
};

fs.mkdirSync(OUT, { recursive: true });
for (const [name, view] of Object.entries(VAULT)) {
  const cut = await sharp(await draw({ ...REST, ...view }))
    .trim()
    .png()
    .toBuffer();
  await sharp(cut)
    .resize({ width: 1000, withoutEnlargement: true })
    .webp({ quality: 84 })
    .toFile(path.join(OUT, `${name}.webp`));
}
const coins = await draw(COINS);
for (const [name, [left, top, width, height]] of Object.entries(COIN_BOX))
  await sharp(coins)
    .extract({ left, top, width, height })
    .webp({ quality: 88 })
    .toFile(path.join(OUT, `${name}.webp`));
await browser.close();
server.close();
