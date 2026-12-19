import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  DbError,
  cleanupRateLimitBuckets,
  consumeRateLimit,
  createPgClient,
  isRetryableDbError,
  resolveDbConfig,
  runPostgresMigrations,
  safeDbError,
  toDbError,
  withRetry,
  withWorkspaceTransaction,
  type SqlClient,
} from "../../packages/db/src";
import { createDatabase, dropDatabase } from "./pg-container";
import {
  createTestDatabase,
  requirePostgres,
  stopSharedPostgres,
  type TestDatabase,
} from "./helpers/postgres";

describe("PostgreSQL v3 runtime", () => {
  let testDb: TestDatabase;
  let client: SqlClient;

  beforeAll(async () => {
    testDb = await createTestDatabase("penny_runtime");
    client = createPgClient({ connectionString: testDb.url, max: 4 });
    await client.query(
      "INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home') ON CONFLICT (id) DO NOTHING",
    );
  });

  afterAll(async () => {
    await client?.close();
    await testDb?.close();
    await stopSharedPostgres();
  });

  it("resolves one explicit config from options and PENNY_DB_* env", () => {
    const previous = process.env.PENNY_DB_STATEMENT_TIMEOUT_MS;
    process.env.PENNY_DB_STATEMENT_TIMEOUT_MS = "4321";
    try {
      const config = resolveDbConfig({
        connectionString: "postgres://x@localhost/db",
        max: 3,
        applicationName: "test",
      });
      expect(config).toMatchObject({
        connectionString: "postgres://x@localhost/db",
        max: 3,
        applicationName: "test",
        statementTimeoutMs: 4321,
        keepAlive: true,
      });
      expect(config.lockTimeoutMs).toBeGreaterThan(0);
      expect(config.idleInTransactionTimeoutMs).toBeGreaterThan(0);
    } finally {
      if (previous === undefined) delete process.env.PENNY_DB_STATEMENT_TIMEOUT_MS;
      else process.env.PENNY_DB_STATEMENT_TIMEOUT_MS = previous;
    }
  });

  it("sets the transaction-local workspace/actor context and rolls back on failure", async () => {
    const seen = await withWorkspaceTransaction(
      client,
      { workspaceId: "1", actor: "user:7", requestId: "req-1", principalType: "user" },
      async (tx) => {
        const row = await tx.get<Record<string, string>>(
          `SELECT current_setting('app.current_workspace', true) AS workspace,
                  current_setting('app.actor', true) AS actor,
                  current_setting('app.actor_type', true) AS actor_type,
                  current_setting('app.request_id', true) AS request_id`,
        );
        return row;
      },
    );
    expect(seen).toEqual({
      workspace: "1",
      actor: "user:7",
      actor_type: "user",
      request_id: "req-1",
    });

    await expect(
      withWorkspaceTransaction(client, { workspaceId: "1", actor: "user:7" }, async (tx) => {
        await tx.query(
          "INSERT INTO accounts (workspace_id, provider, kind, number, label, currency) VALUES (1, 'p', 'bank', 'rollback-1', 'Rollback', 'ILS')",
        );
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    const row = await withWorkspaceTransaction(client, { workspaceId: "1" }, (tx) =>
      tx.get<{ n: string }>("SELECT count(*)::text AS n FROM accounts WHERE number = 'rollback-1'"),
    );
    expect(row?.n).toBe("0");
  });

  it("keeps outer work when a nested savepoint rolls back and uses deterministic names", async () => {
    const result = await client.transaction(async (tx) => {
      await tx.query(
        "INSERT INTO accounts (workspace_id, provider, kind, number, label, currency) VALUES (1, 'p', 'bank', 'outer-1', 'Outer', 'ILS')",
      );
      await expect(
        tx.transaction(async (inner) => {
          await inner.query(
            "INSERT INTO accounts (workspace_id, provider, kind, number, label, currency) VALUES (1, 'p', 'bank', 'inner-1', 'Inner', 'ILS')",
          );
          throw new Error("inner failed");
        }),
      ).rejects.toThrow("inner failed");
      return tx.all<{ number: string }>(
        "SELECT number FROM accounts WHERE number IN ('outer-1', 'inner-1') ORDER BY number",
      );
    });
    expect(result.map((row) => row.number)).toEqual(["outer-1"]);
  });

  it("cancels a query at statement_timeout and cancels through AbortSignal", async () => {
    const timeoutError = await withWorkspaceTransaction(
      client,
      { workspaceId: "1" },
      (tx) => tx.query("SELECT pg_sleep(1)"),
      { statementTimeoutMs: 80 },
    ).catch((error) => error);
    expect(timeoutError).toBeInstanceOf(DbError);
    expect((timeoutError as DbError).code).toBe("57014");
    expect((timeoutError as DbError).category).toBe("timeout");
    expect(safeDbError(timeoutError)).toMatchObject({
      status: 503,
      code: "db_timeout",
      retryable: true,
    });

    const controller = new AbortController();
    const started = Date.now();
    const aborted = client
      .query("SELECT pg_sleep(5)", [], { signal: controller.signal })
      .catch((error) => error);
    setTimeout(() => controller.abort(), 80);
    const error = await aborted;
    expect(error).toBeInstanceOf(DbError);
    expect((error as DbError).category).toBe("timeout");
    expect(Date.now() - started).toBeLessThan(2_500);
    const after = await client.get<{ ok: number }>("SELECT 1 AS ok");
    expect(after?.ok).toBe(1);
  });

  it("maps lock timeout and pool exhaustion to safe 503 responses", async () => {
    const single = createPgClient({
      connectionString: testDb.url,
      max: 1,
      connectionTimeoutMillis: 150,
    });
    try {
      const lockError = await client.transaction(async (holder) => {
        await holder.query("SELECT 1 FROM workspaces WHERE id = 1 FOR UPDATE");
        const raced = client
          .transaction(
            async (tx) => {
              await tx.query("UPDATE workspaces SET name = 'locked' WHERE id = 1");
            },
            { lockTimeoutMs: 80 },
          )
          .catch((error) => error);
        return raced;
      });
      expect(lockError).toBeInstanceOf(DbError);
      expect((lockError as DbError).code).toBe("55P03");
      expect(isRetryableDbError(lockError)).toBe(true);

      const hold = single.transaction(async (tx) => {
        await tx.query("SELECT pg_sleep(0.6)");
      });
      await new Promise((resolve) => setTimeout(resolve, 50));
      const exhausted = await single.query("SELECT 1").catch((error) => error);
      expect(exhausted).toBeInstanceOf(DbError);
      expect((exhausted as DbError).category).toBe("unavailable");
      expect(safeDbError(exhausted)).toMatchObject({
        status: 503,
        code: "unavailable",
        retryable: true,
      });
      await hold;
    } finally {
      await single.close();
    }
  });

  it("retries only retryable errors with bounded deterministic jitter", async () => {
    let calls = 0;
    const delays: number[] = [];
    const outcome = await withRetry(
      async () => {
        calls += 1;
        if (calls < 3) throw toDbError({ code: "40001", message: "serialization failure" });
        return "ok";
      },
      {
        attempts: 4,
        baseDelayMs: 10,
        maxDelayMs: 100,
        random: () => 0.5,
        sleep: async (ms) => {
          delays.push(ms);
        },
      },
    );
    expect(outcome).toBe("ok");
    expect(calls).toBe(3);
    expect(delays).toEqual([5, 10]);

    await expect(
      withRetry(
        async () => {
          throw toDbError({ code: "57014", message: "canceling statement" });
        },
        { attempts: 5, sleep: async () => {} },
      ),
    ).rejects.toMatchObject({ code: "57014" });
    await expect(
      withRetry(
        async () => {
          throw new Error("business failure");
        },
        { attempts: 2, sleep: async () => {} },
      ),
    ).rejects.toThrow("business failure");
  });

  it("applies non-transactional concurrent migrations under the advisory lock", async () => {
    const postgres = await requirePostgres();
    const name = `penny_runtime_mig_${Date.now()}`;
    const url = await createDatabase(postgres.adminUrl, name);
    const fresh = createPgClient({ connectionString: url, max: 2 });
    try {
      const first = await runPostgresMigrations(fresh);
      expect(first.applied).toContain("0020_keyset_indexes.sql");
      expect(first.nonTransactional).toContain("0020_keyset_indexes.sql");
      const second = await runPostgresMigrations(fresh);
      expect(second.applied).toEqual([]);
      expect(second.skipped).toHaveLength(first.applied.length);
    } finally {
      await fresh.close();
      await dropDatabase(postgres.adminUrl, name);
    }
  });

  it("refuses a changed applied migration", async () => {
    const postgres = await requirePostgres();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "penny-mig-"));
    const name = `penny_runtime_changed_${Date.now()}`;
    const url = await createDatabase(postgres.adminUrl, name);
    const fresh = createPgClient({ connectionString: url, max: 2 });
    try {
      fs.writeFileSync(
        path.join(dir, "0001_test.sql"),
        "CREATE TABLE IF NOT EXISTS probe_one (id int);\n",
      );
      await runPostgresMigrations(fresh, { dir });
      fs.writeFileSync(
        path.join(dir, "0001_test.sql"),
        "CREATE TABLE IF NOT EXISTS probe_two (id int);\n",
      );
      await expect(runPostgresMigrations(fresh, { dir })).rejects.toThrow(/changed/);
    } finally {
      await fresh.close();
      await dropDatabase(postgres.adminUrl, name);
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("enforces token-bucket rate limits atomically in PostgreSQL", async () => {
    const scope = `test-${Date.now()}`;
    const now = new Date("2026-12-19T12:00:00Z");
    const first = await consumeRateLimit(client, {
      scope,
      key: "user-a",
      limit: 2,
      windowMs: 60_000,
      now,
    });
    const second = await consumeRateLimit(client, {
      scope,
      key: "user-a",
      limit: 2,
      windowMs: 60_000,
      now,
    });
    const third = await consumeRateLimit(client, {
      scope,
      key: "user-a",
      limit: 2,
      windowMs: 60_000,
      now,
    });
    expect([first.allowed, second.allowed, third.allowed]).toEqual([true, true, false]);
    expect(third.retryAfterSeconds).toBeGreaterThanOrEqual(1);
    const otherUser = await consumeRateLimit(client, {
      scope,
      key: "user-b",
      limit: 2,
      windowMs: 60_000,
      now,
    });
    expect(otherUser.allowed).toBe(true);
    const later = await consumeRateLimit(client, {
      scope,
      key: "user-a",
      limit: 2,
      windowMs: 60_000,
      now: new Date(now.getTime() + 30_000),
    });
    expect(later.allowed).toBe(true);

    const concurrent = await Promise.all(
      Array.from({ length: 5 }, () =>
        consumeRateLimit(client, { scope, key: "burst", limit: 2, windowMs: 60_000, now }),
      ),
    );
    expect(concurrent.filter((r) => r.allowed)).toHaveLength(2);

    await client.query(
      "UPDATE rate_limit_buckets SET updated_at = now() - interval '2 days' WHERE scope = $1",
      [scope],
    );
    expect(await cleanupRateLimitBuckets(client, 24 * 3600)).toBeGreaterThanOrEqual(3);
  });

  it("makes audit_log append-only except for an explicit wipe or system retention", async () => {
    await withWorkspaceTransaction(client, { workspaceId: "1" }, (tx) =>
      tx.query(
        "INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id) VALUES (1, 'user', 'audit-probe', 'probe', '1')",
      ),
    );
    await expect(
      client.query("UPDATE audit_log SET action = 'tampered' WHERE action = 'audit-probe'"),
    ).rejects.toThrow(/append-only/);
    await expect(
      client.query("DELETE FROM audit_log WHERE action = 'audit-probe'"),
    ).rejects.toThrow(/retention job|append-only/);
    await withWorkspaceTransaction(
      client,
      { workspaceId: "1", actor: "system", principalType: "system" },
      async (tx) => {
        await tx.query("SELECT set_config('app.audit_retention', 'on', true)");
        const result = await tx.query("DELETE FROM audit_log WHERE action = 'audit-probe'");
        expect(result.rowCount).toBe(1);
      },
    );
  });
});
