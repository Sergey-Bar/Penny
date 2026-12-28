#!/usr/bin/env node
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Two migrations with one numeric prefix are applied in filename order on a fresh database and by
 * recorded name on an existing one, which is how 020 and 110 diverged historically. New files must
 * have a unique prefix; the two historical pairs are documented and allowlisted.
 */
export const HISTORICAL_DUPLICATES = new Set(["020", "110"]);

export function duplicatePrefixes(files, allow = HISTORICAL_DUPLICATES) {
  const counts = new Map();
  for (const file of files) {
    const match = /^(\d{3,4})_.*\.sql$/.exec(file);
    if (!match) continue;
    const prefix = match[1];
    const list = counts.get(prefix) ?? [];
    list.push(file);
    counts.set(prefix, list);
  }
  return [...counts.entries()]
    .filter(([prefix, list]) => list.length > 1 && !allow.has(prefix))
    .map(([prefix, list]) => ({ prefix, files: list }));
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const problems = [];

// Legacy SQLite migrations (temporary debt until Phase 2 deletes the runtime).
const dir = path.join(root, "src", "server", "db", "migrations");
const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((file) => file.endsWith(".sql")) : [];
for (const duplicate of duplicatePrefixes(files)) {
  problems.push(`SQLite duplicate prefix ${duplicate.prefix} (${duplicate.files.join(", ")})`);
}

// PostgreSQL migrations: unique 4-digit prefixes, no BOM, and bundled manifest checksums.
const pgDir = path.join(root, "packages", "db", "migrations-postgres");
const pgFiles = fs
  .readdirSync(pgDir)
  .filter((file) => file.endsWith(".sql"))
  .sort((a, b) => a.localeCompare(b));
for (const duplicate of duplicatePrefixes(pgFiles, new Set())) {
  problems.push(`PostgreSQL duplicate prefix ${duplicate.prefix} (${duplicate.files.join(", ")})`);
}
for (const file of pgFiles) {
  if (!/^\d{4}_.*\.sql$/.test(file))
    problems.push(`PostgreSQL migration name is not 4-digit: ${file}`);
  const bytes = fs.readFileSync(path.join(pgDir, file));
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    problems.push(`PostgreSQL migration has a UTF-8 BOM: ${file}`);
  }
}
const manifestPath = path.join(
  root,
  "packages",
  "db",
  "src",
  "generated",
  "migrations-manifest.ts",
);
if (!fs.existsSync(manifestPath)) {
  problems.push(
    "bundled PostgreSQL migration manifest is missing; run npm run v3:migrations:manifest",
  );
} else {
  const manifest = new Map();
  for (const match of fs
    .readFileSync(manifestPath, "utf8")
    .matchAll(/\{\s*name:\s*"([^"]+)",\s*checksum:\s*"([0-9a-f]{64})",?\s*\}/g)) {
    manifest.set(match[1], match[2]);
  }
  if (manifest.size !== pgFiles.length) {
    problems.push(
      `bundled manifest has ${manifest.size} migrations, directory has ${pgFiles.length}; run npm run v3:migrations:manifest`,
    );
  }
  for (const file of pgFiles) {
    const sql = fs.readFileSync(path.join(pgDir, file), "utf8").replace(/\r\n?/g, "\n");
    const checksum = crypto.createHash("sha256").update(sql).digest("hex");
    if (manifest.get(file) !== checksum) {
      problems.push(
        `bundled manifest checksum mismatch for ${file}; run npm run v3:migrations:manifest`,
      );
    }
  }
}

if (problems.length > 0) {
  console.error("check:migrations: failed");
  for (const problem of problems) console.error(`- ${problem}`);
  process.exit(1);
}
console.log(
  `check:migrations: ok — ${files.length} legacy SQLite migrations (unique prefixes) and ${pgFiles.length} PostgreSQL migrations with a matching bundled manifest`,
);
