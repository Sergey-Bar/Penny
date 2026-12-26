import { afterEach, beforeAll, afterAll, describe, expect, it, vi } from "vitest";

// L6 security: the Playwright reset endpoint. It may exist only when PENNY_E2E=1 and the request
// addresses loopback. In any other build it answers 404, and a hostile Host header answers 403
// before the route touches the database.
type Route = typeof import("@/app/api/e2e/reset/route");
let POST: Route["POST"];
let testDb: import("../v3/helpers/postgres").TestDatabase;

function request(host = "127.0.0.1"): Request {
  return new Request("http://127.0.0.1/api/e2e/reset", {
    method: "POST",
    headers: { host },
  });
}

beforeAll(async () => {
  const { createTestDatabase } = await import("../v3/helpers/postgres");
  testDb = await createTestDatabase("penny_e2e_reset");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  POST = (await import("@/app/api/e2e/reset/route")).POST;
  await testDb.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
  await testDb.owner.query(
    "SELECT setval(pg_get_serial_sequence('workspaces', 'id'), (SELECT MAX(id) FROM workspaces))",
  );
});

afterAll(async () => {
  const { closeV3Databases } = await import("@/server/v3/db");
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  const { stopSharedPostgres } = await import("../v3/helpers/postgres");
  await stopSharedPostgres();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("E2E reset endpoint", () => {
  it("answers 404 when PENNY_E2E is off", async () => {
    vi.stubEnv("PENNY_E2E", "0");
    const res = await POST(request());
    expect(res.status).toBe(404);
  });

  it("answers 404 on a hosted deployment even when the env is on", async () => {
    vi.stubEnv("PENNY_E2E", "1");
    vi.stubEnv("VERCEL", "1");
    const res = await POST(request());
    expect(res.status).toBe(404);
  });

  it("answers 403 for a non-loopback host even when the env is on", async () => {
    vi.stubEnv("PENNY_E2E", "1");
    for (const host of ["evil.example", "localhost.evil.example", "127.0.0.1@evil.example"]) {
      const res = await POST(request(host));
      expect(res.status, host).toBe(403);
    }
  });

  it("clears household data on loopback and keeps accounts, workspaces and settings", async () => {
    vi.stubEnv("PENNY_E2E", "1");
    const { createUser } = await import("@/server/lib/user-access");
    await createUser("Owner", "e2e-reset-owner", "a-long-owner-password", true);
    await testDb.owner.query(
      "INSERT INTO audit_log (actor, action, entity_type) VALUES ('owner', 'test', 'test')",
    );
    const usersBefore = (await testDb.owner.get<{ n: string }>(
      "SELECT count(*)::text AS n FROM app_users",
    ))!.n;

    const res = await POST(request());
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, cleared: expect.any(Number) });

    const usersAfter = (await testDb.owner.get<{ n: string }>(
      "SELECT count(*)::text AS n FROM app_users",
    ))!.n;
    expect(usersAfter).toBe(usersBefore);
    expect(
      await testDb.owner.get<{ n: string }>("SELECT count(*)::text AS n FROM audit_log"),
    ).toEqual({ n: "0" });
    expect(
      await testDb.owner.get<{ n: string }>("SELECT count(*)::text AS n FROM workspaces"),
    ).toEqual({ n: "1" });
  });

  it("does not clear while the env is off, even on loopback", async () => {
    vi.stubEnv("PENNY_E2E", "0");
    await testDb.owner.query(
      "INSERT INTO audit_log (actor, action, entity_type) VALUES ('owner', 'keep', 'test')",
    );

    expect((await POST(request())).status).toBe(404);
    expect(
      Number(
        (await testDb.owner.get<{ n: string }>("SELECT count(*)::text AS n FROM audit_log"))!.n,
      ),
    ).toBeGreaterThan(0);
  });
});
