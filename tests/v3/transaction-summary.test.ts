import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type Database from "better-sqlite3";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-v3-txn-summary-"));

import {
  createPgClient,
  getMerchantRows,
  getTransactionsSummary,
  runPostgresMigrations,
  type SqlClient,
} from "../../packages/db/src";
import { etlAll } from "../../tools/legacy-sqlite-import/etl";
import { createDatabase, dropDatabase, startTestPostgres, type TestPostgres } from "./pg-container";

let postgres: TestPostgres;
let dbName = "";
let client: SqlClient;
let sqlite: Database.Database;
let legacy: typeof import("@/server/db/queries/transactions");
let ws = 0;

function addTxn(
  runId: number,
  input: {
    date: string;
    description: string;
    amount: number;
    kind: "expense" | "income";
    categoryId?: number | null;
    needsReview?: boolean;
    hash: string;
  },
): number {
  return Number(
    sqlite
      .prepare(
        `INSERT INTO transactions
           (workspace_id, account_number, date, processed_date, original_amount, original_currency,
            charged_amount, charged_currency, description, type, status, provider, sync_run_id,
            dedup_hash, kind, category_id, needs_review)
         VALUES (?, '1001', ?, ?, ?, 'ILS', ?, 'ILS', ?, 'normal', 'completed', 'leumi', ?, ?, ?, ?, ?)`,
      )
      .run(
        ws,
        input.date,
        input.date,
        input.amount,
        input.amount,
        input.description,
        runId,
        input.hash,
        input.kind,
        input.categoryId ?? null,
        input.needsReview ? 1 : 0,
      ).lastInsertRowid,
  );
}

async function seed(): Promise<void> {
  const { createWorkspace } = await import("@/server/db/queries/workspaces");
  ws = createWorkspace("Txn summary v3").id;
  const runId = Number(
    sqlite
      .prepare(
        `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
         VALUES (?, 'leumi', '2026-01-01', 'completed', '2026-01-01')`,
      )
      .run(ws).lastInsertRowid,
  );
  const categoryId = Number(
    (
      sqlite
        .prepare("SELECT id FROM categories WHERE workspace_id = ? AND kind = 'expense' LIMIT 1")
        .get(ws) as { id: number }
    ).id,
  );
  const expense = addTxn(runId, {
    date: "2026-02-10",
    description: "Supermarket",
    amount: -100,
    kind: "expense",
    categoryId,
    hash: "sum-1",
  });
  addTxn(runId, {
    date: "2026-02-12",
    description: "Cafe",
    amount: -30,
    kind: "expense",
    categoryId,
    needsReview: true,
    hash: "sum-2",
  });
  addTxn(runId, {
    date: "2026-02-15",
    description: "Salary",
    amount: 1000,
    kind: "income",
    hash: "sum-3",
  });
  sqlite
    .prepare(
      "INSERT INTO transaction_allocations (transaction_id, position, category_id, amount_cents) VALUES (?, 0, ?, 10000)",
    )
    .run(expense, categoryId);
  sqlite
    .prepare(
      "INSERT INTO transaction_tags (workspace_id, transaction_id, tag) VALUES (?, ?, 'trip')",
    )
    .run(ws, expense);
}

type WithLargest = {
  income: { largest: object | null };
  expense: { largest: object | null };
};

const stripTimes = <T extends WithLargest>(summary: T) => ({
  ...summary,
  income: {
    ...summary.income,
    largest: summary.income.largest
      ? { ...summary.income.largest, createdAt: "", updatedAt: "" }
      : null,
  },
  expense: {
    ...summary.expense,
    largest: summary.expense.largest
      ? { ...summary.expense.largest, createdAt: "", updatedAt: "" }
      : null,
  },
});

describe("v3 transaction summary parity", () => {
  beforeAll(async () => {
    postgres = await startTestPostgres();
    dbName = `penny_v3_txn_summary_${Date.now()}`;
    const url = await createDatabase(postgres.adminUrl, dbName);
    client = createPgClient({ connectionString: url, max: 4 });
    await runPostgresMigrations(client);
    sqlite = (await import("@/server/db")).getDb();
    legacy = await import("@/server/db/queries/transactions");
    await seed();
    await etlAll(client, sqlite, { source: "sqlite:txn-summary-fixture" });
  });

  afterAll(async () => {
    await client?.close();
    if (postgres && dbName) await dropDatabase(postgres.adminUrl, dbName);
    await postgres?.stop();
    sqlite?.close();
  });

  it("matches the legacy transactions summary", async () => {
    const expected = legacy.getTransactionsSummary(ws, "2026-02-01", "2026-02-28");
    const actual = await getTransactionsSummary(client, String(ws), "2026-02-01", "2026-02-28");
    expect(stripTimes(actual)).toEqual(stripTimes(expected));
    expect(actual.income.total).toBe(1000);
    expect(actual.expense.total).toBe(130);
    expect(actual.pendingReviewCount).toBe(1);
    expect(actual.expense.largest?.allocations).toEqual([
      { categoryId: expect.any(Number), amount: 100 },
    ]);
    expect(actual.expense.largest?.tags).toEqual(["trip"]);
    expect(
      await getTransactionsSummary(client, String(ws), "2026-02-01", "2026-02-28", {
        credentialIds: [999],
      }),
    ).toEqual(
      legacy.getTransactionsSummary(ws, "2026-02-01", "2026-02-28", { credentialIds: [999] }),
    );
  });

  it("matches the legacy merchant rows", async () => {
    expect(await getMerchantRows(client, String(ws))).toEqual(legacy.getMerchantRows(ws));
    expect(await getMerchantRows(client, "999999")).toEqual([]);
    const empty = await getTransactionsSummary(client, "999999", "2026-02-01", "2026-02-28");
    expect(empty).toEqual({
      income: { total: 0, count: 0, largest: null },
      expense: { total: 0, count: 0, largest: null },
      net: 0,
      topMerchants: [],
      pendingReviewCount: 0,
    });
  });
});
