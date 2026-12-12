#!/usr/bin/env node
/**
 * ARCH-02 gate: a shrink-only complexity budget.
 *
 * It measures lines and decision tokens per source file (the same proxy as `health:report`) and
 * fails when:
 *   - a file above the hard cap is not in the shrink list,
 *   - a listed file grew beyond the allowance recorded for it,
 *   - the decision-token total grew beyond the recorded baseline.
 *
 * The list may only shrink. Removing an entry when the file drops under the cap is the point; a
 * raise needs a split in the same change, not a new number here.
 *
 *   npm run check:complexity
 */
import fs from "node:fs";
import path from "node:path";
import { evaluateComplexity } from "./lib/complexity.mjs";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const SRC = path.join(ROOT, "src");
const EXTENSIONS = [".ts", ".tsx", ".mts", ".cts"];
const BUDGET_FILE = path.join(ROOT, "scripts", "qa", "complexity-budget.json");
const REPORT_FILE = path.join(ROOT, "qa", "reports", "complexity.json");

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
const rows = walk(SRC).map((file) => {
  const source = fs.readFileSync(file, "utf8");
  return {
    file: path.relative(ROOT, file).replace(/\\/g, "/"),
    lines: source.split(/\r?\n/).length,
    decisions: (source.match(/\b(if|case|while|for)\b|&&|\|\||\?/g) ?? []).length,
  };
});
const totalDecisions = rows.reduce((sum, row) => sum + row.decisions, 0);
const { oversized, violations } = evaluateComplexity(rows, budget);

const report = {
  version: 1,
  kind: "complexity",
  generatedAt: new Date().toISOString(),
  lineHardCap: budget.lineHardCap,
  decisionHardCap: budget.decisionHardCap,
  files: rows.length,
  totalDecisions,
  baselineDecisions: budget.totalDecisions,
  oversized: oversized.map((row) => ({
    file: row.file,
    lines: row.lines,
    decisions: row.decisions,
    allowance: budget.files[row.file] ?? null,
  })),
  violations,
  ok: violations.length === 0,
};
fs.mkdirSync(path.dirname(REPORT_FILE), { recursive: true });
fs.writeFileSync(REPORT_FILE, `${JSON.stringify(report, null, 2)}\n`);

console.log(
  `check:complexity: ${rows.length} files, ${totalDecisions} decisions, ${oversized.length} over the hard cap`,
);
for (const violation of violations) console.log(`  ${violation}`);
if (!report.ok) process.exit(1);
