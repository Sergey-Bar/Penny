#!/usr/bin/env node
// French release gate: full app dictionary, full website mirror, no machine markers and a matching
// review record (scripts/i18n/fr-review.json). Run after `npm run site:build`.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const SITE = path.join(ROOT, "website");
const problems = [];
const sha = (data) => crypto.createHash("sha256").update(data).digest("hex");

function leaves(value, base = "") {
  if (!value || typeof value !== "object") return [[base, String(value)]];
  return Object.entries(value).flatMap(([key, child]) =>
    leaves(child, base ? `${base}.${key}` : key),
  );
}
function placeholders(text) {
  const names = new Set();
  let depth = 0;
  let start = -1;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "{") {
      if (depth === 0) start = i + 1;
      depth++;
    } else if (text[i] === "}" && depth > 0) {
      depth--;
      if (depth === 0 && start >= 0) {
        const name = text.slice(start, i).split(",")[0].trim();
        if (name) names.add(name);
        start = -1;
      }
    }
  }
  return [...names].sort();
}

// 1. App messages: complete key parity, placeholders, no empty strings, no Hebrew left behind.
const en = JSON.parse(fs.readFileSync(path.join(ROOT, "src/i18n/messages/en.json"), "utf8"));
const frPath = path.join(ROOT, "src/i18n/messages/fr.json");
if (!fs.existsSync(frPath)) problems.push("src/i18n/messages/fr.json is missing");
else {
  const fr = JSON.parse(fs.readFileSync(frPath, "utf8"));
  const enMap = new Map(leaves(en));
  const frMap = new Map(leaves(fr));
  for (const [key, value] of enMap) {
    if (!frMap.has(key)) problems.push(`fr.json missing ${key}`);
    else {
      const translated = frMap.get(key);
      if (!translated.trim()) problems.push(`fr.json empty ${key}`);
      if (JSON.stringify(placeholders(value)) !== JSON.stringify(placeholders(translated)))
        problems.push(`fr.json placeholder mismatch ${key}`);
      const hebrewExamples = [
        "settings.appearance.languageHebrew",
        "household.rightsSearch.",
        "categoryDescriptions.",
        "calculators.growthCalc",
        "calculators.mortgageCalc",
        "v3Data.restoreConfirmHint",
      ];
      if (
        /[\u0590-\u05FF]/.test(translated) &&
        !hebrewExamples.some((prefix) => key.startsWith(prefix))
      )
        problems.push(`fr.json contains Hebrew ${key}`);
    }
  }
  for (const key of frMap.keys()) if (!enMap.has(key)) problems.push(`fr.json extra key ${key}`);
  for (const mandatory of [
    "settings.appearance.languageFrench",
    "settings.appearance.languageFrenchDesc",
  ]) {
    if (!frMap.has(mandatory)) problems.push(`fr.json missing ${mandatory}`);
  }
}

// 2. Website mirror: every English page has a French twin; no data-machine marker; hreflang and
// language attributes; title/description actually translated.
function htmlFiles(dir, base = dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "assets" ? [] : htmlFiles(full, base);
    return entry.name.endsWith(".html") ? [path.relative(base, full).replaceAll("\\", "/")] : [];
  });
}
const enPages = htmlFiles(path.join(SITE, "en")).filter((p) => !/^google.*\.html$/.test(p));
const frPages = htmlFiles(path.join(SITE, "fr"));
const frSet = new Set(frPages);
for (const rel of enPages) if (!frSet.has(rel)) problems.push(`website/fr missing ${rel}`);
for (const rel of frPages) {
  if (rel === "docs-pip-assistant.html") continue;
  if (!enPages.includes(rel)) problems.push(`website/fr extra ${rel}`);
}
let reviewed = 0;
for (const rel of frPages) {
  if (/^calculator-/.test(rel) || rel === "docs-pip-assistant.html") continue;
  const html = fs.readFileSync(path.join(SITE, "fr", rel), "utf8");
  reviewed++;
  if (/data-machine\s*=/.test(html)) problems.push(`fr/${rel}: still has data-machine`);
  if (!/<html[^>]*\blang="fr"/.test(html)) problems.push(`fr/${rel}: html lang is not fr`);
  if (!/<html[^>]*\bdir="ltr"/.test(html)) problems.push(`fr/${rel}: html dir is not ltr`);
  for (const lang of ["he", "en", "ru", "fr", "x-default"]) {
    if (!html.includes(`hreflang="${lang}"`)) problems.push(`fr/${rel}: missing hreflang=${lang}`);
  }
  const indexable = rel !== "404.html" && !rel.startsWith("demo/");
  if (indexable && !html.includes(`rel="canonical" href="https://sergey-bar.github.io/Penny/fr/`))
    problems.push(`fr/${rel}: canonical is not the French URL`);
  // Hebrew is allowed only in documented source examples (glossary terms, learn article names).
  const examplePages =
    rel === "docs.html" ||
    rel === "docs-glossary.html" ||
    rel.startsWith("learn-") ||
    rel.startsWith("docs-");
  if (!examplePages && /[\u0590-\u05FF]/.test(html.replace(/<a\b[\s\S]*?<\/a>/g, "")))
    problems.push(`fr/${rel}: unexpected Hebrew text outside language links`);
  const enPath = path.join(SITE, "en", rel);
  if (fs.existsSync(enPath)) {
    const enHtml = fs.readFileSync(enPath, "utf8");
    const titleOf = (s) => s.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() ?? "";
    const descOf = (s) =>
      s.match(/<meta[^>]+name="description"[^>]+content="([^"]*)"/i)?.[1]?.trim() ?? "";
    if (titleOf(enHtml) === titleOf(html) && titleOf(enHtml).length > 24)
      problems.push(`fr/${rel}: title is identical to English`);
    if (descOf(enHtml) === descOf(html) && descOf(enHtml).length > 40)
      problems.push(`fr/${rel}: description is identical to English`);
  }
}
if (!fs.existsSync(path.join(SITE, "fr", "whats-new.xml")))
  problems.push("website/fr/whats-new.xml is missing");

// Every root/en/ru page that has a French twin must point at it.
for (const [tree, dir] of [
  ["he", SITE],
  ["en", path.join(SITE, "en")],
  ["ru", path.join(SITE, "ru")],
]) {
  for (const rel of htmlFiles(dir)) {
    if (tree === "he" && (rel.startsWith("en/") || rel.startsWith("ru/") || rel.startsWith("fr/")))
      continue;
    const relToRoot = tree === "he" ? rel : rel.replace(/^(en|ru)\//, "");
    if (!enPages.includes(relToRoot)) continue;
    const html = fs.readFileSync(path.join(dir, rel), "utf8");
    if (!html.includes('hreflang="fr"')) problems.push(`${tree}/${rel}: missing hreflang=fr`);
    if (html.includes("lang-switch") && !html.includes('data-lang="fr"'))
      problems.push(`${tree}/${rel}: missing French switch link`);
  }
}

// 3. Sitemap contains every French indexable page and four-way alternates.
const sitemap = fs.readFileSync(path.join(SITE, "sitemap.xml"), "utf8");
for (const rel of frPages) {
  if (
    rel === "404.html" ||
    rel === "docs-pip-assistant.html" ||
    /^calculator-/.test(rel) ||
    rel.startsWith("demo/")
  )
    continue;
  const loc = `https://sergey-bar.github.io/Penny/fr/${rel === "index.html" ? "" : rel}`;
  if (!sitemap.includes(`<loc>${loc}</loc>`)) problems.push(`sitemap missing ${loc}`);
}

// 4. Signed review record hash check.
const reviewFile = path.join(ROOT, "scripts/i18n/fr-review.json");
if (!fs.existsSync(reviewFile)) {
  problems.push("scripts/i18n/fr-review.json is missing");
} else {
  const { computeFrHashes } = await import("../i18n/fr-review.mjs");
  const review = JSON.parse(fs.readFileSync(reviewFile, "utf8"));
  if (review.locale !== "fr") problems.push("fr-review.json: locale must be fr");
  if (review.status !== "approved") problems.push("fr-review.json: status must be approved");
  if (!review.reviewer || !review.scope)
    problems.push("fr-review.json: reviewer and scope are required");
  const hashes = computeFrHashes();
  for (const [key, value] of Object.entries(hashes)) {
    if (review.hashes?.[key] !== value)
      problems.push(
        `fr-review.json: hash mismatch for ${key} (run node scripts/i18n/fr-review.mjs --write)`,
      );
  }
}

if (problems.length) {
  for (const problem of problems.slice(0, 80)) console.error(`check:fr: ${problem}`);
  console.error(`check:fr: ${problems.length} problem(s).`);
  process.exit(1);
}
console.log(
  `check:fr: app dictionary complete, ${frPages.length} French pages, ${reviewed} reviewed, hreflang/sitemap and review hashes match.`,
);
