import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  DomainError,
  hashIdempotentRequest,
  listTransactions,
  pruneIdempotencyKeys,
  runIdempotent,
  withWorkspaceTransaction,
  type SqlClient,
} from "../../packages/db/src";
import { callRoute, readJson } from "./helpers/api";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./helpers/postgres";

let testDb: TestDatabase;
let client: SqlClient;

const input = (overrides: Partial<Parameters<typeof runIdempotent>[1]> = {}) => ({
  workspaceId: "1",
  actorKey: "user:1",
  route: "v3/test",
  key: "key-1",
  method: "POST",
  path: "/api/v3/test",
  requestHash: hashIdempotentRequest("POST", "/api/v3/test", '{"a":1}'),
  ...overrides,
});

describe("idempotent mutations", () => {
  beforeAll(async () => {
    testDb = await createTestDatabase("penny_idem");
    client = testDb.owner;
    await client.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
    await client.query(
      "INSERT INTO accounts (workspace_id, provider, kind, number, label, currency) VALUES (1, 'bank', 'bank', '1001', 'Checking', 'ILS')",
    );
    process.env.PENNY_DATABASE_URL = testDb.url;
    delete process.env.PENNY_DATABASE_APP_URL;
    delete process.env.PENNY_V3_REQUIRE_AUTH;
  });

  beforeEach(async () => {
    await withWorkspaceTransaction(client, { workspaceId: "1" }, (tx) =>
      tx.query("DELETE FROM idempotency_keys WHERE workspace_id = 1"),
    );
  });

  afterAll(async () => {
    delete process.env.PENNY_DATABASE_URL;
    if (globalThis.__pennyV3Db) {
      await globalThis.__pennyV3Db.client.close();
      globalThis.__pennyV3Db = undefined;
    }
    await testDb?.close();
    await stopSharedPostgres();
  });

  it("replays the stored response and rejects a reused key with another payload", async () => {
    let executions = 0;
    const first = await withWorkspaceTransaction(
      client,
      { workspaceId: "1", actor: "user:1" },
      (tx) =>
        runIdempotent(tx, input(), async () => {
          executions += 1;
          return { status: 201, body: { id: 42, amount: "10.00" } };
        }),
    );
    expect(first).toEqual({ status: 201, body: { id: 42, amount: "10.00" }, replayed: false });

    const replay = await withWorkspaceTransaction(
      client,
      { workspaceId: "1", actor: "user:1" },
      (tx) =>
        runIdempotent(tx, input(), async () => {
          executions += 1;
          return { status: 201, body: { id: 99 } };
        }),
    );
    expect(replay).toEqual({ status: 201, body: { id: 42, amount: "10.00" }, replayed: true });
    expect(executions).toBe(1);

    await expect(
      withWorkspaceTransaction(client, { workspaceId: "1", actor: "user:1" }, (tx) =>
        runIdempotent(
          tx,
          input({ requestHash: hashIdempotentRequest("POST", "/api/v3/test", '{"a":2}') }),
          async () => ({ status: 201, body: { id: 1 } }),
        ),
      ),
    ).rejects.toMatchObject({ name: "DomainError", code: "idempotency_conflict", status: 409 });
  });

  it("scopes keys by actor and route, and removes the row when the write rolls back", async () => {
    const run = (key: string, actorKey = "user:1", route = "v3/test") =>
      withWorkspaceTransaction(client, { workspaceId: "1", actor: actorKey }, (tx) =>
        runIdempotent(tx, input({ key, actorKey, route }), async () => {
          await tx.query(
            "INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id) VALUES (1, 'user', 'test', 'probe', $1)",
            [key],
          );
          return { status: 200, body: { key } };
        }),
      );

    await run("same-key", "user:1", "v3/a");
    await expect(run("same-key", "user:2", "v3/a")).resolves.toMatchObject({ replayed: false });
    await expect(run("same-key", "user:1", "v3/b")).resolves.toMatchObject({ replayed: false });

    await expect(
      withWorkspaceTransaction(client, { workspaceId: "1" }, (tx) =>
        runIdempotent(tx, input({ key: "rollback-key" }), async () => {
          throw new Error("business failure");
        }),
      ),
    ).rejects.toThrow("business failure");
    const stored = await withWorkspaceTransaction(client, { workspaceId: "1" }, (tx) =>
      tx.get("SELECT 1 FROM idempotency_keys WHERE key = 'rollback-key'"),
    );
    expect(stored).toBeUndefined();
  });

  it("treats an expired key as new and prunes expired rows only", async () => {
    await withWorkspaceTransaction(client, { workspaceId: "1" }, (tx) =>
      runIdempotent(tx, input({ key: "expiring" }), async () => ({
        status: 200,
        body: { run: 1 },
      })),
    );
    await withWorkspaceTransaction(client, { workspaceId: "1" }, async (tx) => {
      await tx.query(
        "UPDATE idempotency_keys SET expires_at = now() - interval '1 minute' WHERE key = 'expiring'",
      );
    });
    const second = await withWorkspaceTransaction(client, { workspaceId: "1" }, (tx) =>
      runIdempotent(tx, input({ key: "expiring" }), async () => ({
        status: 200,
        body: { run: 2 },
      })),
    );
    expect(second).toMatchObject({ replayed: false, body: { run: 2 } });
    const pruned = await withWorkspaceTransaction(client, { workspaceId: "1" }, (tx) =>
      pruneIdempotencyKeys(tx, "1"),
    );
    expect(pruned).toBe(0);
    await withWorkspaceTransaction(client, { workspaceId: "1" }, (tx) =>
      runIdempotent(tx, input({ key: "live" }), async () => ({ status: 200, body: { ok: true } })),
    );
    await withWorkspaceTransaction(client, { workspaceId: "1" }, async (tx) => {
      await tx.query(
        "UPDATE idempotency_keys SET expires_at = now() - interval '1 minute' WHERE key = 'live'",
      );
    });
    expect(
      await withWorkspaceTransaction(client, { workspaceId: "1" }, (tx) =>
        pruneIdempotencyKeys(tx, "1"),
      ),
    ).toBe(1);
  });

  it("serialises concurrent retries: the second request replays instead of double-applying", async () => {
    let executions = 0;
    const handler = async (tx: SqlClient) => {
      executions += 1;
      await tx.query("SELECT pg_sleep(0.2)");
      await tx.query(
        "INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id) VALUES (1, 'user', 'concurrent', 'probe', 'x')",
      );
      return { status: 200, body: { executions } };
    };
    const [a, b] = await Promise.all([
      withWorkspaceTransaction(client, { workspaceId: "1" }, (tx) =>
        runIdempotent(tx, input({ key: "concurrent-1" }), () => handler(tx)),
      ),
      new Promise<Awaited<ReturnType<typeof runIdempotent>>>((resolve) =>
        setTimeout(resolve, 30),
      ).then(() =>
        withWorkspaceTransaction(client, { workspaceId: "1" }, (tx) =>
          runIdempotent(tx, input({ key: "concurrent-1" }), () => handler(tx)),
        ),
      ),
    ]);
    expect(executions).toBe(1);
    expect([a.replayed, b.replayed].sort()).toEqual([false, true]);
    expect(a.body).toEqual(b.body);
  });

  it("rejects an oversized stored response and rolls the business write back", async () => {
    await expect(
      withWorkspaceTransaction(client, { workspaceId: "1" }, async (tx) => {
        await tx.query(
          "INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id) VALUES (1, 'user', 'oversize-probe', 'probe', 'x')",
        );
        await runIdempotent(
          tx,
          input({ key: "too-big" }),
          async () => ({ status: 200, body: { blob: "x".repeat(200) } }),
          { maxResponseBytes: 20 },
        );
      }),
    ).rejects.toBeInstanceOf(DomainError);
    const probe = await withWorkspaceTransaction(client, { workspaceId: "1" }, (tx) =>
      tx.get("SELECT 1 FROM audit_log WHERE action = 'oversize-probe'"),
    );
    expect(probe).toBeUndefined();
  });

  it("applies Idempotency-Key through the route kit (201 replay, 409 conflict, 400 missing)", async () => {
    const route = await import("@/app/api/v3/transactions/manual/route");
    const body = {
      accountNumber: "1001",
      date: "2026-12-10",
      description: "Idempotent coffee",
      amount: "12.50",
      kind: "expense",
    };
    const headers = {
      "content-type": "application/json",
      "x-workspace-id": "1",
      "idempotency-key": "route-key-1",
    };
    const first = await callRoute(route.POST, "/api/v3/transactions/manual", {
      method: "POST",
      headers,
      body,
    });
    expect(first.status).toBe(201);
    const firstBody = await readJson<{ id: number }>(first);
    expect(first.headers.get("cache-control")).toBe("no-store");

    const replay = await callRoute(route.POST, "/api/v3/transactions/manual", {
      method: "POST",
      headers,
      body,
    });
    expect(replay.status).toBe(201);
    expect(replay.headers.get("idempotent-replayed")).toBe("true");
    expect((await readJson<{ id: number }>(replay)).id).toBe(firstBody.id);

    const list = await listTransactions(client, "1", { search: "Idempotent coffee" });
    expect(list.transactions).toHaveLength(1);

    const conflict = await callRoute(route.POST, "/api/v3/transactions/manual", {
      method: "POST",
      headers,
      body: { ...body, amount: "13.50" },
    });
    expect(conflict.status).toBe(409);
    expect(await readJson(conflict)).toMatchObject({ code: "idempotency_conflict" });

    const missing = await callRoute(route.POST, "/api/v3/transactions/manual", {
      method: "POST",
      headers: { "content-type": "application/json", "x-workspace-id": "1" },
      body,
    });
    expect(missing.status).toBe(400);
    expect(await readJson(missing)).toMatchObject({ code: "bad_request" });

    const invalid = await callRoute(route.POST, "/api/v3/transactions/manual", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-workspace-id": "1",
        "idempotency-key": "bad key",
      },
      body,
    });
    expect(invalid.status).toBe(400);
  });

  it("creates a real transaction and does not duplicate under concurrent route retries", async () => {
    const route = await import("@/app/api/v3/transactions/manual/route");
    const body = {
      accountNumber: "1001",
      date: "2026-12-11",
      description: "Concurrent route",
      amount: "7.00",
      kind: "expense",
    };
    const headers = {
      "content-type": "application/json",
      "x-workspace-id": "1",
      "idempotency-key": "route-concurrent-1",
    };
    const [a, b] = await Promise.all([
      callRoute(route.POST, "/api/v3/transactions/manual", { method: "POST", headers, body }),
      callRoute(route.POST, "/api/v3/transactions/manual", { method: "POST", headers, body }),
    ]);
    expect([a.status, b.status]).toEqual([201, 201]);
    const list = await listTransactions(client, "1", { search: "Concurrent route" });
    expect(list.transactions).toHaveLength(1);
    const outbox = await withWorkspaceTransaction(client, { workspaceId: "1" }, (tx) =>
      tx.all<{ topic: string; payload: { transactionId: number } }>(
        "SELECT topic, payload FROM outbox_events WHERE topic = 'transaction.created'",
      ),
    );
    expect(
      outbox.filter((event) => event.payload.transactionId === list.transactions[0]?.id),
    ).toHaveLength(1);
    expect(
      await withWorkspaceTransaction(client, { workspaceId: "1" }, (tx) =>
        tx.get<{ actor: string; action: string }>(
          "SELECT actor, action FROM audit_log WHERE action = 'transaction.create' ORDER BY id DESC LIMIT 1",
        ),
      ),
    ).toMatchObject({ actor: "local" });
  });

  it("enforces idempotency and audit on migrated write routes (categories)", async () => {
    const categories = await import("@/app/api/v3/categories/route");
    const headers = {
      "content-type": "application/json",
      "x-workspace-id": "1",
      "idempotency-key": "category-key-1",
      "x-request-id": "req-category-1",
    };
    const body = { name: "Idempotent category", kind: "expense" };
    const first = await callRoute(categories.POST, "/api/v3/categories", {
      method: "POST",
      headers,
      body,
    });
    expect(first.status).toBe(201);
    const created = await readJson<{ id: number }>(first);
    const replay = await callRoute(categories.POST, "/api/v3/categories", {
      method: "POST",
      headers,
      body,
    });
    expect(replay.status).toBe(201);
    expect(replay.headers.get("idempotent-replayed")).toBe("true");
    expect((await readJson<{ id: number }>(replay)).id).toBe(created.id);
    const count = await withWorkspaceTransaction(client, { workspaceId: "1" }, (tx) =>
      tx.get<{ n: string }>(
        "SELECT count(*)::text AS n FROM categories WHERE workspace_id = 1 AND name = 'Idempotent category'",
      ),
    );
    expect(count?.n).toBe("1");
    const conflict = await callRoute(categories.POST, "/api/v3/categories", {
      method: "POST",
      headers,
      body: { name: "Other name", kind: "expense" },
    });
    expect(conflict.status).toBe(409);
    expect(await readJson(conflict)).toMatchObject({ code: "idempotency_conflict" });
    const missing = await callRoute(categories.POST, "/api/v3/categories", {
      method: "POST",
      headers: { "content-type": "application/json", "x-workspace-id": "1" },
      body,
    });
    expect(missing.status).toBe(400);
  });
});
