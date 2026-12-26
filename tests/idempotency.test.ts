import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { withIdempotency } from "@/server/lib/http/idempotency";
import { ApiError } from "@/server/lib/api-error";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let testDb: TestDatabase;
const envBackup = {
  url: process.env.PENNY_DATABASE_URL,
  appUrl: process.env.PENNY_DATABASE_APP_URL,
};

function request(body: unknown, key = "key-1"): Request {
  return new Request("http://localhost/api/transactions/manual", {
    method: "POST",
    headers: { "idempotency-key": key, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeAll(async () => {
  testDb = await createTestDatabase("penny_idempotency");
  await testDb.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
});

beforeEach(async () => {
  await testDb.owner.query("DELETE FROM idempotency_keys");
});

afterAll(async () => {
  await closeV3Databases();
  for (const [name, value] of [
    ["PENNY_DATABASE_URL", envBackup.url],
    ["PENNY_DATABASE_APP_URL", envBackup.appUrl],
  ] as const) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  await testDb?.close();
  await stopSharedPostgres();
});

describe("idempotency", () => {
  it("runs once, then replays the stored response", async () => {
    let runs = 0;
    const run = async () => {
      runs++;
      return Response.json({ ok: true, runs }, { status: 201 });
    };
    const first = await withIdempotency(request({ amount: 10 }), 1, run);
    expect(first.status).toBe(201);
    expect(await first.json()).toEqual({ ok: true, runs: 1 });

    const second = await withIdempotency(request({ amount: 10 }), 1, run);
    expect(second.status).toBe(201);
    expect(second.headers.get("Idempotent-Replay")).toBe("true");
    expect(await second.json()).toEqual({ ok: true, runs: 1 });
    expect(runs).toBe(1);
  });

  it("rejects the same key with a different body", async () => {
    await withIdempotency(request({ amount: 10 }), 1, async () => Response.json({ ok: true }));
    await expect(
      withIdempotency(request({ amount: 11 }), 1, async () => Response.json({ ok: true })),
    ).rejects.toMatchObject({ code: "idempotency_conflict" });
  });

  it("rejects a request while the key is in progress", async () => {
    await testDb.owner.query(
      `INSERT INTO idempotency_keys (workspace_id, key, method, path, request_hash, status)
       VALUES (1, 'key-1', 'POST', '/api/transactions/manual', 'x', 'in_progress')`,
    );
    await expect(
      withIdempotency(request({ amount: 10 }), 1, async () => Response.json({ ok: true })),
    ).rejects.toMatchObject({ code: "idempotency_in_progress" });
  });

  it("abandons a stale in-progress key and records the audit event", async () => {
    await testDb.owner.query(
      `INSERT INTO idempotency_keys
         (workspace_id, key, method, path, request_hash, status, created_at)
       VALUES (1, 'key-1', 'POST', '/api/transactions/manual', 'x', 'in_progress',
               now() - interval '10 minutes')`,
    );
    let runs = 0;
    const res = await withIdempotency(request({ amount: 10 }), 1, async () => {
      runs += 1;
      return Response.json({ ok: true });
    });
    expect(res.status).toBe(200);
    expect(runs).toBe(1);
    const audit = await testDb.owner.get<{
      actor: string;
      action: string;
      entity_id: string;
    }>(
      `SELECT actor, action, entity_id FROM audit_log
        WHERE action = 'idempotency.abandoned' ORDER BY id DESC LIMIT 1`,
    );
    expect(audit).toMatchObject({
      actor: "system",
      action: "idempotency.abandoned",
      entity_id: "key-1",
    });
  });

  it("runs without a key, unchanged", async () => {
    let runs = 0;
    const res = await withIdempotency(
      new Request("http://localhost/x", { method: "POST", body: "{}" }),
      1,
      async () => {
        runs++;
        return Response.json({ ok: true });
      },
    );
    expect(res.status).toBe(200);
    expect(runs).toBe(1);
    expect(
      await testDb.owner.get<{ n: number }>("SELECT COUNT(*)::int AS n FROM idempotency_keys"),
    ).toEqual({ n: 0 });
  });

  it("does not cache server errors", async () => {
    await expect(
      withIdempotency(request({ amount: 10 }), 1, async () => {
        throw new ApiError("boom", 500);
      }),
    ).rejects.toMatchObject({ status: 500 });
    expect(
      await testDb.owner.get<{ n: number }>("SELECT COUNT(*)::int AS n FROM idempotency_keys"),
    ).toEqual({ n: 0 });
  });
});
