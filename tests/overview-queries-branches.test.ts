import type Database from "better-sqlite3";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import type { PeriodRange } from "@/lib/period";

// L3: overview aggregations. The reports divide spend by month, need/cost type and category
// roll-up, so the branches that matter are the fallbacks: an empty month, a row whose category
// is missing from the expense list, a null need/cost type, and a month offset.
process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-overview-"));

let overview: typeof import("@/server/db/queries/overview");
let db: Database.Database;
let ws = 1;
let emptyWs = 1;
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
  db = (await import("@/server/db")).getDb();
  overview = await import("@/server/db/queries/overview");
  const { createWorkspace } = await import("@/server/db/queries/workspaces");
  ws = createWorkspace("Overview").id;
  emptyWs = createWorkspace("Overview empty").id;

  const runId = Number(
    db
      .prepare(
        `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
         VALUES (?, 'leumi', '2026-01-01', 'completed', '2026-01-01')`,
      )
      .run(ws).lastInsertRowid,
  );

  const addCategory = (name: string, kind: string, workspace = ws) =>
    Number(
      db
        .prepare(
          "INSERT INTO categories (workspace_id, name, color, kind) VALUES (?, ?, '#123456', ?)",
        )
        .run(workspace, name, kind).lastInsertRowid,
    );
  parentId = addCategory("Overview Home", "expense");
  childId = addCategory("Overview Electricity", "expense");
  looseId = addCategory("Overview Loose", "expense");
  // The join finds this category, but it belongs to another workspace, so the overview's
  // expense-category lookup has no entry for it and the row is dropped.
  ghostId = addCategory("Overview Ghost", "expense", emptyWs);

  db.prepare("UPDATE categories SET need_type = 'need', cost_type = 'fixed' WHERE id = ?").run(
    parentId,
  );
  db.prepare(
    "UPDATE categories SET parent_id = ?, need_type = 'need', cost_type = 'variable' WHERE id = ?",
  ).run(parentId, childId);
  db.prepare("UPDATE categories SET need_type = 'want', cost_type = 'unplanned' WHERE id = ?").run(
    looseId,
  );
  db.prepare(
    "UPDATE categories SET need_type = 'saving', cost_type = 'unplanned' WHERE id = ?",
  ).run(ghostId);
  addCategory("Overview Unused", "expense");

  let sequence = 0;
  const addTxn = (
    date: string,
    amount: number,
    kind: "income" | "expense",
    categoryId: number | null,
  ) =>
    db
      .prepare(
        `INSERT INTO transactions
           (workspace_id, account_number, date, processed_date, original_amount, original_currency,
            charged_amount, charged_currency, description, type, status, provider, sync_run_id,
            dedup_hash, dedup_sequence, kind, category_id)
         VALUES (?, '1001', ?, ?, ?, 'ILS', ?, 'ILS', ?, 'normal', 'completed', 'leumi', ?, ?, ?, ?, ?)`,
      )
      .run(
        ws,
        date,
        date,
        amount,
        amount,
        `overview-${sequence}`,
        runId,
        `overview-${sequence++}`,
        0,
        kind,
        categoryId,
      );

  addTxn("2026-01-05", 1000, "income", null);
  addTxn("2026-01-10", -50, "expense", parentId);
  addTxn("2026-01-15", -100, "expense", childId);
  addTxn("2026-01-20", -10, "expense", looseId);
  addTxn("2026-01-25", -30, "expense", null);
  addTxn("2026-01-26", -20, "expense", ghostId);
  addTxn("2026-02-05", -50, "expense", parentId);
  addTxn("2025-12-10", -40, "expense", parentId);
  addTxn("2025-01-10", -25, "expense", parentId);
});

describe("getPeriodTotals", () => {
  it("sums income and net spend and reports a savings rate when there is income", () => {
    expect(overview.getPeriodTotals(ws, current)).toEqual({
      income: 1000,
      expenses: 260,
      net: 740,
      savingsRate: 0.74,
    });
  });

  it("returns a null savings rate when a period has no income", () => {
    expect(overview.getPeriodTotals(emptyWs, current)).toEqual({
      income: 0,
      expenses: 0,
      net: 0,
      savingsRate: null,
    });
  });
});

describe("getMonthlyFlow", () => {
  it("fills a month with no rows and keeps income and expenses apart", () => {
    const rows = overview.getMonthlyFlow(ws, {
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

  it("moves rows before the start day into the previous budget month", () => {
    const rows = overview.getMonthlyFlow(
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
  it("splits by need and cost type and reports uncategorised spend apart", () => {
    expect(overview.getSpendingTypeSplit(ws, current)).toEqual({
      byNeed: { need: 200, want: 10, saving: 20 },
      byCost: { fixed: 100, variable: 100, unplanned: 30 },
      uncategorized: 30,
    });
  });

  it("returns empty buckets when there is no spend", () => {
    expect(overview.getSpendingTypeSplit(emptyWs, current)).toEqual({
      byNeed: { need: 0, want: 0, saving: 0 },
      byCost: { fixed: 0, variable: 0, unplanned: 0 },
      uncategorized: 0,
    });
  });
});

describe("getCategoryRows", () => {
  it("rolls children into parents, adds the comparison periods and drops unknown categories", () => {
    const rows = overview.getCategoryRows(ws, current, previous, lastYear);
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

  it("returns no rows when there is no spend in the range", () => {
    expect(overview.getCategoryRows(emptyWs, current, previous, lastYear)).toEqual([]);
  });
});
