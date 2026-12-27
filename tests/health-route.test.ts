import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { enableAppRole } from "../packages/db/src";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let testDb: TestDatabase;
let appUrl: string | null = null;
let health: typeof import("@/app/api/health/route");
let ready: typeof import("@/app/api/health/ready/route");

beforeAll(async () => {
  testDb = await createTestDatabase("penny_health");
  appUrl = await enableAppRole(testDb.owner, testDb.url);
  process.env.PENNY_DATABASE_APP_URL = appUrl ?? testDb.url;
  delete process.env.PENNY_DATABASE_URL;
  health = await import("@/app/api/health/route");
  ready = await import("@/app/api/health/ready/route");
});

afterAll(async () => {
  const { closeV3Databases } = await import("@/server/v3/db");
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_APP_URL;
  await testDb?.close();
  await stopSharedPostgres();
});

describe("health probes", () => {
  it("keeps liveness light and reports readiness from PostgreSQL checks", async () => {
    const live = await health.GET();
    expect(live.status).toBe(200);
    expect(Object.keys(await live.json()).sort()).toEqual(["hasDb", "ok", "version"]);
    expect((await health.GET()).status).toBe(200);

    const deep = await ready.GET();
    expect(deep.headers.get("cache-control")).toBe("no-store");
    const body = (await deep.json()) as { ok: boolean; code: string; checks: unknown };
    expect(body).toHaveProperty("checks");
    expect(deep.status).toBe(body.ok ? 200 : 503);
  });
});
