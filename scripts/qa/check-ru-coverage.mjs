#!/usr/bin/env node
/**
 * Russian coverage report.
 *
 * Every Tier-1 trust/legal page must exist in /ru/. Product pages are translated incrementally;
 * this gate reports the overall coverage and fails only when a trust page is missing, so a partial
 * Russian tree can never silently lose a legal page.
 *
 * Run after `npm run site:build`:  npm run check:ru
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
const pages = (dir, recursive = false) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return recursive && entry.name !== "assets" ? pages(full, true) : [];
    return entry.name.endsWith(".html") ? [path.relative(SITE, full).replaceAll("\\", "/")] : [];
  });

const he = pages(SITE).filter(
  (p) => !p.startsWith("en/") && !p.startsWith("ru/") && !/^google[^/]*\.html$/.test(p),
);
const ru = new Set(
  fs
    .readdirSync(path.join(SITE, "ru"))
    .filter((f) => f.endsWith(".html"))
    .map((f) => f),
);
const missingTrust = TRUST.filter((slug) => !ru.has(`${slug}.html`));
if (missingTrust.length) {
  for (const slug of missingTrust) console.error(`check:ru: missing ru/${slug}.html`);
  process.exit(1);
}
const translated = he.filter((page) => ru.has(page)).length;
const percent = Math.round((translated / he.length) * 100);
// Ratchet: every slice that adds Russian pages raises this floor; it never drops while the rest is translated.
const floor = Number(process.env.PENNY_RU_MIN ?? 100);
if (percent < floor) {
  console.error(`check:ru: coverage ${percent}% is below the ${floor}% floor.`);
  process.exit(1);
}
console.log(
  `check:ru: ${translated}/${he.length} root pages translated (${percent}%, floor ${floor}%); all ${TRUST.length} trust pages are in /ru/.`,
);
