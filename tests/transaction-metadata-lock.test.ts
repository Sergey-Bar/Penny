import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { setWorkspaceSetting } from "@penny/db";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let testDb: TestDatabase;
let runId = 0;
let categoryId = 0;
const ws = 1;

async function workspaceId(): Promise<number> {
  return ws;
}

async function seedSyncedTransaction(): Promise<number> {
  const row = await testDb.owner.get<{ id: string }>(
    `INSERT INTO transactions
       (workspace_id, account_number, date, processed_date, original_amount, original_currency,
        charged_amount, charged_currency, description, type, status, provider, sync_run_id,
        dedup_hash, kind, needs_review, is_excluded, flow_type)
     VALUES ($1, '1234', '2026-01-02', '2026-01-02', -120.5, 'ILS', -120.5, 'ILS', 'Supermarket',
       'normal', 'completed', 'hapoalim', $2, $3, 'expense', false, false, 'expense')
     RETURNING id::text AS id`,
    [ws, runId, `lock-${Date.now()}-${Math.random()}`],
  );
  return Number(row?.id ?? 0);
}

async function row(id: number) {
  const found = await testDb.owner.get<{
    amount: string;
    date: string;
    account: string;
    description: string;
  }>(
    `SELECT charged_amount::text AS amount, date::text AS date, account_number AS account,
            description
       FROM transactions WHERE id = $1`,
    [id],
  );
  return found;
}

async function auditCount(action: string): Promise<number> {
  const found = await testDb.owner.get<{ n: number }>(
    "SELECT COUNT(*)::int AS n FROM audit_log WHERE workspace_id = $1 AND action = $2",
    [ws, action],
  );
  return found?.n ?? 0;
}

beforeAll(async () => {
  testDb = await createTestDatabase("penny_transaction_metadata_lock");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await testDb.owner.query("INSERT INTO workspaces (id, name, slug) VALUES ($1, 'Home', 'home')", [
    ws,
  ]);
  const run = await testDb.owner.get<{ id: string }>(
    `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
     VALUES ($1, 'hapoalim', now(), 'completed', '2026-01-01') RETURNING id::text AS id`,
    [ws],
  );
  runId = Number(run?.id ?? 0);
  const category = await testDb.owner.get<{ id: string }>(
    `INSERT INTO categories (workspace_id, name, color, kind)
     VALUES ($1, 'Groceries', '#000000', 'expense') RETURNING id::text AS id`,
    [ws],
  );
  categoryId = Number(category?.id ?? 0);
});

beforeEach(async () => {
  for (const sql of [
    "DELETE FROM transaction_tags WHERE workspace_id = $1",
    "DELETE FROM transactions WHERE workspace_id = $1",
  ]) {
    await testDb.owner.query(sql, [ws]);
  }
  await setWorkspaceSetting(
    testDb.owner,
    String(ws),
    "household",
    JSON.stringify({
      members: [
        { id: "dana", name: "Dana", role: "me", birthYear: null },
        { id: "omri", name: "Omri", role: "partner", birthYear: null },
      ],
    }),
  );
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  await stopSharedPostgres();
});

describe("synced row metadata lock (P-24)", () => {
  it("edits tags and owner while amount, date and account stay locked, with an audit row", async () => {
    const id = await seedSyncedTransaction();
    const before = await row(id);
    const { PATCH } = await import("@/app/api/transactions/[id]/route");
    const w = await workspaceId();
    const response = await PATCH(
      new Request(`http://localhost/api/transactions/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-workspace-id": String(w) },
        body: JSON.stringify({
          tags: ["vacation"],
          owner: "dana",
          amount: 1,
          date: "1999-01-01",
          accountNumber: "999",
        }),
      }),
      { params: Promise.resolve({ id: String(id) }) },
    );

    expect(response.status).toBe(200);
    expect(await row(id)).toEqual(before);
    expect(
      (
        await testDb.owner.get<{ owner: string }>("SELECT owner FROM transactions WHERE id = $1", [
          id,
        ])
      )?.owner,
    ).toBe("dana");
    expect(
      (
        await testDb.owner.all<{ tag: string }>(
          "SELECT tag FROM transaction_tags WHERE transaction_id = $1 ORDER BY tag",
          [id],
        )
      ).map((tagRow) => tagRow.tag),
    ).toEqual(["vacation"]);
    expect(await auditCount("transaction.metadata.update")).toBeGreaterThan(0);
  });

  it("validates the transaction id and reports a missing row on edits", async () => {
    const category = (await testDb.owner.get<{ id: number }>(
      "SELECT id FROM categories WHERE workspace_id = $1 AND kind = 'expense' LIMIT 1",
      [await workspaceId()],
    ))!;
    const { PUT, PATCH } = await import("@/app/api/transactions/[id]/route");
    const w = await workspaceId();
    const request = (method: string, body: unknown) =>
      new Request("http://localhost/api/transactions/x", {
        method,
        headers: { "content-type": "application/json", "x-workspace-id": String(w) },
        body: JSON.stringify(body),
      });

    const badPut = await PUT(request("PUT", { categoryId: category.id }), {
      params: Promise.resolve({ id: "abc" }),
    });
    expect(badPut.status).toBe(400);
    const missingPut = await PUT(request("PUT", { categoryId: category.id }), {
      params: Promise.resolve({ id: "999999999" }),
    });
    expect(missingPut.status).toBe(404);
    const badPatch = await PATCH(request("PATCH", { tags: ["trip"] }), {
      params: Promise.resolve({ id: "1.5" }),
    });
    expect(badPatch.status).toBe(400);
    const missingKind = await PATCH(request("PATCH", { kind: "transfer" }), {
      params: Promise.resolve({ id: "999999999" }),
    });
    expect(missingKind.status).toBe(404);
  });

  it("edits the category while the amount stays locked, with an audit row", async () => {
    const id = await seedSyncedTransaction();
    const before = await row(id);
    const { PUT } = await import("@/app/api/transactions/[id]/route");
    const w = await workspaceId();
    const response = await PUT(
      new Request(`http://localhost/api/transactions/${id}`, {
        method: "PUT",
        headers: { "content-type": "application/json", "x-workspace-id": String(w) },
        body: JSON.stringify({ categoryId, chargedAmount: 1 }),
      }),
      { params: Promise.resolve({ id: String(id) }) },
    );

    expect(response.status).toBe(200);
    expect(await row(id)).toEqual(before);
    expect(await auditCount("transaction.category.update")).toBeGreaterThan(0);
  });
});
