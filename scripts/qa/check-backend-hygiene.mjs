#!/usr/bin/env node
/**
 * Backend hygiene gate for the PostgreSQL-only v3 runtime.
 *
 * Checks that fail on new violations (each existing exception is counted in
 * scripts/qa/backend-hygiene-baseline.json and the baseline may only shrink):
 *   1. no SQLite import under v3 surfaces or a v3 worker;
 *   2. `pg` / `pg-boss` imports live only in packages/db (and approved ops scripts);
 *   3. raw connection pools are created only by the runtime pool factory;
 *   4. no Number()/parseFloat() over money fields in packages/db or src/server/v3;
 *   5. no request value interpolated into SQL text;
 *   6. every /api/v3 route goes through the shared route kit (or is in the baseline).
 *
 *   node scripts/qa/check-backend-hygiene.mjs
 *   node scripts/qa/check-backend-hygiene.mjs --write   # record a shrink (growth is refused)
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const BASELINE = path.join(ROOT, "scripts", "qa", "backend-hygiene-baseline.json");
const write = process.argv.includes("--write");
const errors = [];

const REL = (file) => path.relative(ROOT, file).split(path.sep).join("/");

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (["node_modules", ".next", "coverage", "dist-desktop"].includes(entry.name)) continue;
      walk(full, out);
    } else if (/\.(ts|tsx|mts|cts|mjs|cjs|js)$/.test(entry.name)) out.push(full);
  }
  return out;
}

function read(file) {
  return fs.readFileSync(file, "utf8");
}

const V3_SURFACES = [
  path.join(ROOT, "src", "app", "api", "v3"),
  path.join(ROOT, "src", "app", "v3"),
  path.join(ROOT, "src", "server", "v3"),
];
const SQLITE_IMPORT =
  /(?:from\s*|import\s*\(\s*|require\s*\(\s*)["'](?:@\/server\/db(?:\/[^"']*)?|better-sqlite3(?:-multiple-ciphers)?)["']/;

function countSqliteImports() {
  const found = [];
  for (const file of V3_SURFACES.flatMap((dir) => walk(dir))) {
    const rel = REL(file);
    if (SQLITE_IMPORT.test(read(file))) found.push(rel);
  }
  return found.sort();
}

const PG_IMPORTS = /(?:from\s*|import\s*\(\s*|require\s*\(\s*)["'](pg|pg-boss)["']/;
const APPROVED_PG = [/^packages\/db\//, /^scripts\/v3\//, /^scripts\/ops\//];
function countPgImports() {
  const found = [];
  for (const file of [...walk(path.join(ROOT, "src")), ...walk(path.join(ROOT, "packages"))]) {
    const rel = REL(file);
    if (APPROVED_PG.some((pattern) => pattern.test(rel))) continue;
    if (PG_IMPORTS.test(read(file))) found.push(rel);
  }
  return found.sort();
}

const POOL_CREATE = /\bnew\s+(?:pg\.)?Pool\s*\(/;
function countPoolCreators() {
  const found = [];
  for (const file of [...walk(path.join(ROOT, "src")), ...walk(path.join(ROOT, "packages"))]) {
    const rel = REL(file);
    if (rel === "packages/db/src/runtime/pool.ts") continue;
    if (!POOL_CREATE.test(read(file))) continue;
    // Tests and operational CLI scripts may build a short-lived pool of their own.
    if (/^(?:tests|scripts)\//.test(rel) || /\/cli\//.test(rel)) continue;
    found.push(rel);
  }
  return found.sort();
}

const MONEY_NUMBER =
  /(?:\bNumber|parseFloat)\s*\(\s*[^)\n]*(?:amount|balance|minor|price|value|total|cost|spent|income|expense|budget|target|saved|netWorth|quantity)[^)\n]*\)/gi;
function countMoneyNumbers() {
  const counts = {};
  const roots = [path.join(ROOT, "packages", "db", "src"), path.join(ROOT, "src", "server", "v3")];
  for (const file of roots.flatMap((dir) => walk(dir))) {
    const rel = REL(file);
    const matches = read(file).match(MONEY_NUMBER) ?? [];
    if (matches.length) counts[rel] = matches.length;
  }
  return counts;
}

const SQL_KEYWORD =
  /\b(?:SELECT|INSERT|UPDATE|DELETE|FROM|WHERE|JOIN|VALUES|ORDER BY|LIMIT|OFFSET)\b/i;
const REQUEST_VALUE =
  /\$\{[^}]*(?:\brequest\b|\binput\b|\bbody\b|\bquery\b|\bfilter\b|\bsearch\b|\bpayload\b|\bworkspaceId\b|\buserId\b|\bheaders\b|\burl\b|\breq\b|\bparams\.\w+)/g;
function countSqlInterpolations() {
  const counts = {};
  const roots = [path.join(ROOT, "packages", "db", "src"), path.join(ROOT, "src", "server", "v3")];
  for (const file of roots.flatMap((dir) => walk(dir))) {
    const rel = REL(file);
    const source = read(file);
    let count = 0;
    for (const template of source.matchAll(/`[^`]*`/gs)) {
      const text = template[0];
      if (!SQL_KEYWORD.test(text)) continue;
      for (const expression of text.matchAll(REQUEST_VALUE)) {
        // A bound value passed through $n never interpolates; a call to a fixed identifier mapper
        // is not a request value either.
        if (/quoteIdent|allowlist|fixed|params\.length|filter\.cursor/i.test(expression[0]))
          continue;
        count += 1;
      }
    }
    if (count) counts[rel] = count;
  }
  return counts;
}

const ROUTE_KIT = /from\s+["']@\/server\/v3\/http\/define-route["']/;
function countUnroutedRoutes() {
  const found = [];
  const dir = path.join(ROOT, "src", "app", "api", "v3");
  for (const file of walk(dir)) {
    if (!file.endsWith(`${path.sep}route.ts`)) continue;
    const rel = REL(file);
    // Native companion routes authenticate by device signature, not the workspace route kit.
    if (rel.includes("/api/v3/companion/")) continue;
    if (!ROUTE_KIT.test(read(file))) found.push(rel);
  }
  return found.sort();
}

function totalMap(map) {
  return Object.values(map).reduce((sum, value) => sum + value, 0);
}

function compare(name, current, baseline) {
  if (Array.isArray(current)) {
    const base = Array.isArray(baseline) ? baseline : [];
    for (const entry of current)
      if (!base.includes(entry)) errors.push(`${name}: new violation: ${entry}`);
    for (const entry of base)
      if (!current.includes(entry))
        errors.push(`${name}: baseline is stale (${entry} was fixed); run --write to shrink it`);
    return;
  }
  const base = baseline && typeof baseline === "object" ? baseline : {};
  for (const [file, count] of Object.entries(current)) {
    const allowed = base[file] ?? 0;
    if (count > allowed) errors.push(`${name}: ${file} has ${count}, baseline allows ${allowed}`);
  }
  if (!write) {
    for (const file of Object.keys(base)) {
      if (!(file in current) || current[file] < base[file])
        errors.push(`${name}: baseline can shrink (${file}); run --write`);
    }
    for (const [file, count] of Object.entries(current)) {
      if (count !== base[file])
        errors.push(`${name}: ${file} is ${count}, baseline is ${base[file] ?? 0}`);
    }
  }
  if (totalMap(current) > totalMap(base))
    errors.push(`${name}: total ${totalMap(current)} exceeds baseline ${totalMap(base)}`);
}

const current = {
  version: 1,
  legacyDbImports: countSqliteImports(),
  pgImportsOutsideDb: countPgImports(),
  poolCreators: countPoolCreators(),
  moneyNumber: countMoneyNumbers(),
  sqlInterpolation: countSqlInterpolations(),
  unroutedRoutes: countUnroutedRoutes(),
};

let baseline = null;
if (fs.existsSync(BASELINE)) {
  try {
    baseline = JSON.parse(read(BASELINE));
  } catch (error) {
    console.error(`[backend-hygiene] cannot parse baseline: ${error.message}`);
    process.exit(1);
  }
}

if (write) {
  if (baseline) {
    for (const key of ["legacyDbImports", "pgImportsOutsideDb", "poolCreators", "unroutedRoutes"]) {
      const next = current[key];
      const previous = baseline[key] ?? [];
      const growth = next.filter((entry) => !previous.includes(entry));
      if (growth.length) {
        console.error(`[backend-hygiene] refusing to grow ${key}: ${growth.join(", ")}`);
        process.exit(1);
      }
    }
    for (const key of ["moneyNumber", "sqlInterpolation"]) {
      const next = current[key];
      const previous = baseline[key] ?? {};
      for (const [file, count] of Object.entries(next)) {
        if (count > (previous[file] ?? 0)) {
          console.error(
            `[backend-hygiene] refusing to grow ${key} in ${file}: ${count} > ${previous[file] ?? 0}`,
          );
          process.exit(1);
        }
      }
    }
  }
  const document = {
    ...current,
    note: "Shrink-only baseline for check-backend-hygiene. Every entry is a known legacy count; fix and run --write to reduce it. Growth fails the gate.",
  };
  fs.writeFileSync(BASELINE, `${JSON.stringify(document, null, 2)}\n`);
  console.log(`[backend-hygiene] wrote baseline: ${REL(BASELINE)}`);
  process.exit(0);
}

if (!baseline) {
  console.error(`[backend-hygiene] missing baseline ${REL(BASELINE)}`);
  process.exit(1);
}

for (const key of ["legacyDbImports", "pgImportsOutsideDb", "poolCreators", "unroutedRoutes"]) {
  compare(key, current[key], baseline[key]);
}
for (const key of ["moneyNumber", "sqlInterpolation"]) {
  compare(key, current[key], baseline[key]);
}

if (errors.length) {
  console.error("[backend-hygiene] failed:");
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}
console.log(
  `[backend-hygiene] ok: ${current.legacyDbImports.length} legacy db imports, ${current.pgImportsOutsideDb.length} stray pg imports, ` +
    `${current.poolCreators.length} stray pools, ${totalMap(current.moneyNumber)} money Number() uses, ` +
    `${totalMap(current.sqlInterpolation)} interpolated SQL values, ${current.unroutedRoutes.length} routes outside the kit`,
);
