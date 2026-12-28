import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setWorkspaceSetting } from "@penny/db";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let pg: TestDatabase;
const ws = 1;
let categoryId: number;
let otherCategoryId: number;
let q: typeof import("@/server/db/queries/budget-periods");
const startDay = 10;
const oct = () => q.budgetMonthByKey(startDay, "2026-10");
const nov = () => q.budgetMonthByKey(startDay, "2026-11");
const setMoves = (moves: Record<string, unknown[]>) =>
  setWorkspaceSetting(pg.owner, String(ws), "budget_moves", JSON.stringify(moves));

beforeAll(async () => {
  pg = await createTestDatabase("penny_budget_periods");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  q = await import("@/server/db/queries/budget-periods");
  await pg.owner.query("INSERT INTO workspaces (id, name, slug) VALUES ($1, 'Budget', 'budget')", [
    ws,
  ]);
  const cats = await pg.owner.all<{ id: number }>(
    `INSERT INTO categories (workspace_id, name, color, kind)
     VALUES ($1, 'Food', '#fff', 'expense'), ($1, 'Transport', '#fff', 'expense')
     RETURNING id::int AS id`,
    [ws],
  );
  categoryId = cats[0].id;
  otherCategoryId = cats[1].id;
  await pg.owner.query(
    `INSERT INTO sync_runs (id, workspace_id, provider, status, scrape_from_date, started_at)
     VALUES (1, $1, 'hapoalim', 'completed', '2026-10-01', '2026-10-01')`,
    [ws],
  );
  // 400 spent inside the October period (starts on the 10th).
  await pg.owner.query(
    `INSERT INTO transactions
       (workspace_id, account_number, date, processed_date, original_amount, original_currency,
        charged_amount, charged_currency, description, type, status, provider, sync_run_id,
        dedup_hash, kind, category_id, flow_type)
     VALUES ($1, 'B1', '2026-10-20', '2026-10-20', -400, 'ILS', -400, 'ILS', 'סופרמרקט',
             'normal', 'completed', 'hapoalim', 1, 'budget-1', 'expense', $2, 'expense')`,
    [ws, categoryId],
  );
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg?.close();
  await stopSharedPostgres();
});

describe("budget periods", () => {
  it("carries the previous period's leftover into the next one", async () => {
    expect(await q.setBudgetForPeriod(pg.owner, ws, oct(), startDay, categoryId, 1000)).toBe(true);
    expect(await q.setRolloverRule(pg.owner, ws, categoryId, "positive")).toBe(true);

    const { lines, view } = await q.getPeriodBudget(pg.owner, ws, nov(), startDay);
    const line = lines.find((l) => l.categoryId === categoryId);
    expect(line?.base).toBe(1000);
    expect(line?.carryIn).toBe(600);
    expect(line?.budget).toBe(1600);
    expect(view.planned).toBe(1600);
  });

  it("edits this period without rewriting history", async () => {
    await q.setBudgetForPeriod(pg.owner, ws, nov(), startDay, categoryId, 1200);
    const line = (await q.getPeriodBudget(pg.owner, ws, nov(), startDay)).lines.find(
      (l) => l.categoryId === categoryId,
    );
    expect(line?.base).toBe(1200);
    expect(line?.carryIn).toBe(600);
    expect(line?.budget).toBe(1800);

    const history = await q.budgetHistory(pg.owner, ws, startDay, "2026-11-15", 3);
    expect(history.map((h) => h.period.key)).toEqual(["2026-11", "2026-10", "2026-09"]);
    const previous = history[1];
    expect(previous.planned).toBe(1000);
    expect(previous.spent).toBe(400);
    expect(previous.leftover).toBe(600);
  });

  it("is idempotent: reading again does not carry the same money twice", async () => {
    const first = (await q.getPeriodBudget(pg.owner, ws, nov(), startDay)).view;
    const second = (await q.getPeriodBudget(pg.owner, ws, nov(), startDay)).view;
    expect(second).toEqual(first);
    expect(second.planned).toBe(1800);
  });

  it("removing a budget clears its base and its carry-in", async () => {
    expect(await q.setBudgetForPeriod(pg.owner, ws, nov(), startDay, categoryId, 0)).toBe(true);
    const line = (await q.getPeriodBudget(pg.owner, ws, nov(), startDay)).lines.find(
      (l) => l.categoryId === categoryId,
    );
    expect(line?.base).toBe(0);
    expect(line?.carryIn).toBe(0);
    expect(line?.budget).toBe(0);
  });

  it("refuses a category from another workspace", async () => {
    expect(await q.setBudgetForPeriod(pg.owner, ws, nov(), startDay, 999_999, 100)).toBe(false);
  });

  it("counts one-month moves in the period's lines and planned total", async () => {
    await q.setBudgetForPeriod(pg.owner, ws, nov(), startDay, categoryId, 500);
    await q.setBudgetForPeriod(pg.owner, ws, nov(), startDay, otherCategoryId, 500);
    await setMoves({
      "2026-11": [{ from: otherCategoryId, to: categoryId, amount: 200 }],
    });

    const { lines, view } = await q.getPeriodBudget(pg.owner, ws, nov(), startDay);
    expect(lines.find((l) => l.categoryId === categoryId)).toMatchObject({
      moves: 200,
      budget: 700,
    });
    expect(lines.find((l) => l.categoryId === otherCategoryId)).toMatchObject({
      moves: -200,
      budget: 300,
    });
    expect(view.planned).toBe(1000);
    // The move is stored on the line, not added again on each read or in the history.
    expect((await q.getPeriodBudget(pg.owner, ws, nov(), startDay)).view.planned).toBe(1000);
    expect((await q.budgetHistory(pg.owner, ws, startDay, "2026-11-15", 1))[0].planned).toBe(1000);

    // Undoing the move takes it off the line.
    await setMoves({});
    const after = await q.getPeriodBudget(pg.owner, ws, nov(), startDay);
    expect(after.lines.find((l) => l.categoryId === categoryId)?.budget).toBe(500);
    expect(after.view.planned).toBe(1000);
  });
});
