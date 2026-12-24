// Renders the PWA icons in public/icons from the app mark in src/app/icon.svg.
// Run: node scripts/generate-pwa-icons.mjs
import sharp from "sharp";
import { mkdir } from "node:fs/promises";

const BG = "#15141a"; // the mark's own ground, so the corners fill up; phones cut their own shape
await mkdir("public/icons", { recursive: true });

// The two bars sit in the middle 38%, well inside the maskable safe zone, so every icon is the same picture.
const icon = (size, out) =>
  sharp("src/app/icon.svg", { density: 600 })
    .resize(size, size)
    .flatten({ background: BG })
    .png()
    .toFile(`public/icons/${out}`);

await icon(192, "icon-192.png");
await icon(512, "icon-512.png");
await icon(512, "icon-maskable-512.png");
await icon(180, "apple-touch-icon.png");
console.log("icons written to public/icons");
