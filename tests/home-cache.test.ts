import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-home-cache-"));

import {
  clearHomeCache,
  homeCacheKey,
  readHomeCache,
  writeHomeCache,
} from "@/server/lib/home-cache";

let testDb: TestDatabase;
let seq = 0;

beforeAll(async () => {
  testDb = await createTestDatabase("penny_home_cache");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  await stopSharedPostgres();
});

beforeEach(() => {
  clearHomeCache();
  process.env.PENNY_HOME_CACHE = "1";
});
afterEach(() => {
  delete process.env.PENNY_HOME_CACHE;
  vi.useRealTimers();
});

describe("Home cache", () => {
  it("serves a fresh key and drops it after any write", async () => {
    const key = homeCacheKey(1, "2026-05-01", "2026-05-31", "?owner=alice");
    await writeHomeCache(key, { spent: 10 });
    expect(await readHomeCache(key)).toEqual({ spent: 10 });

    await testDb.owner.query(
      `INSERT INTO settings (key, value) VALUES ($1, '1')
       ON CONFLICT (key) DO UPDATE SET value = $1`,
      [`home-cache-${seq++}`],
    );
    expect(await readHomeCache(key)).toBeNull();
  });

  it("keeps owner/month variants separate", async () => {
    await writeHomeCache(homeCacheKey(1, "2026-05-01", "2026-05-31", "?owner=alice"), "alice");
    await writeHomeCache(homeCacheKey(1, "2026-05-01", "2026-05-31", "?owner=bob"), "bob");
    expect(await readHomeCache(homeCacheKey(1, "2026-05-01", "2026-05-31", "?owner=alice"))).toBe(
      "alice",
    );
    expect(await readHomeCache(homeCacheKey(1, "2026-05-01", "2026-05-31", "?owner=bob"))).toBe(
      "bob",
    );
  });

  it("evicts the oldest entry when the cache is full", async () => {
    const keys = Array.from({ length: 33 }, (_, i) =>
      homeCacheKey(1, "2026-05-01", "2026-05-31", `?i=${i}`),
    );
    for (const key of keys) await writeHomeCache(key, key);
    expect(await readHomeCache(keys[0])).toBeNull();
    expect(await readHomeCache(keys[32])).toBe(keys[32]);
  });

  it("expires after five minutes and can be disabled", async () => {
    vi.useFakeTimers();
    const key = homeCacheKey(1, "2026-05-01", "2026-05-31", "");
    await writeHomeCache(key, { spent: 10 });
    vi.advanceTimersByTime(5 * 60 * 1000 + 1);
    expect(await readHomeCache(key)).toBeNull();

    await writeHomeCache(key, { spent: 11 });
    process.env.PENNY_HOME_CACHE = "0";
    expect(await readHomeCache(key)).toBeNull();
  });
});
