import { beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

let db: import("better-sqlite3").Database;
let ws = 1;
let txns: typeof import("@/server/db/queries/transactions");
let facts: typeof import("@/server/finance/facts");
let pip: typeof import("@/server/pip/facts");
let manual: typeof import("@/server/db/queries/manual-transactions");
let categoryA = 0;
let categoryB = 0;
let categoryC = 0;
let incomeCategory = 0;

const FROM = "2026-12-01";
const TO = "2026-12-31";

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-aggregates-"));
  db = (await import("@/server/db/index")).getDb();
  txns = await import("@/server/db/queries/transactions");
  facts = await import("@/server/finance/facts");
  pip = await import("@/server/pip/facts");
  manual = await import("@/server/db/queries/manual-transactions");
  const { ensureCategory } = await import("@/server/db/queries/categories");
  ws = (db.prepare("SELECT id FROM workspaces ORDER BY id LIMIT 1").get() as { id: number }).id;
  categoryA = ensureCategory(ws, "Consistency A", undefined, "expense").id;
  categoryB = ensureCategory(ws, "Consistency B", undefined, "expense").id;
  categoryC = ensureCategory(ws, "Consistency C", undefined, "expense").id;
  incomeCategory = ensureCategory(ws, "Consistency Income", undefined, "income").id;
});

const add = (
  kind: "expense" | "income",
  amount: number,
  description: string,
  categoryId: number | null,
  businessSharePct = 0,
  date = "2026-12-02",
) =>
  manual.createManualTransaction(
    db,
    ws,
    { kind, amount, date, description, categoryId, businessSharePct },
    [],
  );

describe("every screen total agrees with the normalized views", () => {
  it("counts personal shares, refunds, splits and only ILS live rows", () => {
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

    expect(facts.spendBetween(ws, FROM, TO)).toBe(viewSpend);
    // Cash flow keeps the full business income that actually entered the account; the household
    // summary above uses the personal share.
    expect(facts.incomeBetween(ws, FROM, TO)).toBe(1000);

    const fact = pip.spendingFact(ws, "en", FROM, TO, "December");
    expect(fact.spent.amount).toBe(viewSpend);
    expect(fact.income.amount).toBe(1000);
    expect(fact.categories.reduce((s, row) => s + row.amount.amount, 0)).toBe(viewSpend);
    expect(fact.categories.every((row) => Number.isFinite(row.share))).toBe(true);
  });
});
