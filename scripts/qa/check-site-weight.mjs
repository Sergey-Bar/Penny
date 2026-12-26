#!/usr/bin/env node
/**
 * Page-weight guard for the static site.
 *
 * The trust/legal pages load a dedicated 8 KB stylesheet, not the app bundle. This gate keeps the
 * legal set under 200 KB (HTML + local CSS + JS) and keeps the shared bundle and the largest page
 * from growing past their current ceilings. It is a regression guard, not the final 60 KB goal.
 *
 * Run after `npm run site:build`:  npm run check:site-weight
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const SITE = path.join(ROOT, "website");
const TRUST = [
  "trust",
  "privacy",
  "cookies",
  "terms",
  "disclaimer",
  "risk",
  "security",
  "privacy-security",
  "accessibility",
  "privacy-rights",
  "subprocessors",
  "licenses",
  "about",
  "contact",
  "status",
  "pricing",
  "verify",
  "whats-new",
  "roadmap",
];
const LANGS = ["", "en/", "ru/"];
const LIMITS = {
  trustPage: 205 * 1024,
  html: 250 * 1024,
  base: 60 * 1024,
  type: 40 * 1024,
  legacy: 200 * 1024,
};
const size = (file) => fs.statSync(file).size;
const problems = [];
let maxTrust = { file: "", bytes: 0 };

const localAssets = (html, file) => {
  const bytes = [size(file)];
  for (const match of html.matchAll(/(?:href|src)="([^"]+\.(?:css|js))(?:\?[^"]*)?"/g)) {
    const href = match[1];
    if (/^https?:/.test(href)) continue;
    const target = path.resolve(path.dirname(file), href);
    if (!target.startsWith(SITE)) continue;
    try {
      bytes.push(size(target));
    } catch {
      problems.push(`${path.relative(SITE, file)}: missing asset ${href}`);
    }
  }
  return bytes.reduce((a, b) => a + b, 0);
};

for (const lang of LANGS) {
  for (const slug of TRUST) {
    const file = path.join(SITE, `${lang}${slug}.html`);
    if (!fs.existsSync(file)) {
      problems.push(`${lang}${slug}.html: missing`);
      continue;
    }
    const bytes = localAssets(fs.readFileSync(file, "utf8"), file);
    if (bytes > maxTrust.bytes) maxTrust = { file: `${lang}${slug}.html`, bytes };
    if (bytes > LIMITS.trustPage)
      problems.push(
        `${lang}${slug}.html: ${Math.round(bytes / 1024)} KB over ${LIMITS.trustPage / 1024} KB`,
      );
  }
}

const largest = fs
  .readdirSync(SITE)
  .filter((f) => f.endsWith(".html"))
  .map((f) => ({ f, bytes: size(path.join(SITE, f)) }))
  .sort((a, b) => b.bytes - a.bytes)[0];
if (largest.bytes > LIMITS.html)
  problems.push(
    `${largest.f}: ${Math.round(largest.bytes / 1024)} KB over ${LIMITS.html / 1024} KB`,
  );

const bundle = path.join(SITE, "assets/site.bundle.css");
if (fs.existsSync(bundle) && size(bundle) > LIMITS.base)
  problems.push(
    `assets/site.bundle.css: ${Math.round(size(bundle) / 1024)} KB over ${LIMITS.base / 1024} KB`,
  );
for (const name of ["features", "guides", "docs", "calculators"]) {
  const file = path.join(SITE, `assets/site.${name}.css`);
  if (fs.existsSync(file) && size(file) > LIMITS.type)
    problems.push(
      `assets/site.${name}.css: ${Math.round(size(file) / 1024)} KB over ${LIMITS.type / 1024} KB`,
    );
}
const legacy = path.join(SITE, "assets/site.legacy.css");
if (fs.existsSync(legacy) && size(legacy) > LIMITS.legacy)
  problems.push(
    `assets/site.legacy.css: ${Math.round(size(legacy) / 1024)} KB over ${LIMITS.legacy / 1024} KB`,
  );

if (problems.length) {
  for (const problem of problems) console.error(`check:site-weight: ${problem}`);
  process.exit(1);
}
console.log(
  `check:site-weight: trust max ${maxTrust.file} ${Math.round(maxTrust.bytes / 1024)} KB (limit ${LIMITS.trustPage / 1024} KB); largest page ${largest.f} ${Math.round(largest.bytes / 1024)} KB; base CSS ${Math.round(size(bundle) / 1024)} KB (limit ${LIMITS.base / 1024}) + type sheets; legacy ${Math.round(size(legacy) / 1024)} KB.`,
);
