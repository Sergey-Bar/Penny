import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import { netWorthReport } from "@/server/db/queries/reports";

let testDb: TestDatabase;
let runId = 0;
const ws = 1;

async function insertAsset(name: string, liability = false): Promise<number> {
  const row = await testDb.owner.get<{ id: string }>(
    `INSERT INTO assets (workspace_id, name, type, currency, symbol, quantity, manual_value, is_liability)
     VALUES ($1, $2, $3, 'ILS', 'AAA', 1, 0, $4) RETURNING id::text AS id`,
    [ws, name, liability ? "mortgage" : "stock", liability],
  );
  return Number(row?.id ?? 0);
}

async function snap(assetId: number, date: string, value: number): Promise<void> {
  await testDb.owner.query(
    "INSERT INTO asset_snapshots (asset_id, date, value_ils) VALUES ($1, $2::date, $3)",
    [assetId, date, value],
  );
}

async function addTxn(
  kind: "income" | "expense",
  amount: number,
  date: string,
  hash: string,
): Promise<void> {
  await testDb.owner.query(
    `INSERT INTO transactions
       (workspace_id, account_number, date, processed_date, original_amount, original_currency,
        charged_amount, charged_currency, description, type, status, provider, sync_run_id,
        dedup_hash, kind, flow_type)
     VALUES ($1, 'A1', $2::date, $2::date, $3, 'ILS', $3, 'ILS', 'x', 'normal', 'completed',
       'manual', $4, $5, $6, $6)`,
    [ws, date, amount, runId, hash, kind],
  );
}

beforeAll(async () => {
  testDb = await createTestDatabase("penny_net_worth_report");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await testDb.owner.query("INSERT INTO workspaces (id, name, slug) VALUES ($1, 'Home', 'home')", [
    ws,
  ]);
  const run = await testDb.owner.get<{ id: string }>(
    `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
     VALUES ($1, 'manual', now(), 'completed', '2026-01-01') RETURNING id::text AS id`,
    [ws],
  );
  runId = Number(run?.id ?? 0);
});

beforeEach(async () => {
  for (const sql of [
    "DELETE FROM asset_snapshots WHERE asset_id IN (SELECT id FROM assets WHERE workspace_id = $1)",
    "DELETE FROM assets WHERE workspace_id = $1",
    "DELETE FROM transactions WHERE workspace_id = $1",
    "DELETE FROM net_worth_daily WHERE workspace_id = $1",
    "DELETE FROM net_worth_manual WHERE workspace_id = $1",
  ]) {
    await testDb.owner.query(sql, [ws]);
  }
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  await stopSharedPostgres();
});

describe("net worth report", () => {
  it("builds monthly net worth and saved-versus-market drivers", async () => {
    const asset = await insertAsset("Portfolio");
    await snap(asset, "2026-01-31", 1000);
    await snap(asset, "2026-02-28", 1200);
    await addTxn("income", 1000, "2026-02-01", "income-2026-02-01");
    await addTxn("expense", -200, "2026-02-02", "expense-2026-02-02");

    const report = await netWorthReport(ws, "2026-03-15", 3);
    expect(report.history.at(-1)).toEqual({ date: "2026-02-28", netWorth: 1200 });
    expect(report.drivers.at(-1)).toMatchObject({ month: "2026-02", change: 200, saved: 800 });
  });

  it("subtracts liabilities and carries an asset forward into a month with no snapshot", async () => {
    const home = await insertAsset("Home", false);
    const mortgage = await insertAsset("Mortgage", true);
    const savings = await insertAsset("Savings", false);
    await snap(home, "2026-01-31", 2_000_000);
    await snap(mortgage, "2026-01-31", 1_200_000);
    await snap(savings, "2026-02-28", 500);

    expect((await netWorthReport(ws, "2026-03-15", 3)).history).toEqual([
      { date: "2026-01-31", netWorth: 800_000 },
      { date: "2026-02-28", netWorth: 800_500 },
    ]);
  });

  it("honours the months argument instead of returning every snapshot ever recorded", async () => {
    const asset = await insertAsset("Old");
    await snap(asset, "2025-12-31", 100);
    await snap(asset, "2026-01-31", 200);
    await snap(asset, "2026-02-28", 300);

    expect((await netWorthReport(ws, "2026-03-15", 12)).history).toHaveLength(3);
    expect((await netWorthReport(ws, "2026-03-15", 3)).history).toEqual([
      { date: "2026-01-31", netWorth: 200 },
      { date: "2026-02-28", netWorth: 300 },
    ]);
    expect((await netWorthReport(ws, "2026-03-15", 3)).drivers).toHaveLength(1);
  });

  it("returns an empty report for a workspace with no assets", async () => {
    expect(await netWorthReport(ws, "2026-03-15", 3)).toEqual({ history: [], drivers: [] });
  });
});
