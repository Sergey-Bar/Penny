import type Database from "better-sqlite3";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

// L3: budgets are the leaf amounts plus the auto-average and income smoothing that feed the
// Budgets page. These cases cover the empty workspace, the upsert, workspace isolation and the
// period windows that decide which transactions count.
process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-budgets-queries-"));

let db: Database.Database;
let b: typeof import("@/server/db/queries/budgets");
let s: typeof import("@/server/db/queries/settings");
let ws = 0;
let other = 0;
let quietWs = 0;
let categoryA = 0;
let categoryB = 0;
let categoryC = 0;
let seq = 0;

function insertTxn(input: {
  workspace?: number;
  date: string;
  amount: number;
  kind: "expense" | "income" | "transfer";
  categoryId?: number | null;
  status?: "completed" | "pending";
  excluded?: boolean;
}): number {
  const workspace = input.workspace ?? ws;
  const run = db
    .prepare(
      `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
       VALUES (?, 'manual', '2026-01-01', 'completed', '2026-01-01')`,
    )
    .run(workspace).lastInsertRowid;
  return Number(
    db
      .prepare(
        `INSERT INTO transactions
           (workspace_id, account_number, date, processed_date, original_amount, original_currency,
            charged_amount, charged_currency, description, type, status, provider, sync_run_id,
            dedup_hash, kind, category_id, is_excluded)
         VALUES (?, '1000', ?, ?, ?, 'ILS', ?, 'ILS', 'Budget row', 'normal', ?, 'manual', ?,
                 ?, ?, ?, ?)`,
      )
      .run(
        workspace,
        input.date,
        input.date,
        input.amount,
        input.amount,
        input.status ?? "completed",
        run,
        `budget-${seq++}`,
        input.kind,
        input.categoryId ?? null,
        input.excluded ? 1 : 0,
      ).lastInsertRowid,
  );
}

function localDay(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

beforeAll(async () => {
  db = (await import("@/server/db")).getDb();
  b = await import("@/server/db/queries/budgets");
  s = await import("@/server/db/queries/settings");
  const { createWorkspace } = await import("@/server/db/queries/workspaces");
  const { ensureCategory } = await import("@/server/db/queries/categories");
  ws = createWorkspace("Budgets").id;
  other = createWorkspace("Other budgets").id;
  quietWs = createWorkspace("Quiet budgets").id;
  categoryA = ensureCategory(ws, "Budget Category A", "cart", "expense").id;
  categoryB = ensureCategory(ws, "Budget Category B", "cart", "expense").id;
  categoryC = ensureCategory(ws, "Budget Category C", "cart", "expense").id;
});

describe("budget rows", () => {
  it("returns no budgets for a fresh workspace", () => {
    expect(b.getAllBudgets(ws)).toEqual([]);
    expect(b.getBudgetForCategory(ws, categoryA)).toBeNull();
  });

  it("inserts, updates in place and maps the auto flag", () => {
    b.setBudget(ws, categoryA, 500);
    expect(b.getBudgetForCategory(ws, categoryA)).toEqual({
      categoryId: categoryA,
      monthlyAmount: 500,
      isAuto: false,
    });

    b.setBudget(ws, categoryA, 800, true);
    expect(b.getBudgetForCategory(ws, categoryA)).toMatchObject({
      monthlyAmount: 800,
      isAuto: true,
    });
    expect(b.getAllBudgets(ws)).toHaveLength(1);
    expect(b.getAllBudgets(ws)[0]).toMatchObject({ categoryId: categoryA, isAuto: true });
  });

  it("keeps budgets per workspace and deletes only its own row", () => {
    b.setBudget(other, categoryB, 250, false);
    expect(b.getBudgetForCategory(ws, categoryB)).toBeNull();
    expect(b.getAllBudgets(ws).some((row) => row.categoryId === categoryB)).toBe(false);
    expect(b.getAllBudgets(other)).toEqual([
      { categoryId: categoryB, monthlyAmount: 250, isAuto: false },
    ]);

    b.deleteBudget(other, categoryA);
    expect(b.getBudgetForCategory(ws, categoryA)).not.toBeNull();
    b.deleteBudget(ws, categoryA);
    expect(b.getBudgetForCategory(ws, categoryA)).toBeNull();
    expect(() => b.deleteBudget(ws, 999_999)).not.toThrow();
  });
});

describe("auto budget average", () => {
  it("averages across the window and skips non-positive spend", () => {
    const israelToday = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(
      new Date(),
    );
    const [todayYear, todayMonth] = israelToday.split("-").map(Number);
    const dayIn = (monthsBack: number) => {
      const date = new Date(todayYear, todayMonth - 1 - monthsBack, 10);
      return localDay(date.getFullYear(), date.getMonth() + 1, date.getDate());
    };
    const previous = dayIn(1);
    const twoBack = dayIn(2);
    const threeBack = dayIn(3);

    insertTxn({ date: previous, amount: -300, kind: "expense", categoryId: categoryA });
    insertTxn({ date: twoBack, amount: -150, kind: "expense", categoryId: categoryB });
    insertTxn({ date: threeBack, amount: -90, kind: "expense", categoryId: categoryB });
    insertTxn({ date: previous, amount: 50, kind: "expense", categoryId: categoryC });
    insertTxn({ date: previous, amount: -40, kind: "expense", categoryId: null });
    insertTxn({
      date: previous,
      amount: -70,
      kind: "expense",
      categoryId: categoryA,
      excluded: true,
    });
    insertTxn({
      date: previous,
      amount: -60,
      kind: "expense",
      categoryId: categoryA,
      status: "pending",
    });

    const rows = b.getAutoBudgetAverage(ws, 3);
    expect(rows.find((row) => row.categoryId === categoryA)?.amount).toBeCloseTo(100);
    expect(rows.find((row) => row.categoryId === categoryB)?.amount).toBeCloseTo(80);
    expect(rows.some((row) => row.categoryId === categoryC)).toBe(false);
    expect(b.getAutoBudgetAverage(ws, 0)).toEqual([]);
  });

  it("returns nothing when the workspace has no spend", () => {
    expect(b.getAutoBudgetAverage(quietWs, 3)).toEqual([]);
  });
});

describe("budget moves", () => {
  it("defaults to nothing, stores moves, and falls back from corrupt JSON", () => {
    expect(b.getBudgetMoves(ws)).toEqual({});

    b.setBudgetMoves(ws, { "2026-01": [{ from: categoryA, to: categoryB, amount: 50 }] });
    expect(b.getBudgetMoves(ws)).toEqual({
      "2026-01": [{ from: categoryA, to: categoryB, amount: 50 }],
    });

    s.setWorkspaceSetting(ws, "budget_moves", "{not json");
    expect(b.getBudgetMoves(ws)).toEqual({});
  });
});

describe("monthly incomes", () => {
  it("trims leading empty months but keeps zeros after the first month with data", () => {
    const now = new Date(2026, 5, 15, 12);
    insertTxn({ date: "2026-04-10", amount: 1_000, kind: "income" });
    insertTxn({ date: "2026-05-10", amount: 2_000, kind: "income" });
    insertTxn({ date: "2026-06-10", amount: 500, kind: "income" });
    insertTxn({ date: "2026-05-15", amount: 9_999, kind: "income", excluded: true });
    insertTxn({ date: "2026-05-15", amount: 8_888, kind: "income", status: "pending" });
    insertTxn({ date: "2026-05-15", amount: 7_777, kind: "transfer" });
    insertTxn({ workspace: other, date: "2026-05-15", amount: 6_666, kind: "income" });

    expect(b.getMonthlyIncomes(ws, 3, now)).toEqual({
      past: [1_000, 2_000],
      current: 500,
    });

    expect(b.getMonthlyIncomes(quietWs, 3, now)).toEqual({ past: [], current: 0 });
    expect(b.getMonthlyIncomes(ws)).toHaveProperty("past");
  });
});
