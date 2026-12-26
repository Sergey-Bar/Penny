import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type Database from "better-sqlite3";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-v3-reports-"));

import { israelToday } from "@penny/core/dates";
import {
  createPgClient,
  getNetWorthReport,
  getOverdraft,
  getPivot,
  runPostgresMigrations,
  type SqlClient,
} from "../../packages/db/src";
import { etlAll } from "../../tools/legacy-sqlite-import/etl";
import { createDatabase, dropDatabase, startTestPostgres, type TestPostgres } from "./pg-container";

let postgres: TestPostgres;
let dbName = "";
let client: SqlClient;
let sqlite: Database.Database;
let ws = 0;

const request = (url: string) =>
  new Request(`http://localhost${url}`, {
    headers: { host: "localhost", "x-workspace-id": String(ws) },
  });

function addTxn(
  runId: number,
  input: {
    date: string;
    description: string;
    amount: number;
    kind: "expense" | "income";
    categoryName?: string;
    hash: string;
  },
): void {
  const categoryId = input.categoryName
    ? ((
        sqlite
          .prepare("SELECT id FROM categories WHERE workspace_id = ? AND name = ? LIMIT 1")
          .get(ws, input.categoryName) as { id: number }
      )?.id ?? null)
    : null;
  sqlite
    .prepare(
      `INSERT INTO transactions
         (workspace_id, account_number, date, processed_date, original_amount, original_currency,
          charged_amount, charged_currency, description, type, status, provider, sync_run_id,
          dedup_hash, kind, category_id)
       VALUES (?, '1001', ?, ?, ?, 'ILS', ?, 'ILS', ?, 'normal', 'completed', 'leumi', ?, ?, ?, ?)`,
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
      categoryId,
    );
}

async function seed(): Promise<void> {
  const { createWorkspace } = await import("@/server/db/queries/workspaces");
  ws = createWorkspace("Reports v3").id;
  const runId = Number(
    sqlite
      .prepare(
        `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
         VALUES (?, 'leumi', '2026-01-01', 'completed', '2026-01-01')`,
      )
      .run(ws).lastInsertRowid,
  );
  addTxn(runId, {
    date: "2026-01-10",
    description: "January shop",
    amount: -200,
    kind: "expense",
    categoryName: "Groceries",
    hash: "rep-1",
  });
  addTxn(runId, {
    date: "2026-02-10",
    description: "February shop",
    amount: -100,
    kind: "expense",
    categoryName: "Groceries",
    hash: "rep-2",
  });
  addTxn(runId, {
    date: "2026-02-12",
    description: "ריבית על יתרת חובה",
    amount: -50,
    kind: "expense",
    categoryName: "Groceries",
    hash: "rep-3",
  });
  addTxn(runId, {
    date: "2026-02-15",
    description: "Salary",
    amount: 1000,
    kind: "income",
    hash: "rep-4",
  });
  sqlite
    .prepare(
      "INSERT INTO account_balances (workspace_id, provider, account_number, balance) VALUES (?, 'leumi', '1001', 500)",
    )
    .run(ws);
  sqlite
    .prepare(
      "INSERT INTO net_worth_daily (workspace_id, date, net_worth) VALUES (?, '2026-01-31', 1000), (?, '2026-02-28', 1200)",
    )
    .run(ws, ws);
  sqlite
    .prepare(
      "INSERT INTO net_worth_manual (workspace_id, date, net_worth) VALUES (?, '2025-12-31', 900)",
    )
    .run(ws);
}

describe("v3 report parity", () => {
  beforeAll(async () => {
    postgres = await startTestPostgres();
    dbName = `penny_v3_reports_${Date.now()}`;
    const url = await createDatabase(postgres.adminUrl, dbName);
    process.env.PENNY_DATABASE_URL = url;
    delete process.env.PENNY_DATABASE_APP_URL;
    client = createPgClient({ connectionString: url, max: 4 });
    await runPostgresMigrations(client);
    sqlite = (await import("@/server/db")).getDb();
    await seed();
    await etlAll(client, sqlite, { source: "sqlite:reports-fixture" });
  });

  afterAll(async () => {
    const { closeV3Databases } = await import("@/server/v3/db");
    await closeV3Databases();
    delete process.env.PENNY_DATABASE_URL;
    await client?.close();
    if (postgres && dbName) await dropDatabase(postgres.adminUrl, dbName);
    await postgres?.stop();
    sqlite?.close();
  });

  it("matches the legacy pivot", async () => {
    const { GET } = await import("@/app/api/pivot/route");
    const legacy = await (await GET(request("/api/pivot?months=6"))).json();
    expect(await getPivot(client, String(ws), 6)).toEqual(legacy);
  });

  it("matches the legacy net-worth drivers", async () => {
    const { GET } = await import("@/app/api/reports/net-worth-drivers/route");
    const legacy = await (await GET(request("/api/reports/net-worth-drivers?months=12"))).json();
    expect(await getNetWorthReport(client, String(ws), israelToday(), 12)).toEqual(legacy);
  });

  it("matches the legacy overdraft cost and balance", async () => {
    const { GET } = await import("@/app/api/overdraft/route");
    const legacy = await (await GET(request("/api/overdraft"))).json();
    expect(await getOverdraft(client, String(ws), israelToday())).toEqual(legacy);
    expect(legacy.yearlyInterest).toBe(50);
    expect(legacy.balance).toBe(500);
  });

  it("stays empty for another workspace", async () => {
    expect(await getPivot(client, "999999", 6)).toEqual({ months: expect.any(Array), rows: [] });
    expect(await getNetWorthReport(client, "999999", israelToday(), 12)).toEqual({
      history: [],
      drivers: [],
    });
    expect(await getOverdraft(client, "999999", israelToday())).toEqual({
      yearlyInterest: 0,
      monthsInOverdraft: 0,
      balance: null,
    });
  });
});
