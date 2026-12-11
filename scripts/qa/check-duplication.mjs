#!/usr/bin/env node
/**
 * ARCH-02 gate: duplicated code blocks stay under budget.
 *
 * `scripts/qa/lib/duplication.mjs` hashes windows of meaningful lines; content/data files that are
 * repetitive by nature are excluded in the budget file, not silently skipped here. The ratio is a
 * ratchet: it may fall, and a raise needs a real extraction or a documented budget change.
 *
 *   npm run check:duplication
 */
import fs from "node:fs";
import path from "node:path";
import { findDuplication } from "./lib/duplication.mjs";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const SRC = path.join(ROOT, "src");
const EXTENSIONS = [".ts", ".tsx", ".mts", ".cts"];
const BUDGET_FILE = path.join(ROOT, "scripts", "qa", "duplication-budget.json");
const REPORT_FILE = path.join(ROOT, "qa", "reports", "duplication.json");

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!["node_modules", ".next", ".next-demo", "coverage"].includes(entry.name))
        walk(full, out);
    } else if (EXTENSIONS.includes(path.extname(entry.name))) out.push(full);
  }
  return out;
}

const budget = JSON.parse(fs.readFileSync(BUDGET_FILE, "utf8"));
const excluded = (file) => budget.exclude.some((prefix) => file.startsWith(prefix));

const files = walk(SRC)
  .map((file) => ({
    file: path.relative(ROOT, file).replace(/\\/g, "/"),
    source: fs.readFileSync(file, "utf8"),
  }))
  .filter((row) => !excluded(row.file));

const result = findDuplication(files, { window: budget.window ?? 8 });
const violations = [];
if (result.ratio > budget.maxRatio)
  violations.push(
    `duplication ${(result.ratio * 100).toFixed(2)}% over the ${(budget.maxRatio * 100).toFixed(2)}% budget`,
  );
for (const row of result.files) {
  const allowance = budget.files[row.file];
  if (allowance) {
    if (row.duplicated > allowance.duplicated)
      violations.push(
        `${row.file}: ${row.duplicated} duplicated lines, above the ${allowance.duplicated} allowance`,
      );
  } else if (row.ratio > budget.fileMaxRatio) {
    violations.push(`${row.file}: ${(row.ratio * 100).toFixed(1)}% duplicated, not in the list`);
  }
}

const report = {
  version: 1,
  kind: "duplication",
  generatedAt: new Date().toISOString(),
  window: result.window,
  files: files.length,
  totalLines: result.totalLines,
  duplicatedLines: result.duplicatedLines,
  ratio: result.ratio,
  budget: budget.maxRatio,
  fileMaxRatio: budget.fileMaxRatio,
  topFiles: result.files.slice(0, 20),
  blocks: result.blocks,
  violations,
  ok: violations.length === 0,
};
fs.mkdirSync(path.dirname(REPORT_FILE), { recursive: true });
fs.writeFileSync(REPORT_FILE, `${JSON.stringify(report, null, 2)}\n`);

console.log(
  `check:duplication: ${(result.ratio * 100).toFixed(2)}% duplicated over ${files.length} files`,
);
for (const violation of violations) console.log(`  ${violation}`);
if (!report.ok) process.exit(1);
