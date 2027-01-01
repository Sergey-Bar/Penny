import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll } from "vitest";

// A test that does not pick a data folder would otherwise open ./data, which on a developer's machine
// is their real database and key. Each test file that sets PENNY_DATA_DIR itself still wins.
// No test may call the maintainer's collector. A test that exercises the feature sets its own URL.
delete process.env.PENNY_USAGE_STATS_URL;
if (process.env.PENNY_USAGE_STATS === undefined) process.env.PENNY_USAGE_STATS = "0";
// Unit tests mock the scrapers in-process; isolation has its own dedicated tests.
if (process.env.PENNY_PENSION_ISOLATION === undefined) process.env.PENNY_PENSION_ISOLATION = "off";
if (process.env.PENNY_SCRAPER_ISOLATION === undefined) process.env.PENNY_SCRAPER_ISOLATION = "off";

const initialDatabaseUrl = process.env.PENNY_DATABASE_URL;

let owned: string | undefined;
if (!process.env.PENNY_DATA_DIR) {
  owned = fs.mkdtempSync(path.join(os.tmpdir(), "penny-test-"));
  process.env.PENNY_DATA_DIR = owned;
}

// Registered first, so it runs after the test file's own afterAll hooks.
afterAll(() => {
  if (initialDatabaseUrl === undefined) delete process.env.PENNY_DATABASE_URL;
  else process.env.PENNY_DATABASE_URL = initialDatabaseUrl;
  if (!owned) return;
  globalThis._db?.close(); // Windows refuses to delete an open database file
  globalThis._db = undefined;
  try {
    fs.rmSync(owned, { recursive: true, force: true, maxRetries: 3 });
  } catch {
    // A file still held by a test leaves one folder in the temp directory; not worth failing the run.
  }
});
