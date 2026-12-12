#!/usr/bin/env node
/**
 * ARCH-01: domain map, no runtime import cycles, and a boundary check for the four main layers.
 *
 * Type-only imports are allowed to cross a boundary and are not part of a runtime cycle. A value
 * import is the real coupling; it must follow the direction in DOMAIN_RULES.
 *
 *   npm run check:architecture
 *   npm run check:cycles
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const SRC = path.join(ROOT, "src");
const EXTENSIONS = [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx"];

const DOMAIN_RULES = {
  app: ["app", "components", "hooks", "i18n", "lib", "server", "types"],
  components: ["components", "hooks", "i18n", "lib", "types"],
  hooks: ["hooks", "i18n", "lib", "types"],
  i18n: ["i18n", "lib", "types"],
  lib: ["lib", "types"],
  server: ["server", "lib", "i18n", "types"],
  types: ["types"],
};

export function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (["node_modules", ".next", "coverage", "qa"].includes(entry.name)) continue;
      walk(full, out);
    } else if (EXTENSIONS.includes(path.extname(entry.name))) out.push(full);
  }
  return out;
}

export function resolveImport(from, specifier) {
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

/** True when every named specifier is marked `type`, so the module is not loaded at runtime. */
function allNamedTypes(clause) {
  const match = clause.match(/\{([\s\S]*)\}/);
  if (!match) return false;
  const names = match[1]
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean);
  return names.length > 0 && names.every((name) => /^type\s+/.test(name));
}

/**
 * Returns every import edge with its kind. A side-effect or dynamic import is always runtime;
 * `import type` and `export type` are type-only; a mixed `{ type A, B }` is runtime because B loads.
 */
export function importsOf(source) {
  const edges = [];
  const statements =
    /(?:^|\n)\s*(?:import|export)\s+(type\s+)?([\s\S]*?)\s+from\s+["']([^"']+)["']/g;
  let match;
  while ((match = statements.exec(source))) {
    const [, typePrefix, clause, specifier] = match;
    edges.push({ specifier, typeOnly: Boolean(typePrefix) || allNamedTypes(clause) });
  }
  for (const sideEffect of source.matchAll(/(?:^|\n)\s*import\s+["']([^"']+)["']/g)) {
    edges.push({ specifier: sideEffect[1], typeOnly: false });
  }
  // `import("...")` in this codebase is almost always a type query in a return annotation,
  // for example `import("@/server/x").Type`. It does not load the module at runtime, so it is
  // not part of a runtime cycle or a runtime boundary crossing.
  for (const dynamicImport of source.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g)) {
    edges.push({ specifier: dynamicImport[1], typeOnly: true });
  }
  return edges;
}

export function domainOf(file) {
  const relative = path.relative(SRC, file).split(path.sep).join("/");
  const [first] = relative.split("/");
  if (["app", "components", "hooks", "i18n", "lib", "server", "types"].includes(first)) {
    return first;
  }
  return "root";
}

export function buildGraph(files) {
  const graph = new Map();
  for (const file of files) {
    graph.set(file, []);
  }
  for (const file of files) {
    const source = fs.readFileSync(file, "utf8");
    for (const edge of importsOf(source)) {
      const target = resolveImport(file, edge.specifier);
      if (target) graph.get(file).push({ target, typeOnly: edge.typeOnly });
    }
  }
  return graph;
}

/** Canonical form: rotate the unique nodes so the lexicographically smallest is first. */
function canonical(cycle) {
  const rows = cycle.map((row) => path.relative(ROOT, row).split(path.sep).join("/"));
  // The DFS appends the back-edge target to close the cycle, so the last node repeats the first.
  const unique = rows.length > 1 && rows[0] === rows[rows.length - 1] ? rows.slice(0, -1) : rows;
  let best = 0;
  for (let i = 1; i < unique.length; i += 1) {
    if (unique[i] < unique[best]) best = i;
  }
  const rotated = [...unique.slice(best), ...unique.slice(0, best)];
  return [...rotated, rotated[0]].join(" -> ");
}

export function findRuntimeCycles(graph) {
  const state = new Map();
  const stack = [];
  const cycles = new Set();
  function visit(file) {
    const current = state.get(file) ?? 0;
    if (current === 1) {
      const start = stack.indexOf(file);
      if (start >= 0) cycles.add(canonical([...stack.slice(start), file]));
      return;
    }
    if (current === 2) return;
    state.set(file, 1);
    stack.push(file);
    for (const edge of graph.get(file) ?? []) {
      if (!edge.typeOnly) visit(edge.target);
    }
    stack.pop();
    state.set(file, 2);
  }
  for (const file of graph.keys()) visit(file);
  return [...cycles].sort();
}

export function boundaryViolations(files, graph) {
  const violations = [];
  for (const file of files) {
    const from = domainOf(file);
    const allowed = DOMAIN_RULES[from];
    if (!allowed) continue;
    for (const edge of graph.get(file) ?? []) {
      if (edge.typeOnly) continue;
      const to = domainOf(edge.target);
      if (to === "root" || to === from) continue;
      if (!allowed.includes(to)) {
        violations.push(
          `${path.relative(ROOT, file).split(path.sep).join("/")} (${from}) -> ${path.relative(ROOT, edge.target).split(path.sep).join("/")} (${to})`,
        );
      }
    }
  }
  return violations.sort();
}

const BASELINE_PATH = path.join(ROOT, "docs", "qa", "architecture-baseline.json");

function readBaseline() {
  if (!fs.existsSync(BASELINE_PATH)) return { cycles: [], violations: [] };
  const parsed = JSON.parse(fs.readFileSync(BASELINE_PATH, "utf8"));
  return {
    cycles: Array.isArray(parsed.cycles) ? parsed.cycles : [],
    violations: Array.isArray(parsed.violations) ? parsed.violations : [],
  };
}

const files = walk(SRC);
const graph = buildGraph(files);
const cycles = findRuntimeCycles(graph);
const violations = boundaryViolations(files, graph);
const domains = new Map();
for (const file of files) {
  const domain = domainOf(file);
  domains.set(domain, (domains.get(domain) ?? 0) + 1);
}

const updateBaseline = process.argv.includes("--update-baseline");
if (updateBaseline) {
  fs.writeFileSync(
    BASELINE_PATH,
    `${JSON.stringify(
      {
        version: 1,
        updatedAt: new Date().toISOString().slice(0, 10),
        note: "Known runtime cycles allowed until ARCH-01 closes. A new cycle fails the gate; removing one is welcome and should be reflected here.",
        cycles,
        violations,
      },
      null,
      2,
    )}\n`,
  );
  console.log(
    `check:architecture: baseline updated (${cycles.length} cycles, ${violations.length} violations)`,
  );
  process.exit(0);
}

const baseline = readBaseline();
const newCycles = cycles.filter((cycle) => !baseline.cycles.includes(cycle));
const fixedCycles = baseline.cycles.filter((cycle) => !cycles.includes(cycle));
const newViolations = violations.filter((violation) => !baseline.violations.includes(violation));
const fixedViolations = baseline.violations.filter((violation) => !violations.includes(violation));

if (process.argv.includes("--cycles-only")) {
  if (newCycles.length > 0) {
    console.error(`check:cycles: ${newCycles.length} new runtime import cycle(s):`);
    for (const cycle of newCycles) console.error(`- ${cycle}`);
    process.exit(1);
  }
  console.log(
    `check:cycles: ok, 0 new runtime cycles across ${files.length} files (${cycles.length} known)`,
  );
  process.exit(0);
}

console.log(
  `check:architecture: ${files.length} files in ${[...domains.keys()].sort().join(", ")} domains`,
);
if (newCycles.length > 0) {
  console.error(`check:architecture: ${newCycles.length} new runtime import cycle(s):`);
  for (const cycle of newCycles) console.error(`- ${cycle}`);
}
if (newViolations.length > 0) {
  console.error(`check:architecture: ${newViolations.length} new boundary violation(s):`);
  for (const violation of newViolations) console.error(`- ${violation}`);
}
if (fixedCycles.length > 0 || fixedViolations.length > 0) {
  console.log(
    `check:architecture: ${fixedCycles.length} fixed cycle(s), ${fixedViolations.length} fixed violation(s); rerun with --update-baseline to ratchet`,
  );
}
if (newCycles.length > 0 || newViolations.length > 0) process.exit(1);
console.log(
  `check:architecture: ok, 0 new runtime cycles and 0 new boundary violations (${cycles.length} known cycles allowed)`,
);
