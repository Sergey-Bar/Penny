import { addDays } from "@penny/core/dates";
import { withWorkspace, type SqlClient } from "../client";

const num = (raw: unknown): number => Number(raw ?? 0);
const intOrNull = (raw: unknown): number | null => (raw == null ? null : Number(raw));
const textOrNull = (value: unknown): string | null => (value == null ? null : String(value));
const round2 = (value: number): number => Math.round(value * 100) / 100;

type CardRef = [provider: string, number: string, accountId: number | null, login: number | null];

export function cardRef(
  number: string,
  provider: string,
  accountId: number | null,
  login: number | null,
): string {
  return JSON.stringify([provider, number, accountId, login] satisfies CardRef);
}

export interface InsightTxnRow {
  id: number;
  description: string;
  amount: number;
  personal: number;
  currency: string;
  date: string;
  billingDate: string;
  account: string;
  accountId: number | null;
  login: number | null;
  num: number | null;
  total: number | null;
  category: string | null;
  provider: string;
}

interface RawInsightTxnRow {
  id: string;
  description: string;
  amount: string;
  personal: string;
  currency: string;
  date: string;
  billing_date: string;
  account: string;
  account_id: string | null;
  login: string | null;
  num: number | null;
  total: number | null;
  category: string | null;
  provider: string;
}

export async function listInsightRows(
  client: SqlClient,
  workspaceId: string,
  excludeAccounts: string[] = [],
): Promise<InsightTxnRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<RawInsightTxnRow>(
      `SELECT t.id::text AS id, t.description, t.charged_amount::text AS amount,
              t.personal_amount::text AS personal,
              COALESCE(t.charged_currency, t.original_currency) AS currency,
              t.date::text AS date, t.processed_date::text AS billing_date,
              t.account_number AS account, t.account_id::text AS account_id,
              t.credential_id::text AS login, t.installment_number AS num,
              t.installment_total AS total, c.name AS category, t.provider
         FROM transactions t
         LEFT JOIN categories c ON t.category_id = c.id
        WHERE t.workspace_id = $1 AND t.status = 'completed' AND t.kind = 'expense'
          AND NOT t.is_excluded AND t.deleted_at IS NULL
          AND UPPER(COALESCE(t.charged_currency, t.original_currency, 'ILS')) = 'ILS'
          AND t.account_number <> ALL($2::text[])`,
      [workspaceId, excludeAccounts],
    );
    return rows.map((r) => ({
      id: Number(r.id),
      description: r.description,
      amount: num(r.amount),
      personal: num(r.personal),
      currency: r.currency,
      date: r.date,
      billingDate: r.billing_date,
      account: r.account,
      accountId: intOrNull(r.account_id),
      login: intOrNull(r.login),
      num: intOrNull(r.num),
      total: intOrNull(r.total),
      category: r.category,
      provider: r.provider,
    }));
  });
}

export interface PendingInsightRow {
  account: string;
  accountId: number | null;
  login: number | null;
  amount: number;
  provider: string;
  currency: string;
}

export async function listPendingInsightRows(
  client: SqlClient,
  workspaceId: string,
  excludeAccounts: string[] = [],
): Promise<PendingInsightRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      account: string;
      account_id: string | null;
      login: string | null;
      amount: string;
      provider: string;
      currency: string;
    }>(
      `SELECT account_number AS account, account_id::text AS account_id,
              credential_id::text AS login, charged_amount::text AS amount, provider,
              UPPER(COALESCE(charged_currency, original_currency, 'ILS')) AS currency
         FROM transactions
        WHERE workspace_id = $1 AND status = 'pending' AND kind = 'expense'
          AND NOT is_excluded AND deleted_at IS NULL
          AND account_number <> ALL($2::text[])`,
      [workspaceId, excludeAccounts],
    );
    return rows.map((r) => ({
      account: r.account,
      accountId: intOrNull(r.account_id),
      login: intOrNull(r.login),
      amount: num(r.amount),
      provider: r.provider,
      currency: r.currency,
    }));
  });
}

export async function getLatestSettlementRate(
  client: SqlClient,
  workspaceId: string,
  currency: string,
): Promise<number | undefined> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ rate: string }>(
      `SELECT ABS(charged_amount / NULLIF(original_amount, 0))::text AS rate
         FROM transactions
        WHERE workspace_id = $1 AND status = 'completed' AND deleted_at IS NULL
          AND UPPER(original_currency) = $2 AND UPPER(charged_currency) = 'ILS'
          AND original_amount <> 0 AND charged_amount <> 0
        ORDER BY date DESC, id DESC
        LIMIT 1`,
      [workspaceId, currency],
    );
    return row ? num(row.rate) : undefined;
  });
}

export interface ManualRecurringRow {
  id: number;
  name: string;
  account: string;
  currency: string;
  cadence: string;
  amount: number | null;
  dayOfMonth: number | null;
  startDate: string;
  transactions: {
    id: number;
    date: string;
    amount: number;
    description: string;
    account: string | null;
  }[];
}

export async function listManualRecurringForInsights(
  client: SqlClient,
  workspaceId: string,
): Promise<ManualRecurringRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const items = await tx.all<{
      id: string;
      name: string;
      account: string;
      currency: string;
      cadence: string;
      amount: string | null;
      day_of_month: number | null;
      start_date: string;
    }>(
      `SELECT id::text AS id, name, account, currency, cadence, amount::text AS amount,
              day_of_month, start_date::text AS start_date
         FROM manual_recurring
        WHERE workspace_id = $1 AND deleted_at IS NULL
        ORDER BY name`,
      [workspaceId],
    );
    const attached = await tx.all<{
      series_id: string;
      id: string;
      date: string;
      amount: string;
      description: string;
      account: string | null;
    }>(
      `SELECT m.series_id::text AS series_id, t.id::text AS id, t.date::text AS date,
              t.charged_amount::text AS amount, t.description,
              t.account_number AS account
         FROM manual_recurring_txns m
         JOIN manual_recurring r ON r.id = m.series_id
         JOIN transactions t ON t.id = m.transaction_id
        WHERE r.workspace_id = $1 AND t.workspace_id = $1 AND NOT t.is_excluded
        ORDER BY t.date DESC`,
      [workspaceId],
    );
    return items.map((item) => ({
      id: Number(item.id),
      name: item.name,
      account: item.account,
      currency: item.currency,
      cadence: item.cadence,
      amount: item.amount == null ? null : num(item.amount),
      dayOfMonth: intOrNull(item.day_of_month),
      startDate: item.start_date,
      transactions: attached
        .filter((txn) => txn.series_id === item.id)
        .map((txn) => ({
          id: Number(txn.id),
          date: txn.date.slice(0, 10),
          amount: num(txn.amount),
          description: txn.description,
          account: txn.account,
        })),
    }));
  });
}

export async function listInsightStateRows(
  client: SqlClient,
  workspaceId: string,
): Promise<{ key: string; status: string; snoozedUntil: string | null }[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{ key: string; status: string; snoozed_until: string | null }>(
      "SELECT key, status, snoozed_until FROM insight_state WHERE workspace_id = $1",
      [workspaceId],
    );
    return rows.map((r) => ({
      key: r.key,
      status: r.status,
      snoozedUntil: r.snoozed_until,
    }));
  });
}

export async function setInsightStateRow(
  client: SqlClient,
  workspaceId: string,
  key: string,
  status: string,
  snoozedUntil: string | null = null,
): Promise<void> {
  await withWorkspace(client, workspaceId, async (tx) => {
    await tx.query(
      `INSERT INTO insight_state (workspace_id, key, status, snoozed_until, updated_at)
       VALUES ($1, $2, $3, $4, now())
       ON CONFLICT (workspace_id, key) DO UPDATE SET
         status = excluded.status,
         snoozed_until = excluded.snoozed_until,
         updated_at = now()`,
      [workspaceId, key, status, snoozedUntil],
    );
  });
}

export async function listCardCyclesPg(
  client: SqlClient,
  workspaceId: string,
): Promise<Map<string, { chargeDay: number; postingDays: number }>> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{ number: string; charge_day: number; posting_days: number }>(
      `SELECT number, card_charge_day AS charge_day, card_posting_days AS posting_days
         FROM accounts
        WHERE workspace_id = $1 AND card_charge_day IS NOT NULL`,
      [workspaceId],
    );
    return new Map(
      rows.map((row) => [
        row.number,
        { chargeDay: Number(row.charge_day), postingDays: Number(row.posting_days) || 0 },
      ]),
    );
  });
}

export interface AccountBalanceRow {
  id: number;
  provider: string;
  accountNumber: string;
  balance: number;
  drift: number | null;
  updatedAt: string;
}

export async function listAccountBalancesPg(
  client: SqlClient,
  workspaceId: string,
): Promise<AccountBalanceRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      id: string;
      provider: string;
      accountNumber: string;
      balance: string;
      drift: string | null;
      updatedAt: string;
    }>(
      `SELECT row_number() OVER (ORDER BY provider, account_number)::text AS id,
              provider, account_number AS "accountNumber", balance::text AS balance,
              drift::text AS drift, to_char(updated_at, 'YYYY-MM-DD') AS "updatedAt"
         FROM account_balances
        WHERE workspace_id = $1
        ORDER BY provider, account_number`,
      [workspaceId],
    );
    return rows.map((r) => ({
      id: Number(r.id),
      provider: r.provider,
      accountNumber: r.accountNumber,
      balance: num(r.balance),
      drift: r.drift == null ? null : num(r.drift),
      updatedAt: r.updatedAt,
    }));
  });
}

export async function listTransactionAccountProviders(
  client: SqlClient,
  workspaceId: string,
): Promise<{ account: string; provider: string }[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{ account: string; provider: string }>(
      `SELECT DISTINCT account_number AS account, provider
         FROM transactions
        WHERE workspace_id = $1
        ORDER BY provider, account`,
      [workspaceId],
    );
    return rows;
  });
}

export interface TransactionCardAccountRow {
  number: string;
  provider: string;
  id: number | null;
  login: number | null;
  label: string | null;
}

export async function listTransactionCardAccounts(
  client: SqlClient,
  workspaceId: string,
): Promise<TransactionCardAccountRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      number: string;
      provider: string;
      id: string | null;
      login: string | null;
      label: string | null;
    }>(
      `SELECT DISTINCT t.account_number AS number, t.provider,
              t.account_id::text AS id, t.credential_id::text AS login, b.label
         FROM transactions t
         LEFT JOIN accounts a ON a.workspace_id = t.workspace_id AND a.id = t.account_id
         LEFT JOIN bank_credentials b
           ON b.workspace_id = t.workspace_id AND b.id = t.credential_id
         LEFT JOIN account_shares s
           ON s.workspace_id = t.workspace_id AND s.account_id = t.account_id
        WHERE t.workspace_id = $1 AND t.deleted_at IS NULL
          AND (t.account_id IS NULL OR a.id IS NOT NULL)
          AND (t.credential_id IS NULL OR b.credential_visibility = 'shared')
          AND COALESCE(s.visibility, 'shared') = 'shared'
        ORDER BY t.provider, t.account_number, id, login`,
      [workspaceId],
    );
    return rows.map((row) => ({
      number: row.number,
      provider: row.provider,
      id: intOrNull(row.id),
      login: intOrNull(row.login),
      label: row.label,
    }));
  });
}

export async function listTransferDescriptionsSince(
  client: SqlClient,
  workspaceId: string,
  since: string,
): Promise<{ account: string; description: string }[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    return tx.all<{ account: string; description: string }>(
      `SELECT account_number AS account, description
         FROM transactions
        WHERE workspace_id = $1 AND kind = 'transfer' AND date >= $2::date`,
      [workspaceId, since],
    );
  });
}

export async function listIncomeByAccountMonths(
  client: SqlClient,
  workspaceId: string,
  from: string,
  to: string,
): Promise<{ account: string; month: string; amount: number }[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{ account: string; month: string; amount: string }>(
      `SELECT account_number AS account, to_char(date, 'YYYY-MM') AS month,
              SUM(personal_amount)::text AS amount
         FROM v_income_rows
        WHERE workspace_id = $1 AND date >= $2::date AND date < $3::date
        GROUP BY account_number, month`,
      [workspaceId, from, to],
    );
    return rows.map((r) => ({ account: r.account, month: r.month, amount: num(r.amount) }));
  });
}

export async function listFirstTransactionDays(
  client: SqlClient,
  workspaceId: string,
): Promise<Record<string, string>> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{ account: string; first: string }>(
      `SELECT account_number AS account, MIN(date)::text AS first
         FROM transactions
        WHERE workspace_id = $1 AND deleted_at IS NULL
        GROUP BY account_number`,
      [workspaceId],
    );
    return Object.fromEntries(rows.map((r) => [r.account, r.first]));
  });
}

export async function listSpendByAccountSince(
  client: SqlClient,
  workspaceId: string,
  from: string,
  providers: string[] = [],
): Promise<{ account: string; amount: number }[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{ account: string; amount: string }>(
      `SELECT account_number AS account, SUM(spend)::text AS amount
         FROM v_spend_rows
        WHERE workspace_id = $1 AND date >= $2::date
          AND (cardinality($3::text[]) = 0 OR provider = ANY($3::text[]))
        GROUP BY account_number`,
      [workspaceId, from, providers],
    );
    return rows.map((r) => ({ account: r.account, amount: num(r.amount) }));
  });
}

export async function getIncomeBetween(
  client: SqlClient,
  workspaceId: string,
  from: string,
  to: string,
): Promise<number> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ total: string }>(
      `SELECT COALESCE(SUM(personal_amount), 0)::text AS total
         FROM v_income_rows
        WHERE workspace_id = $1 AND date >= $2::date AND date <= $3::date`,
      [workspaceId, from, to],
    );
    return num(row?.total);
  });
}

export async function listOutgoingTransfersOn(
  client: SqlClient,
  workspaceId: string,
  date: string,
  providers: string[],
): Promise<number[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{ amount: string }>(
      `SELECT ABS(charged_amount)::text AS amount
         FROM transactions
        WHERE workspace_id = $1 AND date = $2::date AND kind = 'transfer'
          AND charged_amount < 0 AND deleted_at IS NULL
          AND UPPER(COALESCE(charged_currency, original_currency, 'ILS')) = 'ILS'
          AND provider = ANY($3::text[])`,
      [workspaceId, date, providers],
    );
    return rows.map((r) => num(r.amount));
  });
}

export interface CommitmentRow {
  id: number;
  name: string;
  amount: number;
  nextDate: string;
  cadence: string;
  source: string;
  status: string;
  trialEnd: string | null;
  seriesKey: string | null;
  previousAmount: number | null;
}

export async function listCommitmentsPg(
  client: SqlClient,
  workspaceId: string,
): Promise<CommitmentRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      id: string;
      name: string;
      amount: string;
      next_date: string;
      cadence: string;
      source: string;
      status: string;
      trial_end: string | null;
      series_key: string | null;
      previous_amount: string | null;
    }>(
      `SELECT id::text AS id, name, amount::text AS amount, next_date::text AS next_date,
              cadence, source, status, trial_end, series_key, previous_amount::text AS previous_amount
         FROM commitments
        WHERE workspace_id = $1
        ORDER BY next_date`,
      [workspaceId],
    );
    return rows.map((r) => ({
      id: Number(r.id),
      name: r.name,
      amount: num(r.amount),
      nextDate: r.next_date,
      cadence: r.cadence,
      source: r.source,
      status: r.status,
      trialEnd: r.trial_end,
      seriesKey: r.series_key,
      previousAmount: r.previous_amount == null ? null : num(r.previous_amount),
    }));
  });
}

export async function getMonthlyIncomeExpenseRows(
  client: SqlClient,
  workspaceId: string,
  from: string,
  to: string,
  excludeAccounts: string[] = [],
): Promise<{ month: string; income: number; expenses: number }[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{ month: string; income: string; expenses: string }>(
      `SELECT to_char(t.date, 'YYYY-MM') AS month,
              COALESCE(SUM(CASE WHEN t.kind = 'income' THEN t.personal_amount END), 0)::text AS income,
              COALESCE(SUM(CASE WHEN t.kind = 'expense' THEN -t.personal_amount END), 0)::text AS expenses
         FROM transactions t
        WHERE t.workspace_id = $1 AND t.date >= $2::date AND t.date <= $3::date
          AND t.status = 'completed' AND NOT t.is_excluded AND t.deleted_at IS NULL
          AND UPPER(COALESCE(t.charged_currency, t.original_currency, 'ILS')) = 'ILS'
          AND t.account_number <> ALL($4::text[])
        GROUP BY 1`,
      [workspaceId, from, to, excludeAccounts],
    );
    return rows.map((r) => ({
      month: r.month,
      income: num(r.income),
      expenses: num(r.expenses),
    }));
  });
}

export interface PlannedForecastItem {
  id: number;
  description: string;
  amount: number;
  date: string;
  account: string | null;
  accountKind: string;
  installments: number;
  matchPattern: string | null;
  categoryId: number | null;
  owner: string | null;
  notes: string | null;
  status: string;
  matchedTxnId: number | null;
  rejectedTxnIds: number[];
}

export interface PlannedForecastCharge {
  id: number;
  description: string;
  date: string;
  billingDate: string;
  account: string;
  amount: number;
  installmentNumber: number | null;
}

type Row = Record<string, unknown>;

const plannedStr = (v: unknown): string | null =>
  typeof v === "string" && v.trim() ? v.trim() : null;
const plannedJsonIds = (v: unknown): number[] => {
  try {
    const parsed = typeof v === "string" ? JSON.parse(v) : v;
    return Array.isArray(parsed) ? parsed.map(Number).filter((n) => Number.isInteger(n)) : [];
  } catch {
    return [];
  }
};

function plannedItemOf(row: Row): PlannedForecastItem {
  return {
    id: Number(row.id),
    description: String(row.description),
    amount: num(row.amount),
    date: String(row.date).slice(0, 10),
    account: plannedStr(row.account),
    accountKind: String(row.account_kind),
    installments: Number(row.installments) || 1,
    matchPattern: plannedStr(row.match_pattern),
    categoryId: row.category_id == null ? null : Number(row.category_id),
    owner: plannedStr(row.owner),
    notes: plannedStr(row.notes),
    status: String(row.status),
    matchedTxnId: row.matched_txn_id == null ? null : Number(row.matched_txn_id),
    rejectedTxnIds: plannedJsonIds(row.rejected_txn_ids),
  };
}

export async function getPlannedForecastData(
  client: SqlClient,
  workspaceId: string,
  today: string,
): Promise<{
  items: PlannedForecastItem[];
  charges: PlannedForecastCharge[];
  cycles: Map<string, { chargeDay: number; postingDays: number }>;
}> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const itemRows = await tx.all<Row>(
      `SELECT id::text AS id, description, amount::text AS amount, date::text AS date, account,
              account_kind, installments, match_pattern, category_id::text AS category_id, owner,
              notes, status, matched_txn_id::text AS matched_txn_id, rejected_txn_ids
         FROM planned_items
        WHERE workspace_id = $1 AND status = 'planned'
        ORDER BY date, id`,
      [workspaceId],
    );
    const chargeRows = await tx.all<{
      id: string;
      description: string;
      date: string;
      billingDate: string;
      account: string;
      amount: string;
      installmentNumber: number | null;
    }>(
      `SELECT t.id::text AS id, t.description, t.date::text AS date,
              t.processed_date::text AS "billingDate", t.account_number AS account,
              (-t.charged_amount)::text AS amount, t.installment_number AS "installmentNumber"
         FROM transactions t
        WHERE t.workspace_id = $1 AND t.kind = 'expense' AND NOT t.is_excluded
          AND t.status = 'completed' AND t.date >= $2::date
        ORDER BY t.date`,
      [workspaceId, addDays(today, -400)],
    );
    const cycleRows = await tx.all<{ number: string; charge_day: number; posting_days: number }>(
      `SELECT number, card_charge_day AS charge_day, card_posting_days AS posting_days
         FROM accounts
        WHERE workspace_id = $1 AND card_charge_day IS NOT NULL`,
      [workspaceId],
    );
    return {
      items: itemRows.map(plannedItemOf),
      charges: chargeRows
        .map((row) => ({
          id: Number(row.id),
          description: row.description,
          date: row.date,
          billingDate: row.billingDate,
          account: row.account,
          amount: num(row.amount),
          installmentNumber: intOrNull(row.installmentNumber),
        }))
        .filter((row) => row.amount > 0),
      cycles: new Map(
        cycleRows.map((row) => [
          row.number,
          { chargeDay: Number(row.charge_day), postingDays: Number(row.posting_days) || 0 },
        ]),
      ),
    };
  });
}

export interface SuggestionTxnRow {
  date: string;
  description: string;
  amount: number;
  kind: string;
  categoryName: string | null;
}

export async function listSuggestionTransactions(
  client: SqlClient,
  workspaceId: string,
  since: string,
  excludeAccounts: string[] = [],
): Promise<SuggestionTxnRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      date: string;
      description: string;
      amount: string;
      kind: string;
      categoryName: string | null;
    }>(
      `SELECT t.date::text AS date, t.description, t.charged_amount::text AS amount, t.kind,
              c.name AS "categoryName"
         FROM transactions t
         LEFT JOIN categories c ON c.id = t.category_id
        WHERE t.workspace_id = $1 AND t.date >= $2::date AND t.status = 'completed'
          AND NOT t.is_excluded
          AND t.account_number <> ALL($3::text[])
        ORDER BY t.date, t.id`,
      [workspaceId, since, excludeAccounts],
    );
    return rows.map((r) => ({
      date: r.date,
      description: r.description,
      amount: num(r.amount),
      kind: r.kind,
      categoryName: r.categoryName,
    }));
  });
}

export async function listDismissedSuggestionKeys(
  client: SqlClient,
  workspaceId: string,
): Promise<string[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{ key: string }>(
      "SELECT key FROM dismissed_suggestions WHERE workspace_id = $1",
      [workspaceId],
    );
    return rows.map((row) => row.key);
  });
}

export async function dismissSuggestionKey(
  client: SqlClient,
  workspaceId: string,
  key: string,
): Promise<void> {
  await withWorkspace(client, workspaceId, async (tx) => {
    await tx.query(
      `INSERT INTO dismissed_suggestions (workspace_id, key)
       VALUES ($1, $2)
       ON CONFLICT (workspace_id, key) DO NOTHING`,
      [workspaceId, key],
    );
  });
}

export async function listSuggestionPolicies(
  client: SqlClient,
  workspaceId: string,
): Promise<
  {
    id: number;
    name: string;
    kind: string;
    provider: string | null;
    monthlyPremium: number;
    renewalMonth: string | null;
    insured: string | null;
  }[]
> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      id: string;
      name: string;
      kind: string;
      provider: string | null;
      monthlyPremium: string;
      renewalMonth: string | null;
      insured: string | null;
    }>(
      `SELECT id::text AS id, name, kind, provider,
              monthly_premium::text AS "monthlyPremium",
              renewal_month AS "renewalMonth", insured
         FROM insurance_policies
        WHERE workspace_id = $1
        ORDER BY renewal_month IS NULL, renewal_month, kind, name`,
      [workspaceId],
    );
    return rows.map((row) => ({
      id: Number(row.id),
      name: row.name,
      kind: row.kind,
      provider: row.provider,
      monthlyPremium: num(row.monthlyPremium),
      renewalMonth: row.renewalMonth,
      insured: row.insured,
    }));
  });
}

export async function countGoalsPg(client: SqlClient, workspaceId: string): Promise<number> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ n: string }>(
      "SELECT COUNT(*)::text AS n FROM goals WHERE workspace_id = $1",
      [workspaceId],
    );
    return Number(row?.n ?? 0);
  });
}

export interface SuggestionAssetRow {
  id: number;
  name: string;
  type: string;
  currency: string;
  symbol: string | null;
  quantity: number | null;
  manualValue: number | null;
  costBasis: number | null;
  liquid: boolean;
  isLiability: boolean;
  note: string | null;
  feeDeposit: number | null;
  feeBalance: number | null;
  monthlyDeposit: number | null;
  interestRate: number | null;
  monthlyPayment: number | null;
  fundId: number | null;
  fundSource: "gemel" | "pension" | null;
  city: string | null;
  street: string | null;
  rooms: number | null;
  sizeM2: number | null;
  purchasePrice: number | null;
  purchaseMonth: string | null;
  costFx: number | null;
  ownershipSharePct: number;
  origin: string;
  expiresOn: string | null;
  details: string | null;
}

export async function listSuggestionAssets(
  client: SqlClient,
  workspaceId: string,
): Promise<SuggestionAssetRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      id: string;
      name: string;
      type: string;
      currency: string;
      symbol: string | null;
      quantity: string | null;
      manualValue: string | null;
      costBasis: string | null;
      liquid: boolean;
      isLiability: boolean;
      note: string | null;
      feeDeposit: string | null;
      feeBalance: string | null;
      monthlyDeposit: string | null;
      interestRate: string | null;
      monthlyPayment: string | null;
      fundId: string | null;
      fundSource: "gemel" | "pension" | null;
      city: string | null;
      street: string | null;
      rooms: string | null;
      sizeM2: string | null;
      purchasePrice: string | null;
      purchaseMonth: string | null;
      costFx: string | null;
      ownershipSharePct: string;
      origin: string;
      expiresOn: string | null;
      details: string | null;
    }>(
      `SELECT id::text AS id, name, type, currency, symbol, quantity::text AS quantity,
              manual_value::text AS "manualValue", cost_basis::text AS "costBasis",
              liquid, is_liability AS "isLiability", note,
              fee_deposit::text AS "feeDeposit", fee_balance::text AS "feeBalance",
              monthly_deposit::text AS "monthlyDeposit", interest_rate::text AS "interestRate",
              monthly_payment::text AS "monthlyPayment", fund_id::text AS "fundId",
              fund_source AS "fundSource", city, street, rooms::text AS rooms,
              size_m2::text AS "sizeM2", purchase_price::text AS "purchasePrice",
              purchase_month AS "purchaseMonth", cost_fx::text AS "costFx",
              ownership_share_pct::text AS "ownershipSharePct", origin,
              expires_on AS "expiresOn", details::text AS details
         FROM assets
        WHERE workspace_id = $1
        ORDER BY is_liability, name`,
      [workspaceId],
    );
    return rows.map((row) => ({
      id: Number(row.id),
      name: row.name,
      type: row.type,
      currency: row.currency,
      symbol: row.symbol,
      quantity: row.quantity == null ? null : num(row.quantity),
      manualValue: row.manualValue == null ? null : num(row.manualValue),
      costBasis: row.costBasis == null ? null : num(row.costBasis),
      liquid: row.liquid,
      isLiability: row.isLiability,
      note: row.note,
      feeDeposit: row.feeDeposit == null ? null : num(row.feeDeposit),
      feeBalance: row.feeBalance == null ? null : num(row.feeBalance),
      monthlyDeposit: row.monthlyDeposit == null ? null : num(row.monthlyDeposit),
      interestRate: row.interestRate == null ? null : num(row.interestRate),
      monthlyPayment: row.monthlyPayment == null ? null : num(row.monthlyPayment),
      fundId: row.fundId == null ? null : Number(row.fundId),
      fundSource: row.fundSource,
      city: row.city,
      street: row.street,
      rooms: row.rooms == null ? null : num(row.rooms),
      sizeM2: row.sizeM2 == null ? null : num(row.sizeM2),
      purchasePrice: row.purchasePrice == null ? null : num(row.purchasePrice),
      purchaseMonth: row.purchaseMonth,
      costFx: row.costFx == null ? null : num(row.costFx),
      ownershipSharePct: num(row.ownershipSharePct),
      origin: row.origin,
      expiresOn: row.expiresOn,
      details: row.details,
    }));
  });
}

export async function listAssetSnapshotsPg(
  client: SqlClient,
  workspaceId: string,
): Promise<Map<number, { date: string; valueIls: number }[]>> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{ assetId: string; date: string; valueIls: string }>(
      `SELECT s.asset_id::text AS "assetId", s.date::text AS date, s.value_ils::text AS "valueIls"
         FROM asset_snapshots s
         JOIN assets a ON a.id = s.asset_id
        WHERE a.workspace_id = $1
        ORDER BY s.date`,
      [workspaceId],
    );
    const out = new Map<number, { date: string; valueIls: number }[]>();
    for (const row of rows) {
      const id = Number(row.assetId);
      const list = out.get(id);
      const point = { date: row.date, valueIls: num(row.valueIls) };
      if (list) list.push(point);
      else out.set(id, [point]);
    }
    return out;
  });
}

export async function listRuleCorrectionCandidates(
  client: SqlClient,
  workspaceId: string,
): Promise<
  {
    merchant: string;
    description: string;
    categoryId: number;
    categoryName: string;
    count: number;
  }[]
> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      merchant: string;
      description: string;
      categoryId: string;
      categoryName: string;
      count: string;
    }>(
      `SELECT cc.merchant_key AS merchant, MAX(cc.description) AS description,
              cc.user_category_id::text AS "categoryId", c.name AS "categoryName",
              SUM(cc.times)::text AS count
         FROM category_corrections cc
         JOIN categories c ON c.id = cc.user_category_id
        WHERE cc.workspace_id = $1
        GROUP BY cc.merchant_key, cc.user_category_id, c.name
       HAVING SUM(cc.times) >= 2`,
      [workspaceId],
    );
    return rows.map((row) => ({
      merchant: row.merchant,
      description: row.description,
      categoryId: Number(row.categoryId),
      categoryName: row.categoryName,
      count: Number(row.count),
    }));
  });
}

export async function listFxCharges(
  client: SqlClient,
  workspaceId: string,
  since: string,
  excludeAccounts: string[] = [],
): Promise<{ date: string; currency: string; original: number; charged: number }[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      date: string;
      currency: string;
      original: string;
      charged: string;
    }>(
      `SELECT date::text AS date, original_currency AS currency,
              original_amount::text AS original, charged_amount::text AS charged
         FROM transactions
        WHERE workspace_id = $1 AND date >= $2::date AND status = 'completed'
          AND NOT is_excluded AND kind = 'expense'
          AND original_currency IS NOT NULL AND original_currency <> 'ILS'
          AND COALESCE(charged_currency, 'ILS') = 'ILS'
          AND COALESCE(installment_total, 1) <= 1
          AND account_number <> ALL($3::text[])`,
      [workspaceId, since, excludeAccounts],
    );
    return rows.map((row) => ({
      date: row.date,
      currency: row.currency,
      original: num(row.original),
      charged: num(row.charged),
    }));
  });
}

export async function listSalaryRows(
  client: SqlClient,
  workspaceId: string,
  since: string,
  excludeAccounts: string[] = [],
): Promise<{ date: string; description: string }[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    return tx.all<{ date: string; description: string }>(
      `SELECT t.date::text AS date, t.description
         FROM transactions t
         LEFT JOIN categories c ON c.id = t.category_id
        WHERE t.workspace_id = $1 AND t.date >= $2::date AND t.kind = 'income'
          AND t.charged_amount > 0 AND NOT t.is_excluded
          AND (c.name = 'Salary' OR t.description LIKE '%משכורת%' OR t.description LIKE '%שכר%')
          AND t.account_number <> ALL($3::text[])`,
      [workspaceId, since, excludeAccounts],
    );
  });
}

export async function listTransactionMonths(
  client: SqlClient,
  workspaceId: string,
  since: string,
): Promise<string[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{ m: string }>(
      `SELECT DISTINCT to_char(date, 'YYYY-MM') AS m
         FROM transactions
        WHERE workspace_id = $1 AND date >= $2::date`,
      [workspaceId, since],
    );
    return rows.map((row) => row.m);
  });
}

export async function listDonationRows(
  client: SqlClient,
  workspaceId: string,
  since: string,
  excludeAccounts: string[] = [],
): Promise<{ year: string; description: string; amount: number; category: string | null }[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      year: string;
      description: string;
      amount: string;
      category: string | null;
    }>(
      `SELECT to_char(t.date, 'YYYY') AS year, t.description,
              (-t.charged_amount)::text AS amount, c.name AS category
         FROM transactions t
         LEFT JOIN categories c ON c.id = t.category_id
        WHERE t.workspace_id = $1 AND t.date >= $2::date AND t.kind = 'expense'
          AND t.status = 'completed' AND NOT t.is_excluded
          AND t.account_number <> ALL($3::text[])`,
      [workspaceId, since, excludeAccounts],
    );
    return rows.map((row) => ({
      year: row.year,
      description: row.description,
      amount: num(row.amount),
      category: row.category,
    }));
  });
}

export async function insertDecision(
  client: SqlClient,
  workspaceId: string,
  input: {
    insightKey: string;
    action: string;
    expectedImpact: number | null;
    reviewAt: string | null;
    note: string | null;
  },
): Promise<number> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ id: string }>(
      `INSERT INTO decision_log
         (workspace_id, insight_key, action, expected_impact, review_at, note)
       VALUES ($1, $2, $3, $4, $5::date, $6)
       RETURNING id::text AS id`,
      [
        workspaceId,
        input.insightKey,
        input.action,
        input.expectedImpact,
        input.reviewAt,
        input.note,
      ],
    );
    return Number(row?.id ?? 0);
  });
}

export async function hasAnyTransaction(client: SqlClient, workspaceId: string): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ one: number }>(
      "SELECT 1 AS one FROM transactions WHERE workspace_id = $1 LIMIT 1",
      [workspaceId],
    );
    return !!row;
  });
}

export async function getMutationCounter(client: SqlClient, workspaceId = 0): Promise<number> {
  const wsTables = [
    "account_balances",
    "account_shares",
    "accounts",
    "assets",
    "budgets",
    "categories",
    "category_corrections",
    "commitments",
    "dismissed_suggestions",
    "goal_rules",
    "goals",
    "insight_state",
    "insurance_policies",
    "manual_recurring",
    "payees",
    "planned_items",
    "profiles",
    "rules",
    "transactions",
    "workspace_settings",
  ];
  const globalTables = [
    "asset_snapshots",
    "goal_links",
    "manual_recurring_txns",
    "settings",
    "workspaces",
  ];
  const extra = globalTables;
  const parts = [
    ...wsTables.map(
      (table) =>
        `(SELECT COUNT(*) + COALESCE(MAX(xmin::text::bigint), 0) FROM ${table} WHERE workspace_id = $1)`,
    ),
    ...globalTables.map(
      (table) => `(SELECT COUNT(*) + COALESCE(MAX(xmin::text::bigint), 0) FROM ${table})`,
    ),
    `COALESCE((SELECT SUM(v) FROM (
       SELECT (xpath('/row/v/text()', query_to_xml(
         format('SELECT COALESCE(MAX(xmin::text::bigint), 0) + COUNT(*) AS v FROM %I.%I', table_schema, table_name),
         false, true, '')))[1]::text::bigint AS v
       FROM information_schema.tables
       WHERE table_schema = current_schema() AND table_type = 'BASE TABLE'
         AND table_name <> ALL($2::text[])
     ) extra_tables), 0)`,
  ];
  let row: { n: string } | undefined;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      row = await client.get<{ n: string }>(`SELECT (${parts.join(" + ")})::text AS n`, [
        workspaceId,
        [...wsTables, ...extra],
      ]);
      break;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (attempt === 3 || !/deadlock/i.test(message)) throw error;
      await new Promise((resolve) => setTimeout(resolve, 40 * (attempt + 1)));
    }
  }
  return num(row?.n);
}

export async function insertInsightSnapshot(
  client: SqlClient,
  workspaceId: string,
  asOf: string,
  payload: unknown,
): Promise<void> {
  await withWorkspace(client, workspaceId, async (tx) => {
    await tx.query(
      `INSERT INTO insight_snapshots (workspace_id, kind, as_of, payload_json)
       VALUES ($1, 'insights', $2, $3::jsonb)
       ON CONFLICT (workspace_id, kind, as_of) DO UPDATE SET
         payload_json = excluded.payload_json, created_at = now()`,
      [workspaceId, asOf, JSON.stringify(payload)],
    );
    await tx.query(
      `DELETE FROM insight_snapshots
        WHERE workspace_id = $1 AND kind = 'insights'
          AND as_of NOT IN (
            SELECT as_of FROM insight_snapshots
             WHERE workspace_id = $1 AND kind = 'insights'
             ORDER BY as_of DESC LIMIT 7
          )`,
      [workspaceId],
    );
  });
}

export { round2, textOrNull };
