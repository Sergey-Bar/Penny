import "server-only";

import { getWorkspaceSetting, inWorkspace, type SqlClient } from "@penny/db";
import { getDb } from "../index";
import { getBudgetMoves } from "./budgets";
import { parseMoves } from "@/lib/budget-moves";
import {
  cashBetween,
  cashBetweenLegacy,
  spendByCategory,
  spendByCategoryLegacy,
} from "../../finance/facts";
import { addDays } from "@/server/lib/date-utils";
import {
  budgetMonthByKey,
  budgetMonthRange,
  budgetSchedulePeriod,
  carryAmount,
  effectiveBudget,
  isRolloverRule,
  normalizeBudgetSchedule,
  shiftBudgetMonthKey,
  type BudgetHistoryView,
  type BudgetLineView,
  type BudgetMonth,
  type BudgetPeriodView,
  type BudgetSchedule,
  type RolloverRule,
} from "@/lib/finance-period";

/**
 * Budget v2. `budgets` holds each category's default amount and roll-over rule. Every period gets
 * its own `budget_lines` row with that base, the carry-in from the previous period and any moves,
 * so editing this month never rewrites history and an unused balance can follow the household's
 * own month boundary.
 */

interface LineRow {
  categoryId: number;
  name: string;
  base: number;
  carryIn: number;
  moves: number;
  rollover: RolloverRule;
  goalAmount?: number | null;
  goalDue?: string | null;
}

function legacyPeriodExists(workspaceId: number, key: string): boolean {
  return (
    getDb()
      .prepare("SELECT 1 FROM budget_periods WHERE workspace_id = ? AND period = ?")
      .get(workspaceId, key) !== undefined
  );
}

function legacyLineRows(workspaceId: number, key: string): LineRow[] {
  return getDb()
    .prepare(
      `SELECT l.category_id AS categoryId, COALESCE(c.name, '') AS name,
              l.base_amount AS base, l.carry_in AS carryIn, l.moves,
              COALESCE(b.rollover_rule, 'none') AS rollover,
              l.goal_amount AS goalAmount, l.goal_due AS goalDue
       FROM budget_lines l
       LEFT JOIN categories c ON c.id = l.category_id AND c.workspace_id = l.workspace_id
       LEFT JOIN budgets b ON b.workspace_id = l.workspace_id AND b.category_id = l.category_id
       WHERE l.workspace_id = ? AND l.period = ?`,
    )
    .all(workspaceId, key) as LineRow[];
}

function legacyDefaults(workspaceId: number): Map<number, { amount: number; rule: RolloverRule }> {
  const rows = getDb()
    .prepare(
      `SELECT category_id AS categoryId, monthly_amount AS amount,
              COALESCE(rollover_rule, 'none') AS rule
       FROM budgets WHERE workspace_id = ?`,
    )
    .all(workspaceId) as { categoryId: number; amount: number; rule: string }[];
  return new Map(
    rows.map((r) => [
      r.categoryId,
      { amount: r.amount, rule: isRolloverRule(r.rule) ? r.rule : "none" },
    ]),
  );
}

function legacySyncMoves(workspaceId: number, key: string): void {
  const delta = new Map<number, number>();
  for (const move of getBudgetMoves(workspaceId)[key] ?? []) {
    delta.set(move.from, (delta.get(move.from) ?? 0) - move.amount);
    delta.set(move.to, (delta.get(move.to) ?? 0) + move.amount);
  }
  const db = getDb();
  const rows = db
    .prepare(
      "SELECT category_id AS categoryId, moves FROM budget_lines WHERE workspace_id = ? AND period = ?",
    )
    .all(workspaceId, key) as { categoryId: number; moves: number }[];
  const update = db.prepare(
    "UPDATE budget_lines SET moves = ?, updated_at = datetime('now') WHERE workspace_id = ? AND period = ? AND category_id = ?",
  );
  const insert = db.prepare(
    "INSERT INTO budget_lines (workspace_id, period, category_id, base_amount, carry_in, moves) VALUES (?, ?, ?, 0, 0, ?)",
  );
  const exists = db.prepare("SELECT 1 FROM categories WHERE workspace_id = ? AND id = ?");
  db.transaction(() => {
    for (const row of rows) {
      const next = Math.round((delta.get(row.categoryId) ?? 0) * 100) / 100;
      if (Math.abs(next - row.moves) > 0.001) update.run(next, workspaceId, key, row.categoryId);
      delta.delete(row.categoryId);
    }
    for (const [categoryId, amount] of delta)
      if (amount && exists.get(workspaceId, categoryId))
        insert.run(workspaceId, key, categoryId, amount);
  })();
}

function legacyEnsureBudgetPeriod(
  workspaceId: number,
  range: BudgetMonth,
  startDay: number,
  schedule: BudgetSchedule,
): void {
  if (legacyPeriodExists(workspaceId, range.key)) return;
  const db = getDb();
  const previous = budgetSchedulePeriod(schedule, addDays(range.from, -1));
  legacySyncMoves(workspaceId, previous.key);
  const prevLines = new Map(
    legacyLineRows(workspaceId, previous.key).map((l) => [l.categoryId, l]),
  );
  const prevSpent = new Map(
    spendByCategoryLegacy(workspaceId, previous.from, previous.to).map((r) => [
      r.categoryId,
      r.amount,
    ]),
  );
  const now = legacyDefaults(workspaceId);
  const ids = new Set<number>([...prevLines.keys(), ...now.keys()]);
  const lines: (LineRow & { base: number; carryIn: number })[] = [];
  for (const categoryId of ids) {
    const prev = prevLines.get(categoryId);
    const setting = now.get(categoryId);
    const base = setting?.amount ?? 0;
    const previousBase = prev ? prev.base + prev.carryIn + prev.moves : base;
    const leftover = previousBase - (prevSpent.get(categoryId) ?? 0);
    const rule = setting?.rule ?? prev?.rollover ?? "none";
    lines.push({
      categoryId,
      name: "",
      base,
      carryIn: carryAmount(rule, leftover, base || previousBase),
      moves: 0,
      rollover: rule,
    });
  }
  db.transaction(() => {
    db.prepare(
      `INSERT OR IGNORE INTO budget_periods (workspace_id, period, start_day, from_date, to_date)
       VALUES (?, ?, ?, ?, ?)`,
    ).run(workspaceId, range.key, startDay, range.from, range.to);
    const insert = db.prepare(
      `INSERT OR IGNORE INTO budget_lines (workspace_id, period, category_id, base_amount, carry_in, moves)
       VALUES (?, ?, ?, ?, ?, 0)`,
    );
    for (const line of lines)
      insert.run(workspaceId, range.key, line.categoryId, line.base, line.carryIn);
  })();
}

function legacyPeriodBudget(
  workspaceId: number,
  range: BudgetMonth,
  startDay: number,
  schedule: BudgetSchedule,
): { lines: BudgetLineView[]; view: BudgetPeriodView } {
  legacyEnsureBudgetPeriod(workspaceId, range, startDay, schedule);
  legacySyncMoves(workspaceId, range.key);
  const rows = legacyLineRows(workspaceId, range.key);
  const spent = spendByCategoryLegacy(workspaceId, range.from, range.to).reduce(
    (s, r) => s + r.amount,
    0,
  );
  const lines = rows.map((r) => ({ ...r, budget: effectiveBudget(r.base, r.carryIn, r.moves) }));
  const planned = lines.reduce((s, l) => s + l.budget, 0);
  const income = cashBetweenLegacy(workspaceId, range.from, range.to).income;
  const assignedBase = rows.reduce((sum, row) => sum + row.base, 0);
  return {
    lines,
    view: {
      period: range,
      startDay,
      planned,
      spent,
      leftover: Math.round((planned - spent) * 100) / 100,
      income: Math.round(income * 100) / 100,
      readyToAssign: Math.round((income - assignedBase) * 100) / 100,
    },
  };
}

async function periodExists(tx: SqlClient, workspaceId: number, key: string): Promise<boolean> {
  const row = await tx.get("SELECT 1 FROM budget_periods WHERE workspace_id = $1 AND period = $2", [
    workspaceId,
    key,
  ]);
  return row !== undefined;
}

async function lineRows(tx: SqlClient, workspaceId: number, key: string): Promise<LineRow[]> {
  const rows = await tx.all<{
    categoryId: number;
    name: string;
    base: string;
    carryIn: string;
    moves: string;
    rollover: string;
    goalAmount: string | null;
    goalDue: string | null;
  }>(
    `SELECT l.category_id::int AS "categoryId", COALESCE(c.name, '') AS name,
            l.base_amount::float8 AS base, l.carry_in::float8 AS "carryIn",
            l.moves::float8 AS moves,
            COALESCE(b.rollover_rule, 'none') AS rollover,
            l.goal_amount::float8 AS "goalAmount", l.goal_due AS "goalDue"
       FROM budget_lines l
       LEFT JOIN categories c ON c.id = l.category_id AND c.workspace_id = l.workspace_id
       LEFT JOIN budgets b ON b.workspace_id = l.workspace_id AND b.category_id = l.category_id
      WHERE l.workspace_id = $1 AND l.period = $2`,
    [workspaceId, key],
  );
  return rows.map((row) => ({
    categoryId: Number(row.categoryId),
    name: row.name,
    base: Number(row.base),
    carryIn: Number(row.carryIn),
    moves: Number(row.moves),
    rollover: isRolloverRule(row.rollover) ? row.rollover : "none",
    goalAmount: row.goalAmount == null ? null : Number(row.goalAmount),
    goalDue: row.goalDue,
  }));
}

async function defaults(
  tx: SqlClient,
  workspaceId: number,
): Promise<Map<number, { amount: number; rule: RolloverRule }>> {
  const rows = await tx.all<{ categoryId: number; amount: string; rule: string }>(
    `SELECT category_id::int AS "categoryId", monthly_amount::float8 AS amount,
            COALESCE(rollover_rule, 'none') AS rule
       FROM budgets WHERE workspace_id = $1`,
    [workspaceId],
  );
  return new Map(
    rows.map((r) => [
      Number(r.categoryId),
      {
        amount: Number(r.amount),
        rule: isRolloverRule(r.rule) ? r.rule : "none",
      },
    ]),
  );
}

async function movesFor(tx: SqlClient, workspaceId: number) {
  try {
    const raw = await getWorkspaceSetting(tx, String(workspaceId), "budget_moves");
    return parseMoves(JSON.parse(raw ?? "{}"));
  } catch {
    return {};
  }
}

/**
 * Copies this period's one-month moves ("move from X") into its lines, so base, carry-in and moves
 * are read from one place and the dashboard, history and recap all show the same planned total.
 * Idempotent: removes moves that were undone and leaves untouched lines alone.
 */
async function syncMoves(tx: SqlClient, workspaceId: number, key: string): Promise<void> {
  const delta = new Map<number, number>();
  const moves = await movesFor(tx, workspaceId);
  for (const move of moves[key] ?? []) {
    delta.set(move.from, (delta.get(move.from) ?? 0) - move.amount);
    delta.set(move.to, (delta.get(move.to) ?? 0) + move.amount);
  }
  const rows = await tx.all<{ categoryId: number; moves: string }>(
    `SELECT category_id::int AS "categoryId", moves::float8 AS moves
       FROM budget_lines WHERE workspace_id = $1 AND period = $2`,
    [workspaceId, key],
  );
  for (const row of rows) {
    const categoryId = Number(row.categoryId);
    const current = Number(row.moves);
    const next = Math.round((delta.get(categoryId) ?? 0) * 100) / 100;
    if (Math.abs(next - current) > 0.001)
      await tx.query(
        `UPDATE budget_lines SET moves = $1, updated_at = now()
          WHERE workspace_id = $2 AND period = $3 AND category_id = $4`,
        [next, workspaceId, key, categoryId],
      );
    delta.delete(categoryId);
  }
  for (const [categoryId, amount] of delta) {
    if (!amount) continue;
    const exists = await tx.get("SELECT 1 FROM categories WHERE workspace_id = $1 AND id = $2", [
      workspaceId,
      categoryId,
    ]);
    if (!exists) continue;
    await tx.query(
      `INSERT INTO budget_lines (workspace_id, period, category_id, base_amount, carry_in, moves)
       VALUES ($1, $2, $3, 0, 0, $4)
       ON CONFLICT (workspace_id, period, category_id)
       DO UPDATE SET moves = EXCLUDED.moves, updated_at = now()`,
      [workspaceId, key, categoryId, amount],
    );
  }
}

/**
 * Creates the period and its lines once, carrying the previous period's leftover in. Idempotent and
 * safe to call on every read; a deleted category simply has no line.
 */
async function ensurePeriod(
  tx: SqlClient,
  workspaceId: number,
  range: BudgetMonth,
  startDay: number,
  schedule: BudgetSchedule,
): Promise<void> {
  if (await periodExists(tx, workspaceId, range.key)) return;
  const previous = budgetSchedulePeriod(schedule, addDays(range.from, -1));
  // The previous period's leftover includes its moves, so read them from the same setting first.
  await syncMoves(tx, workspaceId, previous.key);
  const prevLines = new Map(
    (await lineRows(tx, workspaceId, previous.key)).map((l) => [l.categoryId, l]),
  );
  const prevSpent = new Map(
    (await spendByCategory(tx, workspaceId, previous.from, previous.to)).map((r) => [
      r.categoryId,
      r.amount,
    ]),
  );
  const now = await defaults(tx, workspaceId);

  const ids = new Set<number>([...prevLines.keys(), ...now.keys()]);
  const lines: (LineRow & { base: number; carryIn: number })[] = [];
  for (const categoryId of ids) {
    const prev = prevLines.get(categoryId);
    const setting = now.get(categoryId);
    const base = setting?.amount ?? 0;
    const previousBase = prev ? prev.base + prev.carryIn + prev.moves : base;
    const leftover = previousBase - (prevSpent.get(categoryId) ?? 0);
    const rule = setting?.rule ?? prev?.rollover ?? "none";
    lines.push({
      categoryId,
      name: "",
      base,
      carryIn: carryAmount(rule, leftover, base || previousBase),
      moves: 0,
      rollover: rule,
    });
  }

  await tx.query(
    `INSERT INTO budget_periods (workspace_id, period, start_day, from_date, to_date)
     VALUES ($1, $2, $3, $4::date, $5::date)
     ON CONFLICT (workspace_id, period) DO NOTHING`,
    [workspaceId, range.key, startDay, range.from, range.to],
  );
  for (const line of lines)
    await tx.query(
      `INSERT INTO budget_lines (workspace_id, period, category_id, base_amount, carry_in, moves)
       VALUES ($1, $2, $3, $4, $5, 0)
       ON CONFLICT (workspace_id, period, category_id) DO NOTHING`,
      [workspaceId, range.key, line.categoryId, line.base, line.carryIn],
    );
}

export async function ensureBudgetPeriod(
  client: SqlClient,
  workspaceId: number,
  range: BudgetMonth,
  startDay: number,
  schedule: BudgetSchedule = normalizeBudgetSchedule(undefined, startDay),
): Promise<void> {
  return inWorkspace(client, workspaceId, (tx) =>
    ensurePeriod(tx, workspaceId, range, startDay, schedule),
  );
}

export async function getPeriodBudget(
  client: SqlClient,
  workspaceId: number,
  range: BudgetMonth,
  startDay: number,
  schedule: BudgetSchedule = normalizeBudgetSchedule(undefined, startDay),
): Promise<{ lines: BudgetLineView[]; view: BudgetPeriodView }> {
  return inWorkspace(client, workspaceId, async (tx) => {
    await ensurePeriod(tx, workspaceId, range, startDay, schedule);
    await syncMoves(tx, workspaceId, range.key);
    const rows = await lineRows(tx, workspaceId, range.key);
    const spent = (await spendByCategory(tx, workspaceId, range.from, range.to)).reduce(
      (s, r) => s + r.amount,
      0,
    );
    const lines = rows.map((r) => ({ ...r, budget: effectiveBudget(r.base, r.carryIn, r.moves) }));
    const planned = lines.reduce((s, l) => s + l.budget, 0);
    // Ready to Assign: this period's income minus the lines' base. Carry-in is last period's money
    // already assigned, so it is not new income and is deliberately excluded.
    const income = (await cashBetween(tx, workspaceId, range.from, range.to)).income;
    const assignedBase = rows.reduce((sum, row) => sum + row.base, 0);
    return {
      lines,
      view: {
        period: range,
        startDay,
        planned,
        spent,
        leftover: Math.round((planned - spent) * 100) / 100,
        income: Math.round(income * 100) / 100,
        readyToAssign: Math.round((income - assignedBase) * 100) / 100,
      },
    };
  });
}

/** Effective budget per category, for the month containing `from`. */
export async function getEffectiveBudgets(
  client: SqlClient | null,
  workspaceId: number,
  range: BudgetMonth,
  startDay: number,
  schedule: BudgetSchedule = normalizeBudgetSchedule(undefined, startDay),
): Promise<Map<number, BudgetLineView>> {
  if (!client) {
    const scheduleResolved = normalizeBudgetSchedule(schedule, startDay);
    return new Map(
      legacyPeriodBudget(workspaceId, range, startDay, scheduleResolved).lines.map((l) => [
        l.categoryId,
        l,
      ]),
    );
  }
  return new Map(
    (await getPeriodBudget(client, workspaceId, range, startDay, schedule)).lines.map((l) => [
      l.categoryId,
      l,
    ]),
  );
}

/**
 * Sets this period's base and the default future periods inherit. History stays as it was.
 * Returns false when the category does not belong to the workspace.
 */
export async function setBudgetForPeriod(
  client: SqlClient,
  workspaceId: number,
  range: BudgetMonth,
  startDay: number,
  categoryId: number,
  amount: number,
  schedule: BudgetSchedule = normalizeBudgetSchedule(undefined, startDay),
): Promise<boolean> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const exists = await tx.get("SELECT 1 FROM categories WHERE workspace_id = $1 AND id = $2", [
      workspaceId,
      categoryId,
    ]);
    if (!exists) return false;
    await ensurePeriod(tx, workspaceId, range, startDay, schedule);
    if (amount <= 0) {
      await tx.query("DELETE FROM budgets WHERE workspace_id = $1 AND category_id = $2", [
        workspaceId,
        categoryId,
      ]);
    } else {
      await tx.query(
        `INSERT INTO budgets (workspace_id, category_id, monthly_amount, is_auto, rollover_rule, updated_at)
         VALUES ($1, $2, $3, false,
                 COALESCE((SELECT rollover_rule FROM budgets WHERE workspace_id = $1 AND category_id = $2), 'none'),
                 now())
         ON CONFLICT (workspace_id, category_id) DO UPDATE SET
           monthly_amount = EXCLUDED.monthly_amount, is_auto = false, updated_at = now()`,
        [workspaceId, categoryId, amount],
      );
    }
    // Removing a budget removes what it had carried in too; the line stays as history.
    const carry: number | null = amount <= 0 ? 0 : null;
    await tx.query(
      `INSERT INTO budget_lines (workspace_id, period, category_id, base_amount, carry_in, moves)
       VALUES ($1, $2, $3, $4, 0, 0)
       ON CONFLICT (workspace_id, period, category_id) DO UPDATE SET
         base_amount = EXCLUDED.base_amount,
         carry_in = COALESCE($5::numeric, budget_lines.carry_in),
         updated_at = now()`,
      [workspaceId, range.key, categoryId, Math.max(0, amount), carry],
    );
    return true;
  });
}

export async function setRolloverRule(
  client: SqlClient,
  workspaceId: number,
  categoryId: number,
  rule: RolloverRule,
): Promise<boolean> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const result = await tx.query(
      `UPDATE budgets SET rollover_rule = $1, updated_at = now()
        WHERE workspace_id = $2 AND category_id = $3`,
      [rule, workspaceId, categoryId],
    );
    return (result.rowCount ?? 0) > 0;
  });
}

export async function setBudgetLineGoal(
  client: SqlClient,
  workspaceId: number,
  period: string,
  categoryId: number,
  amount: number | null,
  due: string | null,
): Promise<boolean> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const result = await tx.query(
      `UPDATE budget_lines SET goal_amount = $1, goal_due = $2
        WHERE workspace_id = $3 AND period = $4 AND category_id = $5`,
      [amount, due, workspaceId, period, categoryId],
    );
    return (result.rowCount ?? 0) > 0;
  });
}

/** The last `months` periods, newest first, each with what was planned and what was spent. */
export async function budgetHistory(
  client: SqlClient,
  workspaceId: number,
  startDay: number,
  today: string,
  months = 6,
  schedule: BudgetSchedule = normalizeBudgetSchedule(undefined, startDay),
): Promise<BudgetHistoryView[]> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const out: BudgetHistoryView[] = [];
    for (let i = 0; i < months; i++) {
      const range =
        schedule.kind === "monthly"
          ? budgetMonthRange(startDay, today, -i)
          : budgetSchedulePeriod(schedule, today, -i);
      await ensurePeriod(tx, workspaceId, range, startDay, schedule);
      await syncMoves(tx, workspaceId, range.key);
      const lines = await lineRows(tx, workspaceId, range.key);
      const planned = lines.reduce((s, l) => s + effectiveBudget(l.base, l.carryIn, l.moves), 0);
      const spent = (await spendByCategory(tx, workspaceId, range.from, range.to)).reduce(
        (s, r) => s + r.amount,
        0,
      );
      const row = await tx.get<{ status: string }>(
        "SELECT status FROM budget_periods WHERE workspace_id = $1 AND period = $2",
        [workspaceId, range.key],
      );
      const closed = row?.status === "closed";
      out.push({
        period: range,
        startDay,
        planned: Math.round(planned * 100) / 100,
        spent: Math.round(spent * 100) / 100,
        leftover: Math.round((planned - spent) * 100) / 100,
        carryIn: Math.round(lines.reduce((s, l) => s + l.carryIn, 0) * 100) / 100,
        closed,
      });
    }
    return out;
  });
}

/** Marks the period closed so it is clearly history. The lines and totals stay untouched. */
export async function closeBudgetPeriod(
  client: SqlClient,
  workspaceId: number,
  range: BudgetMonth,
  startDay: number,
  schedule: BudgetSchedule = normalizeBudgetSchedule(undefined, startDay),
): Promise<void> {
  return inWorkspace(client, workspaceId, async (tx) => {
    await ensurePeriod(tx, workspaceId, range, startDay, schedule);
    await tx.query(
      `UPDATE budget_periods SET status = 'closed', closed_at = now()
        WHERE workspace_id = $1 AND period = $2`,
      [workspaceId, range.key],
    );
  });
}

export { budgetMonthByKey, budgetMonthRange, shiftBudgetMonthKey };

/** A stored period by its key; weekly/biweekly/semi-monthly keys are not calendar months. */
export async function getStoredBudgetPeriod(
  client: SqlClient,
  workspaceId: number,
  key: string,
): Promise<BudgetMonth | null> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ key: string; fromDate: string; toDate: string }>(
      `SELECT period AS key, from_date::text AS "fromDate", to_date::text AS "toDate"
         FROM budget_periods WHERE workspace_id = $1 AND period = $2`,
      [workspaceId, key],
    );
    return row ? { key: row.key, from: row.fromDate, to: row.toDate } : null;
  });
}

/** Creates the next `count` periods so assigning ahead has a row to write to. */
export async function ensureBudgetPeriodsAhead(
  client: SqlClient,
  workspaceId: number,
  schedule: BudgetSchedule,
  today: string,
  count = 12,
  startDay = 1,
): Promise<void> {
  return inWorkspace(client, workspaceId, async (tx) => {
    for (let i = 0; i <= Math.min(12, Math.max(0, count)); i++) {
      const range = budgetSchedulePeriod(schedule, today, i);
      await ensurePeriod(tx, workspaceId, range, startDay, schedule);
    }
  });
}
