// One OG image per trust page per language: a flat, readable card with the English title so no bidi or
// font-subset risk is introduced. Run manually after adding a trust page, then commit the PNGs.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, "../..");
const OUT = path.join(ROOT, "website/assets/og");
const CONTENT = path.join(HERE, "content");
const pages = (
  await Promise.all(
    fs
      .readdirSync(CONTENT)
      .filter((f) => /^legal-.*\.mjs$/.test(f))
      .sort()
      .map(async (f) => (await import(new URL(`./content/${f}`, import.meta.url).href)).default),
  )
).flat();
pages.push({ slug: "whats-new", en: { title: "What's new in Penny" } });

const esc = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
const hue = (s) => [...s].reduce((n, c) => (n * 31 + c.codePointAt(0)) % 360, 7);

fs.mkdirSync(OUT, { recursive: true });
for (const page of pages) {
  const h = hue(page.slug);
  const bg = `hsl(${h} 44% 18%)`;
  const accent = `hsl(${(h + 28) % 360} 82% 62%)`;
  const title = page.en.title;
  const size = Math.max(34, Math.min(56, Math.floor(1040 / Math.max(12, title.length * 0.52))));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${bg}"/>
      <stop offset="1" stop-color="hsl(${(h + 14) % 360} 38% 10%)"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#g)"/>
  <circle cx="1040" cy="120" r="260" fill="${accent}" opacity=".12"/>
  <circle cx="1120" cy="560" r="180" fill="${accent}" opacity=".08"/>
  <g transform="translate(80 86)">
    <rect width="58" height="58" rx="16" fill="#fff"/>
    <rect x="17" y="14" width="7" height="30" rx="3.5" fill="${bg}"/>
    <rect x="34" y="14" width="7" height="30" rx="3.5" fill="${bg}"/>
    <text x="80" y="41" font-family="Arial, Helvetica, sans-serif" font-size="30" font-weight="700" fill="#fff">Penny</text>
  </g>
  <text x="80" y="300" font-family="Arial, Helvetica, sans-serif" font-size="${size}" font-weight="700" fill="#fff">${esc(title)}</text>
  <text x="80" y="370" font-family="Arial, Helvetica, sans-serif" font-size="28" fill="${accent}">Trust &amp; Legal · he / en / ru</text>
  <text x="80" y="560" font-family="Arial, Helvetica, sans-serif" font-size="22" fill="#ffffff" opacity=".68">Local-first, open source. Not a licensed financial service.</text>
</svg>`;
  for (const lang of ["he", "en", "ru"]) {
    await sharp(Buffer.from(svg))
      .png({ compressionLevel: 9 })
      .toFile(path.join(OUT, `${page.slug}-${lang}.png`));
  }
}
console.log(`Generated ${pages.length * 3} OG images in website/assets/og/.`);
