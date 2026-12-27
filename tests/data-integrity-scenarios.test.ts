import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import Database from "better-sqlite3";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

/**
 * DI-01: the data-integrity scenario matrix.
 *
 * Every scenario is a household-sized transaction shape that has caused, or could cause, a wrong
 * number. The suite runs against the real migration schema, not a hand-copied one, and the
 * `check:data-integrity` gate reads the vitest report to prove the matrix still runs.
 */

const holder = vi.hoisted(() => ({ db: null as unknown as Database.Database }));
vi.mock("@/server/db", () => ({ getDb: () => holder.db }));

import { runMigrations } from "@/server/db/migrate";
import { createWorkspace } from "@/server/db/queries/workspaces";
import { ensureCategory } from "@/server/db/queries/categories";
import { getAccountBalance, upsertAccountBalance } from "@/server/db/queries/accounts";
import { cashBetween, spendBetween } from "@/server/finance/facts";
import { checkIntegrity, repairIntegrity } from "@/server/finance/integrity";
import { requireV3Database } from "@/server/v3/db";

let workspaceId = 1;
let expenseCategory = 0;
let incomeCategory = 0;
let syncRunId = 0;
let bankAccountId = 0;
let testDb: TestDatabase;
let client: import("@penny/db").SqlClient;

async function createPgBalanceAccount(): Promise<{ workspaceId: number; accountId: number }> {
  const ws = await testDb.owner.get<{ id: string }>(
    `INSERT INTO workspaces (name, slug) VALUES ('DI balance', 'di-balance-' || nextval('workspaces_id_seq'))
     RETURNING id::text AS id`,
  );
  const workspaceId = Number(ws!.id);
  const account = await testDb.owner.get<{ id: string }>(
    `INSERT INTO accounts (workspace_id, provider, kind, number, label)
     VALUES ($1, 'leumi', 'bank', 'A1', 'Main') RETURNING id::text AS id`,
    [workspaceId],
  );
  return { workspaceId, accountId: Number(account!.id) };
}

  beforeAll(async () => {
    testDb = await createTestDatabase("penny_data_integrity");
    process.env.PENNY_DATABASE_URL = testDb.url;
    delete process.env.PENNY_DATABASE_APP_URL;
    client = requireV3Database();
  });

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await testDb?.close();
  await stopSharedPostgres();
});

/** `date('now')` in SQLite is UTC; the scenario must not expire as the calendar moves. */
const daysAgo = (days: number) => {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
};

type TxnOptions = {
  charged?: number;
  kind?: string;
  flowType?: string;
  categoryId?: number | null;
  status?: "completed" | "pending";
  date?: string;
  dedupHash?: string;
  dedupSequence?: number;
  accountNumber?: string;
  accountId?: number | null;
  businessSharePct?: number;
  isExcluded?: number;
  deletedAt?: string | null;
  linkedTxnId?: number | null;
  currency?: string;
  description?: string;
  provider?: string;
};

function insertTxn(options: TxnOptions = {}): number {
  const db = holder.db;
  const charged = options.charged ?? -10;
  const kind = options.kind ?? (charged > 0 ? "income" : "expense");
  const flowType =
    options.flowType ??
    (kind === "income"
      ? "income"
      : kind === "transfer"
        ? "transfer_internal"
        : charged > 0
          ? "refund"
          : "expense");
  const date = options.date ?? "2026-12-01";
  const currency = options.currency ?? "ILS";
  return Number(
    db
      .prepare(
        `INSERT INTO transactions
           (workspace_id, account_number, date, processed_date, original_amount, original_currency,
            charged_amount, charged_currency, description, type, status, provider, sync_run_id,
            dedup_hash, dedup_sequence, kind, flow_type, category_id, category_source,
            category_origin, is_excluded, deleted_at, business_share_pct, account_id, linked_txn_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'normal', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'none', ?, ?, ?, ?, ?)`,
      )
      .run(
        workspaceId,
        options.accountNumber ?? "A1",
        date,
        date,
        charged,
        currency,
        charged,
        currency,
        options.description ?? "DI row",
        options.status ?? "completed",
        options.provider ?? "leumi",
        syncRunId,
        options.dedupHash ?? `di-${Math.random().toString(36).slice(2)}`,
        options.dedupSequence ?? 0,
        kind,
        flowType,
        options.categoryId ?? null,
        options.categoryId == null ? null : "user",
        options.isExcluded ?? 0,
        options.deletedAt ?? null,
        options.businessSharePct ?? 0,
        options.accountId === undefined ? bankAccountId : options.accountId,
        options.linkedTxnId ?? null,
      ).lastInsertRowid,
  );
}

function split(txnId: number, parts: { categoryId: number | null; cents: number }[]): void {
  const statement = holder.db.prepare(
    "INSERT INTO transaction_allocations (transaction_id, position, category_id, amount_cents) VALUES (?, ?, ?, ?)",
  );
  parts.forEach((part, index) => statement.run(txnId, index, part.categoryId, part.cents));
}

function withForeignKeysOff(fn: () => void): void {
  holder.db.pragma("foreign_keys = OFF");
  try {
    fn();
  } finally {
    holder.db.pragma("foreign_keys = ON");
  }
}

beforeEach(() => {
  holder.db = new Database(":memory:");
  runMigrations(holder.db);
  holder.db.pragma("foreign_keys = ON");
  workspaceId = createWorkspace("DI matrix").id;
  expenseCategory = ensureCategory(workspaceId, "DI Food", "circle-dot", "expense").id;
  incomeCategory = ensureCategory(workspaceId, "DI Salary", "circle-dot", "income").id;
  syncRunId = Number(
    holder.db
      .prepare(
        "INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date) VALUES (?, 'leumi', datetime('now'), 'completed', '2026-01-01')",
      )
      .run(workspaceId).lastInsertRowid,
  );
  bankAccountId = Number(
    holder.db
      .prepare(
        "INSERT INTO accounts (workspace_id, provider, kind, number, label) VALUES (?, 'leumi', 'bank', 'A1', 'Main')",
      )
      .run(workspaceId).lastInsertRowid,
  );
});

describe("DI-01 data-integrity scenario matrix", () => {
  it("detects a duplicate dedup_hash group", async () => {
    insertTxn({ dedupHash: "duplicate-hash", dedupSequence: 0 });
    insertTxn({ dedupHash: "duplicate-hash", dedupSequence: 1 });

    expect((await checkIntegrity(client, workspaceId)).duplicateGroups).toBe(1);
  });

  it("keeps duplicate rows for human review instead of silently merging them", async () => {
    insertTxn({ dedupHash: "duplicate-hash", dedupSequence: 0 });
    insertTxn({ dedupHash: "duplicate-hash", dedupSequence: 1 });

    await repairIntegrity(client, workspaceId);

    const remaining = holder.db
      .prepare("SELECT COUNT(*) AS n FROM transactions WHERE dedup_hash = 'duplicate-hash'")
      .get() as { n: number };
    expect(remaining.n).toBe(2);
  });

  it("flags a split whose parts do not add up to the charged amount", async () => {
    const id = insertTxn({ charged: -10 });
    split(id, [{ categoryId: expenseCategory, cents: 500 }]);

    expect((await checkIntegrity(client, workspaceId)).splitSumMismatches).toBe(1);
  });

  it("accepts a split whose absolute parts add up to the charged amount", async () => {
    const id = insertTxn({ charged: -300 });
    split(id, [
      { categoryId: expenseCategory, cents: 10_000 },
      { categoryId: expenseCategory, cents: 20_000 },
    ]);

    const report = await checkIntegrity(client, workspaceId);
    expect(report.splitSumMismatches).toBe(0);
    expect(report.splitOnNonExpense).toBe(0);
  });

  it("flags a split attached to a non-expense row", async () => {
    const id = insertTxn({ charged: 100, kind: "income", flowType: "income" });
    split(id, [{ categoryId: incomeCategory, cents: 10_000 }]);

    expect((await checkIntegrity(client, workspaceId)).splitOnNonExpense).toBe(1);
  });

  it("flags an automatic category whose kind contradicts the transaction", async () => {
    const id = insertTxn({
      charged: 100,
      kind: "income",
      flowType: "income",
      categoryId: expenseCategory,
    });
    holder.db.prepare("UPDATE transactions SET category_origin = 'memory' WHERE id = ?").run(id);

    expect((await checkIntegrity(client, workspaceId)).categoryKindMismatches).toBe(1);
  });

  it("clears a wrong automatic category and sends the row to review", async () => {
    const id = insertTxn({
      charged: 100,
      kind: "income",
      flowType: "income",
      categoryId: expenseCategory,
    });
    holder.db.prepare("UPDATE transactions SET category_origin = 'memory' WHERE id = ?").run(id);

    const fixed = await repairIntegrity(client, workspaceId);
    const row = holder.db
      .prepare("SELECT category_id, needs_review FROM transactions WHERE id = ?")
      .get(id) as { category_id: number | null; needs_review: number };

    expect(fixed.categoryClears).toBe(1);
    expect(row.category_id).toBeNull();
    expect(row.needs_review).toBe(1);
  });

  it("never clears a category the household chose itself", async () => {
    const id = insertTxn({
      charged: 100,
      kind: "income",
      flowType: "income",
      categoryId: expenseCategory,
    });
    holder.db.prepare("UPDATE transactions SET category_origin = 'user' WHERE id = ?").run(id);

    const fixed = await repairIntegrity(client, workspaceId);
    const row = holder.db.prepare("SELECT category_id FROM transactions WHERE id = ?").get(id) as {
      category_id: number | null;
    };

    expect(fixed.categoryClears).toBe(0);
    expect(row.category_id).toBe(expenseCategory);
  });

  it("flags an account id that points at a different account number", async () => {
    insertTxn({ accountNumber: "A2", accountId: bankAccountId });

    expect((await checkIntegrity(client, workspaceId)).accountMismatches).toBe(1);
  });

  it("repairs a missing account id when exactly one account matches the number", async () => {
    const id = insertTxn({ accountNumber: "A1", accountId: null });

    const fixed = await repairIntegrity(client, workspaceId);
    const row = holder.db.prepare("SELECT account_id FROM transactions WHERE id = ?").get(id) as {
      account_id: number | null;
    };

    expect(fixed.accountIds).toBe(1);
    expect(row.account_id).toBe(bankAccountId);
  });

  it("does not guess an account id when two providers share the number", async () => {
    holder.db
      .prepare(
        "INSERT INTO accounts (workspace_id, provider, kind, number, label) VALUES (?, 'hapoalim', 'bank', 'A1', 'Second')",
      )
      .run(workspaceId);
    const id = insertTxn({ accountNumber: "A1", accountId: null });

    await repairIntegrity(client, workspaceId);
    const row = holder.db.prepare("SELECT account_id FROM transactions WHERE id = ?").get(id) as {
      account_id: number | null;
    };

    expect(row.account_id).toBeNull();
  });

  it("reports a foreign-key violation instead of trusting the app layer", async () => {
    withForeignKeysOff(() => {
      holder.db
        .prepare(
          `INSERT INTO transactions
             (workspace_id, account_number, date, processed_date, original_amount, original_currency,
              charged_amount, charged_currency, description, type, status, provider, sync_run_id,
              dedup_hash, dedup_sequence, kind, flow_type)
           VALUES (?, 'A1', '2026-12-01', '2026-12-01', -10, 'ILS', -10, 'ILS', 'Orphan', 'normal',
             'completed', 'leumi', 999999, 'orphan-fk', 0, 'expense', 'expense')`,
        )
        .run(workspaceId);
    });

    expect((await checkIntegrity(client, workspaceId)).foreignKeyViolations).toBeGreaterThan(0);
  });

  it("reports an import row whose transaction no longer exists", async () => {
    const batchId = Number(
      holder.db
        .prepare(
          "INSERT INTO import_batches (workspace_id, origin, status) VALUES (?, 'upload', 'saved')",
        )
        .run(workspaceId).lastInsertRowid,
    );
    withForeignKeysOff(() => {
      holder.db
        .prepare(
          "INSERT INTO import_batch_rows (batch_id, transaction_id, row_index, status) VALUES (?, 999999, 0, 'added')",
        )
        .run(batchId);
    });

    expect((await checkIntegrity(client, workspaceId)).orphanImportRows).toBe(1);
  });

  it("reports an orphan job and removes it with its attempts on repair", async () => {
    withForeignKeysOff(() => {
      holder.db
        .prepare(
          "INSERT INTO jobs (id, workspace_id, type, lane) VALUES (777777, 999999, 'orphan.job', 'maintenance')",
        )
        .run();
      holder.db
        .prepare(
          "INSERT INTO job_attempts (job_id, attempt, started_at, status) VALUES (777777, 1, datetime('now'), 'failed')",
        )
        .run();
      holder.db
        .prepare(
          "INSERT INTO job_attempts (job_id, attempt, started_at, status) VALUES (888888, 1, datetime('now'), 'failed')",
        )
        .run();
    });

    expect((await checkIntegrity(client, workspaceId)).orphanJobs).toBe(1);
    const fixed = await repairIntegrity(client, workspaceId);
    expect(fixed.orphanJobs).toBe(1);
    expect(fixed.orphanAttempts).toBe(1);
  });

  it("reports a pending row older than the 14-day review window", async () => {
    insertTxn({ status: "pending", date: "2026-01-01" });

    expect((await checkIntegrity(client, workspaceId)).stalePending).toBe(1);
  });

  it("marks only the stale pending row for review", async () => {
    const stale = insertTxn({ status: "pending", date: daysAgo(15) });
    const fresh = insertTxn({ status: "pending", date: daysAgo(1) });
    holder.db.prepare("UPDATE transactions SET needs_review = 0").run();

    await repairIntegrity(client, workspaceId);
    const rows = holder.db
      .prepare("SELECT id, needs_review FROM transactions WHERE id IN (?, ?)")
      .all(stale, fresh) as { id: number; needs_review: number }[];

    expect(rows.find((row) => row.id === stale)?.needs_review).toBe(1);
    expect(rows.find((row) => row.id === fresh)?.needs_review).toBe(0);
  });

  it("reports balance drift", async () => {
    holder.db
      .prepare(
        "INSERT INTO account_balances (workspace_id, provider, account_number, balance, account_id, source, as_of, drift) VALUES (?, 'leumi', 'A1', 100, ?, 'sync', '2026-12-01', 5)",
      )
      .run(workspaceId, bankAccountId);

    expect((await checkIntegrity(client, workspaceId)).balanceDrift).toBe(1);
  });

  it("keeps a newer balance when an older sync arrives", async () => {
    const pg = await createPgBalanceAccount();
    await upsertAccountBalance({
      workspaceId: pg.workspaceId,
      accountId: pg.accountId,
      provider: "leumi",
      accountNumber: "A1",
      balance: 50,
      source: "sync",
      asOf: "2026-11-01",
    });
    await upsertAccountBalance({
      workspaceId: pg.workspaceId,
      accountId: pg.accountId,
      provider: "leumi",
      accountNumber: "A1",
      balance: 100,
      source: "sync",
      asOf: "2026-12-01",
    });
    await upsertAccountBalance({
      workspaceId: pg.workspaceId,
      accountId: pg.accountId,
      provider: "leumi",
      accountNumber: "A1",
      balance: 10,
      source: "file",
      asOf: "2026-10-01",
    });

    const balance = await getAccountBalance(pg.workspaceId, pg.accountId);
    expect(balance?.balance).toBe(100);
    expect(balance?.asOf).toBe("2026-12-01");
  });

  it("accepts a newer balance and moves the as-of date forward", async () => {
    const pg = await createPgBalanceAccount();
    await upsertAccountBalance({
      workspaceId: pg.workspaceId,
      accountId: pg.accountId,
      provider: "leumi",
      accountNumber: "A1",
      balance: 100,
      source: "sync",
      asOf: "2026-11-01",
    });
    await upsertAccountBalance({
      workspaceId: pg.workspaceId,
      accountId: pg.accountId,
      provider: "leumi",
      accountNumber: "A1",
      balance: 120,
      source: "sync",
      asOf: "2026-12-01",
    });

    const balance = await getAccountBalance(pg.workspaceId, pg.accountId);
    expect(balance?.balance).toBe(120);
    expect(balance?.asOf).toBe("2026-12-01");
  });

  it("excludes a soft-deleted row from spend and cash", () => {
    insertTxn({ charged: -100, deletedAt: "2026-12-02 10:00:00" });

    expect(spendBetween(workspaceId, "2026-12-01", "2026-12-31")).toBe(0);
    expect(cashBetween(workspaceId, "2026-12-01", "2026-12-31").spend).toBe(0);
  });

  it("excludes a foreign-currency row from the ILS totals", () => {
    insertTxn({ charged: -100, currency: "USD" });

    expect(spendBetween(workspaceId, "2026-12-01", "2026-12-31")).toBe(0);
    expect(cashBetween(workspaceId, "2026-12-01", "2026-12-31").spend).toBe(0);
  });

  it("applies the business share to personal spend", () => {
    insertTxn({ charged: -200, businessSharePct: 50 });

    expect(spendBetween(workspaceId, "2026-12-01", "2026-12-31")).toBe(100);
  });

  it("counts a linked refund as negative spend, never as income", () => {
    const purchase = insertTxn({ charged: -100 });
    insertTxn({
      charged: 30,
      kind: "expense",
      flowType: "refund",
      linkedTxnId: purchase,
    } as TxnOptions);

    const cash = cashBetween(workspaceId, "2026-12-01", "2026-12-31");
    expect(spendBetween(workspaceId, "2026-12-01", "2026-12-31")).toBe(70);
    expect(cash.income).toBe(0);
    expect(cash.spend).toBe(70);
  });

  it("keeps internal transfers neutral in cash and out of spend", () => {
    insertTxn({ charged: -100, kind: "transfer", flowType: "transfer_internal" });
    insertTxn({ charged: 100, kind: "transfer", flowType: "transfer_internal" });

    const cash = cashBetween(workspaceId, "2026-12-01", "2026-12-31");
    expect(cash.income).toBe(0);
    expect(cash.spend).toBe(0);
    expect(cash.net).toBe(0);
    expect(spendBetween(workspaceId, "2026-12-01", "2026-12-31")).toBe(0);
  });

  it("keeps the split total equal to the stored transaction total", async () => {
    const id = insertTxn({ charged: -300 });
    split(id, [
      { categoryId: expenseCategory, cents: 10_000 },
      { categoryId: expenseCategory, cents: 20_000 },
    ]);

    const report = await checkIntegrity(client, workspaceId);
    expect(spendBetween(workspaceId, "2026-12-01", "2026-12-31")).toBe(300);
    expect(report.transactionTotal).toBe(-300);
    expect(report.viewTotal).toBe(-300);
    expect(report.viewDifference).toBe(0);
  });

  it("never counts income as spend", () => {
    insertTxn({ charged: 100, kind: "income", flowType: "income", categoryId: incomeCategory });

    expect(spendBetween(workspaceId, "2026-12-01", "2026-12-31")).toBe(0);
    expect(cashBetween(workspaceId, "2026-12-01", "2026-12-31").income).toBe(100);
  });

  it("keeps flow totals equal after refunds, transfers, pending, excluded and deleted rows", async () => {
    const purchase = insertTxn({ charged: -100 });
    insertTxn({
      charged: 30,
      kind: "expense",
      flowType: "refund",
      linkedTxnId: purchase,
    } as TxnOptions);
    insertTxn({ charged: -50, kind: "transfer", flowType: "transfer_internal" });
    insertTxn({ charged: 50, kind: "transfer", flowType: "transfer_internal" });
    insertTxn({ charged: -200, kind: "expense", flowType: "investment" });
    insertTxn({ charged: -40, status: "pending" });
    insertTxn({ charged: -70, isExcluded: 1 });
    insertTxn({ charged: -10, deletedAt: "2026-12-02 10:00:00" });

    expect((await checkIntegrity(client, workspaceId)).flowTotalsMatch).toBe(true);
  });

  it("detects a split that makes the expanded view disagree with the stored total", async () => {
    const id = insertTxn({ charged: -300 });
    split(id, [
      { categoryId: expenseCategory, cents: 10_000 },
      { categoryId: expenseCategory, cents: 10_000 },
    ]);

    const report = await checkIntegrity(client, workspaceId);
    expect(report.splitSumMismatches).toBe(1);
    expect(report.viewDifference).toBe(100);
    expect(report.ok).toBe(false);
  });

  it("applies the business share inside a split", () => {
    const id = insertTxn({ charged: -300, businessSharePct: 50 });
    split(id, [
      { categoryId: expenseCategory, cents: 10_000 },
      { categoryId: expenseCategory, cents: 20_000 },
    ]);

    expect(spendBetween(workspaceId, "2026-12-01", "2026-12-31")).toBe(150);
  });

  it("recomputes flow type when an edited refund returns to income", () => {
    const purchase = insertTxn({ charged: -100 });
    const refund = insertTxn({
      charged: 30,
      kind: "expense",
      flowType: "refund",
      linkedTxnId: purchase,
    } as TxnOptions);

    holder.db
      .prepare("UPDATE transactions SET kind = 'income', charged_amount = 30 WHERE id = ?")
      .run(refund);

    const row = holder.db
      .prepare("SELECT flow_type FROM transactions WHERE id = ?")
      .get(refund) as {
      flow_type: string;
    };
    expect(row.flow_type).toBe("income");
    expect(spendBetween(workspaceId, "2026-12-01", "2026-12-31")).toBe(100);
    expect(cashBetween(workspaceId, "2026-12-01", "2026-12-31").income).toBe(30);
  });
});
