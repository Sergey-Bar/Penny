import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  DomainError,
  createCategory,
  createManualTransaction,
  listTransactions,
  setTransactionCategory,
  type SqlClient,
} from "../../packages/db/src";
import { callRoute, readJson } from "./helpers/api";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./helpers/postgres";

describe("optimistic concurrency on money aggregates", () => {
  let testDb: TestDatabase;
  let client: SqlClient;
  let foodId: number;
  let travelId: number;

  beforeAll(async () => {
    testDb = await createTestDatabase("penny_concurrency");
    client = testDb.owner;
    await client.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
    await client.query(
      "INSERT INTO accounts (workspace_id, provider, kind, number, label, currency) VALUES (1, 'bank', 'bank', '2001', 'Main', 'ILS')",
    );
    foodId = Number((await createCategory(client, "1", { name: "Food", kind: "expense" })).id);
    travelId = Number((await createCategory(client, "1", { name: "Travel", kind: "expense" })).id);
    process.env.PENNY_DATABASE_URL = testDb.url;
    delete process.env.PENNY_DATABASE_APP_URL;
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

  const createTxn = async (description: string) =>
    (
      await createManualTransaction(client, "1", {
        accountNumber: "2001",
        date: "2026-12-12",
        description,
        amount: "25.00",
        kind: "expense",
      })
    ).id;

  it("rejects a stale If-Match with 409 and the current version", async () => {
    const id = await createTxn("Versioned");
    await expect(
      setTransactionCategory(client, "1", id, foodId, { expectedVersion: 1 }),
    ).resolves.toBe(true);
    await expect(
      setTransactionCategory(client, "1", id, travelId, { expectedVersion: 1 }),
    ).rejects.toMatchObject({
      name: "DomainError",
      code: "conflict",
      status: 409,
      details: { currentVersion: 2, expectedVersion: 1 },
    });
    const row = await client.get<{ category_id: string; version: number }>(
      "SELECT category_id::text AS category_id, version FROM transactions WHERE id = $1",
      [id],
    );
    expect(Number(row?.category_id)).toBe(foodId);
    expect(row?.version).toBe(2);
  });

  it("lets only one of two concurrent writes with the same expected version win", async () => {
    const id = await createTxn("Racing");
    const results = await Promise.allSettled([
      setTransactionCategory(client, "1", id, foodId, { expectedVersion: 1 }),
      setTransactionCategory(client, "1", id, travelId, { expectedVersion: 1 }),
    ]);
    const fulfilled = results.filter((result) => result.status === "fulfilled");
    const rejected = results.filter((result) => result.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    const error = (rejected[0] as PromiseRejectedResult).reason;
    expect(error).toBeInstanceOf(DomainError);
    expect(error).toMatchObject({ code: "conflict", status: 409 });
    const row = await client.get<{ version: number }>(
      "SELECT version FROM transactions WHERE id = $1",
      [id],
    );
    expect(row?.version).toBe(2);
  });

  it("returns 409 over HTTP when If-Match is stale", async () => {
    const manual = await import("@/app/api/v3/transactions/manual/route");
    const category = await import("@/app/api/v3/transactions/[id]/category/route");
    const created = await callRoute(manual.POST, "/api/v3/transactions/manual", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-workspace-id": "1",
        "idempotency-key": "version-create-1",
      },
      body: {
        accountNumber: "2001",
        date: "2026-12-13",
        description: "HTTP versioned",
        amount: "15.00",
        kind: "expense",
      },
    });
    expect(created.status).toBe(201);
    const { id } = await readJson<{ id: number }>(created);

    const first = await callRoute(category.POST, `/api/v3/transactions/${id}/category`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-workspace-id": "1",
        "idempotency-key": "version-set-1",
        "if-match": '"1"',
      },
      params: { id: String(id) },
      body: { categoryId: foodId },
    });
    expect(first.status).toBe(200);

    const stale = await callRoute(category.POST, `/api/v3/transactions/${id}/category`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-workspace-id": "1",
        "idempotency-key": "version-set-2",
        "if-match": "1",
      },
      params: { id: String(id) },
      body: { categoryId: travelId },
    });
    expect(stale.status).toBe(409);
    const body = await readJson<{ code: string; details?: { currentVersion: number } }>(stale);
    expect(body.code).toBe("conflict");
    expect(body.details?.currentVersion).toBe(2);
  });

  it("pages transactions by keyset cursor with no duplicates or gaps, and keeps offset compatibility", async () => {
    await client.query(
      "DELETE FROM transactions WHERE workspace_id = 1 AND description LIKE 'Page %'",
    );
    for (let index = 0; index < 7; index += 1) {
      await createManualTransaction(client, "1", {
        accountNumber: "2001",
        date: index % 2 === 0 ? "2026-11-15" : "2026-11-14",
        description: `Page ${index}`,
        amount: "1.00",
        kind: "expense",
      });
    }
    const collected: number[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 10; page += 1) {
      const result = await listTransactions(client, "1", {
        search: "Page ",
        limit: 2,
        cursor,
      });
      collected.push(...result.transactions.map((row) => row.id));
      if (!result.hasMore) {
        expect(result.nextCursor).toBeNull();
        break;
      }
      expect(result.nextCursor).toBeTruthy();
      cursor = result.nextCursor ?? undefined;
    }
    expect(collected).toHaveLength(7);
    expect(new Set(collected).size).toBe(7);
    const offsetPage = await listTransactions(client, "1", {
      search: "Page ",
      limit: 3,
      offset: 3,
    });
    expect(offsetPage.transactions).toHaveLength(3);
    expect(offsetPage.total).toBe(7);

    await expect(listTransactions(client, "1", { cursor: "bad-cursor" })).rejects.toMatchObject({
      name: "DomainError",
      code: "bad_request",
      status: 400,
    });

    const route = await import("@/app/api/v3/transactions/route");
    const response = await callRoute(route.GET, "/api/v3/transactions?search=Page%20&limit=2", {
      headers: { "x-workspace-id": "1" },
    });
    expect(response.status).toBe(200);
    const page = await readJson<{
      transactions: unknown[];
      hasMore: boolean;
      nextCursor: string | null;
    }>(response);
    expect(page.transactions).toHaveLength(2);
    expect(page.hasMore).toBe(true);
    expect(page.nextCursor).toBeTruthy();
  });
});
