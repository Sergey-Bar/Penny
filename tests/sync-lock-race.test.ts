import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const race = vi.hoisted(() => ({ acquire: false }));

vi.mock("@penny/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@penny/db")>();
  return {
    ...actual,
    acquireRuntimeLock: vi.fn(async () => race.acquire),
  };
});

import { closeV3Databases } from "@/server/v3/db";
import { tryAcquireCredentialSync, tryAcquireSync } from "@/server/sync/lock";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let testDb: TestDatabase;

beforeAll(async () => {
  testDb = await createTestDatabase("penny_sync_race");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await testDb.owner.query("DELETE FROM runtime_locks");
});

afterAll(async () => {
  delete process.env.PENNY_DATABASE_URL;
  await closeV3Databases();
  await testDb?.close();
  await stopSharedPostgres();
});

describe("sync lock acquisition race", () => {
  it("returns null when the durable lock is taken between the check and the insert", async () => {
    race.acquire = false;
    expect(await tryAcquireSync("manual")).toBeNull();
    expect(await tryAcquireCredentialSync(1)).toBeNull();
  });
});
