import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

/**
 * DI-01: the data-integrity scenario matrix on PostgreSQL. Every scenario is a household-sized
 * transaction shape that has caused, or could cause, a wrong number. The suite runs against the
 * real migration schema, and the `check:data-integrity` gate reads the vitest report to prove the
 * matrix still runs.
 */

import { getAccountBalance, upsertAccountBalance } from "@/server/db/queries/accounts";
import { cashBetween, spendBetween } from "@/server/finance/facts";
import { checkIntegrity, repairIntegrity } from "@/server/finance/integrity";
import { requireV3Database } from "@/server/v3/db";

const workspaceId = 1;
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
  await client.query(
    "INSERT INTO workspaces (id, name, slug) VALUES (1, 'DI matrix', 'di-matrix')",
  );
  await client.query("SELECT setval('workspaces_id_seq', 1, true)");
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await testDb?.close();
  await stopSharedPostgres();
});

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
  isExcluded?: boolean;
  deletedAt?: string | null;
  linkedTxnId?: number | null;
  currency?: string;
  description?: string;
  provider?: string;
};

async function insertTxn(options: TxnOptions = {}): Promise<number> {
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
  const row = await client.get<{ id: number }>(
    `INSERT INTO transactions
       (workspace_id, account_number, date, processed_date, original_amount, original_currency,
        charged_amount, charged_currency, description, type, status, provider, sync_run_id,
        dedup_hash, dedup_sequence, kind, flow_type, category_id, category_source,
        category_origin, is_excluded, deleted_at, business_share_pct, account_id, linked_txn_id)
     VALUES ($1, $2, $3, $3, $4, $5, $4, $5, $6, 'normal', $7, $8, $9, $10, $11, $12, $13, $14,
             $15, 'none', $16, $17, $18, $19, $20)
     RETURNING id::int AS id`,
    [
      workspaceId,
      options.accountNumber ?? "A1",
      date,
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
      options.isExcluded ?? false,
      options.deletedAt ?? null,
      options.businessSharePct ?? 0,
      options.accountId === undefined ? bankAccountId : options.accountId,
      options.linkedTxnId ?? null,
    ],
  );
  return row!.id;
}

async function split(
  txnId: number,
  parts: { categoryId: number | null; cents: number }[],
): Promise<void> {
  for (const [index, part] of parts.entries()) {
    await client.query(
      "INSERT INTO transaction_allocations (transaction_id, position, category_id, amount_cents) VALUES ($1, $2, $3, $4)",
      [txnId, index, part.categoryId, part.cents],
    );
  }
}

async function withForeignKeysOff(fn: (tx: import("@penny/db").SqlClient) => Promise<void>) {
  await client.transaction(async (tx) => {
    await tx.query("SET LOCAL session_replication_role = replica");
    await fn(tx);
  });
}

beforeEach(async () => {
  await client.query(
    `TRUNCATE transaction_allocations, transactions, import_batches, import_batch_rows,
              job_attempts, jobs, account_balances, accounts, sync_runs, categories
     RESTART IDENTITY CASCADE`,
  );
  expenseCategory = Number(
    (await client.get<{ id: number }>(
      `INSERT INTO categories (workspace_id, name, color, kind)
         VALUES (1, 'DI Food', '#fff', 'expense') RETURNING id::int AS id`,
    ))!.id,
  );
  incomeCategory = Number(
    (await client.get<{ id: number }>(
      `INSERT INTO categories (workspace_id, name, color, kind)
         VALUES (1, 'DI Salary', '#fff', 'income') RETURNING id::int AS id`,
    ))!.id,
  );
  syncRunId = Number(
    (await client.get<{ id: number }>(
      `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
         VALUES (1, 'leumi', now(), 'completed', '2026-01-01') RETURNING id::int AS id`,
    ))!.id,
  );
  bankAccountId = Number(
    (await client.get<{ id: number }>(
      `INSERT INTO accounts (workspace_id, provider, kind, number, label)
         VALUES (1, 'leumi', 'bank', 'A1', 'Main') RETURNING id::int AS id`,
    ))!.id,
  );
});

describe("DI-01 data-integrity scenario matrix", () => {
  it("detects a duplicate dedup_hash group", async () => {
    await insertTxn({ dedupHash: "duplicate-hash", dedupSequence: 0 });
    await insertTxn({ dedupHash: "duplicate-hash", dedupSequence: 1 });

    expect((await checkIntegrity(client, workspaceId)).duplicateGroups).toBe(1);
  });

  it("keeps duplicate rows for human review instead of silently merging them", async () => {
    await insertTxn({ dedupHash: "duplicate-hash", dedupSequence: 0 });
    await insertTxn({ dedupHash: "duplicate-hash", dedupSequence: 1 });

    await repairIntegrity(client, workspaceId);

    const remaining = await client.get<{ n: number }>(
      "SELECT COUNT(*)::int AS n FROM transactions WHERE dedup_hash = 'duplicate-hash'",
    );
    expect(remaining?.n).toBe(2);
  });

  it("flags a split whose parts do not add up to the charged amount", async () => {
    const id = await insertTxn({ charged: -10 });
    await split(id, [{ categoryId: expenseCategory, cents: 500 }]);

    expect((await checkIntegrity(client, workspaceId)).splitSumMismatches).toBe(1);
  });

  it("accepts a split whose absolute parts add up to the charged amount", async () => {
    const id = await insertTxn({ charged: -300 });
    await split(id, [
      { categoryId: expenseCategory, cents: 10_000 },
      { categoryId: expenseCategory, cents: 20_000 },
    ]);

    const report = await checkIntegrity(client, workspaceId);
    expect(report.splitSumMismatches).toBe(0);
    expect(report.splitOnNonExpense).toBe(0);
  });

  it("flags a split attached to a non-expense row", async () => {
    const id = await insertTxn({ charged: 100, kind: "income", flowType: "income" });
    await split(id, [{ categoryId: incomeCategory, cents: 10_000 }]);

    expect((await checkIntegrity(client, workspaceId)).splitOnNonExpense).toBe(1);
  });

  it("flags an automatic category whose kind contradicts the transaction", async () => {
    const id = await insertTxn({
      charged: 100,
      kind: "income",
      flowType: "income",
      categoryId: expenseCategory,
    });
    await client.query("UPDATE transactions SET category_origin = 'memory' WHERE id = $1", [id]);

    expect((await checkIntegrity(client, workspaceId)).categoryKindMismatches).toBe(1);
  });

  it("clears a wrong automatic category and sends the row to review", async () => {
    const id = await insertTxn({
      charged: 100,
      kind: "income",
      flowType: "income",
      categoryId: expenseCategory,
    });
    await client.query("UPDATE transactions SET category_origin = 'memory' WHERE id = $1", [id]);

    const fixed = await repairIntegrity(client, workspaceId);
    const row = await client.get<{ category_id: number | null; needs_review: boolean }>(
      "SELECT category_id::int AS category_id, needs_review FROM transactions WHERE id = $1",
      [id],
    );

    expect(fixed.categoryClears).toBe(1);
    expect(row?.category_id).toBeNull();
    expect(row?.needs_review).toBe(true);
  });

  it("never clears a category the household chose itself", async () => {
    const id = await insertTxn({
      charged: 100,
      kind: "income",
      flowType: "income",
      categoryId: expenseCategory,
    });
    await client.query("UPDATE transactions SET category_origin = 'user' WHERE id = $1", [id]);

    const fixed = await repairIntegrity(client, workspaceId);
    const row = await client.get<{ category_id: number | null }>(
      "SELECT category_id::int AS category_id FROM transactions WHERE id = $1",
      [id],
    );

    expect(fixed.categoryClears).toBe(0);
    expect(row?.category_id).toBe(expenseCategory);
  });

  it("flags an account id that points at a different account number", async () => {
    await insertTxn({ accountNumber: "A2", accountId: bankAccountId });

    expect((await checkIntegrity(client, workspaceId)).accountMismatches).toBe(1);
  });

  it("repairs a missing account id when exactly one account matches the number", async () => {
    const id = await insertTxn({ accountNumber: "A1", accountId: null });

    const fixed = await repairIntegrity(client, workspaceId);
    const row = await client.get<{ account_id: number | null }>(
      "SELECT account_id::int AS account_id FROM transactions WHERE id = $1",
      [id],
    );

    expect(fixed.accountIds).toBe(1);
    expect(row?.account_id).toBe(bankAccountId);
  });

  it("does not guess an account id when two providers share the number", async () => {
    await client.query(
      "INSERT INTO accounts (workspace_id, provider, kind, number, label) VALUES (1, 'hapoalim', 'bank', 'A1', 'Second')",
    );
    const id = await insertTxn({ accountNumber: "A1", accountId: null });

    await repairIntegrity(client, workspaceId);
    const row = await client.get<{ account_id: number | null }>(
      "SELECT account_id::int AS account_id FROM transactions WHERE id = $1",
      [id],
    );

    expect(row?.account_id).toBeNull();
  });

  it("cannot bypass a foreign key from a direct transaction insert", async () => {
    await expect(
      client.query(
        `INSERT INTO transactions
           (workspace_id, account_number, date, processed_date, original_amount, original_currency,
            charged_amount, charged_currency, description, type, status, provider, sync_run_id,
            dedup_hash, dedup_sequence, kind, flow_type)
         VALUES ($1, 'A1', '2026-12-01', '2026-12-01', -10, 'ILS', -10, 'ILS', 'Orphan', 'normal',
           'completed', 'leumi', 999999, 'orphan-fk', 0, 'expense', 'expense')`,
        [workspaceId],
      ),
    ).rejects.toThrow();
    expect((await checkIntegrity(client, workspaceId)).foreignKeyViolations).toBe(0);
  });

  it("reports an import row whose transaction no longer exists", async () => {
    await withForeignKeysOff(async (tx) => {
      const batch = await tx.get<{ id: number }>(
        "INSERT INTO import_batches (workspace_id, origin, status) VALUES ($1, 'upload', 'saved') RETURNING id::int AS id",
        [workspaceId],
      );
      await tx.query(
        "INSERT INTO import_batch_rows (batch_id, transaction_id, row_index, status) VALUES ($1, 999999, 0, 'added')",
        [batch!.id],
      );
    });

    expect((await checkIntegrity(client, workspaceId)).orphanImportRows).toBe(1);
  });

  it("reports an orphan job and removes it with its attempts on repair", async () => {
    await withForeignKeysOff(async (tx) => {
      await tx.query(
        "INSERT INTO jobs (workspace_id, type, lane) VALUES (999999, 'orphan.job', 'maintenance')",
      );
      const job = await tx.get<{ id: number }>(
        "SELECT id::int AS id FROM jobs WHERE workspace_id = 999999",
      );
      await tx.query(
        "INSERT INTO job_attempts (job_id, attempt, started_at, status) VALUES ($1, 1, now(), 'failed')",
        [job!.id],
      );
      await tx.query(
        "INSERT INTO job_attempts (job_id, attempt, started_at, status) VALUES (999999, 1, now(), 'failed')",
      );
    });

    expect((await checkIntegrity(client, workspaceId)).orphanJobs).toBe(1);
    const fixed = await repairIntegrity(client, workspaceId);
    expect(fixed.orphanJobs).toBe(1);
    expect(fixed.orphanAttempts).toBeGreaterThanOrEqual(1);
  });

  it("reports a pending row older than the 14-day review window", async () => {
    await insertTxn({ status: "pending", date: "2026-01-01" });

    expect((await checkIntegrity(client, workspaceId)).stalePending).toBe(1);
  });

  it("marks only the stale pending row for review", async () => {
    const stale = await insertTxn({ status: "pending", date: daysAgo(15) });
    const fresh = await insertTxn({ status: "pending", date: daysAgo(1) });
    await client.query("UPDATE transactions SET needs_review = false");

    await repairIntegrity(client, workspaceId);
    const rows = await client.all<{ id: number; needs_review: boolean }>(
      "SELECT id::int AS id, needs_review FROM transactions WHERE id = ANY($1::bigint[])",
      [[stale, fresh]],
    );

    expect(rows.find((row) => row.id === stale)?.needs_review).toBe(true);
    expect(rows.find((row) => row.id === fresh)?.needs_review).toBe(false);
  });

  it("reports balance drift", async () => {
    await client.query(
      `INSERT INTO account_balances (workspace_id, provider, account_number, balance, account_id, source, as_of, drift)
       VALUES (1, 'leumi', 'A1', 100, $1, 'sync', '2026-12-01', 5)`,
      [bankAccountId],
    );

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

  it("excludes a soft-deleted row from spend and cash", async () => {
    await insertTxn({ charged: -100, deletedAt: "2026-12-02 10:00:00" });

    expect(await spendBetween(client, workspaceId, "2026-12-01", "2026-12-31")).toBe(0);
    expect((await cashBetween(client, workspaceId, "2026-12-01", "2026-12-31")).spend).toBe(0);
  });

  it("excludes a foreign-currency row from the ILS totals", async () => {
    await insertTxn({ charged: -100, currency: "USD" });

    expect(await spendBetween(client, workspaceId, "2026-12-01", "2026-12-31")).toBe(0);
    expect((await cashBetween(client, workspaceId, "2026-12-01", "2026-12-31")).spend).toBe(0);
  });

  it("applies the business share to personal spend", async () => {
    await insertTxn({ charged: -200, businessSharePct: 50 });

    expect(await spendBetween(client, workspaceId, "2026-12-01", "2026-12-31")).toBe(100);
  });

  it("counts a linked refund as negative spend, never as income", async () => {
    const purchase = await insertTxn({ charged: -100 });
    await insertTxn({
      charged: 30,
      kind: "expense",
      flowType: "refund",
      linkedTxnId: purchase,
    });

    const cash = await cashBetween(client, workspaceId, "2026-12-01", "2026-12-31");
    expect(await spendBetween(client, workspaceId, "2026-12-01", "2026-12-31")).toBe(70);
    expect(cash.income).toBe(0);
    expect(cash.spend).toBe(70);
  });

  it("keeps internal transfers neutral in cash and out of spend", async () => {
    await insertTxn({ charged: -100, kind: "transfer", flowType: "transfer_internal" });
    await insertTxn({ charged: 100, kind: "transfer", flowType: "transfer_internal" });

    const cash = await cashBetween(client, workspaceId, "2026-12-01", "2026-12-31");
    expect(cash.income).toBe(0);
    expect(cash.spend).toBe(0);
    expect(cash.net).toBe(0);
    expect(await spendBetween(client, workspaceId, "2026-12-01", "2026-12-31")).toBe(0);
  });

  it("keeps the split total equal to the stored transaction total", async () => {
    const id = await insertTxn({ charged: -300 });
    await split(id, [
      { categoryId: expenseCategory, cents: 10_000 },
      { categoryId: expenseCategory, cents: 20_000 },
    ]);

    const report = await checkIntegrity(client, workspaceId);
    expect(await spendBetween(client, workspaceId, "2026-12-01", "2026-12-31")).toBe(300);
    expect(report.transactionTotal).toBe(-300);
    expect(report.viewTotal).toBe(-300);
    expect(report.viewDifference).toBe(0);
  });

  it("never counts income as spend", async () => {
    await insertTxn({
      charged: 100,
      kind: "income",
      flowType: "income",
      categoryId: incomeCategory,
    });

    expect(await spendBetween(client, workspaceId, "2026-12-01", "2026-12-31")).toBe(0);
    expect((await cashBetween(client, workspaceId, "2026-12-01", "2026-12-31")).income).toBe(100);
  });

  it("keeps flow totals equal after refunds, transfers, pending, excluded and deleted rows", async () => {
    const purchase = await insertTxn({ charged: -100 });
    await insertTxn({
      charged: 30,
      kind: "expense",
      flowType: "refund",
      linkedTxnId: purchase,
    });
    await insertTxn({ charged: -50, kind: "transfer", flowType: "transfer_internal" });
    await insertTxn({ charged: 50, kind: "transfer", flowType: "transfer_internal" });
    await insertTxn({ charged: -200, kind: "expense", flowType: "investment" });
    await insertTxn({ charged: -40, status: "pending" });
    await insertTxn({ charged: -70, isExcluded: true });
    await insertTxn({ charged: -10, deletedAt: "2026-12-02 10:00:00" });

    expect((await checkIntegrity(client, workspaceId)).flowTotalsMatch).toBe(true);
  });

  it("detects a split that makes the expanded view disagree with the stored total", async () => {
    const id = await insertTxn({ charged: -300 });
    await split(id, [
      { categoryId: expenseCategory, cents: 10_000 },
      { categoryId: expenseCategory, cents: 10_000 },
    ]);

    const report = await checkIntegrity(client, workspaceId);
    expect(report.splitSumMismatches).toBe(1);
    expect(report.viewDifference).toBe(100);
    expect(report.ok).toBe(false);
  });

  it("applies the business share inside a split", async () => {
    const id = await insertTxn({ charged: -300, businessSharePct: 50 });
    await split(id, [
      { categoryId: expenseCategory, cents: 10_000 },
      { categoryId: expenseCategory, cents: 20_000 },
    ]);

    expect(await spendBetween(client, workspaceId, "2026-12-01", "2026-12-31")).toBe(150);
  });

  it("recomputes flow type when an edited refund returns to income", async () => {
    const purchase = await insertTxn({ charged: -100 });
    const refund = await insertTxn({
      charged: 30,
      kind: "expense",
      flowType: "refund",
      linkedTxnId: purchase,
    });

    await client.query(
      "UPDATE transactions SET kind = 'income', charged_amount = 30 WHERE id = $1",
      [refund],
    );

    const row = await client.get<{ flow_type: string }>(
      "SELECT flow_type FROM transactions WHERE id = $1",
      [refund],
    );
    expect(row?.flow_type).toBe("income");
    expect(await spendBetween(client, workspaceId, "2026-12-01", "2026-12-31")).toBe(100);
    expect((await cashBetween(client, workspaceId, "2026-12-01", "2026-12-31")).income).toBe(30);
  });
});
