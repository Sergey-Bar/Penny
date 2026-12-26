import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import {
  buildReportPack,
  deleteReportView,
  listReportViews,
  saveReportView,
} from "@/server/finance/report-pack";
import { setWorkspaceSetting } from "@penny/db";

let testDb: TestDatabase;
let runId = 0;
const ws = 1;

beforeAll(async () => {
  testDb = await createTestDatabase("penny_report_pack");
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
    "DELETE FROM tax_sales WHERE workspace_id = $1",
    "DELETE FROM tax_dividends WHERE workspace_id = $1",
    "DELETE FROM tax_lots WHERE workspace_id = $1",
    "DELETE FROM transaction_tags WHERE workspace_id = $1",
    "DELETE FROM transactions WHERE workspace_id = $1",
    "DELETE FROM asset_snapshots WHERE asset_id IN (SELECT id FROM assets WHERE workspace_id = $1)",
    "DELETE FROM assets WHERE workspace_id = $1",
    "DELETE FROM budgets WHERE workspace_id = $1",
    "DELETE FROM categories WHERE workspace_id = $1",
    "DELETE FROM goals WHERE workspace_id = $1",
    "DELETE FROM insurance_policies WHERE workspace_id = $1",
  ]) {
    await testDb.owner.query(sql, [ws]);
  }
  await testDb.owner.query(
    "DELETE FROM workspace_settings WHERE workspace_id = $1 AND key = 'report_pack_views'",
    [ws],
  );
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  await stopSharedPostgres();
});

async function seedReportData(): Promise<void> {
  const category = await testDb.owner.get<{ id: string }>(
    `INSERT INTO categories (workspace_id, name, color, kind)
     VALUES ($1, 'Groceries', '#000000', 'expense') RETURNING id::text AS id`,
    [ws],
  );
  await testDb.owner.query(
    "INSERT INTO budgets (workspace_id, category_id, monthly_amount) VALUES ($1, $2, 300)",
    [ws, Number(category?.id)],
  );
  const addTxn = (
    date: string,
    amount: number,
    kind: "income" | "expense",
    flowType: string,
    hash: string,
    categoryId: number | null = null,
  ) =>
    testDb.owner.query(
      `INSERT INTO transactions
         (workspace_id, account_number, date, processed_date, original_amount, original_currency,
          charged_amount, charged_currency, description, type, status, provider, sync_run_id,
          dedup_hash, kind, flow_type, category_id)
       VALUES ($1, 'A1', $2::date, $2::date, $3, 'ILS', $3, 'ILS', 'x', 'normal', 'completed',
         'manual', $4, $5, $6, $7, $8)`,
      [ws, date, amount, runId, hash, kind, flowType, categoryId],
    );
  await addTxn("2026-11-05", 1000, "income", "income", "rp-income");
  await addTxn("2026-11-10", -200, "expense", "expense", "rp-expense", Number(category?.id));

  const asset = await testDb.owner.get<{ id: string }>(
    `INSERT INTO assets (workspace_id, name, type, currency, manual_value)
     VALUES ($1, 'Fund', 'pension', 'ILS', 5000) RETURNING id::text AS id`,
    [ws],
  );
  await testDb.owner.query(
    `INSERT INTO assets (workspace_id, name, type, currency, symbol, quantity, manual_value)
     VALUES ($1, 'Portfolio', 'stock', 'ILS', 'AAA', 1, 1000)`,
    [ws],
  );
  await testDb.owner.query(
    "INSERT INTO asset_snapshots (asset_id, date, value_ils) VALUES ($1, '2026-11-15', 5000)",
    [Number(asset?.id)],
  );

  const lot = await testDb.owner.get<{ id: string }>(
    `INSERT INTO tax_lots (workspace_id, name, symbol, acquired_at, quantity, cost_ils)
     VALUES ($1, 'Acme', 'ACME', '2024-01-10', 10, 1000) RETURNING id::text AS id`,
    [ws],
  );
  await testDb.owner.query(
    `INSERT INTO tax_sales (workspace_id, lot_id, sold_at, quantity, proceeds_ils)
     VALUES ($1, $2, '2026-02-01', 10, 1500)`,
    [ws, Number(lot?.id)],
  );
  await testDb.owner.query(
    `INSERT INTO tax_dividends (workspace_id, name, paid_at, gross_ils)
     VALUES ($1, 'Acme', '2026-03-01', 80), ($1, 'Acme', '2025-03-01', 999)`,
    [ws],
  );
  await testDb.owner.query(
    `INSERT INTO goals (workspace_id, name, target_amount, target_date, saved_amount)
     VALUES ($1, 'Trip', 1000, '2026-12-31', 100)`,
    [ws],
  );
  await testDb.owner.query(
    `INSERT INTO insurance_policies (workspace_id, name, kind, provider, monthly_premium)
     VALUES ($1, 'Health', 'health', 'Harel', 120)`,
    [ws],
  );
}

describe("report pack service", () => {
  it("reports gains and dividends of the report year", async () => {
    await seedReportData();
    const pack = await buildReportPack(ws, {
      from: "2026-01-01",
      to: "2026-12-31",
      sections: ["tax"],
    });
    expect(pack.sections[0].rows).toEqual([
      ["realized_gains", 500],
      ["dividends", 80],
    ]);
  });

  it("builds every section, and falls back when the request is not usable", async () => {
    await seedReportData();
    const full = await buildReportPack(ws, {
      from: "x",
      to: "y",
      sections: ["nope"],
      locale: "en",
    });
    expect(full.sections).toHaveLength(8);
    expect(full.from).toMatch(/^\d{4}-01-01$/);
    expect(full.locale).toBe("en");
    expect(full.sections.find((s) => s.id === "pension")?.rows).toEqual([
      ["Fund", "", 5000, "ILS"],
    ]);
    expect(full.sections.find((s) => s.id === "insurance")?.rows).toEqual([
      ["Health", "health", "Harel", 120],
    ]);
    expect(full.sections.find((s) => s.id === "goals")?.rows).toEqual([
      ["Trip", 1000, 100, "2026-12-31"],
    ]);
    expect((await buildReportPack(ws, { from: "2026-05-01", to: "2026-04-01" })).to).toBe(
      "2026-05-01",
    );
    const month = { from: "2026-11-01", to: "2026-11-30", sections: ["budget"] };
    const budget = (await buildReportPack(ws, month)).sections[0];
    expect(budget.rows).toEqual([["Groceries", "2026-11", 300, -200]]);
    const cashflow = (
      await buildReportPack(ws, {
        from: "2026-11-01",
        to: "2026-11-30",
        sections: ["cashflow"],
      })
    ).sections[0];
    expect(cashflow.rows).toEqual([
      ["expense", "expense", 1, -200],
      ["income", "income", 1, 1000],
    ]);
  });

  it("saves, replaces and deletes views, and survives a damaged setting", async () => {
    const year = { from: "2026-01-01", to: "2026-12-31" };
    const view = { id: "a", name: "Annual", ...year, sections: ["tax"] };
    expect(await listReportViews(ws)).toEqual([]);
    await saveReportView(ws, view);
    await saveReportView(ws, { ...view, name: "Renamed" });
    expect((await listReportViews(ws)).map((v) => v.name)).toEqual(["Renamed"]);
    await expect(saveReportView(ws, { id: "b" })).rejects.toThrow("Invalid report view");
    expect(await deleteReportView(ws, "missing")).toBe(false);
    expect(await deleteReportView(ws, "a")).toBe(true);
    for (const bad of ["{not json", "{}"]) {
      await setWorkspaceSetting(testDb.owner, String(ws), "report_pack_views", bad);
      expect(await listReportViews(ws)).toEqual([]);
    }
  });
});
