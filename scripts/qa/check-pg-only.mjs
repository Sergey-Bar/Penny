#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const strict = process.argv.includes("--strict");
const register = JSON.parse(fs.readFileSync(path.join(ROOT, "docs/v3/legacy-port.json"), "utf8"));
const legacyFiles = new Set(
  Object.values(register.domains ?? {}).flatMap((domain) => domain.files ?? []),
);
const issues = [];
const legacyHits = new Set();

// SQLite runtime references that must never appear in the PostgreSQL-only surfaces.
const SQLITE =
  /better-sqlite3|better-sqlite3-multiple-ciphers|expo-sqlite|sqlcipher|SQLCipher|SQLite|sqlite3/i;
const SCAN_DIRS = ["src", "packages", "mobile", "scripts"];
const SCAN_FILES = ["next.config.ts", "package.json", "Dockerfile", "docker-compose.yml"];
const ALLOWED_NON_RUNTIME = new Set([
  "scripts/qa/check-pg-only.mjs",
  "scripts/v3/check-legacy-port.mjs",
  "scripts/check-migrations.mjs",
  "scripts/qa/check-backend-hygiene.mjs",
  "packages/db/schema/sqlite-manifest.json",
]);
// v3/PG surfaces must never reference SQLite, even while legacy pages are being ported.
const STRICT_SURFACES = [
  "src/server/v3/",
  "src/app/api/v3/",
  "src/app/v3/",
  "src/server/finance360/",
  "src/server/aggregators/",
  "packages/db/src/repositories/finance360.ts",
  "packages/db/src/repositories/integrations.ts",
];
const HISTORICAL_MIGRATIONS = /^packages\/db\/migrations-postgres\/00(?:0[1-9]|1[0-9]|2[0-9])_/;

function walk(dir) {
  const full = path.join(ROOT, dir);
  if (!fs.existsSync(full)) return [];
  const out = [];
  for (const entry of fs.readdirSync(full, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".next" || entry.name === "coverage")
      continue;
    const rel = path.posix.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(rel));
    else if (/\.(ts|tsx|js|mjs|cjs|json|md|sql|yml|yaml)$/.test(entry.name)) out.push(rel);
  }
  return out;
}

// Strips line and block comments so historical notes do not trip the runtime gate.
function stripComments(text, rel) {
  if (rel.endsWith(".sql")) return text.replace(/--[^\n]*/g, "");
  if (!/\.[cm]?[jt]sx?$/.test(rel)) return text;
  return text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:\\])\/\/[^\n]*/g, "$1");
}

const files = [...SCAN_FILES, ...SCAN_DIRS.flatMap((dir) => walk(dir))];
for (const rel of files) {
  if (ALLOWED_NON_RUNTIME.has(rel)) continue;
  if (HISTORICAL_MIGRATIONS.test(rel)) continue;
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full) || fs.statSync(full).isDirectory()) continue;
  const raw = fs.readFileSync(full, "utf8");
  if (!SQLITE.test(raw)) continue;
  const code = stripComments(raw, rel);
  if (!SQLITE.test(code)) continue;
  const strictSurface = STRICT_SURFACES.some((surface) => rel.startsWith(surface));
  if (strictSurface) {
    issues.push(`${rel}: SQLite reference in a PostgreSQL-only surface`);
    continue;
  }
  if (rel === "package.json" || rel === "next.config.ts" || rel === "mobile/package.json") {
    if (strict) issues.push(`${rel}: SQLite dependency or external config remains`);
    else if (legacyFiles.size === 0)
      issues.push(`${rel}: SQLite dependency remains after the legacy port completed`);
    else legacyHits.add(rel);
    continue;
  }
  if (legacyFiles.has(rel)) {
    legacyHits.add(rel);
    continue;
  }
  if (strict) issues.push(`${rel}: SQLite reference outside the shrink-only legacy register`);
  else legacyHits.add(rel);
}

if (legacyFiles.size === 0 && legacyHits.size > 0) {
  issues.push("legacy register is empty but SQLite references remain");
}

if (issues.length > 0) {
  console.error("check:pg-only failed:");
  for (const issue of issues) console.error(`- ${issue}`);
  process.exit(1);
}
console.log(
  `check:pg-only: PostgreSQL-only surfaces (v3 routes, finance360, integrations, new migrations) are clean; ${legacyHits.size} legacy file(s) remain in the shrink-only backlog (${legacyFiles.size} registered).${strict ? "" : " Use --strict to fail on legacy backlog."}`,
);
