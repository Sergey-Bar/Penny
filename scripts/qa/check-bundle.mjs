#!/usr/bin/env node
/**
 * Bundle-size gate: the client JavaScript under .next/static must stay inside the recorded budget.
 * Run after `next build`; `qa/perf-baseline.json` is the one budget file shared with check:perf.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const baseline = JSON.parse(fs.readFileSync(path.join(ROOT, "qa", "perf-baseline.json"), "utf8"));
const budget = baseline.budgets.bundleKb;
const root = path.join(ROOT, ".next", "static");

if (!fs.existsSync(root)) {
  console.error("check:bundle: no .next/static; run npm run build first");
  process.exit(1);
}

let bytes = 0;
const walk = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.name.endsWith(".js")) bytes += fs.statSync(full).size;
  }
};
walk(root);

const actual = Math.round((bytes / 1024) * 10) / 10;
if (actual > budget) {
  console.error(`check:bundle: client JavaScript ${actual} KB over budget ${budget} KB`);
  process.exit(1);
}
console.log(`check:bundle: ${actual} KB client JavaScript, budget ${budget} KB`);
