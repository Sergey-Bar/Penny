import "server-only";

import { inWorkspace } from "@penny/db";
import { roundSums } from "@/lib/money";
import { requireV3Database } from "@/server/v3/db";
import { toLocalISODate, israelNoon } from "../../lib/date-utils";
import type { FiPayload } from "@/lib/types";

const num = (raw: unknown): number => Number(raw ?? 0);

const BASE = `t.workspace_id = $1 AND t.date >= $2 AND t.date <= $3
  AND t.status = 'completed' AND NOT t.is_excluded AND t.deleted_at IS NULL
  AND UPPER(COALESCE(t.charged_currency, t.original_currency, 'ILS')) = 'ILS'
  AND t.account_number <> ALL($4::text[])`;

/** First and last day of the `count` complete months ending `endBack` months before this one. */
function window(today: Date, endBack: number, count: number) {
  const to = new Date(today.getFullYear(), today.getMonth() - endBack, 0);
  const from = new Date(today.getFullYear(), today.getMonth() - endBack - count, 1);
  return { from: toLocalISODate(from), to: toLocalISODate(to) };
}

export async function getMonthlyAverages(
  workspaceId: number,
  today = israelNoon(),
  excludeAccounts: string[] = [],
) {
  const db = requireV3Database();
  return inWorkspace(db, workspaceId, async (tx) => {
    const w = window(today, 0, 12);
    const raw = await tx.all<{ month: string; income: string; expenses: string }>(
      `SELECT to_char(t.date, 'YYYY-MM') AS month,
              COALESCE(SUM(CASE WHEN t.kind = 'income' THEN t.personal_amount END), 0)::text AS income,
              COALESCE(SUM(CASE WHEN t.kind = 'expense' THEN -t.personal_amount END), 0)::text AS expenses
         FROM transactions t WHERE ${BASE} GROUP BY 1`,
      [workspaceId, w.from, w.to, excludeAccounts],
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
    const n = rows.length;
    return {
      monthsOfData: n,
      monthlyIncome: n ? rows.reduce((s, r) => s + r.income, 0) / n : 0,
      monthlyExpenses: n ? rows.reduce((s, r) => s + r.expenses, 0) / n : 0,
    };
  });
}

/** Personal inflation: how each top-level category's spend changed year on year, weighted by this year's share. */
export async function getPersonalInflation(
  workspaceId: number,
  today = israelNoon(),
  excludeAccounts: string[] = [],
): Promise<FiPayload["inflation"]> {
  const db = requireV3Database();
  return inWorkspace(db, workspaceId, async (tx) => {
    const sum = async (from: string, to: string) =>
      new Map(
        roundSums(
          (
            await tx.all<{ key: number; amount: string }>(
              `SELECT COALESCE(c.parent_id, c.id)::int AS key, SUM(t.spend)::text AS amount
                 FROM v_spend_rows t JOIN categories c ON c.id = t.category_id
                WHERE t.workspace_id = $1 AND t.date >= $2 AND t.date <= $3
                  AND t.account_number <> ALL($4::text[])
                GROUP BY 1`,
              [workspaceId, from, to, excludeAccounts],
            )
          ).map((row) => ({ key: Number(row.key), amount: num(row.amount) })),
          "amount",
        ).map((r) => [r.key, r.amount]),
      );
    const cur = window(today, 0, 12);
    const prev = window(today, 12, 12);
    const current = await sum(cur.from, cur.to);
    const previous = await sum(prev.from, prev.to);
    const cats = (
      await tx.all<{ id: number; name: string; color: string }>(
        `SELECT id::int AS id, name, color FROM categories
          WHERE workspace_id = $1 AND kind = 'expense'`,
        [workspaceId],
      )
    ).map((c) => ({ ...c, id: Number(c.id) }));

    // Only categories with spend in both years can show a change.
    const both = cats.filter((c) => (current.get(c.id) ?? 0) > 0 && (previous.get(c.id) ?? 0) > 0);
    const total = both.reduce((s, c) => s + current.get(c.id)!, 0);
    const categories = both
      .map((c) => {
        const cv = current.get(c.id)!;
        const pv = previous.get(c.id)!;
        return {
          categoryId: c.id,
          name: c.name,
          color: c.color,
          previous: pv,
          current: cv,
          change: cv / pv - 1,
          weight: cv / total,
        };
      })
      .sort((a, b) => b.weight - a.weight);
    return {
      rate: categories.length ? categories.reduce((s, c) => s + c.change * c.weight, 0) : null,
      categories,
    };
  });
}
