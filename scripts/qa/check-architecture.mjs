#!/usr/bin/env node
/**
 * ARCH-01 gate: module boundaries and dependency direction.
 *
 * Two checks, both from one TypeScript-AST import graph:
 *   1. no runtime import cycle in `src` (the graph uses static runtime imports only; `import type`,
 *      `export type`, `import("...")` type nodes, self edges and deferred `import()` calls are
 *      excluded by explicit rule, documented in docs/architecture.md);
 *   2. no layer violation from docs/architecture.md (lib pure, server isolated from UI, UI isolated
 *      from server), checked on static and deferred edges.
 *
 * It writes `qa/reports/architecture.json` and exits non-zero on any violation.
 *
 *   npm run check:architecture
 *   npm run check:cycles          # cycle check only
 */
import fs from "node:fs";
import path from "node:path";
import {
  buildGraph,
  buildFullGraph,
  findCycles,
  layerViolations,
  describeCycle,
} from "./lib/import-graph.mjs";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const cyclesOnly = process.argv.includes("--cycles");
const kind = cyclesOnly ? "cycles" : "architecture";

const graph = buildGraph(ROOT);
const cycles = findCycles(graph).map((cycle) => describeCycle(ROOT, cycle));
const deferredCycles = findCycles(buildFullGraph(ROOT)).map((cycle) => describeCycle(ROOT, cycle));
const violations = cyclesOnly ? [] : layerViolations(ROOT, buildFullGraph(ROOT));

const report = {
  version: 1,
  kind,
  generatedAt: new Date().toISOString(),
  files: graph.size,
  rule: "cycle graph: static runtime imports only; type-only, self and deferred import() edges excluded",
  cycles,
  deferredCycles,
  layerViolations: violations,
  ok: cycles.length === 0 && violations.length === 0,
};

const outDir = path.join(ROOT, "qa", "reports");
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, `${kind}.json`), `${JSON.stringify(report, null, 2)}\n`);

console.log(
  `${kind}: ${graph.size} files, ${cycles.length} cycle(s), ${violations.length} layer violation(s)`,
);
for (const cycle of cycles) console.log(`  cycle: ${cycle}`);
for (const violation of violations)
  console.log(`  [${violation.rule}] ${violation.from} -> ${violation.to}`);

if (!report.ok) process.exit(1);
