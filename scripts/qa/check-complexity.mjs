#!/usr/bin/env node
/**
 * ARCH-02 / UX-10 ratchet: a file may not grow past its budget, and a new offender may not appear.
 * Line count is a proxy for the real problem; the code-health report holds the function-level view.
 *
 *   npm run check:complexity
 *   npm run check:complexity -- --update-baseline
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const SRC = path.join(ROOT, "src");
const BASELINE_PATH = path.join(ROOT, "docs", "qa", "complexity-baseline.json");
const EXTENSIONS = [".ts", ".tsx"];

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (["node_modules", ".next", "coverage"].includes(entry.name)) continue;
      walk(full, out);
    } else if (EXTENSIONS.includes(path.extname(entry.name))) out.push(full);
  }
  return out;
}

function budgetFor(relative) {
  if (relative.startsWith("src/app/") && relative.endsWith("/page.tsx")) return 600;
  if (relative.startsWith("src/app/")) return 800;
  if (relative.startsWith("src/components/")) return 600;
  return 1000;
}

function relativeOf(file) {
  return path.relative(ROOT, file).split(path.sep).join("/");
}

const files = walk(SRC);
const offenders = [];
for (const file of files) {
  const relative = relativeOf(file);
  const source = fs.readFileSync(file, "utf8");
  const lines = source.split(/\r?\n/).length;
  const budget = budgetFor(relative);
  if (lines > budget) offenders.push({ file: relative, lines, budget });
}
offenders.sort((a, b) => b.lines - a.lines);

if (process.argv.includes("--update-baseline")) {
  fs.writeFileSync(
    BASELINE_PATH,
    `${JSON.stringify(
      {
        version: 1,
        updatedAt: new Date().toISOString().slice(0, 10),
        note: "Known files over the size budget. A new offender fails; a known file may not grow; fixing one is welcome and should be reflected here.",
        offenders,
      },
      null,
      2,
    )}\n`,
  );
  console.log(`check:complexity: baseline updated with ${offenders.length} known offender(s)`);
  process.exit(0);
}

const baseline = fs.existsSync(BASELINE_PATH)
  ? (JSON.parse(fs.readFileSync(BASELINE_PATH, "utf8")).offenders ?? [])
  : [];
const byFile = new Map(baseline.map((entry) => [entry.file, entry]));
const problems = [];
const fixed = [];
for (const offender of offenders) {
  const previous = byFile.get(offender.file);
  if (!previous) {
    problems.push(
      `${offender.file} is ${offender.lines} lines (budget ${offender.budget}); split it or record a written exception`,
    );
  } else if (offender.lines > previous.lines) {
    problems.push(
      `${offender.file} grew from ${previous.lines} to ${offender.lines} lines; known files may not grow`,
    );
  }
}
for (const previous of baseline) {
  const current = offenders.find((offender) => offender.file === previous.file);
  if (!current) fixed.push(previous.file);
}

if (problems.length > 0) {
  console.error(`check:complexity: ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`- ${problem}`);
  process.exit(1);
}
if (fixed.length > 0) {
  console.log(
    `check:complexity: ${fixed.length} file(s) now fit the budget; rerun with --update-baseline to ratchet`,
  );
}
console.log(
  `check:complexity: ok, ${files.length} source files scanned, ${offenders.length} known offender(s), no growth`,
);
