import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { enableAppRole, startWorker, type RunningWorker } from "../../packages/db/src";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./helpers/postgres";

describe("v3 readiness checks", () => {
  let testDb: TestDatabase;
  let appUrl: string | null = null;
  let worker: RunningWorker | null = null;

  beforeEach(() => {
    delete process.env.PENNY_V3_REQUIRE_WORKER;
    delete process.env.PENNY_V3_REQUIRE_BACKUP;
    delete process.env.PENNY_DATABASE_APP_URL;
    delete process.env.PENNY_DATABASE_URL;
  });

  beforeAll(async () => {
    testDb = await createTestDatabase("penny_ready");
    appUrl = await enableAppRole(testDb.owner, testDb.url);
  });

  afterAll(async () => {
    delete process.env.PENNY_V3_REQUIRE_WORKER;
    delete process.env.PENNY_V3_REQUIRE_BACKUP;
    delete process.env.PENNY_DATABASE_APP_URL;
    delete process.env.PENNY_DATABASE_URL;
    const { closeV3Databases } = await import("@/server/v3/db");
    await closeV3Databases();
    await worker?.stop();
    await testDb?.close();
    await stopSharedPostgres();
  });

  it("is ready with a limited app role, applied migrations and no INVALID index", async () => {
    process.env.PENNY_DATABASE_APP_URL = appUrl ?? testDb.url;
    const { checkV3Readiness } = await import("@/server/v3/ops/readiness");
    const result = await checkV3Readiness();
    expect(result.ok).toBe(true);
    expect(result.code).toBe("ok");
    expect(result.checks.database.ok).toBe(true);
    expect(result.checks.migrations).toMatchObject({
      ok: true,
      pending: 0,
      changed: 0,
      unknown: 0,
    });
    expect(result.checks.role).toMatchObject({ ok: true, limited: true });
    expect(result.checks.indexes).toEqual({ ok: true, invalid: 0 });
    expect(result.code).not.toContain("postgres://");
  });

  it("fails readiness when the connection role is a superuser or owns DDL", async () => {
    process.env.PENNY_DATABASE_APP_URL = testDb.url;
    const { closeV3Databases } = await import("@/server/v3/db");
    await closeV3Databases();
    const { checkV3Readiness } = await import("@/server/v3/ops/readiness");
    const result = await checkV3Readiness();
    expect(result.ok).toBe(false);
    expect(result.code).toBe("role_unsafe");
    expect(result.checks.role).toMatchObject({ ok: false, limited: false });
  });

  it("requires a fresh worker heartbeat and a fresh verified backup when enabled", async () => {
    process.env.PENNY_DATABASE_APP_URL = appUrl ?? testDb.url;
    process.env.PENNY_V3_REQUIRE_WORKER = "1";
    process.env.PENNY_V3_REQUIRE_BACKUP = "1";
    const { closeV3Databases } = await import("@/server/v3/db");
    await closeV3Databases();
    const { checkV3Readiness } = await import("@/server/v3/ops/readiness");

    const stale = await checkV3Readiness();
    expect(stale.ok).toBe(false);
    expect(stale.code).toBe("worker_stale");

    worker = await startWorker({
      connectionString: testDb.url,
      kind: "v3",
      workerId: "ready-worker",
      handlers: {
        outbox_dispatch: async () => {},
      },
    });
    const noBackup = await checkV3Readiness();
    expect(noBackup.code).toBe("backup_stale");
    await testDb.owner.query(
      "INSERT INTO backup_runs (status, completed_at, verified_at, encrypted) VALUES ('ok', now(), now(), true)",
    );
    const ready = await checkV3Readiness();
    expect(ready).toMatchObject({ ok: true, code: "ok" });
    expect(ready.checks.worker).toMatchObject({ ok: true, required: true });
    expect(ready.checks.backup).toMatchObject({ ok: true, required: true });
  });

  it("serves the ready route envelope and no-store cache header", async () => {
    process.env.PENNY_DATABASE_APP_URL = appUrl ?? testDb.url;
    delete process.env.PENNY_V3_REQUIRE_WORKER;
    delete process.env.PENNY_V3_REQUIRE_BACKUP;
    const { closeV3Databases } = await import("@/server/v3/db");
    await closeV3Databases();
    const route = await import("@/app/api/v3/health/ready/route");
    const response = await route.GET(new Request("http://localhost/api/v3/health/ready"));
    expect(response.headers.get("cache-control")).toBe("no-store");
    const body = await response.json();
    expect(body).toHaveProperty("ok");
    expect(body).toHaveProperty("checks");
    expect(JSON.stringify(body)).not.toMatch(/postgres:\/\/|password/i);
  });
});
