#!/usr/bin/env node
/**
 * DB-10 gate: the schema reference is generated from the live migrator and stays current.
 *
 * `npm run docs:schema` rewrites `docs/schema-reference.md`; `npm run check:schema-docs` fails when
 * a migration changed a table but the reference was not regenerated, or when `docs/schema.md` no
 * longer links to it.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { renderSchemaReference } from "./lib/schema-doc.mjs";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const WORKER = path.join(ROOT, "scripts", "qa", "schema-export.mjs");
const LOADER = path.join(ROOT, "scripts", "scrapers", "ts-resolve.mjs");
const TARGET = path.join(ROOT, "docs", "schema-reference.md");
const MAP = path.join(ROOT, "docs", "schema.md");
const REPORT = path.join(ROOT, "qa", "reports", "schema-docs.json");
const MARK = "__PENNY_SCHEMA__";
const write = process.argv.includes("--write");

function fail(message) {
  console.error(`check:schema-docs: ${message}`);
  process.exit(1);
}

const run = spawnSync(
  process.execPath,
  [
    "--experimental-transform-types",
    "--experimental-loader",
    pathToFileURL(LOADER).href,
    "--no-warnings",
    WORKER,
  ],
  { cwd: ROOT, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 },
);
const at = (run.stdout ?? "").lastIndexOf(MARK);
if (run.status !== 0 || at < 0)
  fail(`schema export failed: ${(run.stderr ?? "").trim().slice(-500)}`);
let schema;
try {
  schema = JSON.parse(run.stdout.slice(at + MARK.length).split(/\r?\n/, 1)[0]);
} catch {
  fail("schema export did not return valid JSON");
}

const rendered = renderSchemaReference(schema);
const normalized = (text) => text.replace(/\r\n/g, "\n");
const current = fs.existsSync(TARGET) ? fs.readFileSync(TARGET, "utf8") : "";
const report = {
  version: 1,
  kind: "schema-docs",
  generatedAt: new Date().toISOString(),
  tables: schema.length,
  columns: schema.reduce((sum, table) => sum + table.columns.length, 0),
  stale: normalized(current) !== rendered,
  linked: fs.existsSync(MAP) && fs.readFileSync(MAP, "utf8").includes("schema-reference.md"),
};
fs.mkdirSync(path.dirname(REPORT), { recursive: true });
fs.writeFileSync(REPORT, `${JSON.stringify(report, null, 2)}\n`);

if (write) {
  fs.writeFileSync(TARGET, rendered);
  console.log(`docs:schema: wrote ${path.relative(ROOT, TARGET)} (${schema.length} tables)`);
  process.exit(0);
}
if (report.stale) fail("docs/schema-reference.md is stale; run `npm run docs:schema`");
if (!report.linked) fail("docs/schema.md must link to schema-reference.md");
console.log(`check:schema-docs: ${schema.length} tables, ${report.columns} columns, current`);
