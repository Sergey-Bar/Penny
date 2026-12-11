/**
 * Runs the real migrator on an in-memory database and prints the live schema as JSON.
 * Started by `scripts/qa/schema-doc.mjs` with the resolve loader and transform-types, so the
 * reference is generated from the same migrations the server runs, not from parsing SQL text.
 */
import Database from "better-sqlite3";
import { runMigrations } from "@/server/db/migrate";

const MARK = "__PENNY_SCHEMA__";
const db = new Database(":memory:");
try {
  runMigrations(db);
  const tables = db
    .prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
    )
    .all()
    .map((row) => row.name);
  const schema = tables.map((name) => ({
    name,
    columns: db.prepare(`PRAGMA table_info("${name}")`).all(),
    foreignKeys: db.prepare(`PRAGMA foreign_key_list("${name}")`).all(),
  }));
  process.stdout.write(`\n${MARK}${JSON.stringify(schema)}\n`);
} finally {
  db.close();
}
