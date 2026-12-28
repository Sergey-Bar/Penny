import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import type { PeriodRange } from "@/lib/period";

// L3: overview aggregations. The reports divide spend by month, need/cost type and category
// roll-up, so the branches that matter are the fallbacks: an empty month, a row whose category
// is missing from the expense list, a null need/cost type, and a month offset.

let overview: typeof import("@/server/db/queries/overview");
let pg: TestDatabase;
const ws = 1;
const emptyWs = 2;
let parentId = 0;
let childId = 0;
let looseId = 0;
let ghostId = 0;

type Range = PeriodRange;

const current = {
  from: "2026-01-01",
  to: "2026-02-28",
  months: ["2026-01", "2026-02"],
} as unknown as Range;
const previous = {
  from: "2025-12-01",
  to: "2025-12-31",
  months: ["2025-12"],
} as unknown as Range;
const lastYear = {
  from: "2025-01-01",
  to: "2025-01-31",
  months: ["2025-01"],
} as unknown as Range;

beforeAll(async () => {
  pg = await createTestDatabase("penny_overview");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  overview = await import("@/server/db/queries/overview");
  await pg.owner.query(
    `INSERT INTO workspaces (id, name, slug)
     VALUES ($1, 'Overview', 'overview'), ($2, 'Overview empty', 'overview-empty')`,
    [ws, emptyWs],
  );
  const runId = (await pg.owner.get<{ id: number }>(
    `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
       VALUES ($1, 'leumi', '2026-01-01', 'completed', '2026-01-01') RETURNING id::int AS id`,
    [ws],
  ))!.id;

  const addCategory = async (name: string, kind: string, workspace = ws) =>
    (await pg.owner.get<{ id: number }>(
      "INSERT INTO categories (workspace_id, name, color, kind) VALUES ($1, $2, '#123456', $3) RETURNING id::int AS id",
      [workspace, name, kind],
    ))!.id;
  parentId = await addCategory("Overview Home", "expense");
  childId = await addCategory("Overview Electricity", "expense");
  looseId = await addCategory("Overview Loose", "expense");
  ghostId = await addCategory("Overview Ghost", "expense", emptyWs);

  await pg.owner.query(
    "UPDATE categories SET need_type = 'need', cost_type = 'fixed' WHERE id = $1",
    [parentId],
  );
  await pg.owner.query(
    "UPDATE categories SET parent_id = $1, need_type = 'need', cost_type = 'variable' WHERE id = $2",
    [parentId, childId],
  );
  await pg.owner.query(
    "UPDATE categories SET need_type = 'want', cost_type = 'unplanned' WHERE id = $1",
    [looseId],
  );
  await pg.owner.query(
    "UPDATE categories SET need_type = 'saving', cost_type = 'unplanned' WHERE id = $1",
    [ghostId],
  );
  await addCategory("Overview Unused", "expense");

  let sequence = 0;
  const addTxn = async (
    date: string,
    amount: number,
    kind: "income" | "expense",
    categoryId: number | null,
  ) => {
    await pg.owner.query(
      `INSERT INTO transactions
         (workspace_id, account_number, date, processed_date, original_amount, original_currency,
          charged_amount, charged_currency, description, type, status, provider, sync_run_id,
          dedup_hash, kind, category_id, flow_type)
       VALUES ($1, '1001', $2::date, $2::date, $3, 'ILS', $3, 'ILS', $4, 'normal', 'completed',
         'leumi', $5, $6, $7, $8, $7)`,
      [ws, date, amount, `overview-${sequence}`, runId, `overview-${sequence++}`, kind, categoryId],
    );
  };

  await addTxn("2026-01-05", 1000, "income", null);
  await addTxn("2026-01-10", -50, "expense", parentId);
  await addTxn("2026-01-15", -100, "expense", childId);
  await addTxn("2026-01-20", -10, "expense", looseId);
  await addTxn("2026-01-25", -30, "expense", null);
  await addTxn("2026-01-26", -20, "expense", ghostId);
  await addTxn("2026-02-05", -50, "expense", parentId);
  await addTxn("2025-12-10", -40, "expense", parentId);
  await addTxn("2025-01-10", -25, "expense", parentId);
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg?.close();
  await stopSharedPostgres();
});

describe("getPeriodTotals", () => {
  it("sums income and net spend and reports a savings rate when there is income", async () => {
    expect(await overview.getPeriodTotals(ws, current)).toEqual({
      income: 1000,
      expenses: 260,
      net: 740,
      savingsRate: 0.74,
    });
  });

  it("returns a null savings rate when a period has no income", async () => {
    expect(await overview.getPeriodTotals(emptyWs, current)).toEqual({
      income: 0,
      expenses: 0,
      net: 0,
      savingsRate: null,
    });
  });
});

describe("getMonthlyFlow", () => {
  it("fills a month with no rows and keeps income and expenses apart", async () => {
    const rows = await overview.getMonthlyFlow(ws, {
      from: "2025-12-01",
      to: "2026-02-28",
      months: ["2025-12", "2026-01", "2026-02", "2026-03"],
    } as unknown as Range);
    expect(rows).toEqual([
      { month: "2025-12", income: 0, expenses: 40 },
      { month: "2026-01", income: 1000, expenses: 210 },
      { month: "2026-02", income: 0, expenses: 50 },
      { month: "2026-03", income: 0, expenses: 0 },
    ]);
  });

  it("moves rows before the start day into the previous budget month", async () => {
    const rows = await overview.getMonthlyFlow(
      ws,
      {
        from: "2026-01-01",
        to: "2026-01-31",
        months: ["2025-12", "2026-01"],
      } as unknown as Range,
      10,
    );
    expect(rows).toEqual([
      { month: "2025-12", income: 1000, expenses: 0 },
      { month: "2026-01", income: 0, expenses: 210 },
    ]);
  });
});

describe("getSpendingTypeSplit", () => {
  it("splits by need and cost type and reports uncategorised spend apart", async () => {
    expect(await overview.getSpendingTypeSplit(ws, current)).toEqual({
      byNeed: { need: 200, want: 10, saving: 20 },
      byCost: { fixed: 100, variable: 100, unplanned: 30 },
      uncategorized: 30,
    });
  });

  it("returns empty buckets when there is no spend", async () => {
    expect(await overview.getSpendingTypeSplit(emptyWs, current)).toEqual({
      byNeed: { need: 0, want: 0, saving: 0 },
      byCost: { fixed: 0, variable: 0, unplanned: 0 },
      uncategorized: 0,
    });
  });
});

describe("getCategoryRows", () => {
  it("rolls children into parents, adds the comparison periods and drops unknown categories", async () => {
    const rows = await overview.getCategoryRows(ws, current, previous, lastYear);
    expect(rows.map((row) => [row.categoryId, row.spent])).toEqual([
      [parentId, 200],
      [looseId, 10],
    ]);

    const parent = rows[0];
    expect(parent).toMatchObject({
      name: "Overview Home",
      color: "#123456",
      icon: null,
      spent: 200,
      monthly: { "2026-01": 150, "2026-02": 50 },
      previous: 40,
      lastYear: 25,
      byNeed: { need: 200 },
    });

    const loose = rows[1];
    expect(loose.monthly).toEqual({ "2026-01": 10, "2026-02": 0 });
    expect(loose.previous).toBe(0);
    expect(loose.lastYear).toBe(0);
    expect(loose.byNeed).toEqual({ want: 10 });
  });

  it("returns no rows when there is no spend in the range", async () => {
    expect(await overview.getCategoryRows(emptyWs, current, previous, lastYear)).toEqual([]);
  });
});
