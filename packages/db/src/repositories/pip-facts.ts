import { withWorkspace, type SqlClient } from "../client";

const WALL = "YYYY-MM-DD HH24:MI:SS";
const wall = (column: string) => `to_char(${column} AT TIME ZONE 'Asia/Jerusalem', '${WALL}')`;

function n(raw: unknown): number {
  if (typeof raw === "number") return raw;
  const parsed = Number(raw ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

export interface PipTxnAccountRow {
  provider: string;
  account: string;
  transactionCount: number;
  installments: number;
}

export async function listPipTransactionAccounts(
  client: SqlClient,
  workspaceId: string,
): Promise<PipTxnAccountRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      provider: string;
      account: string;
      transactionCount: number;
      installments: number;
    }>(
      `SELECT provider, account_number AS account,
              COUNT(*)::int AS "transactionCount",
              SUM(CASE WHEN installment_total IS NOT NULL AND installment_total > 1 THEN 1 ELSE 0 END)::int AS installments
       FROM transactions
       WHERE workspace_id = $1 AND NOT is_excluded AND deleted_at IS NULL
       GROUP BY provider, account_number
       ORDER BY provider, account_number`,
      [workspaceId],
    );
    return rows.map((row) => ({
      provider: row.provider,
      account: row.account,
      transactionCount: n(row.transactionCount),
      installments: n(row.installments),
    }));
  });
}

export interface PipSpendingQuery {
  from: string;
  to: string;
  category?: string;
  merchant?: string;
}

export interface PipSpendingData {
  categories: { name: string; amount: number }[];
  merchants: { merchant: string; amount: number; count: number }[];
  income: number;
  spend: number;
  count: number;
  spendTotal: number;
}

export async function getPipSpendingData(
  client: SqlClient,
  workspaceId: string,
  query: PipSpendingQuery,
): Promise<PipSpendingData> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const filterConds: string[] = [];
    const filterParams: (string | number)[] = [workspaceId, query.from, query.to];
    if (query.category) {
      const idx = filterParams.length + 1;
      filterConds.push(` AND (c.name ILIKE $${idx} OR p.name ILIKE $${idx})`);
      filterParams.push(`%${query.category}%`);
    }
    if (query.merchant) {
      const idx = filterParams.length + 1;
      filterConds.push(` AND lower(t.description) LIKE $${idx}`);
      filterParams.push(`%${query.merchant.toLowerCase()}%`);
    }
    const categoryOnly = query.category
      ? ` AND (c.name ILIKE $4 OR p.name ILIKE $4)`
      : "";
    const categoryOnlyParams = query.category
      ? [workspaceId, query.from, query.to, `%${query.category}%`]
      : [workspaceId, query.from, query.to];

    const catRows = await tx.all<{ category_name: string; amount: number }>(
      `SELECT COALESCE(p.name, c.name, 'Uncategorized') AS category_name,
              SUM(t.spend)::float8 AS amount
       FROM v_spend_rows t
       JOIN transactions tx ON tx.id = t.transaction_id
       LEFT JOIN categories c ON c.id = t.category_id
       LEFT JOIN categories p ON p.id = c.parent_id
       WHERE t.workspace_id = $1 AND t.date >= $2::date AND t.date <= $3::date${filterConds.join("")}
       GROUP BY 1 ORDER BY SUM(t.spend) DESC LIMIT 12`,
      filterParams,
    );
    const merchantRows = await tx.all<{
      merchant: string;
      amount: number;
      count: number;
    }>(
      `SELECT COALESCE(NULLIF(t.merchant_key, ''), t.description) AS merchant,
              SUM(t.spend)::float8 AS amount,
              COUNT(DISTINCT t.transaction_id)::int AS count
       FROM v_spend_rows t
       LEFT JOIN categories c ON c.id = t.category_id
       LEFT JOIN categories p ON p.id = c.parent_id
       WHERE t.workspace_id = $1 AND t.date >= $2::date AND t.date <= $3::date${categoryOnly}
       GROUP BY 1 ORDER BY SUM(t.spend) DESC LIMIT 10`,
      categoryOnlyParams,
    );
    const totals = await tx.get<{ income: number; spend: number }>(
      `SELECT COALESCE(SUM(CASE WHEN flow_type = 'income' THEN cash_amount END), 0)::float8 AS income,
              COALESCE(SUM(CASE WHEN flow_type <> 'income' THEN -cash_amount END), 0)::float8 AS spend
       FROM v_cash_rows
       WHERE workspace_id = $1 AND date >= $2::date AND date <= $3::date`,
      [workspaceId, query.from, query.to],
    );
    const filtered = await tx.get<{ count: number; total: number }>(
      `SELECT COUNT(DISTINCT t.transaction_id)::int AS count,
              COALESCE(SUM(t.spend), 0)::float8 AS total
       FROM v_spend_rows t
       LEFT JOIN categories c ON c.id = t.category_id
       LEFT JOIN categories p ON p.id = c.parent_id
       WHERE t.workspace_id = $1 AND t.date >= $2::date AND t.date <= $3::date${filterConds.join("")}`,
      filterParams,
    );
    return {
      categories: catRows.map((row) => ({ name: row.category_name, amount: n(row.amount) })),
      merchants: merchantRows.map((row) => ({
        merchant: row.merchant,
        amount: n(row.amount),
        count: n(row.count),
      })),
      income: n(totals?.income),
      spend: n(totals?.spend),
      count: n(filtered?.count),
      spendTotal: n(filtered?.total),
    };
  });
}

export interface PipIncomeData {
  monthly: { month: string; amount: number }[];
  sources: { name: string; amount: number; count: number }[];
}

export async function getPipIncomeData(
  client: SqlClient,
  workspaceId: string,
): Promise<PipIncomeData> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const monthly = await tx.all<{ month: string; amount: number }>(
      `SELECT to_char(date, 'YYYY-MM') AS month, SUM(cash_amount)::float8 AS amount
       FROM v_cash_rows
       WHERE workspace_id = $1 AND flow_type = 'income'
         AND date >= (CURRENT_DATE - INTERVAL '12 months')::date
       GROUP BY month ORDER BY month`,
      [workspaceId],
    );
    const sources = await tx.all<{ name: string; amount: number; count: number }>(
      `SELECT COALESCE(NULLIF(t.merchant_key, ''), c.name, t.description) AS name,
              SUM(t.personal_amount)::float8 AS amount, COUNT(*)::int AS count
       FROM v_income_rows t LEFT JOIN categories c ON c.id = t.category_id
       WHERE t.workspace_id = $1 AND t.date >= (CURRENT_DATE - INTERVAL '12 months')::date
       GROUP BY 1 ORDER BY SUM(t.personal_amount) DESC LIMIT 10`,
      [workspaceId],
    );
    return {
      monthly: monthly.map((row) => ({ month: row.month, amount: n(row.amount) })),
      sources: sources.map((row) => ({
        name: row.name,
        amount: n(row.amount),
        count: n(row.count),
      })),
    };
  });
}

export interface PipBudgetData {
  budgets: { categoryId: number; monthlyAmount: number }[];
  spend: { categoryId: number; amount: number }[];
  categories: { id: number; name: string }[];
}

export async function getPipBudgetData(
  client: SqlClient,
  workspaceId: string,
  from: string,
  to: string,
): Promise<PipBudgetData> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const budgets = await tx.all<{ categoryId: number; monthlyAmount: number }>(
      `SELECT category_id::int AS "categoryId", monthly_amount::float8 AS "monthlyAmount"
       FROM budgets WHERE workspace_id = $1 ORDER BY category_id, id`,
      [workspaceId],
    );
    const spend = await tx.all<{ categoryId: number; amount: number }>(
      `SELECT COALESCE(c.parent_id, c.id)::int AS "categoryId", SUM(t.spend)::float8 AS amount
       FROM v_spend_rows t JOIN categories c ON c.id = t.category_id
       WHERE t.workspace_id = $1 AND t.date >= $2::date AND t.date <= $3::date
       GROUP BY 1`,
      [workspaceId, from, to],
    );
    const categories = await tx.all<{ id: number; name: string }>(
      `SELECT id::int AS id, name FROM categories
       WHERE workspace_id = $1 AND kind = 'expense' ORDER BY name`,
      [workspaceId],
    );
    return {
      budgets: budgets.map((row) => ({
        categoryId: n(row.categoryId),
        monthlyAmount: n(row.monthlyAmount),
      })),
      spend: spend.map((row) => ({ categoryId: n(row.categoryId), amount: n(row.amount) })),
      categories: categories.map((row) => ({ id: n(row.id), name: row.name })),
    };
  });
}

export interface PipGoalRow {
  id: number;
  name: string;
  targetAmount: number;
  targetDate: string;
  savedAmount: number;
}

export async function listPipGoals(
  client: SqlClient,
  workspaceId: string,
): Promise<PipGoalRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      id: number;
      name: string;
      targetAmount: number;
      targetDate: string | null;
      savedAmount: number;
    }>(
      `SELECT g.id::int AS id, g.name,
              g.target_amount::float8 AS "targetAmount",
              g.target_date::text AS "targetDate",
              (g.saved_amount + COALESCE((
                 SELECT SUM(l.contribution)
                 FROM goal_links l JOIN transactions t ON t.id = l.transaction_id
                 WHERE l.goal_id = g.id AND NOT t.is_excluded AND t.deleted_at IS NULL
                   AND t.kind = 'transfer' AND t.status = 'completed'
               ), 0))::float8 AS "savedAmount"
       FROM goals g WHERE g.workspace_id = $1 ORDER BY g.target_date`,
      [workspaceId],
    );
    return rows.map((row) => ({
      id: n(row.id),
      name: row.name,
      targetAmount: n(row.targetAmount),
      targetDate: row.targetDate ?? "",
      savedAmount: n(row.savedAmount),
    }));
  });
}

export interface PipFeeRow {
  name: string;
  amount: number;
  count: number;
}

export async function listPipFeeRows(
  client: SqlClient,
  workspaceId: string,
): Promise<PipFeeRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{ category_name: string; amount: number; count: number }>(
      `SELECT COALESCE(c.name, 'Uncategorized') AS category_name,
              SUM(t.spend)::float8 AS amount, COUNT(*)::int AS count
       FROM v_spend_rows t
       LEFT JOIN categories c ON c.id = t.category_id
       LEFT JOIN categories p ON p.id = c.parent_id
       WHERE t.workspace_id = $1
         AND t.date >= (CURRENT_DATE - INTERVAL '12 months')::date
         AND (c.name IN ('Fees & Taxes', 'Bank Fees', 'Interest', 'Income Tax')
              OR p.name IN ('Fees & Taxes', 'Money Movement'))
       GROUP BY 1 ORDER BY SUM(t.spend) DESC LIMIT 10`,
      [workspaceId],
    );
    return rows.map((row) => ({
      name: row.category_name,
      amount: n(row.amount),
      count: n(row.count),
    }));
  });
}

export interface PipPolicyRow {
  id: number;
  name: string;
  kind: string;
  provider: string | null;
  monthlyPremium: number;
  renewalMonth: string | null;
}

export async function listPipPolicies(
  client: SqlClient,
  workspaceId: string,
): Promise<PipPolicyRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      id: number;
      name: string;
      kind: string;
      provider: string | null;
      monthlyPremium: number;
      renewalMonth: string | null;
    }>(
      `SELECT id::int AS id, name, kind, provider,
              COALESCE(monthly_premium, 0)::float8 AS "monthlyPremium",
              renewal_month::text AS "renewalMonth"
       FROM insurance_policies
       WHERE workspace_id = $1
       ORDER BY renewal_month IS NULL, renewal_month, kind, name`,
      [workspaceId],
    );
    return rows.map((row) => ({
      id: n(row.id),
      name: row.name,
      kind: row.kind,
      provider: row.provider ?? null,
      monthlyPremium: n(row.monthlyPremium),
      renewalMonth: row.renewalMonth ?? null,
    }));
  });
}

export interface PipSyncHealthRow {
  provider: string;
  status: "ok" | "stale" | "error" | "never";
  lastSyncAt: string | null;
  errorMessage: string | null;
}

export async function getPipSyncHealth(
  client: SqlClient,
  workspaceId: string,
): Promise<PipSyncHealthRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      provider: string;
      status: "ok" | "stale" | "error" | "never";
      lastSyncAt: string | null;
      errorMessage: string | null;
    }>(
      `SELECT creds.provider,
              CASE
                WHEN latest.status IS NULL THEN 'never'
                WHEN latest.status = 'failed' THEN 'error'
                WHEN latest.completed_at IS NULL THEN 'never'
                WHEN latest.completed_at < now() - INTERVAL '24 hours' THEN 'stale'
                ELSE 'ok'
              END AS status,
              CASE WHEN latest.status IS NULL OR latest.completed_at IS NULL THEN NULL
                   ELSE ${wall("latest.completed_at")} END AS "lastSyncAt",
              CASE WHEN latest.status = 'failed' THEN latest.error_message ELSE NULL END AS "errorMessage"
       FROM (
         SELECT id, provider
         FROM bank_credentials WHERE workspace_id = $1 ORDER BY provider, id
       ) creds
       LEFT JOIN LATERAL (
         SELECT status, completed_at, error_message
         FROM sync_runs
         WHERE workspace_id = $1 AND credential_id = creds.id
         ORDER BY started_at DESC, id DESC LIMIT 1
       ) latest ON true
       ORDER BY creds.provider, creds.id`,
      [workspaceId],
    );
    return rows.map((row) => ({
      provider: row.provider,
      status: row.status,
      lastSyncAt: row.lastSyncAt ?? null,
      errorMessage: row.errorMessage ?? null,
    }));
  });
}

export async function latestPipSyncStartMs(
  client: SqlClient,
  workspaceId: string,
): Promise<number | null> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ ms: number | null }>(
      `SELECT (EXTRACT(EPOCH FROM MAX(started_at)) * 1000)::float8 AS ms FROM sync_runs`,
    );
    return row?.ms == null ? null : n(row.ms);
  });
}

export interface PipCategoryRow {
  id: number;
  name: string;
  kind: string;
  parentId: number | null;
}

export async function listPipCategories(
  client: SqlClient,
  workspaceId: string,
  kind?: string,
): Promise<PipCategoryRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const params: (string | number | null)[] = [workspaceId, kind ?? null];
    const rows = await tx.all<{
      id: number;
      name: string;
      kind: string;
      parentId: number | null;
    }>(
      `SELECT id::int AS id, name, kind, parent_id::int AS "parentId"
       FROM categories WHERE workspace_id = $1 AND ($2::text IS NULL OR kind = $2) ORDER BY name`,
      params,
    );
    return rows.map((row) => ({
      id: n(row.id),
      name: row.name,
      kind: row.kind,
      parentId: row.parentId == null ? null : n(row.parentId),
    }));
  });
}

export interface PipTransactionSearchInput {
  from?: string;
  to?: string;
  query?: string;
  category?: string;
  kind?: "expense" | "income" | "transfer";
  limit?: number;
}

export interface PipTransactionRow {
  id: number;
  date: string;
  description: string;
  amount: number;
  kind: string;
  category: string;
  account: string;
}

export async function searchPipTransactions(
  client: SqlClient,
  workspaceId: string,
  input: PipTransactionSearchInput,
): Promise<{ total: number; transactions: PipTransactionRow[] }> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const where = ["t.workspace_id = $1", "t.status = 'completed'", "NOT t.is_excluded"];
    const params: (string | number)[] = [workspaceId];
    if (input.from) {
      const idx = params.length + 1;
      params.push(input.from);
      where.push(`t.date >= $${idx}::date`);
    }
    if (input.to) {
      const idx = params.length + 1;
      params.push(input.to);
      where.push(`t.date <= $${idx}::date`);
    }
    if (input.query) {
      const idx = params.length + 1;
      params.push(`%${input.query.toLowerCase()}%`);
      where.push(
        `(lower(t.description) LIKE $${idx} OR lower(COALESCE(t.merchant_key, '')) LIKE $${idx})`,
      );
    }
    if (input.category) {
      const idx = params.length + 1;
      params.push(`%${input.category}%`);
      where.push(`(c.name ILIKE $${idx} OR p.name ILIKE $${idx})`);
    }
    if (input.kind) {
      const idx = params.length + 1;
      params.push(input.kind);
      where.push(`t.kind = $${idx}`);
    }
    const limit = Math.min(50, Math.max(1, input.limit ?? 15));
    const base = `FROM transactions t
      LEFT JOIN categories c ON c.id = t.category_id
      LEFT JOIN categories p ON p.id = c.parent_id
      WHERE ${where.join(" AND ")}`;
    const rows = await tx.all<{
      id: number;
      date: string;
      description: string;
      amount: number;
      kind: string;
      category: string;
      account: string;
    }>(
      `SELECT t.id::int AS id, t.date::text AS date, t.description,
              t.charged_amount::float8 AS amount, t.kind,
              COALESCE(c.name, p.name, 'Uncategorized') AS category,
              t.account_number AS account
       ${base} ORDER BY t.date DESC, t.id DESC LIMIT $${params.length + 1}`,
      [...params, limit],
    );
    const totalRow = await tx.get<{ total: number }>(
      `SELECT COUNT(*)::int AS total ${base}`,
      params,
    );
    return {
      total: n(totalRow?.total),
      transactions: rows.map((row) => ({
        id: n(row.id),
        date: row.date,
        description: row.description,
        amount: n(row.amount),
        kind: row.kind,
        category: row.category,
        account: row.account,
      })),
    };
  });
}

export async function getPipAttentionCounts(
  client: SqlClient,
  workspaceId: string,
): Promise<{ uncategorized: number; lowConfidence: number; flagged: number }> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{
      uncategorized: number;
      lowConfidence: number;
      flagged: number;
    }>(
      `SELECT
         COUNT(*) FILTER (
           WHERE category_id IS NULL AND kind = 'expense' AND status = 'completed' AND NOT is_excluded
         )::int AS uncategorized,
         COUNT(*) FILTER (
           WHERE ai_confidence IS NOT NULL AND ai_confidence <= 4 AND category_source = 'ai'
             AND status = 'completed' AND NOT is_excluded
         )::int AS "lowConfidence",
         COUNT(*) FILTER (
           WHERE needs_review AND status = 'completed' AND NOT is_excluded
         )::int AS flagged
       FROM transactions WHERE workspace_id = $1`,
      [workspaceId],
    );
    return {
      uncategorized: n(row?.uncategorized),
      lowConfidence: n(row?.lowConfidence),
      flagged: n(row?.flagged),
    };
  });
}

export interface PipAskPeriodInput {
  from: string;
  to: string;
  kind: "spend" | "income";
  categoryId?: number;
  merchant?: string;
}

export async function askPeriodActivity(
  client: SqlClient,
  workspaceId: string,
  input: PipAskPeriodInput,
): Promise<{
  total: number;
  count: number;
  top: { date: string; description: string; amount: number }[];
}> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const amount = input.kind === "income" ? "t.personal_amount" : "t.spend";
    const view = input.kind === "income" ? "v_income_rows" : "v_spend_rows";
    const conditions = ["t.workspace_id = $1", "t.date >= $2::date", "t.date <= $3::date"];
    const params: (string | number)[] = [workspaceId, input.from, input.to];
    if (input.categoryId != null) {
      const idx = params.length + 1;
      params.push(input.categoryId);
      conditions.push(
        `(t.category_id = $${idx} OR t.category_id IN (SELECT id FROM categories WHERE workspace_id = $1 AND parent_id = $${idx}))`,
      );
    }
    if (input.merchant) {
      const idx = params.length + 1;
      params.push(`%${input.merchant.toLowerCase()}%`);
      conditions.push(`lower(t.description) LIKE $${idx}`);
    }
    const where = conditions.join(" AND ");
    const totals = await tx.get<{ total: number; count: number }>(
      `SELECT COALESCE(SUM(${amount}), 0)::float8 AS total,
              COUNT(*)::int AS count
       FROM ${view} t
       WHERE ${where}`,
      params,
    );
    const top = await tx.all<{ date: string; description: string; amount: number }>(
      `SELECT t.date::text AS date, t.description, SUM(${amount})::float8 AS amount
       FROM ${view} t
       WHERE ${where}
       GROUP BY t.transaction_id, t.date, t.description
       ORDER BY SUM(${amount}) DESC LIMIT 5`,
      params,
    );
    return {
      total: n(totals?.total),
      count: n(totals?.count),
      top: top.map((row) => ({
        date: row.date,
        description: row.description,
        amount: n(row.amount),
      })),
    };
  });
}

export async function askSavingsBetween(
  client: SqlClient,
  workspaceId: string,
  from: string,
  to: string,
): Promise<{ income: number; spent: number }> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const income = await tx.get<{ total: number }>(
      `SELECT COALESCE(SUM(personal_amount), 0)::float8 AS total
       FROM v_income_rows WHERE workspace_id = $1 AND date >= $2::date AND date <= $3::date`,
      [workspaceId, from, to],
    );
    const spent = await tx.get<{ total: number }>(
      `SELECT COALESCE(SUM(spend), 0)::float8 AS total
       FROM v_spend_rows WHERE workspace_id = $1 AND date >= $2::date AND date <= $3::date`,
      [workspaceId, from, to],
    );
    return { income: n(income?.total), spent: n(spent?.total) };
  });
}

export async function askMonthlyAggregates(
  client: SqlClient,
  workspaceId: string,
  from: string,
  to: string,
): Promise<{
  expensesByCategory: { month: string; category: string; total: number }[];
  incomeByMonth: { month: string; total: number }[];
  topMerchantRows: { description: string; amount: number }[];
}> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const expensesByCategory = await tx.all<{
      month: string;
      category: string;
      total: number;
    }>(
      `SELECT to_char(t.date, 'YYYY-MM') AS month,
              COALESCE(p.name, c.name, 'Uncategorized') AS category,
              ROUND(SUM(t.spend))::int AS total
       FROM v_spend_rows t
       LEFT JOIN categories c ON c.id = t.category_id
       LEFT JOIN categories p ON p.id = c.parent_id
       WHERE t.workspace_id = $1 AND t.date >= $2::date AND t.date <= $3::date
       GROUP BY 1, 2 ORDER BY 1`,
      [workspaceId, from, to],
    );
    const incomeByMonth = await tx.all<{ month: string; total: number }>(
      `SELECT to_char(date, 'YYYY-MM') AS month, ROUND(SUM(personal_amount))::int AS total
       FROM v_income_rows
       WHERE workspace_id = $1 AND date >= $2::date AND date <= $3::date
       GROUP BY 1 ORDER BY 1`,
      [workspaceId, from, to],
    );
    const topMerchantRows = await tx.all<{ description: string; amount: number }>(
      `SELECT t.description, t.personal_amount::float8 AS amount
       FROM v_spend_rows t
       WHERE t.workspace_id = $1 AND t.date >= $2::date AND t.date <= $3::date`,
      [workspaceId, from, to],
    );
    return {
      expensesByCategory: expensesByCategory.map((row) => ({
        month: row.month,
        category: row.category,
        total: n(row.total),
      })),
      incomeByMonth: incomeByMonth.map((row) => ({
        month: row.month,
        total: n(row.total),
      })),
      topMerchantRows: topMerchantRows.map((row) => ({
        description: row.description,
        amount: n(row.amount),
      })),
    };
  });
}

export async function askDescriptions(
  client: SqlClient,
  workspaceId: string,
): Promise<string[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{ description: string }>(
      `SELECT DISTINCT description FROM transactions
       WHERE workspace_id = $1 AND description IS NOT NULL LIMIT 5000`,
      [workspaceId],
    );
    return rows.map((row) => row.description);
  });
}

export async function savePipEvalRunGlobal(
  client: SqlClient,
  input: { suite: string; total: number; passed: number; failed: number; payload: unknown },
): Promise<void> {
  await client.query(
    `INSERT INTO pip_eval_runs (workspace_id, suite, total, passed, failed, payload_json)
     VALUES (NULL, $1, $2, $3, $4, $5::jsonb)`,
    [
      input.suite,
      input.total,
      input.passed,
      input.failed,
      JSON.stringify(input.payload).slice(0, 64_000),
    ],
  );
}

export async function prunePipEvaluationsGlobal(client: SqlClient): Promise<number> {
  const result = await client.query(
    `DELETE FROM pip_eval_runs
     WHERE workspace_id IS NULL AND created_at < now() - interval '365 days'`,
  );
  return result.rowCount ?? 0;
}


export async function listPipWorkspaceIds(client: SqlClient): Promise<string[]> {
  const rows = await client.all<{ id: string }>(
    "SELECT id::text AS id FROM workspaces ORDER BY id",
  );
  return rows.map((row) => row.id);
}

