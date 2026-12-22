#!/usr/bin/env node
/**
 * CALC-01 gate: one registry row needs five things before it may ship.
 *
 *   id + slug + sources + as-of date (registry)
 *   app route (/calculators/<slug>)
 *   public page (website/calculators/<slug>.html and website/en/calculators/<slug>.html)
 *   golden fixture (tests/fixtures/calculators/<slug>.json)
 *   source/date row (non-empty sources and an ISO date)
 *
 * Adding a calculator without all of them fails here; the registry is the scope limit.
 * The site catalogue is checked too, so every one of the 36 public calculators keeps
 * a canonical page in both languages.
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const DOMAIN_FILES = ["savings.ts", "loans.ts", "income.ts", "planning.ts"].map((file) =>
  path.join(ROOT, "src", "lib", "calculators", file),
);
const CALC_FILE = path.join(ROOT, "src", "lib", "calculators.ts");
const SITE_CONTENT = path.join(ROOT, "scripts", "site", "content", "calculators.mjs");
const errors = [];
const rows = [];

function read(file) {
  return fs.readFileSync(file, "utf8");
}

for (const file of DOMAIN_FILES) {
  if (!fs.existsSync(file)) {
    errors.push(`${path.relative(ROOT, file)}: missing`);
    continue;
  }
  const source = read(file);
  for (const block of source.split(/export const /).slice(1)) {
    const id = /\bid:\s*"([^"]+)"/.exec(block)?.[1];
    const slug = /\bslug:\s*"([^"]+)"/.exec(block)?.[1];
    if (!slug) continue;
    const asOf = /\basOf:\s*"([^"]+)"/.exec(block)?.[1];
    const sources = /\bsources:\s*\[([\s\S]*?)\]/.exec(block)?.[1] ?? "";
    rows.push({
      id: id ?? slug,
      slug,
      asOf,
      hasSources: /\S/.test(sources),
      file: path.relative(ROOT, file),
    });
  }
}

const calcSource = read(CALC_FILE);
const calcSlugs = new Set(
  /CALC_SLUGS = \[([\s\S]*?)\]/
    .exec(calcSource)?.[1]
    .match(/"[^"]+"/g)
    ?.map((value) => value.slice(1, -1)) ?? [],
);

const seen = new Set();
for (const row of rows) {
  if (seen.has(row.slug)) errors.push(`${row.slug}: duplicate registry slug`);
  seen.add(row.slug);
  if (!row.asOf || !/^\d{4}-\d{2}-\d{2}$/.test(row.asOf))
    errors.push(`${row.slug}: missing or invalid as-of date`);
  if (!row.hasSources) errors.push(`${row.slug}: no source row`);
  if (!calcSlugs.has(row.slug))
    errors.push(`${row.slug}: not in CALC_SLUGS, so /calculators/${row.slug} does not resolve`);
  for (const page of [
    path.join(ROOT, "website", "calculators", `${row.slug}.html`),
    path.join(ROOT, "website", "en", "calculators", `${row.slug}.html`),
  ]) {
    if (!fs.existsSync(page))
      errors.push(`${row.slug}: missing public page ${path.relative(ROOT, page)}`);
  }
  const fixture = path.join(ROOT, "tests", "fixtures", "calculators", `${row.slug}.json`);
  if (!fs.existsSync(fixture)) {
    errors.push(`${row.slug}: missing golden fixture ${path.relative(ROOT, fixture)}`);
  } else {
    try {
      const saved = JSON.parse(read(fixture));
      if (saved.id !== row.id)
        errors.push(`${row.slug}: fixture id ${saved.id} != registry id ${row.id}`);
      if (!saved.input || !saved.expected)
        errors.push(`${row.slug}: fixture needs input and expected`);
    } catch {
      errors.push(`${row.slug}: fixture is not valid JSON`);
    }
  }
}

if (rows.length === 0) errors.push("no calculators found");
for (const slug of calcSlugs) {
  if (!seen.has(slug)) errors.push(`${slug}: app route has no registry row`);
}

const { CALCULATORS: siteCalculators } = await import(pathToFileURL(SITE_CONTENT).href);
const siteSlugs = new Set();
for (const calculator of siteCalculators) {
  if (!calculator.slug) {
    errors.push(`${calculator.id}: site catalogue row has no slug`);
    continue;
  }
  if (siteSlugs.has(calculator.slug)) errors.push(`${calculator.slug}: duplicate site slug`);
  siteSlugs.add(calculator.slug);
  for (const dir of ["", "en", "ru", "fr"]) {
    const page = path.join(ROOT, "website", dir, "calculators", `${calculator.slug}.html`);
    if (!fs.existsSync(page))
      errors.push(`${calculator.slug}: missing canonical page ${path.relative(ROOT, page)}`);
  }
}

if (errors.length) {
  for (const error of errors) console.error(`check:calculators: ${error}`);
  process.exit(1);
}

console.log(
  `check:calculators: ${rows.length} app calculators with route, fixture, source and date; ${siteCalculators.length} canonical site pages in every published language`,
);
