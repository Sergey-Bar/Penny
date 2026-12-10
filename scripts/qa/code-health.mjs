#!/usr/bin/env node
/**
 * ARCH-05: a one-page code-health scorecard.
 *
 * It reads the coverage report and the Sonar summary, walks the source for size, import cycles and
 * a decision-point proxy, and writes `qa/reports/code-health.json`. It is a report, not a gate:
 * a regression is still caught by coverage, Sonar and knip.
 *
 *   npm run health:report
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const SRC = path.join(ROOT, "src");
const EXTENSIONS = [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx"];
const outDir = path.join(ROOT, "qa", "reports");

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

function resolveImport(from, specifier) {
  let base;
  if (specifier.startsWith("@/")) base = path.join(SRC, specifier.slice(2));
  else if (specifier.startsWith(".")) base = path.resolve(path.dirname(from), specifier);
  else return null;
  const candidates = [base, ...EXTENSIONS.map((ext) => base + ext)];
  for (const ext of EXTENSIONS) candidates.push(path.join(base, `index${ext}`));
  return (
    candidates.find((candidate) => fs.existsSync(candidate) && fs.statSync(candidate).isFile()) ??
    null
  );
}

function importsOf(file) {
  const source = fs.readFileSync(file, "utf8");
  const specs = new Set();
  const patterns = [
    /\bimport\s+(?:[^'"]*?\s+from\s+)?["']([^"']+)["']/g,
    /\bexport\s+[^'"]*?\s+from\s+["']([^"']+)["']/g,
    /\bimport\(\s*["']([^"']+)["']\s*\)/g,
  ];
  for (const pattern of patterns) {
    let match;
    while ((match = pattern.exec(source))) specs.add(match[1]);
  }
  return [...specs];
}

const files = walk(SRC);
const graph = new Map();
const sizes = [];
let totalLines = 0;
for (const file of files) {
  const source = fs.readFileSync(file, "utf8");
  const lines = source.split(/\r?\n/).length;
  totalLines += lines;
  const decisions = (source.match(/\b(if|case|while|for)\b|&&|\|\||\?/g) ?? []).length;
  sizes.push({ file: path.relative(ROOT, file).replace(/\\/g, "/"), lines, decisions });
  graph.set(
    file,
    importsOf(file)
      .map((specifier) => resolveImport(file, specifier))
      .filter(Boolean),
  );
}

const state = new Map();
const stack = [];
const cycles = new Set();
function visit(file) {
  const current = state.get(file) ?? 0;
  if (current === 1) {
    const start = stack.indexOf(file);
    const cycle = [...stack.slice(start), file].map((row) =>
      path.relative(ROOT, row).replace(/\\/g, "/"),
    );
    cycles.add(cycle.sort().join(" -> "));
    return;
  }
  if (current === 2) return;
  state.set(file, 1);
  stack.push(file);
  for (const dep of graph.get(file) ?? []) visit(dep);
  stack.pop();
  state.set(file, 2);
}
for (const file of files) visit(file);

function coverage() {
  const lcov = path.join(ROOT, "coverage", "lcov.info");
  if (!fs.existsSync(lcov)) return null;
  const totals = {
    linesFound: 0,
    linesHit: 0,
    functionsFound: 0,
    functionsHit: 0,
    branchesFound: 0,
    branchesHit: 0,
  };
  for (const line of fs.readFileSync(lcov, "utf8").split(/\r?\n/)) {
    if (line.startsWith("LF:")) totals.linesFound += Number(line.slice(3));
    else if (line.startsWith("LH:")) totals.linesHit += Number(line.slice(3));
    else if (line.startsWith("FNF:")) totals.functionsFound += Number(line.slice(4));
    else if (line.startsWith("FNH:")) totals.functionsHit += Number(line.slice(4));
    else if (line.startsWith("BRF:")) totals.branchesFound += Number(line.slice(4));
    else if (line.startsWith("BRH:")) totals.branchesHit += Number(line.slice(4));
  }
  if (totals.linesHit < 5000) return null;
  const pct = (hit, found) => (found === 0 ? null : Math.round((hit / found) * 1000) / 10);
  return {
    lines: pct(totals.linesHit, totals.linesFound),
    functions: pct(totals.functionsHit, totals.functionsFound),
    branches: pct(totals.branchesHit, totals.branchesFound),
  };
}

function sonar() {
  const file = path.join(ROOT, "qa", "reports", "sonar-summary.json");
  if (!fs.existsSync(file)) return null;
  const report = JSON.parse(fs.readFileSync(file, "utf8"));
  return {
    qualityGate: report.qualityGate,
    openIssues: report.openIssues,
    duplicatedLinesDensity: report.duplicatedLinesDensity,
    scannedAt: report.scannedAt,
  };
}

const report = {
  version: 1,
  generatedAt: new Date().toISOString(),
  source: {
    files: files.length,
    lines: totalLines,
    largest: [...sizes].sort((a, b) => b.lines - a.lines).slice(0, 10),
  },
  cycles: [...cycles].sort(),
  complexityProxy: {
    note: "Decision tokens (if/case/while/for/&&/||/?) per file, not cyclomatic complexity.",
    top: [...sizes].sort((a, b) => b.decisions - a.decisions).slice(0, 10),
  },
  coverage: coverage(),
  sonar: sonar(),
  bundle: bundle(),
};

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "code-health.json"), `${JSON.stringify(report, null, 2)}\n`);

console.log(`code health: ${report.source.files} files, ${report.source.lines} lines`);
console.log(`cycles: ${report.cycles.length}`);
console.log(
  `coverage: ${report.coverage ? `${report.coverage.lines}% lines / ${report.coverage.branches}% branches` : "run npm run test:coverage"}`,
);
console.log(
  `sonar: ${report.sonar ? `${report.sonar.qualityGate}, duplication ${report.sonar.duplicatedLinesDensity}%` : "no summary"}`,
);
console.log(
  `bundle: ${report.bundle ? `${report.bundle.jsFiles} JS files, ${report.bundle.totalKb} KB` : "run next build"}`,
);
console.log(
  `largest: ${report.source.largest.map((row) => `${row.file} (${row.lines})`).join(", ")}`,
);

function bundle() {
  const root = path.join(ROOT, ".next", "static");
  if (!fs.existsSync(root)) return null;
  const chunks = [];
  const walkStatic = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walkStatic(full);
      else if (entry.name.endsWith(".js")) {
        chunks.push({
          file: path.relative(ROOT, full).replace(/\\/g, "/"),
          kb: Math.round((fs.statSync(full).size / 1024) * 10) / 10,
        });
      }
    }
  };
  walkStatic(root);
  return {
    jsFiles: chunks.length,
    totalKb: Math.round(chunks.reduce((sum, row) => sum + row.kb, 0) * 10) / 10,
    largest: chunks.sort((a, b) => b.kb - a.kb).slice(0, 10),
  };
}
