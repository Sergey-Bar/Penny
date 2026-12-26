import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import { editTransactions, type SqlClient } from "@penny/db";

let testDb: TestDatabase;
let client: SqlClient;
let seq = 0;

beforeAll(async () => {
  testDb = await createTestDatabase("penny_transaction_edits");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  client = testDb.owner;
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  await stopSharedPostgres();
});

async function fixture() {
  const n = ++seq;
  const ws = (await testDb.owner.get<{ id: string }>(
    `INSERT INTO workspaces (name, slug) VALUES ($1, $2) RETURNING id::text AS id`,
    [`Edit ${n}`, `edit-${n}`],
  ))!.id;
  const cats = (
    await testDb.owner.all<{ id: string }>(
      `INSERT INTO categories (workspace_id, name, color, kind)
       VALUES ($1, 'A', '#111111', 'expense'), ($1, 'B', '#222222', 'expense')
       RETURNING id::text AS id`,
      [ws],
    )
  ).map((row) => Number(row.id));
  const sync = (await testDb.owner.get<{ id: string }>(
    `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
       VALUES ($1, 'test', '2026-11-01', 'completed', '2026-01-01') RETURNING id::text AS id`,
    [ws],
  ))!.id;
  for (let i = 1; i <= 2; i++)
    await testDb.owner.query(
      `INSERT INTO transactions
         (workspace_id, account_number, date, processed_date, original_amount, original_currency,
          charged_amount, description, type, status, provider, sync_run_id, dedup_hash, kind,
          category_id, needs_review)
       VALUES ($1, '123', '2026-11-01', '2026-11-01', -100, 'ILS', -100, 'Test merchant',
               'normal', 'completed', 'test', $2, $3, 'expense', $4, true)`,
      [ws, sync, `test-${n}-${i}`, cats[0]],
    );
  const ids = (
    await testDb.owner.all<{ id: string }>(
      `SELECT id::text AS id FROM transactions WHERE workspace_id = $1 ORDER BY id`,
      [ws],
    )
  ).map((row) => Number(row.id));
  return { ws, cats, ids };
}

describe("reversible transaction edits", () => {
  it("atomically categorizes a batch and undoes merchant memory too", async () => {
    const { ws, cats, ids } = await fixture();
    const result = await editTransactions(client, ws, {
      ids: [ids[0], ids[1]],
      categoryId: cats[1],
      remember: true,
    });
    const count = await testDb.owner.get<{ n: string }>(
      "SELECT count(*)::text AS n FROM transactions WHERE workspace_id = $1 AND category_id = $2",
      [ws, cats[1]],
    );
    expect(count?.n).toBe("2");
    const memories = await testDb.owner.get<{ n: string }>(
      "SELECT count(*)::text AS n FROM merchant_categories WHERE workspace_id = $1",
      [ws],
    );
    expect(memories?.n).toBe("1");
    await editTransactions(client, ws, { undo: result.undoToken });
    const restored = await testDb.owner.get<{ n: string }>(
      `SELECT count(*)::text AS n FROM transactions
        WHERE workspace_id = $1 AND category_id = $2 AND needs_review`,
      [ws, cats[0]],
    );
    expect(restored?.n).toBe("2");
    const afterUndo = await testDb.owner.get<{ n: string }>(
      "SELECT count(*)::text AS n FROM merchant_categories WHERE workspace_id = $1",
      [ws],
    );
    expect(afterUndo?.n).toBe("0");
  });

  it("rejects foreign or missing rows without partially editing the batch", async () => {
    const { ws, cats, ids } = await fixture();
    await expect(
      editTransactions(client, ws, { ids: [ids[0], 999999], categoryId: cats[1] }),
    ).rejects.toThrow();
    const untouched = await testDb.owner.get<{ category_id: string }>(
      "SELECT category_id::text AS category_id FROM transactions WHERE id = $1",
      [ids[0]],
    );
    expect(Number(untouched?.category_id)).toBe(cats[0]);
    await expect(
      editTransactions(client, ws + 100, { ids: [ids[0]], categoryId: cats[1] }),
    ).rejects.toThrow();
  });

  it("keeps the original charge intact and reports split amounts without doubling", async () => {
    const { ws, cats, ids } = await fixture();
    const result = await editTransactions(client, ws, {
      ids: [ids[0]],
      splits: [
        { categoryId: cats[0], amount: 30.01 },
        { categoryId: cats[1], amount: 69.99 },
      ],
    });
    const original = await testDb.owner.get<{ charged_amount: string }>(
      "SELECT charged_amount::text AS charged_amount FROM transactions WHERE id = $1",
      [ids[0]],
    );
    expect(Number(original?.charged_amount)).toBe(-100);
    const total = await testDb.owner.get<{ total: string }>(
      `SELECT COALESCE(SUM(charged_amount), 0)::text AS total
         FROM category_transactions WHERE id = $1`,
      [ids[0]],
    );
    expect(Number(total?.total)).toBe(-100);
    const second = await testDb.owner.get<{ total: string }>(
      `SELECT COALESCE(SUM(charged_amount), 0)::text AS total
         FROM category_transactions WHERE id = $1 AND category_id = $2`,
      [ids[0], cats[1]],
    );
    expect(Number(second?.total)).toBe(-69.99);
    await expect(
      editTransactions(client, ws, {
        ids: [ids[0]],
        splits: [
          { categoryId: cats[0], amount: 30 },
          { categoryId: cats[1], amount: 69.99 },
        ],
      }),
    ).rejects.toThrow();
    await editTransactions(client, ws, { undo: result.undoToken });
    const allocations = await testDb.owner.get<{ n: string }>(
      "SELECT count(*)::text AS n FROM transaction_allocations WHERE transaction_id = $1",
      [ids[0]],
    );
    expect(allocations?.n).toBe("0");
  });

  it("does not undo over a newer edit", async () => {
    const { ws, cats, ids } = await fixture();
    const first = await editTransactions(client, ws, {
      ids: [ids[0]],
      categoryId: cats[1],
    });
    await editTransactions(client, ws, { ids: [ids[0]], categoryId: cats[0] });
    await expect(editTransactions(client, ws, { undo: first.undoToken })).rejects.toThrow(
      /changed/,
    );
  });

  it("clears split allocation when an existing editing route changes category or kind", async () => {
    const { ws, cats, ids } = await fixture();
    await editTransactions(client, ws, {
      ids: [ids[0]],
      splits: [
        { categoryId: cats[0], amount: 30 },
        { categoryId: cats[1], amount: 70 },
      ],
    });
    await testDb.owner.query("UPDATE transactions SET kind = 'transfer' WHERE id = $1", [ids[0]]);
    const allocations = await testDb.owner.get<{ n: string }>(
      "SELECT count(*)::text AS n FROM transaction_allocations WHERE transaction_id = $1",
      [ids[0]],
    );
    expect(allocations?.n).toBe("0");
  });
});
