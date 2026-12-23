#!/usr/bin/env node
/**
 * Fails when a bilingual document pair, or a website page, is missing its other language.
 *
 * The pair list lives in docs/i18n/pairs.json. The site convention is Hebrew at the root and English
 * under en/, with the same file names, so a page added on one side only is a link that 404s for half
 * the readers. A Google site-verification token file is not a page and is skipped.
 *
 *   node scripts/check-docs-parity.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { diffPageSets, diffPair } from "./lib/docs-parity.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const PAIRS = path.join(ROOT, "docs", "i18n", "pairs.json");
const SITE = path.join(ROOT, "website");
const SITE_EN = path.join(SITE, "en");
const SITE_RU = path.join(SITE, "ru");
const SITE_FR = path.join(SITE, "fr");

function read(relative) {
  return fs.readFileSync(path.join(ROOT, relative), "utf8");
}

/** Every HTML file under dir, relative to it, with forward slashes. */
function htmlPages(dir, base = dir) {
  const pages = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) pages.push(...htmlPages(full, base));
    else if (entry.name.endsWith(".html"))
      pages.push(path.relative(base, full).split(path.sep).join("/"));
  }
  return pages;
}

const problems = [];
const pairs = JSON.parse(fs.readFileSync(PAIRS, "utf8")).pairs;

for (const pair of pairs) {
  const he = path.join(ROOT, pair.he);
  const en = path.join(ROOT, pair.en);
  if (!fs.existsSync(he) || !fs.existsSync(en)) {
    problems.push(`${pair.he} <-> ${pair.en}: missing file`);
    continue;
  }
  for (const issue of diffPair(pair.he, pair.en, read(pair.he), read(pair.en))) {
    problems.push(`${issue.kind}: ${issue.detail}`);
  }
}

// Verification token files are served as-is and have no translation.
const isPage = (page) =>
  !page.startsWith("en/") &&
  !page.startsWith("ru/") &&
  !page.startsWith("fr/") &&
  !page.startsWith("assets/") &&
  !/^google[^/]*\.html$/.test(page);
const hePages = htmlPages(SITE).filter(isPage);
const enPages = htmlPages(SITE_EN);
const pages = diffPageSets(hePages, enPages);
for (const page of pages.missingInEn) problems.push(`website page ${page} has no website/en twin`);
for (const page of pages.missingInHe) problems.push(`website/en page ${page} has no Hebrew twin`);

// Russian is a third locale. Every Russian page must have both a Hebrew and an English twin, so a
// partial Russian tree can never ship a page that the other two languages do not have.
const heSet = new Set(hePages);
const enSet = new Set(enPages);
const ruPages = htmlPages(SITE_RU);
const ruSet = new Set(ruPages);
for (const page of ruPages) {
  if (!heSet.has(page)) problems.push(`website/ru page ${page} has no Hebrew twin`);
  if (!enSet.has(page)) problems.push(`website/ru page ${page} has no English twin`);
}
// Full parity for every published locale, including the small demo page.
for (const page of enPages) {
  if (!ruSet.has(page)) problems.push(`website/en page ${page} has no Russian twin`);
}
const frPages = htmlPages(SITE_FR);
const frSet = new Set(frPages);
for (const page of enPages) {
  if (!frSet.has(page)) problems.push(`website/en page ${page} has no French twin`);
}
for (const page of frPages) {
  if (!heSet.has(page)) problems.push(`website/fr page ${page} has no Hebrew twin`);
  if (!enSet.has(page)) problems.push(`website/fr page ${page} has no English twin`);
  if (!ruSet.has(page)) problems.push(`website/fr page ${page} has no Russian twin`);
}

if (problems.length) {
  console.error(`Docs parity failed with ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`- ${problem}`);
  process.exit(1);
}

console.log(
  `Docs parity: ${pairs.length} document pairs and ${hePages.length} website pages have both languages; ${ruPages.length} Russian and ${frPages.length} French pages have all twins.`,
);
