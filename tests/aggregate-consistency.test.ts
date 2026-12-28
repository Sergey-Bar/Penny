import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import { closeV3Databases } from "@/server/v3/db";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

let db: import("better-sqlite3").Database;
let ws = 1;
let txns: typeof import("@/server/db/queries/transactions");
let facts: typeof import("@/server/finance/facts");
let pip: typeof import("@/server/pip/facts");
let categoryA = 0;
let categoryB = 0;
let categoryC = 0;
let incomeCategory = 0;
let sqliteSyncRun = 0;
let addSeq = 0;
let pg: TestDatabase;

const FROM = "2026-12-01";
const TO = "2026-12-31";

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-aggregates-"));
  pg = await createTestDatabase("penny_aggregate_consistency");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  db = (await import("@/server/db/index")).getDb();
  txns = await import("@/server/db/queries/transactions");
  facts = await import("@/server/finance/facts");
  pip = await import("@/server/pip/facts");
  const { ensureCategory } = await import("@/server/db/queries/categories");
  ws = (db.prepare("SELECT id FROM workspaces ORDER BY id LIMIT 1").get() as { id: number }).id;
  sqliteSyncRun = Number(
    db
      .prepare(
        `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
         VALUES (?, 'cash', '1970-01-01', 'completed', '1970-01-01')`,
      )
      .run(ws).lastInsertRowid,
  );
  categoryA = ensureCategory(ws, "Consistency A", undefined, "expense").id;
  categoryB = ensureCategory(ws, "Consistency B", undefined, "expense").id;
  categoryC = ensureCategory(ws, "Consistency C", undefined, "expense").id;
  incomeCategory = ensureCategory(ws, "Consistency Income", undefined, "income").id;

  const pws = await pg.owner.get<{ id: number }>(
    "INSERT INTO workspaces (id, name, slug) VALUES ($1, 'Consistency', 'consistency') RETURNING id::int AS id",
    [ws],
  );
  const pgWs = pws!.id;
  const mkCat = async (name: string, kind: "expense" | "income") =>
    (await pg.owner.get<{ id: number }>(
      `INSERT INTO categories (workspace_id, name, kind, color, icon)
         VALUES ($1, $2, $3, '#81B482', 'cart') RETURNING id::int AS id`,
      [pgWs, name, kind],
    ))!.id;
  const pgA = await mkCat("Consistency A", "expense");
  const pgB = await mkCat("Consistency B", "expense");
  const pgC = await mkCat("Consistency C", "expense");
  const pgIncome = await mkCat("Consistency Income", "income");
  const run = await pg.owner.get<{ id: number }>(
    `INSERT INTO sync_runs (workspace_id, provider, status, scrape_from_date, started_at)
     VALUES ($1, 'manual', 'completed', '2026-12-01', '2026-12-01') RETURNING id::int AS id`,
    [pgWs],
  );
  const addPg = async (input: {
    kind: "expense" | "income";
    amount: number;
    description: string;
    categoryId: number | null;
    share?: number;
    currency?: string;
    flowType?: string;
    linkedId?: number | null;
    deleted?: boolean;
  }) =>
    (await pg.owner.get<{ id: number }>(
      `INSERT INTO transactions (workspace_id, account_number, date, processed_date,
           original_amount, original_currency, charged_amount, charged_currency, description,
           type, status, provider, sync_run_id, dedup_hash, kind, category_id,
           business_share_pct, flow_type, linked_txn_id, deleted_at)
         VALUES ($1, 'cash', '2026-12-02', '2026-12-02', $2, $3, $2, $3, $4, 'normal', 'completed',
                 'cash', $5, $6, $7, $8, $9, $10, $11, CASE WHEN $12 THEN now() ELSE NULL END)
         RETURNING id::int AS id`,
      [
        pgWs,
        input.amount,
        input.currency ?? "ILS",
        input.description,
        run!.id,
        `agg-${input.description}`,
        input.kind,
        input.categoryId,
        input.share ?? 0,
        input.flowType ?? input.kind,
        input.linkedId ?? null,
        input.deleted ?? false,
      ],
    ))!.id;
  const pgShared = await addPg({
    kind: "expense",
    amount: -200,
    description: "Shared",
    categoryId: pgA,
    share: 50,
  });
  const pgSplit = await addPg({
    kind: "expense",
    amount: -300,
    description: "Split",
    categoryId: pgB,
  });
  await pg.owner.query(
    "INSERT INTO transaction_allocations (transaction_id, position, category_id, amount_cents) VALUES ($1, 0, $2, 10000), ($1, 1, $3, 20000)",
    [pgSplit, pgB, pgC],
  );
  await addPg({
    kind: "expense",
    amount: 30,
    description: "Refund",
    categoryId: pgA,
    flowType: "refund",
    linkedId: pgShared,
  });
  await addPg({
    kind: "expense",
    amount: -50,
    description: "Deleted",
    categoryId: pgA,
    deleted: true,
  });
  await addPg({
    kind: "expense",
    amount: -40,
    description: "Foreign",
    categoryId: pgA,
    currency: "USD",
  });
  await addPg({
    kind: "income",
    amount: 200,
    description: "Deleted income",
    categoryId: pgIncome,
    deleted: true,
  });
  await addPg({
    kind: "income",
    amount: 500,
    description: "Foreign income",
    categoryId: pgIncome,
    currency: "USD",
  });
  await addPg({
    kind: "income",
    amount: 1000,
    description: "Shared income",
    categoryId: pgIncome,
    share: 50,
  });
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg?.close();
  await stopSharedPostgres();
});

const add = (
  kind: "expense" | "income",
  amount: number,
  description: string,
  categoryId: number | null,
  businessSharePct = 0,
  date = "2026-12-02",
) => {
  const signed = kind === "expense" ? -amount : amount;
  addSeq += 1;
  return Number(
    db
      .prepare(
        `INSERT INTO transactions
           (workspace_id, account_number, date, processed_date, original_amount, original_currency,
            charged_amount, charged_currency, description, type, status, provider, sync_run_id,
            dedup_hash, kind, category_id, category_source, business_share_pct, flow_type,
            description_source, memo_source, origin)
         VALUES (?, 'cash', ?, ?, ?, 'ILS', ?, 'ILS', ?, 'normal', 'completed', 'cash', ?, ?, ?, ?, ?,
                 ?, ?, 'user', 'user', 'manual')`,
      )
      .run(
        ws,
        date,
        date,
        signed,
        signed,
        description,
        sqliteSyncRun,
        `agg-${description}-${addSeq}`,
        kind,
        categoryId,
        categoryId == null ? null : "user",
        businessSharePct,
        kind,
      ).lastInsertRowid,
  );
};

describe("every screen total agrees with the normalized views", () => {
  it("counts personal shares, refunds, splits and only ILS live rows", async () => {
    // 200 with a 50% business share -> 100 personal.
    const shared = add("expense", 200, "Shared", categoryA, 50);
    // A split 300 expense across B (100) and C (200).
    const split = add("expense", 300, "Split", categoryB);
    db.prepare(
      "INSERT INTO transaction_allocations (transaction_id, position, category_id, amount_cents) VALUES (?, 0, ?, 10000), (?, 1, ?, 20000)",
    ).run(split, categoryB, split, categoryC);
    // A 30 refund against the shared expense: it inherits category A and reduces spend.
    const refund = add("expense", 100, "Refund", categoryA);
    db.prepare(
      "UPDATE transactions SET charged_amount = 30, flow_type = 'refund', linked_txn_id = ? WHERE id = ?",
    ).run(shared, refund);
    // These must never appear in an ILS report.
    const deleted = add("expense", 50, "Deleted", categoryA);
    db.prepare("UPDATE transactions SET deleted_at = datetime('now') WHERE id = ?").run(deleted);
    const foreign = add("expense", 40, "Foreign", categoryA);
    db.prepare(
      "UPDATE transactions SET charged_currency = 'USD', original_currency = 'USD' WHERE id = ?",
    ).run(foreign);
    const deletedIncome = add("income", 200, "Deleted income", incomeCategory);
    db.prepare("UPDATE transactions SET deleted_at = datetime('now') WHERE id = ?").run(
      deletedIncome,
    );
    const foreignIncome = add("income", 500, "Foreign income", incomeCategory);
    db.prepare(
      "UPDATE transactions SET charged_currency = 'USD', original_currency = 'USD' WHERE id = ?",
    ).run(foreignIncome);
    // 1,000 income with a 50% business share -> 500 personal.
    add("income", 1000, "Shared income", incomeCategory, 50);

    const viewSpend = (
      db
        .prepare(
          "SELECT COALESCE(SUM(spend), 0) AS total FROM v_spend_rows WHERE workspace_id = ? AND date >= ? AND date <= ?",
        )
        .get(ws, FROM, TO) as { total: number }
    ).total;
    const viewIncome = (
      db
        .prepare(
          "SELECT COALESCE(SUM(personal_amount), 0) AS total FROM v_income_rows WHERE workspace_id = ? AND date >= ? AND date <= ?",
        )
        .get(ws, FROM, TO) as { total: number }
    ).total;
    expect(viewSpend).toBe(370);
    expect(viewIncome).toBe(500);

    expect(txns.getPeriodTotal(ws, FROM, TO)).toBe(viewSpend);
    expect(txns.getPeriodCount(ws, FROM, TO)).toBe(3);

    const summary = txns.getTransactionsSummary(ws, FROM, TO);
    expect(summary.expense.total).toBe(viewSpend);
    expect(summary.income.total).toBe(viewIncome);
    expect(summary.net).toBe(viewIncome - viewSpend);

    const breakdown = txns.getCategoryBreakdown(ws, FROM, TO);
    expect(breakdown.reduce((sum, row) => sum + row.amount, 0)).toBe(viewSpend);
    expect(breakdown.find((row) => row.categoryId === categoryA)?.amount).toBe(70);
    expect(breakdown.find((row) => row.categoryId === categoryB)?.amount).toBe(100);
    expect(breakdown.find((row) => row.categoryId === categoryC)?.amount).toBe(200);

    expect(txns.getCategorySpendInRange(ws, FROM, TO).reduce((s, r) => s + r.amount, 0)).toBe(
      viewSpend,
    );
    expect(txns.getTopMerchants(ws, FROM, TO).reduce((s, r) => s + r.amount, 0)).toBe(viewSpend);
    expect(
      txns.getCategorySpendByDay(ws, categoryA, FROM, TO).reduce((s, r) => s + r.amount, 0),
    ).toBe(70);
    expect(
      txns.getTopMerchantsForCategory(ws, categoryA, FROM, TO).reduce((s, r) => s + r.amount, 0),
    ).toBe(70);
    expect(txns.getMonthlySummary(ws, 3).reduce((s, r) => s + r.amount, 0)).toBeGreaterThanOrEqual(
      viewSpend,
    );
    expect(txns.getUncategorizedSpend(ws, FROM, TO).spent).toBe(0);
    expect(txns.getOwnerRows(ws, FROM, TO).reduce((s, r) => s + r.amount, 0)).toBe(viewSpend);

    expect(await facts.spendBetween(pg.owner, ws, FROM, TO)).toBe(viewSpend);
    // Cash flow keeps the full business income that actually entered the account; the household
    // summary above uses the personal share.
    expect(await facts.incomeBetween(pg.owner, ws, FROM, TO)).toBe(1000);

    const fact = await pip.spendingFact(ws, "en", FROM, TO, "December");
    expect(fact.spent.amount).toBe(viewSpend);
    expect(fact.income.amount).toBe(1000);
    expect(fact.categories.reduce((s, row) => s + row.amount.amount, 0)).toBe(viewSpend);
    expect(fact.categories.every((row) => Number.isFinite(row.share))).toBe(true);
  });
});
