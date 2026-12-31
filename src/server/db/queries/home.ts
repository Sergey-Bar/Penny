import "server-only";
import { inWorkspace } from "@penny/db";
import { roundSums, roundCents } from "@/lib/money";
import { DRIFT_TOLERANCE } from "@/lib/balance-drift";

import { ownerClause } from "@/server/lib/owner-scope";
import { requireV3Database, v3Database } from "@/server/v3/db";
import * as legacy from "./home-legacy";
import { toLocalISODate, israelNoon } from "../../lib/date-utils";
import { cashBetween } from "../../finance/facts";
import type {
  HomeBankHealthItem,
  HomeCashFlow,
  HomeCategoryBlock,
  HomeCategorySnapshotItem,
  HomeHistoricalTrendPoint,
  HomeNeedsAttention,
  HomeRecentTransaction,
  NeedType,
} from "@/lib/types";
import { BANK_PROVIDERS } from "@/lib/types";

const num = (raw: unknown): number => Number(raw ?? 0);

function pgPlaceholders(sql: string, start: number): string {
  let i = start;
  return sql.replace(/\?/g, () => `$${i++}`);
}

/** True once anything financial exists, so Home can render the first-run card on the first paint. */
export async function hasFinancialData(workspaceId: number): Promise<boolean> {
  if (!v3Database()) return legacy.hasFinancialData(workspaceId);
  const db = requireV3Database();
  return inWorkspace(db, workspaceId, async (tx) => {
    const row = await tx.get<{ present: boolean }>(
      `SELECT EXISTS(SELECT 1 FROM transactions WHERE workspace_id = $1)
           OR EXISTS(SELECT 1 FROM assets WHERE workspace_id = $1) AS present`,
      [workspaceId],
    );
    return Boolean(row?.present);
  });
}

export async function getCashFlow(
  workspaceId: number,
  from: string,
  to: string,
): Promise<HomeCashFlow> {
  if (!v3Database()) return legacy.getCashFlow(workspaceId, from, to);
  const db = requireV3Database();
  return inWorkspace(db, workspaceId, async (tx) => {
    // One definition for the whole app: refunds reduce spending, transfers are neutral.
    const totals = await cashBetween(tx, workspaceId, from, to);
    return { income: totals.income, expenses: totals.spend, net: totals.net };
  });
}

export async function getHistoricalTrend(
  workspaceId: number,
  monthsBack: number,
): Promise<HomeHistoricalTrendPoint[]> {
  if (!v3Database()) return legacy.getHistoricalTrend(workspaceId, monthsBack);
  const db = requireV3Database();
  return inWorkspace(db, workspaceId, async (tx) => {
    const now = israelNoon();
    const currentMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

    const months: { key: string; label: string; from: string; to: string }[] = [];
    for (let i = monthsBack - 1; i >= 0; i--) {
      const start = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 0);
      const key = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}`;
      months.push({
        key,
        label: start.toLocaleDateString("en-US", { month: "short" }),
        from: toLocalISODate(start),
        to: toLocalISODate(end),
      });
    }

    const o = ownerClause("", { viaTransaction: true });
    const ownerSql = o.sql ? pgPlaceholders(o.sql, 4) : "";
    // One grouped read instead of one query per month. A month with no rows simply has no row.
    const rows = await tx.all<{ month: string; total: string }>(
      `SELECT to_char(date, 'YYYY-MM') AS month, COALESCE(SUM(spend), 0)::text AS total
         FROM v_spend_rows
        WHERE workspace_id = $1 AND date >= $2 AND date <= $3${ownerSql}
        GROUP BY month`,
      [workspaceId, months[0].from, months[months.length - 1].to, ...o.params],
    );
    const totals = new Map(rows.map((row) => [row.month, num(row.total)]));

    return months.map((m) => ({
      month: m.key,
      label: m.label,
      total: roundCents(totals.get(m.key) ?? 0),
      isCurrent: m.key === currentMonthKey,
    }));
  });
}

export async function getRecentTransactionsForHome(
  workspaceId: number,
  limit: number,
): Promise<HomeRecentTransaction[]> {
  if (!v3Database()) return legacy.getRecentTransactionsForHome(workspaceId, limit);
  const db = requireV3Database();
  return inWorkspace(db, workspaceId, async (tx) => {
    const o = ownerClause("t");
    const ownerSql = o.sql ? pgPlaceholders(o.sql, 2) : "";
    const limitParam = 2 + o.params.length;
    const rows = await tx.all<{
      id: number;
      date: string;
      description: string;
      chargedAmount: string;
      chargedCurrency: string | null;
      kind: "expense" | "income" | "transfer";
      categoryName: string | null;
      categoryColor: string | null;
      categoryIcon: string | null;
      needType: NeedType | null;
    }>(
      `SELECT t.id::int AS id, t.date::text AS date, t.description,
              t.charged_amount::float8 AS "chargedAmount",
              t.charged_currency AS "chargedCurrency", t.kind,
              c.name AS "categoryName", c.color AS "categoryColor", c.icon AS "categoryIcon",
              CASE WHEN t.kind = 'expense' THEN c.need_type END AS "needType"
         FROM transactions t
         LEFT JOIN categories c ON t.category_id = c.id
        WHERE t.workspace_id = $1 AND t.status = 'completed' AND t.kind != 'transfer'
          AND NOT t.is_excluded${ownerSql}
        ORDER BY t.date DESC, t.id DESC
        LIMIT $${limitParam}`,
      [workspaceId, ...o.params, limit],
    );
    return rows.map((row) => ({
      ...row,
      id: Number(row.id),
      date: row.date.slice(0, 10),
      chargedAmount: num(row.chargedAmount),
    }));
  });
}

export async function getNeedsAttentionCounts(workspaceId: number): Promise<HomeNeedsAttention> {
  if (!v3Database()) return legacy.getNeedsAttentionCounts(workspaceId);
  const db = requireV3Database();
  return inWorkspace(db, workspaceId, async (tx) => {
    const o = ownerClause("");
    const ownerSql = o.sql ? pgPlaceholders(o.sql, 2) : "";
    const count = async (sql: string): Promise<number> => {
      const row = await tx.get<{ count: string }>(sql, [workspaceId, ...o.params]);
      return Number(row?.count ?? 0);
    };
    const uncategorized = await count(
      `SELECT COUNT(*)::int AS count FROM transactions
        WHERE workspace_id = $1 AND category_id IS NULL AND kind = 'expense' AND status = 'completed'
          AND NOT is_excluded${ownerSql}`,
    );
    const lowConfidence = await count(
      // The prompt asks for a 1-7 confidence and the UI shows "n/7", so anything at or below 4 is weak.
      `SELECT COUNT(*)::int AS count FROM transactions
        WHERE workspace_id = $1 AND ai_confidence IS NOT NULL AND ai_confidence <= 4
          AND category_source = 'ai' AND status = 'completed' AND NOT is_excluded${ownerSql}`,
    );
    const flagged = await count(
      `SELECT COUNT(*)::int AS count FROM transactions
        WHERE workspace_id = $1 AND needs_review = true AND status = 'completed'
          AND NOT is_excluded${ownerSql}`,
    );
    return { uncategorized, lowConfidence, flagged };
  });
}

export async function getBankHealth(workspaceId: number): Promise<HomeBankHealthItem[]> {
  if (!v3Database()) return legacy.getBankHealth(workspaceId);
  const db = requireV3Database();
  return inWorkspace(db, workspaceId, async (tx) => {
    const creds = await tx.all<{ id: string; provider: string; label: string }>(
      `SELECT id::text AS id, provider, label FROM bank_credentials
        WHERE workspace_id = $1 ORDER BY provider, id`,
      [workspaceId],
    );
    const perProvider = new Map<string, number>();
    for (const c of creds) perProvider.set(c.provider, (perProvider.get(c.provider) ?? 0) + 1);

    // One read for every credential's latest run and one for each provider's worst drift, instead of
    // one query per credential/provider. Both are windowed reads over the same small tables.
    const latestRuns = await tx.all<{
      credentialId: string;
      status: string;
      completedAt: string | null;
      errorMessage: string | null;
    }>(
      `SELECT credential_id::text AS "credentialId", status,
              to_char(completed_at, 'YYYY-MM-DD HH24:MI:SS') AS "completedAt",
              error_message AS "errorMessage"
         FROM (
           SELECT credential_id, status, completed_at, error_message,
                  ROW_NUMBER() OVER (PARTITION BY credential_id ORDER BY started_at DESC, id DESC) AS rn
             FROM sync_runs WHERE workspace_id = $1
         ) ranked WHERE rn = 1`,
      [workspaceId],
    );
    const latestByCredential = new Map(latestRuns.map((run) => [run.credentialId, run]));

    const driftRows = await tx.all<{ provider: string; drift: string }>(
      `SELECT provider, drift::float8 AS drift FROM (
         SELECT provider, drift,
                ROW_NUMBER() OVER (PARTITION BY provider ORDER BY ABS(drift) DESC) AS rn
           FROM account_balances
          WHERE workspace_id = $1 AND drift IS NOT NULL AND ABS(drift) >= $2
       ) ranked WHERE rn = 1`,
      [workspaceId, DRIFT_TOLERANCE],
    );
    const driftByProvider = new Map(driftRows.map((row) => [row.provider, num(row.drift)]));

    const staleThresholdMs = 24 * 60 * 60 * 1000;
    const now = Date.now();

    return creds.map(({ id, provider, label: ownLabel }) => {
      const label = (perProvider.get(provider) ?? 0) > 1 ? ownLabel : null;
      const latest = latestByCredential.get(id);
      const providerInfo = BANK_PROVIDERS.find((p) => p.id === provider);
      const providerName = providerInfo?.name ?? provider;

      if (!latest) {
        return {
          id: Number(id),
          provider,
          label,
          providerName,
          lastSyncAt: null,
          status: "never",
          errorMessage: null,
        };
      }

      if (latest.status === "failed") {
        return {
          id: Number(id),
          provider,
          label,
          providerName,
          lastSyncAt: latest.completedAt,
          status: "error",
          errorMessage: latest.errorMessage,
        };
      }

      if (!latest.completedAt) {
        return {
          id: Number(id),
          provider,
          label,
          providerName,
          lastSyncAt: null,
          status: "never",
          errorMessage: null,
        };
      }

      const ageMs = now - new Date(latest.completedAt + "Z").getTime();
      const status: "ok" | "stale" = ageMs > staleThresholdMs ? "stale" : "ok";
      return {
        id: Number(id),
        provider,
        label,
        providerName,
        lastSyncAt: latest.completedAt,
        status,
        errorMessage: null,
        drift: driftByProvider.get(provider) ?? null,
      };
    });
  });
}

async function categorySnapshot(
  tx: import("@penny/db").SqlClient,
  workspaceId: number,
  from: string,
  to: string,
  limit: number,
): Promise<HomeCategorySnapshotItem[]> {
  const categories = await tx.all<{
    id: number;
    parentId: number | null;
    name: string;
    color: string;
  }>(
    `SELECT id::int AS id, parent_id::int AS "parentId", name, color
       FROM categories WHERE workspace_id = $1 AND kind = 'expense'`,
    [workspaceId],
  );

  const parentIds = new Set<number>();
  for (const c of categories) {
    if (c.parentId != null) parentIds.add(Number(c.parentId));
  }

  const os = ownerClause("", { viaTransaction: true });
  const ownerSql = os.sql ? pgPlaceholders(os.sql, 4) : "";
  const spendRows = roundSums(
    (
      await tx.all<{ categoryId: number; amount: string }>(
        `SELECT category_id::int AS "categoryId", SUM(spend)::text AS amount
           FROM v_spend_rows
          WHERE workspace_id = $1 AND date >= $2 AND date <= $3
            AND category_id IS NOT NULL${ownerSql}
          GROUP BY category_id`,
        [workspaceId, from, to, ...os.params],
      )
    ).map((row) => ({ categoryId: Number(row.categoryId), amount: num(row.amount) })),
    "amount",
  );

  const budgetRows = await tx.all<{ categoryId: number; monthlyAmount: string }>(
    `SELECT category_id::int AS "categoryId", monthly_amount::text AS "monthlyAmount"
       FROM budgets WHERE workspace_id = $1`,
    [workspaceId],
  );

  const budgetByCategory = new Map<number, number>();
  for (const b of budgetRows) budgetByCategory.set(Number(b.categoryId), num(b.monthlyAmount));

  // Roll each leaf's spend up to its parent if it has one, else under its own id.
  const rolledSpend = new Map<number, number>();
  const rolledBudget = new Map<number, number>();

  const categoryById = new Map(categories.map((c) => [Number(c.id), c]));

  for (const row of spendRows) {
    const cat = categoryById.get(row.categoryId);
    if (!cat) continue;
    const key = cat.parentId ?? Number(cat.id);
    rolledSpend.set(key, (rolledSpend.get(key) ?? 0) + row.amount);
  }

  // Roll up budgets the same way. Parent's explicit budget takes precedence
  // over the sum of children when it exists.
  for (const cat of categories) {
    const id = Number(cat.id);
    const explicit = budgetByCategory.get(id);
    if (explicit == null) continue;
    const key = cat.parentId ?? id;
    if (cat.parentId == null && parentIds.has(id)) {
      // This is a parent with its own explicit budget — use it directly.
      rolledBudget.set(key, explicit);
    } else {
      // Leaf budget: only add if parent doesn't have its own explicit budget.
      const parentHasOwnBudget = cat.parentId != null && budgetByCategory.has(cat.parentId);
      if (parentHasOwnBudget) continue;
      rolledBudget.set(key, (rolledBudget.get(key) ?? 0) + explicit);
    }
  }

  const items: HomeCategorySnapshotItem[] = [];
  for (const [key, spent] of rolledSpend) {
    const cat = categoryById.get(key);
    if (!cat) continue;
    const budget = rolledBudget.get(key) ?? 0;
    items.push({
      categoryId: key,
      name: cat.name,
      color: cat.color,
      spent,
      budget,
      percentSpent: budget > 0 ? (spent / budget) * 100 : 0,
    });
  }

  items.sort((a, b) => b.spent - a.spent);
  return items.slice(0, limit);
}

export async function getCategorySnapshot(
  workspaceId: number,
  from: string,
  to: string,
  limit: number,
): Promise<HomeCategorySnapshotItem[]> {
  if (!v3Database()) return legacy.getCategorySnapshot(workspaceId, from, to, limit);
  const db = requireV3Database();
  return inWorkspace(db, workspaceId, (tx) => categorySnapshot(tx, workspaceId, from, to, limit));
}

/** Every expense category with spend this month (rolled up to parents), for the Home category scroll. */
export async function getCategoryScroll(
  workspaceId: number,
  from: string,
  to: string,
  trendMonths: number,
  snapshotInput?: HomeCategorySnapshotItem[],
): Promise<HomeCategoryBlock[]> {
  if (!v3Database())
    return legacy.getCategoryScroll(workspaceId, from, to, trendMonths, snapshotInput);
  const db = requireV3Database();
  return inWorkspace(db, workspaceId, async (tx) => {
    // Month keys ending at `from`'s month, oldest first.
    const [y, m] = from.split("-").map(Number);
    const months = Array.from({ length: trendMonths }, (_, i) => {
      const d = new Date(y, m - 1 - (trendMonths - 1 - i), 1);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    });
    const trendFrom = `${months[0]}-01`;
    // The caller already reads the full snapshot for the Home payload; reuse it instead of running
    // the same grouping twice per request.
    const snapshot =
      snapshotInput ?? (await categorySnapshot(tx, workspaceId, from, to, Number.MAX_SAFE_INTEGER));
    const icons = new Map(
      (
        await tx.all<{ id: number; icon: string | null }>(
          "SELECT id::int AS id, icon FROM categories WHERE workspace_id = $1",
          [workspaceId],
        )
      ).map((r) => [Number(r.id), r.icon]),
    );
    const ot = ownerClause("t", { viaTransaction: true });
    const ownerSql = ot.sql ? pgPlaceholders(ot.sql, 4) : "";
    const where = `t.workspace_id = $1 AND t.date >= $2 AND t.date <= $3${ownerSql}`;
    const trendRows = roundSums(
      (
        await tx.all<{ parentCategoryId: number; month: string; amount: string }>(
          `SELECT COALESCE(c.parent_id, c.id)::int AS "parentCategoryId",
                  to_char(t.date, 'YYYY-MM') AS month, SUM(t.spend)::text AS amount
             FROM v_spend_rows t JOIN categories c ON c.id = t.category_id
            WHERE ${where} GROUP BY COALESCE(c.parent_id, c.id), to_char(t.date, 'YYYY-MM')`,
          [workspaceId, trendFrom, to, ...ot.params],
        )
      ).map((row) => ({
        parentCategoryId: Number(row.parentCategoryId),
        month: row.month,
        amount: num(row.amount),
      })),
      "amount",
    );
    const merchantRows = roundSums(
      (
        await tx.all<{ parentCategoryId: number; merchant: string; amount: string }>(
          `SELECT /* merchant name comes from the transaction, the spend view has none */
                  COALESCE(c.parent_id, c.id)::int AS "parentCategoryId",
                  source.description AS merchant, SUM(t.spend)::text AS amount
             FROM v_spend_rows t JOIN categories c ON c.id = t.category_id
             JOIN transactions source ON source.id = t.transaction_id AND source.workspace_id = t.workspace_id
            WHERE ${where}
            GROUP BY COALESCE(c.parent_id, c.id), source.description
            ORDER BY SUM(t.spend) DESC`,
          [workspaceId, from, to, ...ot.params],
        )
      ).map((row) => ({
        parentCategoryId: Number(row.parentCategoryId),
        merchant: row.merchant,
        amount: num(row.amount),
      })),
      "amount",
    );

    return snapshot.map((c) => {
      const byMonth = new Map(
        trendRows
          .filter((r) => r.parentCategoryId === c.categoryId)
          .map((r) => [r.month, r.amount]),
      );
      return {
        ...c,
        icon: icons.get(c.categoryId) ?? null,
        trend: months.map((month) => byMonth.get(month) ?? 0),
        topMerchants: merchantRows
          .filter((r) => r.parentCategoryId === c.categoryId)
          .slice(0, 3)
          .map(({ merchant, amount }) => ({ merchant, amount })),
      };
    });
  });
}
