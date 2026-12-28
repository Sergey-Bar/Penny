#!/usr/bin/env node
// Reports how much of the v2.2 legacy database layer still waits for the PostgreSQL port, by domain.
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const register = JSON.parse(fs.readFileSync(path.join(ROOT, "docs/v3/legacy-port.json"), "utf8"));
const LEGACY_DB = /\.prepare\(|from ["']@\/server\/db["']|getDb\(/;

const rows = [];
for (const [domain, info] of Object.entries(register.domains ?? {})) {
  const files = info.files ?? [];
  let remaining = 0;
  let queries = 0;
  for (const rel of files) {
    const full = path.join(ROOT, rel);
    if (!fs.existsSync(full) || fs.statSync(full).isDirectory()) continue;
    const text = fs.readFileSync(full, "utf8");
    const prepares = (text.match(/\.prepare\(/g) ?? []).length;
    queries += prepares;
    if (LEGACY_DB.test(text)) remaining += 1;
  }
  rows.push({ domain, total: files.length, remaining, queries });
}
rows.sort((a, b) => b.remaining - a.remaining || b.queries - a.queries);
const totals = rows.reduce(
  (sum, row) => ({
    total: sum.total + row.total,
    remaining: sum.remaining + row.remaining,
    queries: sum.queries + row.queries,
  }),
  { total: 0, remaining: 0, queries: 0 },
);
console.log("domain\tregistered\tstill-legacy\tprepare-calls");
for (const row of rows)
  console.log(`${row.domain}\t${row.total}\t${row.remaining}\t${row.queries}`);
console.log(`TOTAL\t${totals.total}\t${totals.remaining}\t${totals.queries}`);
console.log(
  `${((1 - totals.remaining / Math.max(1, totals.total)) * 100).toFixed(1)}% of registered files no longer reference the legacy database layer.`,
);
