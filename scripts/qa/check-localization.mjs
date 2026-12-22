#!/usr/bin/env node
/**
 * Localization gate: the app's he/en/ru/fr dictionaries keep the same keys and placeholders, the
 * glossary and copy rules hold, and the website has both languages for every page.
 */
import fs from "node:fs";
import path from "node:path";
import { finishGate, ROOT } from "./gate-runner.mjs";

const problems = [];

const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8"));
function keys(o, prefix = "") {
  if (o === null || typeof o !== "object") return [prefix];
  return Object.entries(o).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k));
}

const en = new Set(keys(readJson("src/i18n/messages/en.json")));
const he = new Set(keys(readJson("src/i18n/messages/he.json")));
for (const key of en) if (!he.has(key)) problems.push(`he.json misses ${key}`);
for (const key of he) if (!en.has(key)) problems.push(`en.json misses ${key}`);

// French is a complete dictionary with no English fallback: every key, placeholder and no Hebrew copy.
const fr = readJson("src/i18n/messages/fr.json");
const frKeys = new Set(keys(fr));
for (const key of en) if (!frKeys.has(key)) problems.push(`fr.json misses ${key}`);
for (const key of frKeys) if (!en.has(key)) problems.push(`fr.json defines unknown key ${key}`);
function leafMap(o, prefix = "") {
  if (o === null || typeof o !== "object") return new Map([[prefix, String(o)]]);
  return new Map(
    Object.entries(o).flatMap(([k, v]) => [...leafMap(v, prefix ? `${prefix}.${k}` : k)]),
  );
}
function placeholderNames(text) {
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
        const n = text.slice(start, i).split(",")[0].trim();
        if (n) names.add(n);
        start = -1;
      }
    }
  }
  return [...names].sort().join(",");
}
const enLeaves = leafMap(readJson("src/i18n/messages/en.json"));
const frLeaves = leafMap(fr);
for (const [key, value] of enLeaves) {
  const translated = frLeaves.get(key);
  if (translated === undefined) continue;
  if (!translated.trim()) problems.push(`fr.json empty ${key}`);
  if (placeholderNames(value) !== placeholderNames(translated))
    problems.push(`fr.json placeholder mismatch ${key}`);
}
const hebrewExamples = [
  "settings.appearance.",
  "household.rightsSearch.",
  "categoryDescriptions.",
  "calculators.growthCalc",
  "calculators.mortgageCalc",
  "v3Data.",
];
for (const [key, value] of frLeaves) {
  if (hebrewExamples.some((prefix) => key.startsWith(prefix))) continue;
  if (/[\u0590-\u05FF]/.test(value)) problems.push(`fr.json has Hebrew copy ${key}`);
}

// Russian is merged over English at runtime, so it may be partial, but every key it defines must exist.
const ru = keys(readJson("src/i18n/messages/ru.json"));
for (const key of ru) if (!en.has(key)) problems.push(`ru.json defines unknown key ${key}`);

const enMcp = readJson("src/i18n/messages/en.json").mcpWrite ?? {};
const heMcp = readJson("src/i18n/messages/he.json").mcpWrite ?? {};
if (!enMcp || Object.keys(enMcp).length === 0) problems.push("en.json has no mcpWrite copy");
if (!heMcp || Object.keys(heMcp).length === 0) problems.push("he.json has no mcpWrite copy");

if (!fs.existsSync(path.join(ROOT, "docs/i18n/glossary.md")))
  problems.push("docs/i18n/glossary.md is missing");

// Hebrew must not be left untranslated in the Hebrew dictionary for the core navigation keys.
const heJson = readJson("src/i18n/messages/he.json");
const groups = heJson.navGroups?.groups ?? {};
for (const [key, value] of Object.entries(groups))
  if (typeof value === "string" && !/[\u0590-\u05FF]/.test(value))
    problems.push(`he navGroups.groups.${key} is not Hebrew: ${value}`);

finishGate("check:localization", problems, [
  "tests/i18n.test.ts",
  "tests/i18n-glossary.test.ts",
  "tests/i18n-hebrew-values.test.ts",
  "tests/sync-errors-i18n.test.ts",
  "tests/benefits-i18n.test.ts",
]);
