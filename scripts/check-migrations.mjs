#!/usr/bin/env node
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
    const match = /^(\d{3})_.*\.sql$/.exec(file);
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
const dir = path.join(root, "src", "server", "db", "migrations");
const files = fs.readdirSync(dir).filter((file) => file.endsWith(".sql"));
const duplicates = duplicatePrefixes(files);
if (duplicates.length > 0) {
  console.error(
    `check:migrations: duplicate numeric prefixes: ${duplicates
      .map((d) => `${d.prefix} (${d.files.join(", ")})`)
      .join("; ")}`,
  );
  process.exit(1);
}
console.log(`check:migrations: ok — ${files.length} migrations, prefixes unique`);
