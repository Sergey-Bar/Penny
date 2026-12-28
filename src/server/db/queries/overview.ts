import "server-only";

import { inWorkspace } from "@penny/db";
import { roundSums } from "@/lib/money";
import { requireV3Database } from "@/server/v3/db";
import { cashBetween } from "../../finance/facts";
import type { PeriodRange } from "@/lib/period";
import type { CostType, NeedType, OverviewCategoryRow, OverviewTotals } from "@/lib/types";

const num = (raw: unknown): number => Number(raw ?? 0);

export async function getPeriodTotals(
  workspaceId: number,
  r: PeriodRange,
  excludeAccounts: string[] = [],
): Promise<OverviewTotals> {
  const db = requireV3Database();
  return inWorkspace(db, workspaceId, async (tx) => {
    // Same rule as Home and the budget: refunds reduce spending, transfers are neutral.
    const totals = await cashBetween(tx, workspaceId, r.from, r.to, excludeAccounts);
    return {
      income: totals.income,
      expenses: totals.spend,
      net: totals.net,
      savingsRate: totals.income > 0 ? totals.net / totals.income : null,
    };
  });
}

/** Income and expenses per YYYY-MM inside the range. */
export async function getMonthlyFlow(
  workspaceId: number,
  r: PeriodRange,
  startDay = 1,
  excludeAccounts: string[] = [],
) {
  const db = requireV3Database();
  return inWorkspace(db, workspaceId, async (tx) => {
    const raw = await tx.all<{ month: string; income: string; expenses: string }>(
      `SELECT to_char(t.date - $5::int, 'YYYY-MM') AS month,
              COALESCE(SUM(CASE WHEN t.flow_type = 'income' THEN t.cash_amount END), 0)::text AS income,
              COALESCE(SUM(CASE WHEN t.flow_type <> 'income' THEN -t.cash_amount END), 0)::text AS expenses
         FROM v_cash_rows t
        WHERE t.workspace_id = $1 AND t.date >= $2 AND t.date <= $3
          AND t.account_number <> ALL($4::text[])
        GROUP BY to_char(t.date - $5::int, 'YYYY-MM')`,
      [workspaceId, r.from, r.to, excludeAccounts, startDay - 1],
    );
    const rows = roundSums(
      raw.map((row) => ({
        month: row.month,
        income: num(row.income),
        expenses: num(row.expenses),
      })),
      "income",
      "expenses",
    );
    const byMonth = new Map(rows.map((x) => [x.month, x]));
    return r.months.map((m) => byMonth.get(m) ?? { month: m, income: 0, expenses: 0 });
  });
}

/** Expense split by 50/30/20 bucket and by fixed/variable/unplanned. Uncategorised spend is reported apart. */
export async function getSpendingTypeSplit(
  workspaceId: number,
  r: PeriodRange,
  excludeAccounts: string[] = [],
) {
  const db = requireV3Database();
  return inWorkspace(db, workspaceId, async (tx) => {
    const raw = await tx.all<{
      needType: NeedType | null;
      costType: CostType | null;
      amount: string;
    }>(
      `SELECT c.need_type AS "needType", c.cost_type AS "costType", SUM(t.spend)::text AS amount
         FROM v_spend_rows t LEFT JOIN categories c ON c.id = t.category_id
        WHERE t.workspace_id = $1 AND t.date >= $2 AND t.date <= $3
          AND t.account_number <> ALL($4::text[])
        GROUP BY c.need_type, c.cost_type`,
      [workspaceId, r.from, r.to, excludeAccounts],
    );
    const rows = roundSums(
      raw.map((row) => ({ ...row, amount: num(row.amount) })),
      "amount",
    );
    const byNeed: Record<NeedType, number> = { need: 0, want: 0, saving: 0 };
    const byCost: Record<CostType, number> = { fixed: 0, variable: 0, unplanned: 0 };
    let uncategorized = 0;
    for (const x of rows) {
      if (!x.needType || !x.costType) {
        uncategorized += x.amount;
        continue;
      }
      byNeed[x.needType] += x.amount;
      byCost[x.costType] += x.amount;
    }
    return { byNeed, byCost, uncategorized };
  });
}

/** Expense per top-level category (children rolled up), with a per-month breakdown and comparison totals. */
export async function getCategoryRows(
  workspaceId: number,
  r: PeriodRange,
  previous: PeriodRange,
  lastYear: PeriodRange,
  startDay = 1,
  excludeAccounts: string[] = [],
): Promise<OverviewCategoryRow[]> {
  const db = requireV3Database();
  return inWorkspace(db, workspaceId, async (tx) => {
    const sumBy = async (from: string, to: string, byMonth: boolean) => {
      const params = byMonth
        ? [workspaceId, from, to, excludeAccounts, startDay - 1]
        : [workspaceId, from, to, excludeAccounts];
      const raw = await tx.all<{
        key: number;
        month?: string;
        needType?: NeedType;
        amount: string;
      }>(
        `SELECT COALESCE(c.parent_id, c.id)::int AS key${
          byMonth
            ? `, to_char(t.date - $5::int, 'YYYY-MM') AS month, c.need_type AS "needType"`
            : ""
        },
                SUM(t.spend)::text AS amount
           FROM v_spend_rows t JOIN categories c ON c.id = t.category_id
          WHERE t.workspace_id = $1 AND t.date >= $2 AND t.date <= $3
            AND t.account_number <> ALL($4::text[])
          GROUP BY COALESCE(c.parent_id, c.id)${
            byMonth ? `, to_char(t.date - $5::int, 'YYYY-MM'), c.need_type` : ""
          }`,
        params as import("@penny/db").SqlValue[],
      );
      return roundSums(
        raw.map((row) => ({
          key: Number(row.key),
          ...(row.month !== undefined ? { month: row.month } : {}),
          ...(row.needType !== undefined ? { needType: row.needType } : {}),
          amount: num(row.amount),
        })),
        "amount",
      );
    };

    const current = await sumBy(r.from, r.to, true);
    const prev = new Map(
      (await sumBy(previous.from, previous.to, false)).map((x) => [x.key, x.amount]),
    );
    const ly = new Map(
      (await sumBy(lastYear.from, lastYear.to, false)).map((x) => [x.key, x.amount]),
    );
    const cats = new Map(
      (
        await tx.all<{ id: number; name: string; color: string; icon: string | null }>(
          `SELECT id::int AS id, name, color, icon FROM categories
            WHERE workspace_id = $1 AND kind = 'expense'`,
          [workspaceId],
        )
      ).map((c) => [Number(c.id), c]),
    );

    const rows = new Map<number, OverviewCategoryRow>();
    for (const x of current) {
      const cat = cats.get(x.key);
      if (!cat) continue;
      const row = rows.get(x.key) ?? {
        categoryId: Number(cat.id),
        name: cat.name,
        color: cat.color,
        icon: cat.icon,
        byNeed: {},
        spent: 0,
        monthly: Object.fromEntries(r.months.map((m) => [m, 0])),
        previous: prev.get(x.key) ?? 0,
        lastYear: ly.get(x.key) ?? 0,
      };
      row.spent += x.amount;
      if (x.month) row.monthly[x.month] = (row.monthly[x.month] ?? 0) + x.amount;
      if (x.needType) row.byNeed[x.needType] = (row.byNeed[x.needType] ?? 0) + x.amount;
      rows.set(x.key, row);
    }
    return [...rows.values()].sort((a, b) => b.spent - a.spent);
  });
}
