#!/usr/bin/env node
/**
 * Resets the PostgreSQL database used by the Playwright webServer before each run.
 *
 * The E2E and visual suites share one disposable database per CI job, but each invocation must
 * start from a fresh schema, workspace and category seed: the auth spec leaves app_users behind
 * and the next invocation has to be single-user again. The database is dropped and recreated from
 * the owner URL, then migrated and seeded with the same CLIs a fresh install uses.
 *
 *   PENNY_DATABASE_URL=postgres://postgres:penny@127.0.0.1:5432/penny \
 *     node scripts/qa/e2e-prepare.mjs
 */
import { execFileSync } from "node:child_process";
import path from "node:path";
import pg from "pg";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const url = process.env.PENNY_DATABASE_URL;
if (!url) {
  console.error("e2e-prepare: PENNY_DATABASE_URL is required (PostgreSQL is the only runtime)");
  process.exit(1);
}

const parsed = new URL(url);
const database = parsed.pathname.replace(/^\//, "");
if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(database) || database === "postgres") {
  console.error(
    `e2e-prepare: expected a disposable database name, got ${JSON.stringify(database)}`,
  );
  process.exit(1);
}

const adminUrl = new URL(url);
adminUrl.pathname = "/postgres";
const admin = new pg.Client({ connectionString: adminUrl.toString() });
await admin.connect();
try {
  await admin.query(`DROP DATABASE IF EXISTS "${database}" WITH (FORCE)`);
  await admin.query(`CREATE DATABASE "${database}"`);
} finally {
  await admin.end();
}

const tsx = path.join(ROOT, "node_modules", "tsx", "dist", "cli.mjs");
for (const script of ["packages/db/src/cli/migrate.ts", "packages/db/src/cli/seed.ts"]) {
  execFileSync(process.execPath, [tsx, path.join(ROOT, script), url], {
    cwd: ROOT,
    stdio: "inherit",
  });
}
