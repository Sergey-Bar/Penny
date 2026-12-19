import crypto from "node:crypto";
import { parseMoneyToMinor, toDecimalString } from "@penny/core/money";
import { SEED_CATEGORIES } from "@penny/core/seed-categories";
import { withWorkspace, type SqlClient } from "../client";

export interface WorkspaceBootstrap {
  workspaceId: string;
  profileId: string | null;
  categoriesCreated: number;
}

export async function ensureWorkspace(
  client: SqlClient,
  input: { name: string; slug: string; profileName?: string },
): Promise<WorkspaceBootstrap> {
  const workspace = await client.get<{ id: string }>(
    `INSERT INTO workspaces (name, slug)
     VALUES ($1, $2)
     ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, updated_at = now()
     RETURNING id`,
    [input.name, input.slug],
  );
  if (!workspace) throw new Error("[core] could not create the workspace");

  return withWorkspace(client, workspace.id, async (tx) => {
    const existingProfile = await tx.get<{ id: string }>(
      "SELECT id FROM profiles WHERE workspace_id = $1 ORDER BY id LIMIT 1",
      [workspace.id],
    );
    let profileId = existingProfile?.id ?? null;
    if (!profileId) {
      const profile = await tx.get<{ id: string }>(
        "INSERT INTO profiles (workspace_id, name) VALUES ($1, $2) RETURNING id",
        [workspace.id, input.profileName ?? "Owner"],
      );
      profileId = profile?.id ?? null;
    }

    let categoriesCreated = 0;
    for (const category of SEED_CATEGORIES) {
      const inserted = await tx.get<{ id: string }>(
        `INSERT INTO categories
           (workspace_id, name, color, icon, kind, description, need_type, cost_type, vat_deductible)
         SELECT $1, $2, $3, $4, $5, $6, $7, $8, $9
          WHERE NOT EXISTS (
            SELECT 1 FROM categories WHERE workspace_id = $1 AND name = $2
          )
         RETURNING id`,
        [
          workspace.id,
          category.name,
          category.color,
          category.icon,
          category.kind,
          category.description,
          category.needType ?? "want",
          category.costType ?? "variable",
          category.kind === "expense",
        ],
      );
      if (inserted) categoriesCreated += 1;
    }
    return { workspaceId: workspace.id, profileId, categoriesCreated };
  });
}

export interface TodayAccount {
  id: number;
  label: string;
  kind: string;
  currency: string;
  number: string;
  balance: string;
  asOf: string | null;
}

export interface TodaySummary {
  asOf: string;
  accounts: TodayAccount[];
  month: { from: string; to: string; income: string; expense: string; net: string };
  netWorth: string;
  budgetsTotal: string;
  goals: { target: string; saved: string; count: number };
}

export async function getTodaySummary(
  client: SqlClient,
  workspaceId: string,
  range: { from: string; to: string },
): Promise<TodaySummary> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const accounts = await tx.all<{
      id: string;
      label: string;
      kind: string;
      currency: string;
      number: string;
      balance: string | null;
      as_of: string | null;
    }>(
      `SELECT a.id::text AS id, a.label, a.kind, a.currency, a.number,
              COALESCE(
                b.balance,
                (SELECT COALESCE(SUM(t.charged_amount), 0)
                   FROM transactions t
                  WHERE t.workspace_id = a.workspace_id AND t.account_number = a.number
                    AND t.status = 'completed' AND NOT t.is_excluded AND t.deleted_at IS NULL
                    AND UPPER(COALESCE(t.charged_currency, t.original_currency, 'ILS')) = 'ILS')
              )::text AS balance,
              b.as_of
         FROM accounts a
         LEFT JOIN LATERAL (
           SELECT balance, as_of
             FROM account_balances
            WHERE workspace_id = a.workspace_id AND account_number = a.number
            ORDER BY as_of DESC NULLS LAST, updated_at DESC
            LIMIT 1
         ) b ON true
        WHERE a.workspace_id = $1 AND NOT a.archived
        ORDER BY a.kind, a.label`,
      [workspaceId],
    );

    // Use the normalized views, not the raw sign. Refunds net spend, splits and business share use
    // personal_amount, internal transfers and non-ILS rows stay out, and the same filters feed the
    // charts. This is the single money contract for the Today summary.
    const month = await tx.get<{ income: string | null; expense: string | null }>(
      `SELECT
         COALESCE(
           (SELECT SUM(personal_amount) FROM v_income_rows
             WHERE workspace_id = $1 AND date >= $2 AND date <= $3),
           0
         )::text AS income,
         COALESCE(
           (SELECT SUM(spend) FROM v_spend_rows
             WHERE workspace_id = $1 AND date >= $2 AND date <= $3),
           0
         )::text AS expense`,
      [workspaceId, range.from, range.to],
    );

    const assets = await tx.get<{ assets: string | null; liabilities: string | null }>(
      `SELECT
         COALESCE(SUM(CASE WHEN NOT is_liability THEN manual_value ELSE 0 END), 0)::text AS assets,
         COALESCE(SUM(CASE WHEN is_liability THEN manual_value ELSE 0 END), 0)::text AS liabilities
         FROM assets WHERE workspace_id = $1`,
      [workspaceId],
    );

    const budgets = await tx.get<{ total: string | null }>(
      "SELECT COALESCE(SUM(monthly_amount), 0)::text AS total FROM budgets WHERE workspace_id = $1",
      [workspaceId],
    );

    const goals = await tx.get<{ target: string | null; saved: string | null; count: string }>(
      `SELECT COALESCE(SUM(target_amount), 0)::text AS target,
              COALESCE(SUM(saved_amount), 0)::text AS saved,
              COUNT(*)::text AS count
         FROM goals WHERE workspace_id = $1`,
      [workspaceId],
    );

    const accountTotal = accounts.reduce((sum, account) => sum + Number(account.balance ?? 0), 0);
    const netWorth = accountTotal + Number(assets?.assets ?? 0) - Number(assets?.liabilities ?? 0);
    const income = Number(month?.income ?? 0);
    const expense = Number(month?.expense ?? 0);

    return {
      asOf: range.to,
      accounts: accounts.map((account) => ({
        id: Number(account.id),
        label: account.label,
        kind: account.kind,
        currency: account.currency,
        number: account.number,
        balance: account.balance ?? "0",
        asOf: account.as_of,
      })),
      month: {
        from: range.from,
        to: range.to,
        income: income.toFixed(2),
        expense: expense.toFixed(2),
        net: (income - expense).toFixed(2),
      },
      netWorth: netWorth.toFixed(2),
      budgetsTotal: budgets?.total ?? "0",
      goals: {
        target: goals?.target ?? "0",
        saved: goals?.saved ?? "0",
        count: Number(goals?.count ?? 0),
      },
    };
  });
}

export interface CategoryRow {
  id: number;
  name: string;
  color: string;
  icon: string;
  kind: "expense" | "income";
  parentId: number | null;
}

export async function listCategories(
  client: SqlClient,
  workspaceId: string,
): Promise<CategoryRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      id: string;
      name: string;
      color: string;
      icon: string;
      kind: "expense" | "income";
      parent_id: string | null;
    }>(
      `SELECT id::text AS id, name, color, icon, kind, parent_id::text AS parent_id
         FROM categories WHERE workspace_id = $1 ORDER BY kind, name`,
      [workspaceId],
    );
    return rows.map((row) => ({
      id: Number(row.id),
      name: row.name,
      color: row.color,
      icon: row.icon,
      kind: row.kind,
      parentId: row.parent_id === null ? null : Number(row.parent_id),
    }));
  });
}

export interface TransactionFilter {
  from?: string;
  to?: string;
  search?: string;
  categoryId?: number;
  kind?: "expense" | "income" | "transfer";
  owner?: string;
  account?: string;
  hidden?: boolean;
  limit?: number;
  offset?: number;
}

export interface TransactionRow {
  id: number;
  date: string;
  description: string;
  memo: string | null;
  accountNumber: string;
  accountLabel: string | null;
  categoryId: number | null;
  categoryName: string | null;
  categoryColor: string | null;
  chargedAmount: string;
  chargedCurrency: string | null;
  kind: string;
  flowType: string;
  owner: string | null;
  isExcluded: boolean;
  needsReview: boolean;
  provider: string;
  businessSharePct: number;
}

/** NaN, Infinity or a missing value falls back; a fraction is truncated, so LIMIT/OFFSET stay valid. */
function wholeNumber(value: number | undefined, fallback: number): number {
  return value !== undefined && Number.isFinite(value) ? Math.trunc(value) : fallback;
}

export async function listTransactions(
  client: SqlClient,
  workspaceId: string,
  filter: TransactionFilter = {},
): Promise<{ transactions: TransactionRow[]; total: number }> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const where: string[] = ["t.workspace_id = $1", "t.deleted_at IS NULL"];
    const params: (string | number | boolean)[] = [workspaceId];
    const add = (sql: string, value: string | number | boolean) => {
      params.push(value);
      where.push(sql.replace("$?", `$${params.length}`));
    };
    if (filter.from) add("t.date >= $?", filter.from);
    if (filter.to) add("t.date <= $?", filter.to);
    // A literal search: %, _ and \ in the user's text must not act as LIKE wildcards.
    if (filter.search)
      add("t.description ILIKE $? ESCAPE '\\'", `%${filter.search.replace(/[\\%_]/g, "\\$&")}%`);
    if (filter.categoryId) add("t.category_id = $?", filter.categoryId);
    if (filter.kind) add("t.kind = $?", filter.kind);
    if (filter.owner) add("t.owner = $?", filter.owner);
    if (filter.account) add("t.account_number = $?", filter.account);
    if (filter.hidden) where.push("t.is_excluded");
    const limit = Math.max(1, Math.min(500, wholeNumber(filter.limit, 100)));
    const offset = Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, wholeNumber(filter.offset, 0)));
    params.push(limit, offset);
    const whereSql = where.join(" AND ");

    const rows = await tx.all<{
      id: string;
      date: string;
      description: string;
      memo: string | null;
      account_number: string;
      account_label: string | null;
      category_id: string | null;
      category_name: string | null;
      category_color: string | null;
      charged_amount: string;
      charged_currency: string | null;
      kind: string;
      flow_type: string;
      owner: string | null;
      is_excluded: boolean;
      needs_review: boolean;
      provider: string;
      business_share_pct: number;
    }>(
      `SELECT t.id::text AS id, t.date, t.description, t.memo,
              t.account_number, a.label AS account_label,
              t.category_id::text AS category_id, c.name AS category_name, c.color AS category_color,
              t.charged_amount::text AS charged_amount, t.charged_currency,
              t.kind, t.flow_type, t.owner, t.is_excluded, t.needs_review, t.provider,
              t.business_share_pct
         FROM transactions t
         LEFT JOIN accounts a ON a.workspace_id = t.workspace_id AND a.number = t.account_number
         LEFT JOIN categories c ON c.workspace_id = t.workspace_id AND c.id = t.category_id
        WHERE ${whereSql}
        ORDER BY t.date DESC, t.id DESC
        LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    );
    const total = await tx.get<{ n: string }>(
      `SELECT count(*)::text AS n FROM transactions t WHERE ${whereSql}`,
      params.slice(0, params.length - 2),
    );
    return {
      transactions: rows.map((row) => ({
        id: Number(row.id),
        date: row.date,
        description: row.description,
        memo: row.memo,
        accountNumber: row.account_number,
        accountLabel: row.account_label,
        categoryId: row.category_id === null ? null : Number(row.category_id),
        categoryName: row.category_name,
        categoryColor: row.category_color,
        chargedAmount: row.charged_amount,
        chargedCurrency: row.charged_currency,
        kind: row.kind,
        flowType: row.flow_type,
        owner: row.owner,
        isExcluded: row.is_excluded,
        needsReview: row.needs_review,
        provider: row.provider,
        businessSharePct: row.business_share_pct,
      })),
      total: Number(total?.n ?? 0),
    };
  });
}

export async function setTransactionCategory(
  client: SqlClient,
  workspaceId: string,
  transactionId: number,
  categoryId: number,
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const category = await tx.get<{ id: string }>(
      "SELECT id FROM categories WHERE workspace_id = $1 AND id = $2",
      [workspaceId, categoryId],
    );
    if (!category) return false;
    const before = await tx.get<{ category_id: string | null }>(
      "SELECT category_id::text AS category_id FROM transactions WHERE workspace_id = $1 AND id = $2",
      [workspaceId, transactionId],
    );
    const updated = await tx.query(
      `UPDATE transactions
          SET category_id = $3, category_source = 'user', needs_review = false, updated_at = now()
        WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, transactionId, categoryId],
    );
    if ((updated.rowCount ?? 0) === 0) return false;
    await tx.query(
      `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, before_json, after_json)
       VALUES ($1, 'user', 'transaction.category.update', 'transactions', $2, $3, $4)`,
      [
        workspaceId,
        String(transactionId),
        JSON.stringify({ categoryId: before?.category_id ?? null }),
        JSON.stringify({ categoryId }),
      ],
    );
    return true;
  });
}

export async function setTransactionExcluded(
  client: SqlClient,
  workspaceId: string,
  transactionId: number,
  excluded: boolean,
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const before = await tx.get<{ is_excluded: boolean }>(
      "SELECT is_excluded FROM transactions WHERE workspace_id = $1 AND id = $2",
      [workspaceId, transactionId],
    );
    if (!before) return false;
    await tx.query(
      "UPDATE transactions SET is_excluded = $3, updated_at = now() WHERE workspace_id = $1 AND id = $2",
      [workspaceId, transactionId, excluded],
    );
    await tx.query(
      `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, before_json, after_json)
       VALUES ($1, 'user', 'transaction.exclude', 'transactions', $2, $3, $4)`,
      [
        workspaceId,
        String(transactionId),
        JSON.stringify({ isExcluded: before.is_excluded }),
        JSON.stringify({ isExcluded: excluded }),
      ],
    );
    return true;
  });
}
export async function setTransactionReviewed(
  client: SqlClient,
  workspaceId: string,
  transactionId: number,
  reviewed: boolean,
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const before = await tx.get<{ needs_review: boolean }>(
      "SELECT needs_review FROM transactions WHERE workspace_id = $1 AND id = $2",
      [workspaceId, transactionId],
    );
    if (!before) return false;
    await tx.query(
      "UPDATE transactions SET needs_review = $3, updated_at = now() WHERE workspace_id = $1 AND id = $2",
      [workspaceId, transactionId, !reviewed],
    );
    await tx.query(
      `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, before_json, after_json)
       VALUES ($1, 'user', $2, 'transactions', $3, $4, $5)`,
      [
        workspaceId,
        reviewed ? "transaction.approve" : "transaction.unapprove",
        String(transactionId),
        JSON.stringify({ needsReview: before.needs_review }),
        JSON.stringify({ needsReview: !reviewed }),
      ],
    );
    return true;
  });
}
export interface AccountRow {
  id: number;
  number: string;
  label: string;
  kind: string;
  currency: string;
}

export async function listAccounts(client: SqlClient, workspaceId: string): Promise<AccountRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      id: string;
      number: string;
      label: string;
      kind: string;
      currency: string;
    }>(
      `SELECT id::text AS id, number, label, kind, currency
         FROM accounts WHERE workspace_id = $1 AND NOT archived ORDER BY kind, label`,
      [workspaceId],
    );
    return rows.map((row) => ({
      id: Number(row.id),
      number: row.number,
      label: row.label,
      kind: row.kind,
      currency: row.currency,
    }));
  });
}

export interface ManualTransactionInput {
  accountNumber: string;
  date: string;
  description: string;
  amount: string;
  kind: "expense" | "income";
  categoryId?: number | null;
  owner?: string | null;
}

export async function createManualTransaction(
  client: SqlClient,
  workspaceId: string,
  input: ManualTransactionInput,
): Promise<{ id: number }> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const account = await tx.get<{ id: string; number: string; currency: string }>(
      "SELECT id::text AS id, number, currency FROM accounts WHERE workspace_id = $1 AND number = $2 AND NOT archived",
      [workspaceId, input.accountNumber],
    );
    if (!account) throw new Error("Unknown account");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) throw new Error("Invalid date");
    if (!input.description.trim()) throw new Error("Description is required");
    const minor = parseMoneyToMinor(input.amount, account.currency);
    if (minor <= 0n) throw new Error("Amount must be positive");
    if (input.categoryId) {
      const category = await tx.get<{ id: string }>(
        "SELECT id FROM categories WHERE workspace_id = $1 AND id = $2",
        [workspaceId, input.categoryId],
      );
      if (!category) throw new Error("Unknown category");
    }
    const signed = input.kind === "income" ? minor : -minor;
    const amount = toDecimalString({ currency: account.currency, minor: signed });
    const run = await tx.get<{ id: string }>(
      `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
       VALUES ($1, 'manual', now(), 'completed', $2) RETURNING id`,
      [workspaceId, input.date],
    );
    if (!run) throw new Error("Could not start the manual entry");
    const row = await tx.get<{ id: string }>(
      `INSERT INTO transactions
         (workspace_id, account_number, date, processed_date, original_amount, original_currency,
          charged_amount, charged_currency, description, type, status, provider, sync_run_id,
          dedup_hash, kind, needs_review, is_excluded, account_id, category_id, category_source,
          category_origin, kind_source, description_source, origin, owner)
       VALUES ($1, $2, $3, $3, $4, $5, $4, $5, $6, 'normal', 'completed', 'manual', $7,
               $8, $9, false, false, $10, $11, 'user', 'user', 'user', 'user', 'manual', $12)
       RETURNING id::text AS id`,
      [
        workspaceId,
        account.number,
        input.date,
        amount,
        account.currency,
        input.description.trim(),
        run.id,
        `manual:${crypto.randomUUID()}`,
        input.kind,
        account.id,
        input.categoryId ?? null,
        input.owner ?? null,
      ],
    );
    if (!row) throw new Error("Could not create the transaction");
    await tx.query(
      `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, after_json)
       VALUES ($1, 'user', 'transaction.create', 'transactions', $2, $3)`,
      [
        workspaceId,
        row.id,
        JSON.stringify({ amount, currency: account.currency, kind: input.kind }),
      ],
    );
    return { id: Number(row.id) };
  });
}
export interface CreateAccountInput {
  label: string;
  kind?: "bank" | "card" | "other";
  currency?: string;
  number?: string;
}

export async function createAccount(
  client: SqlClient,
  workspaceId: string,
  input: CreateAccountInput,
): Promise<AccountRow> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const label = input.label.trim();
    if (!label) throw new Error("Account label is required");
    const kind = input.kind ?? "bank";
    if (!["bank", "card", "other"].includes(kind)) throw new Error("Invalid account kind");
    const currency = (input.currency ?? "ILS").toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) throw new Error("Invalid currency");
    const number = input.number?.trim() || `MANUAL-${crypto.randomUUID().slice(0, 8)}`;
    const row = await tx.get<{ id: string }>(
      `INSERT INTO accounts
         (workspace_id, provider, kind, number, label, currency, is_manual, archived, ownership_share_pct, origin)
       VALUES ($1, 'manual', $2, $3, $4, $5, true, false, 100, 'self')
       RETURNING id::text AS id`,
      [workspaceId, kind, number, label, currency],
    );
    if (!row) throw new Error("Could not create the account");
    await tx.query(
      `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, after_json)
       VALUES ($1, 'user', 'account.create', 'accounts', $2, $3)`,
      [workspaceId, row.id, JSON.stringify({ label, kind, currency, number })],
    );
    return { id: Number(row.id), number, label, kind, currency };
  });
}
export interface CreateGoalInput {
  name: string;
  targetAmount: string;
  targetDate?: string | null;
}

export async function createGoal(
  client: SqlClient,
  workspaceId: string,
  input: CreateGoalInput,
): Promise<{ id: number }> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const name = input.name.trim();
    if (!name) throw new Error("Goal name is required");
    if (input.targetDate && !/^\d{4}-\d{2}-\d{2}$/.test(input.targetDate)) {
      throw new Error("Invalid target date");
    }
    const minor = parseMoneyToMinor(input.targetAmount, "ILS");
    if (minor <= 0n) throw new Error("Target must be positive");
    const target = toDecimalString({ currency: "ILS", minor });
    const row = await tx.get<{ id: string }>(
      `INSERT INTO goals (workspace_id, name, target_amount, target_date, saved_amount)
       VALUES ($1, $2, $3, $4, 0) RETURNING id::text AS id`,
      [workspaceId, name, target, input.targetDate ?? null],
    );
    if (!row) throw new Error("Could not create the goal");
    await tx.query(
      `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, after_json)
       VALUES ($1, 'user', 'goal.create', 'goals', $2, $3)`,
      [workspaceId, row.id, JSON.stringify({ name, target, targetDate: input.targetDate ?? null })],
    );
    return { id: Number(row.id) };
  });
}
export interface CreateAssetInput {
  name: string;
  value: string;
  isLiability?: boolean;
  type?: string;
}

export async function createAsset(
  client: SqlClient,
  workspaceId: string,
  input: CreateAssetInput,
): Promise<{ id: number }> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const name = input.name.trim();
    if (!name) throw new Error("Asset name is required");
    const minor = parseMoneyToMinor(input.value, "ILS");
    if (minor < 0n) throw new Error("Asset value cannot be negative");
    const value = toDecimalString({ currency: "ILS", minor });
    const type = input.type?.trim() || "other";
    const row = await tx.get<{ id: string }>(
      `INSERT INTO assets
         (workspace_id, name, type, currency, manual_value, liquid, is_liability,
          ownership_share_pct, origin)
       VALUES ($1, $2, $3, 'ILS', $4, false, $5, 100, 'self')
       RETURNING id::text AS id`,
      [workspaceId, name, type, value, input.isLiability ?? false],
    );
    if (!row) throw new Error("Could not create the asset");
    await tx.query(
      `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, after_json)
       VALUES ($1, 'user', 'asset.create', 'assets', $2, $3)`,
      [
        workspaceId,
        row.id,
        JSON.stringify({ name, value, isLiability: input.isLiability ?? false }),
      ],
    );
    return { id: Number(row.id) };
  });
}

export interface CreateBudgetInput {
  categoryId: number;
  monthlyAmount: string;
  period: string;
}

export async function createBudget(
  client: SqlClient,
  workspaceId: string,
  input: CreateBudgetInput,
): Promise<{ budgetId: number; lineId: number }> {
  return withWorkspace(client, workspaceId, async (tx) => {
    if (!/^\d{4}-\d{2}$/.test(input.period)) throw new Error("Invalid period");
    const category = await tx.get<{ id: string }>(
      "SELECT id FROM categories WHERE workspace_id = $1 AND id = $2",
      [workspaceId, input.categoryId],
    );
    if (!category) throw new Error("Unknown category");
    const minor = parseMoneyToMinor(input.monthlyAmount, "ILS");
    if (minor <= 0n) throw new Error("Budget must be positive");
    const amount = toDecimalString({ currency: "ILS", minor });
    const budget = await tx.get<{ id: string }>(
      `INSERT INTO budgets (workspace_id, category_id, monthly_amount)
       VALUES ($1, $2, $3)
       ON CONFLICT (workspace_id, category_id) DO UPDATE SET monthly_amount = EXCLUDED.monthly_amount, updated_at = now()
       RETURNING id::text AS id`,
      [workspaceId, input.categoryId, amount],
    );
    const line = await tx.get<{ id: string }>(
      `INSERT INTO budget_lines (workspace_id, period, category_id, base_amount)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (workspace_id, period, category_id)
       DO UPDATE SET base_amount = EXCLUDED.base_amount, updated_at = now()
       RETURNING id::text AS id`,
      [workspaceId, input.period, input.categoryId, amount],
    );
    if (!budget || !line) throw new Error("Could not save the budget");
    await tx.query(
      `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, after_json)
       VALUES ($1, 'user', 'budget.upsert', 'budget_lines', $2, $3)`,
      [
        workspaceId,
        line.id,
        JSON.stringify({ categoryId: input.categoryId, amount, period: input.period }),
      ],
    );
    return { budgetId: Number(budget.id), lineId: Number(line.id) };
  });
}
