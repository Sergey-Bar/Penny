// Summary, transactions writes, insights and coach repository (PostgreSQL).

import crypto from "node:crypto";
import { normalizeMerchant } from "@penny/core/merchant-normalize";
import { DomainError, withWorkspace, type SqlClient, type SqlValue } from "../client";
import { receiptPathFor, type Receipt } from "./import";

const round2 = (n: number) => Math.round(n * 100) / 100;
const num = (raw: unknown): number => (typeof raw === "number" ? raw : Number(raw ?? 0));
const numOrNull = (raw: unknown): number | null => (raw == null || raw === "" ? null : Number(raw));
const bool = (raw: unknown): boolean => raw === true || raw === 1 || raw === "1";
const isoDay = (raw: unknown): string => String(raw ?? "").slice(0, 10);

async function audit(
  tx: SqlClient,
  workspaceId: string,
  action: string,
  entityType: string,
  entityId: string | number,
  before: unknown,
  after: unknown,
): Promise<void> {
  await tx.query(
    `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, before_json, after_json)
     VALUES ($1, 'user', $2, $3, $4, $5, $6)`,
    [
      workspaceId,
      action,
      entityType,
      String(entityId),
      before == null ? null : JSON.stringify(before),
      after == null ? null : JSON.stringify(after),
    ],
  );
}

async function readWorkspaceSetting(
  tx: SqlClient,
  workspaceId: string,
  key: string,
): Promise<string | null> {
  const row = await tx.get<{ value: string }>(
    "SELECT value FROM workspace_settings WHERE workspace_id = $1 AND key = $2",
    [workspaceId, key],
  );
  return row?.value ?? null;
}

async function writeWorkspaceSetting(
  tx: SqlClient,
  workspaceId: string,
  key: string,
  value: string,
): Promise<void> {
  await tx.query(
    `INSERT INTO workspace_settings (workspace_id, key, value, updated_at)
     VALUES ($1, $2, $3, now())
     ON CONFLICT (workspace_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [workspaceId, key, value],
  );
}

export async function getWorkspaceSettingRows(
  client: SqlClient,
  workspaceId: string,
): Promise<Record<string, string>> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{ key: string; value: string }>(
      "SELECT key, value FROM workspace_settings WHERE workspace_id = $1",
      [workspaceId],
    );
    return Object.fromEntries(rows.map((row) => [row.key, row.value]));
  });
}

export async function getGlobalSettingRows(
  client: SqlClient,
  keys: string[],
): Promise<Record<string, string>> {
  const rows = await client.all<{ key: string; value: string }>(
    "SELECT key, value FROM settings WHERE key = ANY($1::text[])",
    [keys],
  );
  return Object.fromEntries(rows.map((row) => [row.key, row.value]));
}

/** Stores one workspace setting and records the write in the audit log. */
export async function setWorkspaceSettingValue(
  client: SqlClient,
  workspaceId: string,
  key: string,
  value: string,
  action: string,
  entityType: string,
  entityId: string | number = key,
): Promise<void> {
  await withWorkspace(client, workspaceId, async (tx) => {
    const before = await readWorkspaceSetting(tx, workspaceId, key);
    await writeWorkspaceSetting(tx, workspaceId, key, value);
    await audit(tx, workspaceId, action, entityType, entityId, before, value);
  });
}

// ---------------------------------------------------------------------------
// Transactions: reads
// ---------------------------------------------------------------------------

export type LegacyTransactionKindFilter = "expense" | "income" | "transfer" | "all";

export interface LegacyTransactionParams {
  from?: string;
  to?: string;
  search?: string;
  category?: number;
  categoryIds?: number[];
  sort?: string;
  order?: "asc" | "desc";
  limit?: number;
  offset?: number;
  kind?: LegacyTransactionKindFilter;
  provider?: string;
  credentialId?: number;
  credentialIds?: number[];
  owner?: { id: string; accounts: string[] };
  hiddenOnly?: boolean;
  accountNumber?: string;
  needsReview?: boolean;
  tag?: string;
  excludeAccountNumbers?: string[];
  withDayTotals?: boolean;
}

export interface LegacyTransaction {
  id: number;
  accountNumber: string;
  date: string;
  processedDate: string;
  originalAmount: number;
  originalCurrency: string;
  chargedAmount: number;
  chargedCurrency: string | null;
  description: string;
  memo: string | null;
  type: "normal" | "installments";
  status: "completed" | "pending";
  identifier: string | null;
  installmentNumber: number | null;
  installmentTotal: number | null;
  categoryId: number | null;
  categorySource: "ai" | "user" | null;
  categoryOrigin: string | null;
  categoryConfidence: number | null;
  aiConfidence: number | null;
  provider: string;
  credentialId: number | null;
  accountLabel: string | null;
  syncRunId: number;
  kind: "expense" | "income" | "transfer";
  businessSharePct: number;
  needsReview: boolean;
  isExcluded: boolean;
  createdAt: string;
  updatedAt: string;
  allocations: { categoryId: number | null; amount: number }[];
  categoryName: string | null;
  categoryColor: string | null;
  owner: string | null;
  destinationId: number | null;
  flowType: string;
  tags: string[];
}

interface LegacyTransactionDbRow extends Record<string, unknown> {
  id: string;
  account_number: string;
  date: string;
  processed_date: string;
  original_amount: string;
  original_currency: string;
  charged_amount: string;
  charged_currency: string | null;
  description: string;
  memo: string | null;
  type: string;
  status: string;
  identifier: string | null;
  installment_number: number | null;
  installment_total: number | null;
  category_id: string | null;
  category_source: string | null;
  category_origin: string | null;
  category_confidence: string | null;
  ai_confidence: number | null;
  provider: string;
  credential_id: string | null;
  account_label: string | null;
  sync_run_id: string;
  kind: string;
  business_share_pct: number | null;
  needs_review: boolean;
  is_excluded: boolean;
  created_at: string;
  updated_at: string;
  allocations_json: unknown;
  category_name: string | null;
  category_color: string | null;
  owner: string | null;
  destination_id: string | null;
  flow_type: string;
  tags_concat: string | null;
}

const LEGACY_TXN_FROM = `
  FROM transactions t
  LEFT JOIN categories c ON c.id = t.category_id
  LEFT JOIN bank_credentials bc ON bc.id = t.credential_id`;

const LEGACY_TXN_SELECT = `
  SELECT t.id::text AS id, t.account_number, to_char(t.date, 'YYYY-MM-DD') AS date,
         to_char(t.processed_date, 'YYYY-MM-DD') AS processed_date,
         t.original_amount::text AS original_amount, t.original_currency,
         t.charged_amount::text AS charged_amount, t.charged_currency,
         t.description, t.memo, t.type, t.status, t.identifier, t.installment_number,
         t.installment_total, t.category_id::text AS category_id, t.category_source,
         t.category_origin, t.category_confidence::text AS category_confidence,
         t.ai_confidence, t.provider, t.credential_id::text AS credential_id,
         t.sync_run_id::text AS sync_run_id, t.kind, t.business_share_pct, t.needs_review,
         t.is_excluded, t.created_at, t.updated_at,
         t.owner, t.destination_id::text AS destination_id, t.flow_type,
         c.name AS category_name, c.color AS category_color, bc.label AS account_label,
         (SELECT jsonb_agg(jsonb_build_object('categoryId', a.category_id, 'amount', a.amount_cents / 100.0) ORDER BY a.position)
            FROM transaction_allocations a WHERE a.transaction_id = t.id) AS allocations_json,
         (SELECT string_agg(tag, chr(31)) FROM transaction_tags tt WHERE tt.transaction_id = t.id) AS tags_concat
  ${LEGACY_TXN_FROM}`;

const SHEKEL_CODES = ["ILS", "NIS", "₪", "שח", 'ש"ח', "ש״ח", "שקל", "שקלים"];

function amountSearch(input: string):
  | {
      only: boolean;
      equality: boolean;
      ils: boolean;
      values: string[];
    }
  | undefined {
  const value = input
    .replace(/[\u200e\u200f\u2066-\u2069]/g, "")
    .replace("−", "-")
    .trim();
  if (value.length > 48) return;
  const m = /^(=)?\s*([+-]?)\s*(₪?)\s*(\d{1,3}(?:,\d{3})+|\d+)(\.\d{1,2})?\s*(₪?)$/.exec(value);
  if (!m || (m[3] && m[6])) return;
  const amount = m[4].replaceAll(",", "") + (m[5] ?? "");
  return {
    only: !!(m[1] || m[2] || m[3] || m[6]),
    equality: !!m[2],
    ils: !!(m[3] || m[6]),
    values: m[2] ? [m[2] + amount] : [amount, "-" + amount],
  };
}

const SORT_SQL: Record<string, string> = {
  date: "t.date",
  amount: "ABS(t.charged_amount)",
  charged_amount: "t.charged_amount",
  description: "t.description",
  category: "COALESCE(c.name, '')",
  category_name: "c.name",
  account: "COALESCE(bc.label, t.provider)",
  created: "t.created_at",
};

function timestamp(row: unknown): string {
  if (row instanceof Date) return row.toISOString().slice(0, 19).replace("T", " ");
  return String(row ?? "");
}

function mapLegacyTransaction(row: LegacyTransactionDbRow): LegacyTransaction {
  const allocations = Array.isArray(row.allocations_json)
    ? row.allocations_json
    : typeof row.allocations_json === "string"
      ? (JSON.parse(row.allocations_json) as unknown)
      : [];
  return {
    id: Number(row.id),
    accountNumber: row.account_number,
    date: isoDay(row.date),
    processedDate: isoDay(row.processed_date),
    originalAmount: num(row.original_amount),
    originalCurrency: row.original_currency,
    chargedAmount: num(row.charged_amount),
    chargedCurrency: row.charged_currency,
    description: row.description,
    memo: row.memo,
    type: row.type as "normal" | "installments",
    status: row.status as "completed" | "pending",
    identifier: row.identifier,
    installmentNumber: numOrNull(row.installment_number),
    installmentTotal: numOrNull(row.installment_total),
    categoryId: numOrNull(row.category_id),
    categorySource: row.category_source as "ai" | "user" | null,
    categoryOrigin: row.category_origin ?? null,
    categoryConfidence: numOrNull(row.category_confidence),
    aiConfidence: row.ai_confidence == null ? null : Number(row.ai_confidence),
    provider: row.provider,
    credentialId: numOrNull(row.credential_id),
    accountLabel: row.account_label ?? null,
    syncRunId: Number(row.sync_run_id),
    kind: row.kind as "expense" | "income" | "transfer",
    businessSharePct: row.business_share_pct ?? 0,
    needsReview: bool(row.needs_review),
    isExcluded: bool(row.is_excluded),
    createdAt: timestamp(row.created_at),
    updatedAt: timestamp(row.updated_at),
    allocations: (allocations as { categoryId: number | null; amount: number }[]).map((a) => ({
      categoryId: a.categoryId == null ? null : Number(a.categoryId),
      amount: num(a.amount),
    })),
    categoryName: row.category_name ?? null,
    categoryColor: row.category_color ?? null,
    owner: row.owner ?? null,
    destinationId: numOrNull(row.destination_id),
    flowType: row.flow_type,
    tags: row.tags_concat ? row.tags_concat.split("\u001f") : [],
  };
}

export async function queryTransactions(
  client: SqlClient,
  workspaceId: string,
  params: LegacyTransactionParams = {},
): Promise<{
  transactions: LegacyTransaction[];
  total: number;
  dayTotals?: Record<string, number>;
}> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const conditions: string[] = ["t.workspace_id = $1", "t.deleted_at IS NULL"];
    const values: SqlValue[] = [workspaceId];
    const add = (sql: string, value: SqlValue) => {
      values.push(value);
      conditions.push(sql.replace("$?", `$${values.length}`));
    };
    const addList = (column: string, list: (string | number)[]) => {
      const placeholders = list.map((value) => {
        values.push(value);
        return `$${values.length}`;
      });
      conditions.push(`${column} IN (${placeholders.join(",")})`);
    };
    if (params.excludeAccountNumbers?.length) {
      const placeholders = params.excludeAccountNumbers.map((value) => {
        values.push(value);
        return `$${values.length}`;
      });
      conditions.push(`t.account_number NOT IN (${placeholders.join(",")})`);
    }
    if (params.from) add("t.date >= $?::date", params.from);
    if (params.to) add("t.date <= $?::date", params.to);
    if (params.search) {
      const escaped = params.search.replace(/[\\%_]/g, (c) => `\\${c}`);
      const term = `%${escaped}%`;
      const amount = amountSearch(params.search);
      const alternatives: string[] = [];
      if (!amount?.only) {
        values.push(term, term);
        alternatives.push(
          `(t.description ILIKE $${values.length - 1} ESCAPE '\\' OR t.memo ILIKE $${values.length} ESCAPE '\\')`,
        );
      }
      if (amount) {
        const placeholders = amount.values.map((value) => {
          values.push(value);
          return `$${values.length}::numeric`;
        });
        const comparison = amount.equality
          ? `t.charged_amount = ${placeholders[0]}`
          : `t.charged_amount IN (${placeholders.join(",")})`;
        if (amount.ils) {
          const codes = SHEKEL_CODES.map((code) => {
            values.push(code);
            return `$${values.length}`;
          });
          const billed = `UPPER(COALESCE(NULLIF(TRIM(BOTH E' \\t\\n\\r\\u00a0\\u200e\\u200f' FROM t.charged_currency), ''), TRIM(BOTH E' \\t\\n\\r\\u00a0\\u200e\\u200f' FROM t.original_currency)))`;
          alternatives.push(`(${comparison} AND ${billed} IN (${codes.join(",")}))`);
        } else {
          alternatives.push(comparison);
        }
      }
      conditions.push(`(${alternatives.join(" OR ")})`);
    }
    if (params.categoryIds?.length) {
      const placeholders = params.categoryIds.map((cid) => {
        values.push(cid);
        return `$${values.length}`;
      });
      conditions.push(
        `EXISTS (SELECT 1 FROM category_transactions ct WHERE ct.id = t.id AND COALESCE(ct.category_id, 0) IN (${placeholders.join(",")}))`,
      );
    } else if (params.category !== undefined) {
      add(
        "EXISTS (SELECT 1 FROM category_transactions ct WHERE ct.id = t.id AND COALESCE(ct.category_id, 0) = $?)",
        params.category,
      );
    }
    const kind = params.kind ?? "all";
    if (kind === "income") conditions.push("t.kind = 'income'");
    else if (kind === "expense") conditions.push("t.kind = 'expense'");
    else if (kind === "transfer") conditions.push("t.kind = 'transfer'");
    if (params.provider) add("t.provider = $?", params.provider);
    const credentialIds = params.credentialIds?.length
      ? params.credentialIds
      : params.credentialId != null
        ? [params.credentialId]
        : undefined;
    if (credentialIds?.length) addList("t.credential_id", credentialIds);
    if (params.needsReview) {
      conditions.push(
        "NOT t.is_excluded AND (t.needs_review OR (t.category_id IS NULL AND t.kind != 'transfer'))",
      );
    }
    if (params.tag) {
      add(
        "EXISTS (SELECT 1 FROM transaction_tags tt WHERE tt.transaction_id = t.id AND tt.tag = $?)",
        params.tag,
      );
    }
    if (params.hiddenOnly) conditions.push("t.is_excluded");
    if (params.accountNumber) add("t.account_number = $?", params.accountNumber);
    if (params.owner) {
      const accounts = params.owner.accounts;
      const placeholders = accounts.map((account) => {
        values.push(account);
        return `$${values.length}`;
      });
      values.push(params.owner.id);
      const idParam = `$${values.length}`;
      conditions.push(
        `(t.owner = ${idParam} OR (t.owner IS NULL AND t.account_number IN (${placeholders.join(",") || "NULL"})))`,
      );
    }
    const where = `WHERE ${conditions.join(" AND ")}`;
    const sortSql = SORT_SQL[params.sort ?? "date"] ?? SORT_SQL.date;
    const order = params.order === "asc" ? "ASC" : "DESC";
    const rawLimit = params.limit;
    const limit =
      rawLimit != null && Number.isFinite(rawLimit)
        ? Math.min(Math.max(Math.trunc(rawLimit), 1), 200)
        : 50;
    const rawOffset = params.offset;
    const offset =
      rawOffset != null && Number.isFinite(rawOffset) ? Math.max(Math.trunc(rawOffset), 0) : 0;
    const count = await tx.get<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM transactions t ${where}`,
      values,
    );
    const rows = await tx.all<LegacyTransactionDbRow>(
      `${LEGACY_TXN_SELECT}
       ${where}
       ORDER BY ${sortSql} ${order}, t.id DESC
       LIMIT ${limit} OFFSET ${offset}`,
      values,
    );
    const result: {
      transactions: LegacyTransaction[];
      total: number;
      dayTotals?: Record<string, number>;
    } = {
      transactions: rows.map(mapLegacyTransaction),
      total: num(count?.total ?? 0),
    };
    if (params.withDayTotals) {
      const dayRows = await tx.all<{ date: string; net: string }>(
        `SELECT to_char(t.date, 'YYYY-MM-DD') AS date,
                COALESCE(SUM(CASE WHEN NOT t.is_excluded AND t.kind <> 'transfer' THEN t.charged_amount ELSE 0 END), 0)::text AS net
           FROM transactions t ${where}
          GROUP BY t.date`,
        values,
      );
      result.dayTotals = Object.fromEntries(dayRows.map((row) => [row.date, round2(num(row.net))]));
    }
    return result;
  });
}

export async function getUncategorizedSpend(
  client: SqlClient,
  workspaceId: string,
  from: string,
  to: string,
  excludeAccountNumbers: string[] = [],
): Promise<{ spent: number; count: number }> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const values: SqlValue[] = [workspaceId, from, to];
    let excluded = "";
    if (excludeAccountNumbers.length) {
      const placeholders = excludeAccountNumbers.map((account) => {
        values.push(account);
        return `$${values.length}`;
      });
      excluded = ` AND account_number NOT IN (${placeholders.join(",")})`;
    }
    const row = await tx.get<{ spent: string; count: string }>(
      `SELECT COALESCE(SUM(spend), 0)::text AS spent, COUNT(DISTINCT transaction_id)::text AS count
         FROM v_spend_rows
        WHERE workspace_id = $1 AND date >= $2::date AND date <= $3::date AND category_id IS NULL${excluded}`,
      values,
    );
    return { spent: round2(num(row?.spent)), count: num(row?.count) };
  });
}

export async function getUncategorizedTransactionIds(
  client: SqlClient,
  workspaceId: string,
): Promise<number[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{ id: string }>(
      `SELECT id::text AS id FROM transactions
        WHERE workspace_id = $1 AND category_id IS NULL AND kind != 'transfer'
          AND NOT is_excluded AND deleted_at IS NULL
          AND UPPER(COALESCE(charged_currency, original_currency, 'ILS')) = 'ILS'
        ORDER BY date DESC`,
      [workspaceId],
    );
    return rows.map((row) => Number(row.id));
  });
}

export async function getUncategorizedIdsByKind(
  client: SqlClient,
  workspaceId: string,
  kind: "expense" | "income",
): Promise<number[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{ id: string }>(
      `SELECT id::text AS id FROM transactions
        WHERE workspace_id = $1 AND category_id IS NULL AND kind = $2
          AND NOT is_excluded AND deleted_at IS NULL
          AND UPPER(COALESCE(charged_currency, original_currency, 'ILS')) = 'ILS'
        ORDER BY date DESC`,
      [workspaceId, kind],
    );
    return rows.map((row) => Number(row.id));
  });
}

export interface MonthlySummaryRow {
  month: string;
  amount: number;
}

export async function getMonthlySummary(
  client: SqlClient,
  workspaceId: string,
  months: number,
  excludeAccountNumbers: string[] = [],
  sinceDate?: string,
): Promise<MonthlySummaryRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const values: SqlValue[] = [workspaceId];
    let excluded = "";
    if (excludeAccountNumbers.length) {
      const placeholders = excludeAccountNumbers.map((account) => {
        values.push(account);
        return `$${values.length}`;
      });
      excluded = ` AND account_number NOT IN (${placeholders.join(",")})`;
    }
    const since = sinceDate ?? `${new Date().getUTCFullYear()}-01-01`;
    values.push(since);
    const rows = await tx.all<{ month: string; amount: string }>(
      `SELECT to_char(date, 'YYYY-MM') AS month, SUM(spend)::text AS amount
         FROM v_spend_rows
        WHERE workspace_id = $1 AND date >= $${values.length}::date${excluded}
        GROUP BY month
        ORDER BY month ASC`,
      values,
    );
    void months;
    return rows.map((row) => ({ month: row.month, amount: round2(num(row.amount)) }));
  });
}

export async function getTopMerchants(
  client: SqlClient,
  workspaceId: string,
  from: string,
  to: string,
  limit = 10,
  excludeAccountNumbers: string[] = [],
): Promise<{ name: string; amount: number; count: number }[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const values: SqlValue[] = [workspaceId, from, to];
    let excluded = "";
    if (excludeAccountNumbers.length) {
      const placeholders = excludeAccountNumbers.map((account) => {
        values.push(account);
        return `$${values.length}`;
      });
      excluded = ` AND account_number NOT IN (${placeholders.join(",")})`;
    }
    values.push(limit);
    const rows = await tx.all<{ name: string; amount: string; count: string }>(
      `SELECT description AS name, SUM(spend)::text AS amount, COUNT(DISTINCT transaction_id)::text AS count
         FROM v_spend_rows
        WHERE workspace_id = $1 AND date >= $2::date AND date <= $3::date${excluded}
        GROUP BY description
        ORDER BY SUM(spend) DESC
        LIMIT $${values.length}`,
      values,
    );
    return rows.map((row) => ({
      name: row.name,
      amount: round2(num(row.amount)),
      count: num(row.count),
    }));
  });
}

export async function getCategoryBreakdown(
  client: SqlClient,
  workspaceId: string,
  from: string,
  to: string,
  excludeAccountNumbers: string[] = [],
): Promise<{ categoryId: number; name: string; color: string; amount: number; count: number }[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const values: SqlValue[] = [workspaceId, from, to];
    let excluded = "";
    if (excludeAccountNumbers.length) {
      const placeholders = excludeAccountNumbers.map((account) => {
        values.push(account);
        return `$${values.length}`;
      });
      excluded = ` AND t.account_number NOT IN (${placeholders.join(",")})`;
    }
    const rows = await tx.all<{
      categoryId: string;
      name: string;
      color: string;
      amount: string;
      count: string;
    }>(
      `SELECT COALESCE(t.category_id, 0)::text AS "categoryId",
              COALESCE(c.name, 'Uncategorized') AS name,
              COALESCE(c.color, '#B5B3AC') AS color,
              SUM(t.spend)::text AS amount,
              COUNT(DISTINCT t.transaction_id)::text AS count
         FROM v_spend_rows t
         LEFT JOIN categories c ON c.id = t.category_id
        WHERE t.workspace_id = $1 AND t.date >= $2::date AND t.date <= $3::date${excluded}
        GROUP BY t.category_id, c.name, c.color
        ORDER BY SUM(t.spend) DESC`,
      values,
    );
    return rows.map((row) => ({
      categoryId: Number(row.categoryId),
      name: row.name,
      color: row.color,
      amount: round2(num(row.amount)),
      count: num(row.count),
    }));
  });
}

export interface CategorySpendRow {
  categoryId: number;
  amount: number;
  count: number;
}

export async function getCategorySpendInRange(
  client: SqlClient,
  workspaceId: string,
  from: string,
  to: string,
  excludeAccountNumbers: string[] = [],
): Promise<CategorySpendRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const values: SqlValue[] = [workspaceId, from, to];
    let excluded = "";
    if (excludeAccountNumbers.length) {
      const placeholders = excludeAccountNumbers.map((account) => {
        values.push(account);
        return `$${values.length}`;
      });
      excluded = ` AND account_number NOT IN (${placeholders.join(",")})`;
    }
    const rows = await tx.all<{ categoryId: string; amount: string; count: string }>(
      `SELECT category_id::text AS "categoryId", SUM(spend)::text AS amount,
              COUNT(DISTINCT transaction_id)::text AS count
         FROM v_spend_rows
        WHERE workspace_id = $1 AND date >= $2::date AND date <= $3::date
          AND category_id IS NOT NULL${excluded}
        GROUP BY category_id`,
      values,
    );
    return rows.map((row) => ({
      categoryId: Number(row.categoryId),
      amount: round2(num(row.amount)),
      count: num(row.count),
    }));
  });
}

export async function getTopMerchantPerCategory(
  client: SqlClient,
  workspaceId: string,
  from: string,
  to: string,
  excludeAccountNumbers: string[] = [],
): Promise<{ categoryId: number; merchant: string; amount: number }[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const values: SqlValue[] = [workspaceId, from, to];
    let excluded = "";
    if (excludeAccountNumbers.length) {
      const placeholders = excludeAccountNumbers.map((account) => {
        values.push(account);
        return `$${values.length}`;
      });
      excluded = ` AND account_number NOT IN (${placeholders.join(",")})`;
    }
    const rows = await tx.all<{ categoryId: string; merchant: string; amount: string }>(
      `SELECT category_id::text AS "categoryId", description AS merchant, amount::text AS amount
         FROM (
           SELECT category_id, description, SUM(spend) AS amount,
                  ROW_NUMBER() OVER (PARTITION BY category_id ORDER BY SUM(spend) DESC) AS rn
             FROM v_spend_rows
            WHERE workspace_id = $1 AND date >= $2::date AND date <= $3::date
              AND category_id IS NOT NULL${excluded}
            GROUP BY category_id, description
         ) ranked
        WHERE rn = 1`,
      values,
    );
    return rows.map((row) => ({
      categoryId: Number(row.categoryId),
      merchant: row.merchant,
      amount: round2(num(row.amount)),
    }));
  });
}

export async function getPeriodTotal(
  client: SqlClient,
  workspaceId: string,
  from: string,
  to: string,
): Promise<number> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ total: string }>(
      `SELECT COALESCE(SUM(spend), 0)::text AS total FROM v_spend_rows
        WHERE workspace_id = $1 AND date >= $2::date AND date <= $3::date`,
      [workspaceId, from, to],
    );
    return round2(num(row?.total));
  });
}

export async function getPeriodCount(
  client: SqlClient,
  workspaceId: string,
  from: string,
  to: string,
): Promise<number> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ count: string }>(
      `SELECT COUNT(DISTINCT transaction_id)::text AS count FROM v_spend_rows
        WHERE workspace_id = $1 AND date >= $2::date AND date <= $3::date`,
      [workspaceId, from, to],
    );
    return num(row?.count);
  });
}

export interface NeedsReviewCountRow {
  categoryId: number;
  count: number;
}

export async function getNeedsReviewCountByCategory(
  client: SqlClient,
  workspaceId: string,
  from: string,
  to: string,
): Promise<NeedsReviewCountRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{ categoryId: string; count: string }>(
      `SELECT c.category_id::text AS "categoryId", COUNT(DISTINCT c.id)::text AS count
         FROM category_transactions c
         JOIN transactions t ON t.id = c.id
        WHERE c.workspace_id = $1 AND c.date >= $2::date AND c.date <= $3::date
          AND c.status = 'completed' AND c.kind = 'expense' AND c.needs_review
          AND c.category_id IS NOT NULL AND t.deleted_at IS NULL
          AND UPPER(COALESCE(c.charged_currency, c.original_currency, 'ILS')) = 'ILS'
        GROUP BY c.category_id`,
      [workspaceId, from, to],
    );
    return rows.map((row) => ({ categoryId: Number(row.categoryId), count: num(row.count) }));
  });
}

export interface CategorizationTxn {
  id: number;
  description: string;
  chargedAmount: number;
  originalCurrency: string;
  memo: string | null;
}

export async function getTransactionsForCategorization(
  client: SqlClient,
  workspaceId: string,
  ids: number[],
  genericPatterns: string[],
): Promise<CategorizationTxn[]> {
  if (ids.length === 0) return [];
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      id: string;
      description: string;
      chargedAmount: string;
      originalCurrency: string;
      memo: string | null;
    }>(
      `SELECT id::text AS id, description, charged_amount::text AS "chargedAmount",
              original_currency AS "originalCurrency", memo
         FROM transactions WHERE workspace_id = $1 AND id = ANY($2::bigint[])`,
      [workspaceId, ids],
    );
    const patterns = genericPatterns.map((p) => p.toLowerCase()).filter(Boolean);
    return rows
      .map((row) => ({
        id: Number(row.id),
        description: row.description,
        chargedAmount: num(row.chargedAmount),
        originalCurrency: row.originalCurrency,
        memo: row.memo,
      }))
      .filter((row) => {
        if (!patterns.length) return true;
        const text = normalizeMerchant(row.description);
        return !patterns.some((pattern) => text.includes(pattern));
      });
  });
}

export async function listGenericPatterns(
  client: SqlClient,
  workspaceId: string,
): Promise<string[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{ pattern: string }>(
      "SELECT pattern FROM generic_descriptions WHERE workspace_id = $1 ORDER BY pattern",
      [workspaceId],
    );
    return rows.map((row) => row.pattern);
  });
}

// ---------------------------------------------------------------------------
// Categories, corrections and merchant memory (needed by categorize/manual)
// ---------------------------------------------------------------------------

export interface LegacyCategory {
  id: number;
  parentId: number | null;
  name: string;
  color: string;
  icon: string | null;
  kind: "expense" | "income";
  budgetMode: "budgeted" | "tracking";
  description: string | null;
  needType: "need" | "want" | "saving";
  costType: "fixed" | "variable" | "unplanned";
  key: string | null;
}

export async function listLegacyCategories(
  client: SqlClient,
  workspaceId: string,
  kind?: "expense" | "income",
  leavesOnly = false,
): Promise<LegacyCategory[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const values: SqlValue[] = [workspaceId];
    let sql = `SELECT id::text AS id, parent_id::text AS parent_id, name, color, icon, kind,
                      budget_mode, description, need_type, cost_type, key
                 FROM categories WHERE workspace_id = $1`;
    if (kind) {
      values.push(kind);
      sql += ` AND kind = $${values.length}`;
    }
    if (leavesOnly) {
      sql += " AND id NOT IN (SELECT parent_id FROM categories WHERE parent_id IS NOT NULL)";
    }
    sql += " ORDER BY name";
    const rows = await tx.all<{
      id: string;
      parent_id: string | null;
      name: string;
      color: string;
      icon: string | null;
      kind: "expense" | "income";
      budget_mode: "budgeted" | "tracking";
      description: string | null;
      need_type: "need" | "want" | "saving";
      cost_type: "fixed" | "variable" | "unplanned";
      key: string | null;
    }>(sql, values);
    return rows.map((row) => ({
      id: Number(row.id),
      parentId: row.parent_id == null ? null : Number(row.parent_id),
      name: row.name,
      color: row.color,
      icon: row.icon,
      kind: row.kind,
      budgetMode: row.budget_mode,
      description: row.description,
      needType: row.need_type,
      costType: row.cost_type,
      key: row.key,
    }));
  });
}

export async function getCategoryByName(
  client: SqlClient,
  workspaceId: string,
  name: string,
): Promise<LegacyCategory | null> {
  const categories = await listLegacyCategories(client, workspaceId);
  const target = name.trim().toLowerCase();
  return categories.find((category) => category.name.toLowerCase() === target) ?? null;
}

export async function getParentCategoryIds(
  client: SqlClient,
  workspaceId: string,
): Promise<Set<number>> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{ id: string }>(
      `SELECT DISTINCT parent_id::text AS id FROM categories
        WHERE workspace_id = $1 AND parent_id IS NOT NULL`,
      [workspaceId],
    );
    return new Set(rows.map((row) => Number(row.id)));
  });
}

export interface CategoryInputShape {
  name: string;
  parentId?: number | null;
  color?: string;
  icon?: string | null;
  kind?: "expense" | "income";
}

export async function ensureCategory(
  client: SqlClient,
  workspaceId: string,
  input: CategoryInputShape,
): Promise<LegacyCategory> {
  const existing = await getCategoryByName(client, workspaceId, input.name);
  if (existing) return existing;
  const palette = ["#F59E0B", "#10B981", "#3B82F6", "#8B5CF6", "#EF4444", "#EC4899", "#14B8A6"];
  const color = input.color ?? palette[input.name.length % palette.length];
  const colorValue = /^#[0-9a-fA-F]{6}$/.test(color) ? color : "#3B82F6";
  return withWorkspace(client, workspaceId, async (tx) => {
    const inserted = await tx.get<{ id: string }>(
      `INSERT INTO categories (workspace_id, parent_id, name, color, icon, kind)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id::text AS id`,
      [
        workspaceId,
        input.parentId ?? null,
        input.name.trim(),
        colorValue,
        input.icon ?? "circle-dot",
        input.kind ?? "expense",
      ],
    );
    if (!inserted) throw new Error("Unable to create the category");
    await audit(tx, workspaceId, "category.create", "categories", inserted.id, null, {
      name: input.name.trim(),
      kind: input.kind ?? "expense",
    });
    const category = (await listLegacyCategories(client, workspaceId)).find(
      (row) => row.id === Number(inserted?.id),
    );
    if (!category) throw new Error("Unable to read the created category");
    return category;
  });
}

export interface RecentCorrectionRow {
  description: string;
  wrongCategory: string;
  correctCategory: string;
}

export async function getRecentCorrections(
  client: SqlClient,
  workspaceId: string,
  kind: "expense" | "income",
  limit = 30,
): Promise<RecentCorrectionRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<RecentCorrectionRow>(
      `SELECT cc.description, w.name AS "wrongCategory", r.name AS "correctCategory"
         FROM category_corrections cc
         JOIN categories w ON w.id = cc.ai_category_id
         JOIN categories r ON r.id = cc.user_category_id
        WHERE cc.workspace_id = $1 AND cc.kind = $2
        ORDER BY cc.created_at DESC
        LIMIT $3`,
      [workspaceId, kind, limit],
    );
    return rows;
  });
}

export async function batchUpdateCategories(
  client: SqlClient,
  workspaceId: string,
  updates: { id: number; categoryId: number }[],
): Promise<number> {
  if (updates.length === 0) return 0;
  return withWorkspace(client, workspaceId, async (tx) => {
    let applied = 0;
    for (const update of updates) {
      const result = await tx.query(
        `UPDATE transactions
            SET category_id = $3, category_source = 'ai', updated_at = now()
          WHERE workspace_id = $1 AND id = $2 AND category_source IS DISTINCT FROM 'user'
            AND EXISTS (SELECT 1 FROM categories c WHERE c.id = $3 AND c.workspace_id = transactions.workspace_id)`,
        [workspaceId, update.id, update.categoryId],
      );
      if ((result.rowCount ?? 0) > 0) {
        applied += 1;
        await audit(tx, workspaceId, "transaction.category.ai", "transactions", update.id, null, {
          categoryId: update.categoryId,
        });
      }
    }
    return applied;
  });
}

// ---------------------------------------------------------------------------
// Transactions: writes and metadata
// ---------------------------------------------------------------------------

export interface TransactionContextRow {
  id: number;
  description: string;
  categoryId: number | null;
  categorySource: "ai" | "user" | null;
  categoryOrigin: string | null;
  categoryConfidence: number | null;
  kind: "expense" | "income" | "transfer";
  provider: string;
  amount: number;
  owner: string | null;
}

export async function getTransactionContext(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<TransactionContextRow | null> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{
      id: string;
      description: string;
      categoryId: string | null;
      categorySource: "ai" | "user" | null;
      categoryOrigin: string | null;
      categoryConfidence: string | null;
      kind: "expense" | "income" | "transfer";
      provider: string;
      amount: string;
      owner: string | null;
    }>(
      `SELECT id::text AS id, description, category_id::text AS "categoryId",
              category_source AS "categorySource", category_origin AS "categoryOrigin",
              category_confidence::text AS "categoryConfidence", kind, provider,
              charged_amount::text AS amount, owner
         FROM transactions WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    if (!row) return null;
    return {
      id: Number(row.id),
      description: row.description,
      categoryId: row.categoryId == null ? null : Number(row.categoryId),
      categorySource: row.categorySource,
      categoryOrigin: row.categoryOrigin,
      categoryConfidence: numOrNull(row.categoryConfidence),
      kind: row.kind,
      provider: row.provider,
      amount: num(row.amount),
      owner: row.owner,
    };
  });
}

export interface CategoryChangeResult {
  ok: boolean;
  status?: number;
  error?: string;
}

async function recordMerchantCategoryIn(
  tx: SqlClient,
  workspaceId: string,
  description: string,
  categoryId: number,
  kind: "expense" | "income",
  source: "user" | "approved-ai",
): Promise<void> {
  const key = normalizeMerchant(description);
  if (!key) return;
  await tx.query(
    `INSERT INTO merchant_categories (workspace_id, merchant_key, category_id, kind, source, hit_count)
     VALUES ($1, $2, $3, $4, $5, 0)
     ON CONFLICT (workspace_id, merchant_key) DO UPDATE SET
       category_id = EXCLUDED.category_id,
       kind = EXCLUDED.kind,
       source = CASE
         WHEN merchant_categories.source = 'user' AND EXCLUDED.source = 'approved-ai' THEN 'user'
         ELSE EXCLUDED.source
       END,
       updated_at = now()`,
    [workspaceId, key, categoryId, kind, source],
  );
}

async function recordCorrectionIn(
  tx: SqlClient,
  workspaceId: string,
  description: string,
  aiCategoryId: number,
  userCategoryId: number,
  kind: "expense" | "income",
): Promise<void> {
  const key = normalizeMerchant(description);
  if (!key) return;
  await tx.query(
    `INSERT INTO category_corrections
       (workspace_id, merchant_key, description, ai_category_id, user_category_id, kind)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (workspace_id, merchant_key, ai_category_id) DO UPDATE SET
       times = CASE WHEN category_corrections.user_category_id = EXCLUDED.user_category_id
                    THEN category_corrections.times + 1 ELSE 1 END,
       user_category_id = EXCLUDED.user_category_id,
       description = EXCLUDED.description,
       kind = EXCLUDED.kind,
       created_at = now()`,
    [workspaceId, key, description, aiCategoryId, userCategoryId, kind],
  );
}

/** The legacy /api/transactions/[id] PUT category change: validation, memory, correction and audit. */
export async function changeTransactionCategory(
  client: SqlClient,
  workspaceId: string,
  transactionId: number,
  categoryId: number,
): Promise<CategoryChangeResult> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const category = await tx.get<{ id: string; kind: "expense" | "income" }>(
      "SELECT id::text AS id, kind FROM categories WHERE workspace_id = $1 AND id = $2",
      [workspaceId, categoryId],
    );
    if (!category) return { ok: false, status: 400, error: "Unknown category" };
    const before = await tx.get<{
      description: string;
      category_id: string | null;
      category_source: string | null;
      category_origin: string | null;
      category_confidence: string | null;
      kind: "expense" | "income" | "transfer";
    }>(
      `SELECT description, category_id::text AS category_id, category_source, category_origin,
              category_confidence::text AS category_confidence, kind
         FROM transactions WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, transactionId],
    );
    if (!before) return { ok: false, status: 404, error: "not found" };
    await tx.query(
      `UPDATE transactions
          SET category_id = $3, category_source = 'user', category_origin = 'user',
              needs_review = false, updated_at = now(), version = version + 1
        WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, transactionId, categoryId],
    );
    const auditBefore = {
      categoryId: before.category_id == null ? null : Number(before.category_id),
      categoryOrigin: before.category_origin ?? null,
      categoryConfidence:
        before.category_confidence == null ? null : Number(before.category_confidence),
    };
    await audit(
      tx,
      workspaceId,
      "transaction.category.update",
      "transactions",
      transactionId,
      auditBefore,
      { categoryId },
    );
    if (before.kind === "expense" || before.kind === "income") {
      if (category.kind === "expense" || category.kind === "income") {
        await recordMerchantCategoryIn(
          tx,
          workspaceId,
          before.description,
          categoryId,
          category.kind,
          "user",
        );
        if (
          before.category_source === "ai" &&
          before.category_id != null &&
          Number(before.category_id) !== categoryId
        ) {
          await recordCorrectionIn(
            tx,
            workspaceId,
            before.description,
            Number(before.category_id),
            categoryId,
            category.kind,
          );
        }
      }
    }
    return { ok: true };
  });
}

async function readTransactionMeta(
  tx: SqlClient,
  workspaceId: string,
  id: number,
): Promise<{ owner: string | null; tags: string[] } | null> {
  const exists = await tx.get<{ owner: string | null }>(
    "SELECT owner FROM transactions WHERE workspace_id = $1 AND id = $2",
    [workspaceId, id],
  );
  if (!exists) return null;
  const tags = await tx.all<{ tag: string }>(
    "SELECT tag FROM transaction_tags WHERE workspace_id = $1 AND transaction_id = $2 ORDER BY tag",
    [workspaceId, id],
  );
  return { owner: exists.owner ?? null, tags: tags.map((row) => row.tag) };
}

/** Sets tags and/or owner in one audit row, like PATCH /api/transactions/[id]. */
export async function updateTransactionMetadata(
  client: SqlClient,
  workspaceId: string,
  id: number,
  input: { tags?: string[]; owner?: string | null },
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const before = await readTransactionMeta(tx, workspaceId, id);
    if (!before) return false;
    if (input.tags !== undefined) {
      await tx.query(
        "DELETE FROM transaction_tags WHERE workspace_id = $1 AND transaction_id = $2",
        [workspaceId, id],
      );
      for (const tag of input.tags) {
        await tx.query(
          `INSERT INTO transaction_tags (workspace_id, transaction_id, tag)
           VALUES ($1, $2, $3) ON CONFLICT (transaction_id, tag) DO NOTHING`,
          [workspaceId, id, tag],
        );
      }
    }
    if (input.owner !== undefined) {
      await tx.query(
        `UPDATE transactions SET owner = $3, updated_at = now(), version = version + 1
          WHERE workspace_id = $1 AND id = $2`,
        [workspaceId, id, input.owner],
      );
    }
    const after = await readTransactionMeta(tx, workspaceId, id);
    await audit(tx, workspaceId, "transaction.metadata.update", "transactions", id, before, after);
    return true;
  });
}

/** Rejects a review suggestion: clears category and takes the row out of the inbox. */
export async function rejectTransactionSuggestion(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<"ok" | "not-found" | "not-in-review"> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const before = await tx.get<{
      category_id: string | null;
      category_origin: string | null;
      category_confidence: string | null;
      needs_review: boolean;
    }>(
      `SELECT category_id::text AS category_id, category_origin,
              category_confidence::text AS category_confidence, needs_review
         FROM transactions WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    if (!before) return "not-found";
    if (!before.needs_review) return "not-in-review";
    await tx.query(
      `UPDATE transactions
          SET category_id = NULL, category_source = NULL, category_origin = 'none',
              category_confidence = NULL, needs_review = false, updated_at = now(),
              version = version + 1
        WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    await audit(
      tx,
      workspaceId,
      "transaction.category.reject",
      "transactions",
      id,
      {
        categoryId: before.category_id == null ? null : Number(before.category_id),
        categoryOrigin: before.category_origin ?? null,
        categoryConfidence:
          before.category_confidence == null ? null : Number(before.category_confidence),
      },
      { categoryId: null },
    );
    return "ok";
  });
}

export async function setTransactionNeedsReview(
  client: SqlClient,
  workspaceId: string,
  id: number,
  needsReview: boolean,
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const before = await tx.get<{ needs_review: boolean }>(
      "SELECT needs_review FROM transactions WHERE workspace_id = $1 AND id = $2",
      [workspaceId, id],
    );
    if (!before) return false;
    await tx.query(
      `UPDATE transactions SET needs_review = $3, updated_at = now(), version = version + 1
        WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id, needsReview],
    );
    await audit(
      tx,
      workspaceId,
      needsReview ? "transaction.unapprove" : "transaction.approve",
      "transactions",
      id,
      { needsReview: bool(before.needs_review) },
      { needsReview },
    );
    return true;
  });
}

export async function setTransactionKind(
  client: SqlClient,
  workspaceId: string,
  id: number,
  kind: "expense" | "income" | "transfer",
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const before = await tx.get<{ kind: string }>(
      "SELECT kind FROM transactions WHERE workspace_id = $1 AND id = $2",
      [workspaceId, id],
    );
    if (!before) return false;
    await tx.query(
      `UPDATE transactions SET kind = $3, updated_at = now(), version = version + 1
        WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id, kind],
    );
    await audit(
      tx,
      workspaceId,
      "transaction.kind.update",
      "transactions",
      id,
      { kind: before.kind },
      { kind },
    );
    return true;
  });
}

/** Approves a transaction and remembers the merchant category like the legacy PATCH approve. */
export async function approveTransaction(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const ctx = await tx.get<{
      needs_review: boolean;
      description: string;
      category_id: string | null;
      kind: string;
      category_kind: "expense" | "income" | null;
    }>(
      `SELECT t.needs_review, t.description, t.category_id::text AS category_id, t.kind,
              c.kind AS category_kind
         FROM transactions t LEFT JOIN categories c ON c.id = t.category_id
        WHERE t.workspace_id = $1 AND t.id = $2`,
      [workspaceId, id],
    );
    if (!ctx) return false;
    await tx.query(
      `UPDATE transactions SET needs_review = false, updated_at = now(), version = version + 1
        WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    await audit(
      tx,
      workspaceId,
      "transaction.approve",
      "transactions",
      id,
      { needsReview: bool(ctx.needs_review) },
      { needsReview: false },
    );
    if (
      ctx.category_id != null &&
      (ctx.kind === "expense" || ctx.kind === "income") &&
      (ctx.category_kind === "expense" || ctx.category_kind === "income")
    ) {
      await recordMerchantCategoryIn(
        tx,
        workspaceId,
        ctx.description,
        Number(ctx.category_id),
        ctx.category_kind,
        "approved-ai",
      );
    }
    return true;
  });
}

export async function renameTag(
  client: SqlClient,
  workspaceId: string,
  from: string,
  to: string,
): Promise<number> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const moved = await tx.query(
      `INSERT INTO transaction_tags (workspace_id, transaction_id, tag)
       SELECT workspace_id, transaction_id, $3
         FROM transaction_tags
        WHERE workspace_id = $1 AND tag = $2
          AND NOT EXISTS (
            SELECT 1 FROM transaction_tags existing
             WHERE existing.transaction_id = transaction_tags.transaction_id
               AND existing.tag = $3
          )
       ON CONFLICT (transaction_id, tag) DO NOTHING`,
      [workspaceId, from, to],
    );
    await tx.query("DELETE FROM transaction_tags WHERE workspace_id = $1 AND tag = $2", [
      workspaceId,
      from,
    ]);
    await audit(
      tx,
      workspaceId,
      "transaction.tag.rename",
      "transaction_tags",
      from,
      { tag: from },
      { tag: to },
    );
    return moved.rowCount ?? 0;
  });
}

export async function deleteTag(
  client: SqlClient,
  workspaceId: string,
  tag: string,
): Promise<number> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const result = await tx.query(
      "DELETE FROM transaction_tags WHERE workspace_id = $1 AND tag = $2",
      [workspaceId, tag],
    );
    await audit(tx, workspaceId, "transaction.tag.delete", "transaction_tags", tag, { tag }, null);
    return result.rowCount ?? 0;
  });
}

// ---------------------------------------------------------------------------
// Analytics / metadata reads
// ---------------------------------------------------------------------------

export interface TagRow {
  tag: string;
  amount: number;
  date: string;
  category: string | null;
}

export async function getTagRows(client: SqlClient, workspaceId: string): Promise<TagRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      tag: string;
      amount: string;
      date: string;
      category: string | null;
    }>(
      `SELECT tt.tag, t.personal_amount::text AS amount, to_char(t.date, 'YYYY-MM-DD') AS date,
              c.name AS category
         FROM transaction_tags tt
         JOIN transactions t ON t.id = tt.transaction_id
         LEFT JOIN categories c ON c.id = t.category_id
        WHERE tt.workspace_id = $1 AND NOT t.is_excluded AND t.kind != 'transfer'`,
      [workspaceId],
    );
    return rows.map((row) => ({
      tag: row.tag,
      amount: num(row.amount),
      date: row.date,
      category: row.category,
    }));
  });
}

export interface OwnerRowData {
  amount: number;
  owner: string | null;
  accountNumber: string;
}

export async function getOwnerRows(
  client: SqlClient,
  workspaceId: string,
  from: string,
  to: string,
): Promise<OwnerRowData[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      amount: string | null;
      owner: string | null;
      accountNumber: string;
    }>(
      `SELECT SUM(spend)::text AS amount, owner, account_number AS "accountNumber"
         FROM v_spend_rows
        WHERE workspace_id = $1 AND date >= $2::date AND date <= $3::date
        GROUP BY owner, account_number`,
      [workspaceId, from, to],
    );
    return rows.map((row) => ({
      amount: num(row.amount),
      owner: row.owner,
      accountNumber: row.accountNumber,
    }));
  });
}

export interface AccountNumberRow {
  accountNumber: string;
  label: string | null;
  provider: string;
  currency: string | null;
}

export async function getAccountNumbers(
  client: SqlClient,
  workspaceId: string,
): Promise<AccountNumberRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    return tx.all<AccountNumberRow>(
      `SELECT t.account_number AS "accountNumber", MAX(bc.label) AS label,
              MAX(t.provider) AS provider, MAX(a.currency) AS currency
         FROM transactions t
         LEFT JOIN bank_credentials bc ON bc.id = t.credential_id
         LEFT JOIN accounts a ON a.workspace_id = t.workspace_id AND a.number = t.account_number
        WHERE t.workspace_id = $1 AND t.provider NOT IN ('cash', 'manual')
        GROUP BY t.account_number ORDER BY t.account_number`,
      [workspaceId],
    );
  });
}

export interface WalletRow {
  amount: number;
  description: string;
  categoryName: string | null;
  provider: string;
}

export async function getWalletRows(
  client: SqlClient,
  workspaceId: string,
  from: string,
): Promise<WalletRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      amount: string;
      description: string;
      categoryName: string | null;
      provider: string;
    }>(
      `SELECT t.personal_amount::text AS amount, t.description, c.name AS "categoryName", t.provider
         FROM transactions t LEFT JOIN categories c ON c.id = t.category_id
        WHERE t.workspace_id = $1 AND t.date >= $2::date AND t.personal_amount < 0
          AND NOT t.is_excluded AND t.deleted_at IS NULL
          AND UPPER(COALESCE(t.charged_currency, t.original_currency, 'ILS')) = 'ILS'
          AND (t.provider = 'cash' OR c.name = 'Cash & ATM' OR t.description LIKE '%כספומט%'
               OR t.description LIKE '%משיכת מזומן%' OR t.description LIKE '%ATM%')`,
      [workspaceId, from],
    );
    return rows.map((row) => ({
      amount: num(row.amount),
      description: row.description,
      categoryName: row.categoryName,
      provider: row.provider,
    }));
  });
}

export interface SettleRowData {
  id: number;
  date: string;
  amount: number;
  owner: string | null;
  accountNumber: string;
  description: string;
}

export async function getSettleRows(
  client: SqlClient,
  workspaceId: string,
  from: string,
): Promise<SettleRowData[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      id: string;
      date: string;
      amount: string;
      owner: string | null;
      accountNumber: string;
      description: string;
    }>(
      `SELECT id::text AS id, to_char(date, 'YYYY-MM-DD') AS date,
              charged_amount::text AS amount, owner, account_number AS "accountNumber", description
         FROM transactions
        WHERE workspace_id = $1 AND date > $2::date AND kind = 'expense'
          AND NOT is_excluded AND charged_amount != 0
        ORDER BY date DESC`,
      [workspaceId, from],
    );
    return rows.map((row) => ({
      id: Number(row.id),
      date: row.date,
      amount: num(row.amount),
      owner: row.owner,
      accountNumber: row.accountNumber,
      description: row.description,
    }));
  });
}

export interface SettleEntryRow {
  id: number;
  counterpart: string;
  date: string;
  amount: number;
}

export async function listSettleEntries(
  client: SqlClient,
  workspaceId: string,
): Promise<SettleEntryRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{ id: string; counterpart: string; date: string; amount: string }>(
      `SELECT id::text AS id, counterpart, to_char(date, 'YYYY-MM-DD') AS date, amount::text AS amount
         FROM settle_entries WHERE workspace_id = $1 ORDER BY date DESC, id DESC`,
      [workspaceId],
    );
    return rows.map((row) => ({
      id: Number(row.id),
      counterpart: row.counterpart,
      date: row.date,
      amount: num(row.amount),
    }));
  });
}

export interface ChildRowData {
  id: number;
  date: string;
  amount: number;
  owner: string | null;
  accountNumber: string;
  description: string;
  category: string | null;
}

export async function getChildRows(
  client: SqlClient,
  workspaceId: string,
  from: string,
  to: string,
): Promise<ChildRowData[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      id: string;
      date: string;
      amount: string;
      owner: string | null;
      accountNumber: string;
      description: string;
      category: string | null;
    }>(
      `SELECT t.id::text AS id, to_char(t.date, 'YYYY-MM-DD') AS date,
              t.charged_amount::text AS amount, t.owner,
              t.account_number AS "accountNumber", t.description, c.name AS category
         FROM transactions t LEFT JOIN categories c ON c.id = t.category_id
        WHERE t.workspace_id = $1 AND t.date >= $2::date AND t.date <= $3::date
          AND t.kind = 'expense' AND NOT t.is_excluded AND t.deleted_at IS NULL
        ORDER BY t.date DESC`,
      [workspaceId, from, to],
    );
    return rows.map((row) => ({ ...row, id: Number(row.id), amount: num(row.amount) }));
  });
}

export interface DeletedTransactionRow {
  id: number;
  date: string;
  description: string;
  chargedAmount: number;
  chargedCurrency: string | null;
  deletedAt: string;
}

export async function listDeletedTransactions(
  client: SqlClient,
  workspaceId: string,
  limit = 100,
): Promise<DeletedTransactionRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      id: string;
      date: string;
      description: string;
      chargedAmount: string;
      chargedCurrency: string | null;
      deletedAt: string;
    }>(
      `SELECT id::text AS id, to_char(date, 'YYYY-MM-DD') AS date, description,
              charged_amount::text AS "chargedAmount", charged_currency AS "chargedCurrency",
              to_char(deleted_at AT TIME ZONE 'Asia/Jerusalem', 'YYYY-MM-DD HH24:MI:SS') AS "deletedAt"
         FROM transactions
        WHERE workspace_id = $1 AND deleted_at IS NOT NULL
        ORDER BY deleted_at DESC, id DESC LIMIT $2`,
      [workspaceId, limit],
    );
    return rows.map((row) => ({
      ...row,
      id: Number(row.id),
      chargedAmount: num(row.chargedAmount),
    }));
  });
}

// ---------------------------------------------------------------------------
// Manual transactions, cash, trash, settle entries
// ---------------------------------------------------------------------------

const MANUAL_MAX_AMOUNT = 10_000_000;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
export const MANUAL_PROVIDERS = ["cash", "manual"];

export interface ManualFields {
  kind?: "expense" | "income";
  amount?: number;
  date?: string;
  description?: string;
  categoryId?: number | null;
  account?: string;
  memo?: string | null;
  tags?: string[];
  owner?: string | null;
  excluded?: boolean;
  businessSharePct?: number;
}

function normalizeTagValue(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const tag = raw.trim().replace(/\s+/g, " ");
  return tag && tag.length <= 40 ? tag : null;
}

function isValidOwnerValue(value: unknown, memberIds: string[]): value is string {
  return value === "shared" || (typeof value === "string" && memberIds.includes(value));
}

async function checkManualFields(
  tx: SqlClient,
  workspaceId: string,
  body: Record<string, unknown>,
  memberIds: string[],
): Promise<ManualFields> {
  const out: ManualFields = {};
  if (body.kind !== undefined) {
    if (body.kind !== "expense" && body.kind !== "income")
      throw new DomainError("kind must be expense or income", "validation_failed", 400);
    out.kind = body.kind;
  }
  if (body.amount !== undefined) {
    const a = body.amount;
    if (typeof a !== "number" || !Number.isFinite(a))
      throw new DomainError("amount must be between 0 and 10,000,000", "validation_failed", 400);
    if (Math.abs(a * 100 - Math.round(a * 100)) > 1e-6)
      throw new DomainError("amount must have at most two decimals", "validation_failed", 400);
    if (a <= 0 || a >= MANUAL_MAX_AMOUNT)
      throw new DomainError("amount must be less than 10,000,000", "validation_failed", 400);
    out.amount = Math.round(a * 100) / 100;
  }
  if (body.date !== undefined) {
    const d = body.date;
    const parsed = typeof d === "string" && ISO_DATE.test(d) ? new Date(`${d}T12:00:00Z`) : null;
    if (!parsed || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== d)
      throw new DomainError("date must be YYYY-MM-DD", "validation_failed", 400);
    const year = parsed.getUTCFullYear();
    if (year < 1990 || parsed.getTime() > Date.now() + 366 * 86_400_000)
      throw new DomainError("date is out of range", "validation_failed", 400);
    out.date = d as string;
  }
  if (body.description !== undefined) {
    if (
      typeof body.description !== "string" ||
      !body.description.trim() ||
      body.description.trim().length > 120
    )
      throw new DomainError("description must be 1–120 characters", "validation_failed", 400);
    out.description = body.description.trim();
  }
  if (body.memo !== undefined) {
    if (body.memo !== null && (typeof body.memo !== "string" || body.memo.length > 500))
      throw new DomainError("notes must be up to 500 characters", "validation_failed", 400);
    out.memo = typeof body.memo === "string" && body.memo.trim() ? body.memo.trim() : null;
  }
  if (body.categoryId !== undefined) {
    if (
      body.categoryId !== null &&
      (!Number.isSafeInteger(body.categoryId) || (body.categoryId as number) <= 0)
    )
      throw new DomainError("invalid category", "validation_failed", 400);
    out.categoryId = body.categoryId as number | null;
  }
  if (body.account !== undefined) {
    if (typeof body.account !== "string" || !body.account || body.account.length > 64)
      throw new DomainError("invalid account", "validation_failed", 400);
    if (body.account !== "cash") {
      const exists = await tx.get<{ id: string }>(
        "SELECT id::text AS id FROM transactions WHERE workspace_id = $1 AND account_number = $2 LIMIT 1",
        [workspaceId, body.account],
      );
      if (!exists) throw new DomainError("unknown account", "validation_failed", 400);
    }
    out.account = body.account;
  }
  if (body.tags !== undefined) {
    if (!Array.isArray(body.tags) || body.tags.length > 20)
      throw new DomainError("tags must be a list of up to 20", "validation_failed", 400);
    const clean = body.tags.map(normalizeTagValue);
    if (clean.some((tag) => tag == null))
      throw new DomainError("invalid tag", "validation_failed", 400);
    out.tags = [...new Set(clean as string[])];
  }
  if (body.owner !== undefined) {
    if (body.owner !== null && !isValidOwnerValue(body.owner, memberIds))
      throw new DomainError("owner must be a household member or shared", "validation_failed", 400);
    out.owner = body.owner as string | null;
  }
  if (body.excluded !== undefined) {
    if (typeof body.excluded !== "boolean")
      throw new DomainError("excluded must be true or false", "validation_failed", 400);
    out.excluded = body.excluded;
  }
  if (body.businessSharePct !== undefined) {
    const n = body.businessSharePct;
    if (typeof n !== "number" || !Number.isInteger(n) || n < 0 || n > 100)
      throw new DomainError(
        "business share must be a whole percentage from 0 to 100",
        "validation_failed",
        400,
      );
    out.businessSharePct = n;
  }
  return out;
}

async function assertCategoryKind(
  tx: SqlClient,
  workspaceId: string,
  categoryId: number | null | undefined,
  kind: string,
): Promise<void> {
  if (categoryId == null) return;
  const category = await tx.get<{ kind: string }>(
    `SELECT kind FROM categories
      WHERE workspace_id = $1 AND id = $2
        AND id NOT IN (SELECT parent_id FROM categories WHERE parent_id IS NOT NULL)`,
    [workspaceId, categoryId],
  );
  if (!category || category.kind !== kind)
    throw new DomainError(
      "Choose a matching category for this transaction",
      "validation_failed",
      400,
    );
}

async function setTagsIn(
  tx: SqlClient,
  workspaceId: string,
  id: number,
  tags: string[],
): Promise<void> {
  await tx.query("DELETE FROM transaction_tags WHERE workspace_id = $1 AND transaction_id = $2", [
    workspaceId,
    id,
  ]);
  for (const tag of tags) {
    await tx.query(
      `INSERT INTO transaction_tags (workspace_id, transaction_id, tag)
       VALUES ($1, $2, $3) ON CONFLICT (transaction_id, tag) DO NOTHING`,
      [workspaceId, id, tag],
    );
  }
}

async function placeholderRun(
  tx: SqlClient,
  workspaceId: string,
  provider: string,
): Promise<string> {
  const existing = await tx.get<{ id: string }>(
    "SELECT id::text AS id FROM sync_runs WHERE workspace_id = $1 AND provider = $2 LIMIT 1",
    [workspaceId, provider],
  );
  if (existing) return existing.id;
  const inserted = await tx.get<{ id: string }>(
    `INSERT INTO sync_runs (workspace_id, provider, started_at, completed_at, status, scrape_from_date)
     VALUES ($1, $2, '1970-01-01', '1970-01-01', 'completed', '1970-01-01')
     RETURNING id::text AS id`,
    [workspaceId, provider],
  );
  if (!inserted) throw new DomainError("Unable to create the transaction", "internal", 500);
  return inserted.id;
}

export async function createManualTransactionLegacy(
  client: SqlClient,
  workspaceId: string,
  body: Record<string, unknown>,
  memberIds: string[],
): Promise<number> {
  return withWorkspace(client, workspaceId, async (tx) => {
    if (!body || typeof body !== "object" || Array.isArray(body))
      throw new DomainError("Invalid transaction", "invalid_request", 400);
    const fields = await checkManualFields(tx, workspaceId, body, memberIds);
    if (!fields.kind || fields.amount === undefined || !fields.date || !fields.description)
      throw new DomainError(
        "kind, amount, date and description are required",
        "validation_failed",
        400,
      );
    await assertCategoryKind(tx, workspaceId, fields.categoryId, fields.kind);
    const account = fields.account ?? "cash";
    const provider = account === "cash" ? "cash" : "manual";
    const signed = fields.kind === "expense" ? -fields.amount : fields.amount;
    const credential =
      account === "cash"
        ? null
        : ((
            await tx.get<{ c: string | null }>(
              `SELECT credential_id::text AS c FROM transactions
                WHERE workspace_id = $1 AND account_number = $2 AND credential_id IS NOT NULL LIMIT 1`,
              [workspaceId, account],
            )
          )?.c ?? null);
    const runId = await placeholderRun(tx, workspaceId, provider);
    const inserted = await tx.get<{ id: string }>(
      `INSERT INTO transactions
         (workspace_id, account_number, date, processed_date, original_amount, original_currency,
          charged_amount, charged_currency, description, memo, type, status, provider, credential_id,
          sync_run_id, dedup_hash, kind, owner, category_id, category_source, is_excluded,
          business_share_pct, merchant_key, memo_source, description_source, origin)
       VALUES ($1, $2, $3::date, $3::date, $4, 'ILS', $4, 'ILS', $5, $6, 'normal', 'completed', $7, $8,
               $9, $10, $11, $12, $13, $14, $15, $16, $17, 'user', 'user', 'manual')
       RETURNING id::text AS id`,
      [
        workspaceId,
        account,
        fields.date,
        signed,
        fields.description,
        fields.memo ?? null,
        provider,
        credential,
        runId,
        `${provider}:${crypto.randomUUID()}`,
        fields.kind,
        fields.owner ?? null,
        fields.categoryId ?? null,
        fields.categoryId == null ? null : "user",
        fields.excluded ?? false,
        fields.businessSharePct ?? 0,
        normalizeMerchant(fields.description),
      ],
    );
    if (!inserted) throw new DomainError("Unable to create the transaction", "internal", 500);
    const id = Number(inserted.id);
    if (fields.tags?.length) await setTagsIn(tx, workspaceId, id, fields.tags);
    await audit(tx, workspaceId, "transaction.create", "transactions", id, null, body);
    return id;
  });
}

export async function updateTransactionFields(
  client: SqlClient,
  workspaceId: string,
  id: number,
  body: Record<string, unknown>,
  memberIds: string[],
): Promise<void> {
  await withWorkspace(client, workspaceId, async (tx) => {
    if (!body || typeof body !== "object" || Array.isArray(body))
      throw new DomainError("Invalid transaction", "invalid_request", 400);
    const row = await tx.get<{
      id: string;
      provider: string;
      kind: string;
      account_number: string;
    }>(
      `SELECT id::text AS id, provider, kind, account_number
         FROM transactions WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    if (!row) throw new DomainError("Transaction not found", "not_found", 404);
    const fields = await checkManualFields(tx, workspaceId, body, memberIds);
    const manual = MANUAL_PROVIDERS.includes(row.provider);
    if (
      !manual &&
      (fields.amount !== undefined ||
        fields.date !== undefined ||
        fields.kind !== undefined ||
        fields.account !== undefined)
    )
      throw new DomainError(
        "Amount, date, type and account of a bank transaction come from the bank",
        "forbidden",
        403,
      );
    if (Object.keys(fields).length === 0)
      throw new DomainError("Nothing to change", "validation_failed", 400);
    const kind = fields.kind ?? row.kind;
    if (fields.categoryId !== undefined)
      await assertCategoryKind(tx, workspaceId, fields.categoryId, kind);
    else if (fields.kind && fields.kind !== row.kind) fields.categoryId = null;
    const sets: string[] = [];
    const values: SqlValue[] = [];
    const put = (sql: string, value: SqlValue) => {
      values.push(value);
      sets.push(`${sql} = $${values.length}`);
    };
    if (fields.description !== undefined) {
      put("description", fields.description);
      put("description_source", "user");
      put("merchant_key", normalizeMerchant(fields.description));
    }
    if (fields.memo !== undefined) {
      put("memo", fields.memo);
      put("memo_source", "user");
    }
    if (fields.owner !== undefined) put("owner", fields.owner);
    if (fields.excluded !== undefined) put("is_excluded", fields.excluded);
    if (fields.businessSharePct !== undefined) put("business_share_pct", fields.businessSharePct);
    if (fields.categoryId !== undefined) {
      put("category_id", fields.categoryId);
      put("category_source", fields.categoryId == null ? null : "user");
      put("needs_review", false);
    }
    if (fields.kind !== undefined) put("kind", fields.kind);
    if (fields.date !== undefined) {
      values.push(fields.date);
      const p = `$${values.length}`;
      sets.push(`date = ${p}::date`, `processed_date = ${p}::date`);
    }
    if (fields.account !== undefined) {
      put("account_number", fields.account);
      put("provider", fields.account === "cash" ? "cash" : "manual");
      let credential: string | null = null;
      if (fields.account !== "cash") {
        credential =
          (
            await tx.get<{ c: string | null }>(
              `SELECT credential_id::text AS c FROM transactions
              WHERE workspace_id = $1 AND account_number = $2 AND credential_id IS NOT NULL LIMIT 1`,
              [workspaceId, fields.account],
            )
          )?.c ?? null;
      }
      put("credential_id", credential);
    }
    if (fields.amount !== undefined || fields.kind !== undefined) {
      const current = await tx.get<{ a: string }>(
        "SELECT ABS(charged_amount)::text AS a FROM transactions WHERE workspace_id = $1 AND id = $2",
        [workspaceId, id],
      );
      const signed = (kind === "expense" ? -1 : 1) * (fields.amount ?? num(current?.a));
      put("charged_amount", signed);
      put("original_amount", signed);
    }
    if (sets.length) {
      values.push(workspaceId, id);
      await tx.query(
        `UPDATE transactions SET ${sets.join(", ")}, updated_at = now(), version = version + 1
          WHERE workspace_id = $${values.length - 1} AND id = $${values.length}`,
        values,
      );
    }
    if (fields.categoryId !== undefined || fields.amount !== undefined)
      await tx.query("DELETE FROM transaction_allocations WHERE transaction_id = $1", [id]);
    if (fields.tags) await setTagsIn(tx, workspaceId, id, fields.tags);
    await audit(tx, workspaceId, "transaction.update", "transactions", id, null, body);
  });
}

async function unlinkPaybackIn(
  tx: SqlClient,
  workspaceId: string,
  creditId: number,
): Promise<boolean> {
  const link = await tx.get<{ kind: string; categoryId: string | null; share: number }>(
    `SELECT prev_kind AS kind, prev_category_id::text AS "categoryId",
            prev_business_share_pct AS share
       FROM transaction_links WHERE workspace_id = $1 AND credit_id = $2`,
    [workspaceId, creditId],
  );
  if (!link) return false;
  await tx.query(
    `UPDATE transactions
        SET kind = $3, category_id = $4, business_share_pct = $5,
            flow_type = CASE
              WHEN $3 = 'income' THEN 'income'
              WHEN $3 = 'transfer' THEN 'transfer_internal'
              WHEN charged_amount > 0 THEN 'refund'
              ELSE 'expense' END,
            updated_at = now(), version = version + 1
      WHERE workspace_id = $1 AND id = $2`,
    [
      workspaceId,
      creditId,
      link.kind,
      link.categoryId == null ? null : Number(link.categoryId),
      link.share,
    ],
  );
  await tx.query("DELETE FROM transaction_links WHERE workspace_id = $1 AND credit_id = $2", [
    workspaceId,
    creditId,
  ]);
  return true;
}

async function cleanDependenciesIn(
  tx: SqlClient,
  workspaceId: string,
  ids: number[],
): Promise<void> {
  if (ids.length === 0) return;
  const receipts = await tx.all<{
    id: string;
    transactionId: string;
    fileName: string;
    originalName: string;
    mime: string;
    size: number;
    uploadedAt: string;
  }>(
    `SELECT id::text AS id, transaction_id::text AS "transactionId", file_name AS "fileName",
            original_name AS "originalName", mime, size,
            to_char(uploaded_at, 'YYYY-MM-DD HH24:MI:SS') AS "uploadedAt"
       FROM transaction_receipts
      WHERE workspace_id = $1 AND transaction_id = ANY($2::bigint[])`,
    [workspaceId, ids],
  );
  for (const row of receipts) {
    const receipt: Receipt = {
      id: Number(row.id),
      transactionId: Number(row.transactionId),
      fileName: row.fileName,
      originalName: row.originalName,
      mime: row.mime,
      size: row.size,
      uploadedAt: row.uploadedAt,
    };
    await tx.query("DELETE FROM transaction_receipts WHERE workspace_id = $1 AND id = $2", [
      workspaceId,
      receipt.id,
    ]);
    const file = receiptPathFor(workspaceId, receipt);
    if (file)
      await tx.query(
        "INSERT INTO pending_file_cleanup (path) VALUES ($1) ON CONFLICT (path) DO NOTHING",
        [file],
      );
  }
  await tx.query(
    "DELETE FROM expense_shares WHERE workspace_id = $1 AND transaction_id = ANY($2::bigint[])",
    [workspaceId, ids],
  );
  await tx.query(
    `DELETE FROM flow_matches
      WHERE workspace_id = $1 AND (primary_txn_id = ANY($2::bigint[]) OR other_txn_id = ANY($2::bigint[]))`,
    [workspaceId, ids],
  );
  await tx.query("DELETE FROM sheet_import_rows WHERE transaction_id = ANY($1::bigint[])", [ids]);
}

export async function deleteManualTransaction(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<{
  kind: string;
  amount: number;
  date: string;
  description: string;
  categoryId: number | null;
  account: string;
  memo: string | null;
  owner: string | null;
  excluded: boolean;
  businessSharePct: number;
  tags: string[];
}> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{
      provider: string;
      kind: string;
      amount: string;
      date: string;
      description: string;
      categoryId: string | null;
      account: string;
      memo: string | null;
      owner: string | null;
      excluded: boolean;
      businessSharePct: number;
    }>(
      `SELECT provider, kind, ABS(charged_amount)::text AS amount, to_char(date, 'YYYY-MM-DD') AS date,
              description, category_id::text AS "categoryId", account_number AS account, memo, owner,
              is_excluded AS excluded, business_share_pct AS "businessSharePct"
         FROM transactions WHERE workspace_id = $1 AND id = $2 AND deleted_at IS NULL`,
      [workspaceId, id],
    );
    if (!row) throw new DomainError("Transaction not found", "not_found", 404);
    if (!MANUAL_PROVIDERS.includes(row.provider))
      throw new DomainError(
        "Bank transactions cannot be deleted; hide them instead",
        "forbidden",
        403,
      );
    const tags = (
      await tx.all<{ tag: string }>(
        "SELECT tag FROM transaction_tags WHERE workspace_id = $1 AND transaction_id = $2",
        [workspaceId, id],
      )
    ).map((tag) => tag.tag);
    const links = await tx.all<{ creditId: string }>(
      `SELECT credit_id::text AS "creditId" FROM transaction_links
        WHERE workspace_id = $1 AND (credit_id = $2 OR expense_id = $2)`,
      [workspaceId, id],
    );
    for (const link of links) await unlinkPaybackIn(tx, workspaceId, Number(link.creditId));
    await cleanDependenciesIn(tx, workspaceId, [id]);
    await tx.query(
      `UPDATE transactions SET deleted_at = now(), updated_at = now(), version = version + 1
        WHERE workspace_id = $1 AND id = $2 AND deleted_at IS NULL`,
      [workspaceId, id],
    );
    const deleted = {
      kind: row.kind,
      amount: num(row.amount),
      date: row.date,
      description: row.description,
      categoryId: row.categoryId == null ? null : Number(row.categoryId),
      account: row.account,
      memo: row.memo,
      owner: row.owner,
      excluded: bool(row.excluded),
      businessSharePct: row.businessSharePct,
      tags,
    };
    await audit(tx, workspaceId, "transaction.delete", "transactions", id, null, deleted);
    return deleted;
  });
}

export async function softDeleteTransaction(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const result = await tx.query(
      `UPDATE transactions SET deleted_at = now(), updated_at = now(), version = version + 1
        WHERE workspace_id = $1 AND id = $2 AND deleted_at IS NULL`,
      [workspaceId, id],
    );
    const ok = (result.rowCount ?? 0) > 0;
    if (ok)
      await audit(tx, workspaceId, "transaction.delete", "transactions", id, null, {
        deleted: true,
      });
    return ok;
  });
}

export async function restoreTransaction(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const result = await tx.query(
      `UPDATE transactions SET deleted_at = NULL, updated_at = now(), version = version + 1
        WHERE workspace_id = $1 AND id = $2 AND deleted_at IS NOT NULL`,
      [workspaceId, id],
    );
    const ok = (result.rowCount ?? 0) > 0;
    if (ok)
      await audit(
        tx,
        workspaceId,
        "transaction.restore",
        "transactions",
        id,
        { deleted: true },
        { deleted: false },
      );
    return ok;
  });
}

export async function purgeDeletedTransactions(
  client: SqlClient,
  workspaceId: string,
  days = 30,
): Promise<number> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const horizon = Math.max(1, Math.trunc(days));
    const rows = await tx.all<{ id: string }>(
      `SELECT id::text AS id FROM transactions
        WHERE workspace_id = $1 AND deleted_at IS NOT NULL
          AND deleted_at < now() - ($2 * interval '1 day')`,
      [workspaceId, horizon],
    );
    const ids = rows.map((row) => Number(row.id));
    if (ids.length === 0) return 0;
    await cleanDependenciesIn(tx, workspaceId, ids);
    const result = await tx.query(
      "DELETE FROM transactions WHERE workspace_id = $1 AND id = ANY($2::bigint[])",
      [workspaceId, ids],
    );
    await audit(tx, workspaceId, "transaction.purge", "transactions", ids.join(","), null, {
      ids,
      purged: result.rowCount ?? 0,
    });
    return result.rowCount ?? 0;
  });
}

export async function insertCashExpense(
  client: SqlClient,
  workspaceId: string,
  amount: number,
  description: string,
  date: string,
  owner: string | null,
): Promise<number> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const runId = await placeholderRun(tx, workspaceId, "cash");
    const inserted = await tx.get<{ id: string }>(
      `INSERT INTO transactions
         (workspace_id, account_number, date, processed_date, original_amount, original_currency,
          charged_amount, charged_currency, description, type, status, provider, sync_run_id, dedup_hash,
          kind, owner, merchant_key, description_source)
       VALUES ($1, 'cash', $2::date, $2::date, $3, 'ILS', $3, 'ILS', $4, 'normal', 'completed', 'cash',
               $5, $6, 'expense', $7, $8, 'user')
       RETURNING id::text AS id`,
      [
        workspaceId,
        date,
        -amount,
        description,
        runId,
        `cash:${crypto.randomUUID()}`,
        owner,
        normalizeMerchant(description),
      ],
    );
    if (!inserted) throw new DomainError("Unable to create the transaction", "internal", 500);
    const id = Number(inserted.id);
    await audit(tx, workspaceId, "transaction.cash.create", "transactions", id, null, {
      amount,
      description,
      date,
      owner,
    });
    return id;
  });
}

export async function deleteCashExpense(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const result = await tx.query(
      "DELETE FROM transactions WHERE workspace_id = $1 AND id = $2 AND provider = 'cash'",
      [workspaceId, id],
    );
    const ok = (result.rowCount ?? 0) > 0;
    if (ok) await audit(tx, workspaceId, "transaction.cash.delete", "transactions", id, null, null);
    return ok;
  });
}

export async function addSettleEntry(
  client: SqlClient,
  workspaceId: string,
  counterpart: string,
  date: string,
  amount: number,
): Promise<number> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ id: string }>(
      `INSERT INTO settle_entries (workspace_id, counterpart, date, amount)
       VALUES ($1, $2, $3::date, $4) RETURNING id::text AS id`,
      [workspaceId, counterpart, date, amount],
    );
    if (!row) throw new DomainError("Unable to save the settle-up", "internal", 500);
    const id = Number(row.id);
    await audit(tx, workspaceId, "settle.entry.create", "settle_entries", id, null, {
      counterpart,
      date,
      amount,
    });
    return id;
  });
}

export async function deleteSettleEntry(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const result = await tx.query(
      "DELETE FROM settle_entries WHERE workspace_id = $1 AND id = $2",
      [workspaceId, id],
    );
    const ok = (result.rowCount ?? 0) > 0;
    if (ok) await audit(tx, workspaceId, "settle.entry.delete", "settle_entries", id, null, null);
    return ok;
  });
}

// ---------------------------------------------------------------------------
// Bulk edits with undo (legacy /api/transactions/edit)
// ---------------------------------------------------------------------------

interface EditRow {
  id: number;
  category_id: number | null;
  category_source: string | null;
  needs_review: boolean;
  charged_amount: number;
  kind: string;
  status: string;
  description: string;
}

interface EditPart {
  position: number;
  category_id: number | null;
  amount_cents: number;
}

interface EditMemory {
  merchant_key: string;
  category_id: number;
  kind: string;
  source: string;
  hit_count: number;
  updated_at: string;
}

interface EditSnapshot {
  rows: { row: EditRow; parts: EditPart[] }[];
  memories: { key: string; value: EditMemory | null }[];
}

export async function editTransactions(
  client: SqlClient,
  workspaceId: string,
  input: Record<string, unknown>,
): Promise<{ success: true; undoToken: string | null }> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rowOf = async (id: number): Promise<EditRow | null> => {
      const row = await tx.get<{
        id: string;
        category_id: string | null;
        category_source: string | null;
        needs_review: boolean;
        charged_amount: string;
        kind: string;
        status: string;
        description: string;
      }>(
        `SELECT id::text AS id, category_id::text AS category_id, category_source, needs_review,
                charged_amount::text AS charged_amount, kind, status, description
           FROM transactions WHERE workspace_id = $1 AND id = $2`,
        [workspaceId, id],
      );
      if (!row) return null;
      return {
        id: Number(row.id),
        category_id: row.category_id == null ? null : Number(row.category_id),
        category_source: row.category_source,
        needs_review: bool(row.needs_review),
        charged_amount: num(row.charged_amount),
        kind: row.kind,
        status: row.status,
        description: row.description,
      };
    };
    const partsOf = async (id: number): Promise<EditPart[]> => {
      const rows = await tx.all<{
        position: number;
        category_id: string | null;
        amount_cents: number;
      }>(
        `SELECT position, category_id::text AS category_id, amount_cents
           FROM transaction_allocations WHERE transaction_id = $1 ORDER BY position`,
        [id],
      );
      return rows.map((row) => ({
        position: row.position,
        category_id: row.category_id == null ? null : Number(row.category_id),
        amount_cents: row.amount_cents,
      }));
    };
    const memoryOf = async (key: string): Promise<EditMemory | null> => {
      const row = await tx.get<{
        merchant_key: string;
        category_id: string;
        kind: string;
        source: string;
        hit_count: number;
        updated_at: string;
      }>(
        `SELECT merchant_key, category_id::text AS category_id, kind, source, hit_count,
                updated_at::text AS updated_at
           FROM merchant_categories WHERE workspace_id = $1 AND merchant_key = $2`,
        [workspaceId, key],
      );
      return row ? { ...row, category_id: Number(row.category_id) } : null;
    };
    const snapshot = async (ids: number[], keys: string[]): Promise<EditSnapshot> => ({
      rows: await Promise.all(
        ids.map(async (id) => {
          const row = await rowOf(id);
          if (!row) throw new DomainError("Transaction not found", "not_found", 404);
          return { row, parts: await partsOf(id) };
        }),
      ),
      memories: await Promise.all(keys.map(async (key) => ({ key, value: await memoryOf(key) }))),
    });
    const restoreRow = async (snap: EditSnapshot["rows"][number]) => {
      await tx.query(
        `UPDATE transactions SET category_id = $3, category_source = $4, needs_review = $5,
                updated_at = now(), version = version + 1
          WHERE workspace_id = $1 AND id = $2`,
        [
          workspaceId,
          snap.row.id,
          snap.row.category_id,
          snap.row.category_source,
          snap.row.needs_review,
        ],
      );
      await tx.query("DELETE FROM transaction_allocations WHERE transaction_id = $1", [
        snap.row.id,
      ]);
      for (const part of snap.parts) {
        await tx.query(
          `INSERT INTO transaction_allocations (transaction_id, position, category_id, amount_cents)
           VALUES ($1, $2, $3, $4)`,
          [snap.row.id, part.position, part.category_id, part.amount_cents],
        );
      }
    };

    if (typeof input.undo === "string") {
      const history = await tx.get<{ before_json: unknown; after_json: unknown }>(
        `SELECT before_json, after_json FROM transaction_edit_history
          WHERE token = $1 AND workspace_id = $2 AND created_at >= now() - interval '1 day'`,
        [input.undo, workspaceId],
      );
      if (!history) throw new DomainError("Undo expired or already used", "conflict", 409);
      const before =
        typeof history.before_json === "string"
          ? (JSON.parse(history.before_json) as EditSnapshot)
          : (history.before_json as EditSnapshot);
      const after =
        typeof history.after_json === "string"
          ? (JSON.parse(history.after_json) as EditSnapshot)
          : (history.after_json as EditSnapshot);
      const current = await snapshot(
        after.rows.map((item) => item.row.id),
        after.memories.map((item) => item.key),
      );
      // jsonb keeps keys in its own order, so compare snapshots by their content, not JSON order.
      const canonical = (value: unknown): string =>
        Array.isArray(value)
          ? `[${value.map(canonical).join(",")}]`
          : value && typeof value === "object"
            ? `{${Object.keys(value)
                .sort()
                .map(
                  (key) =>
                    `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key])}`,
                )
                .join(",")}}`
            : JSON.stringify(value);
      if (canonical(current) !== canonical(after))
        throw new DomainError(
          "These transactions changed since the edit. Refresh before editing again.",
          "conflict",
          409,
        );
      const referenced = before.rows
        .flatMap((item) => [item.row.category_id, ...item.parts.map((part) => part.category_id)])
        .filter((id): id is number => id !== null);
      for (const id of referenced) {
        const exists = await tx.get<{ id: string }>(
          "SELECT id::text AS id FROM categories WHERE workspace_id = $1 AND id = $2",
          [workspaceId, id],
        );
        if (!exists)
          throw new DomainError("A category was removed since this edit", "conflict", 409);
      }
      for (const item of before.rows) await restoreRow(item);
      for (const memory of before.memories) {
        await tx.query(
          "DELETE FROM merchant_categories WHERE workspace_id = $1 AND merchant_key = $2",
          [workspaceId, memory.key],
        );
        if (memory.value) {
          const value = memory.value;
          await tx.query(
            `INSERT INTO merchant_categories
               (workspace_id, merchant_key, category_id, kind, source, hit_count, updated_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7::timestamptz)`,
            [
              workspaceId,
              value.merchant_key,
              value.category_id,
              value.kind,
              value.source,
              value.hit_count,
              value.updated_at,
            ],
          );
        }
      }
      await tx.query("DELETE FROM transaction_edit_history WHERE token = $1", [input.undo]);
      await audit(tx, workspaceId, "transaction.edit.undo", "transactions", input.undo, null, null);
      return { success: true, undoToken: null };
    }

    const rawIds = input.ids;
    if (
      !Array.isArray(rawIds) ||
      rawIds.length < 1 ||
      rawIds.length > 200 ||
      rawIds.some((id) => !Number.isSafeInteger(id) || (id as number) <= 0)
    )
      throw new DomainError("Choose 1–200 transactions", "validation_failed", 400);
    const ids = [...new Set(rawIds as number[])];
    const rows = await Promise.all(
      ids.map(async (id) => {
        const row = await rowOf(id);
        if (!row) throw new DomainError("Transaction not found", "not_found", 404);
        return row;
      }),
    );
    const validateCategory = async (id: unknown, kind: string) => {
      if (!Number.isSafeInteger(id))
        throw new DomainError("Invalid category", "validation_failed", 400);
      const category = await tx.get<{ kind: string }>(
        `SELECT kind FROM categories
          WHERE workspace_id = $1 AND id = $2
            AND id NOT IN (SELECT parent_id FROM categories WHERE parent_id IS NOT NULL)`,
        [workspaceId, id as number],
      );
      if (!category || category.kind !== kind)
        throw new DomainError(
          "Choose a matching category for these transactions",
          "validation_failed",
          400,
        );
    };
    let allocations: { categoryId: number; amount: number }[] | null = null;
    if (input.splits !== undefined) {
      if (
        ids.length !== 1 ||
        rows[0].kind !== "expense" ||
        rows[0].charged_amount >= 0 ||
        rows[0].status !== "completed"
      )
        throw new DomainError("Only a completed expense can be split", "validation_failed", 400);
      if (!Array.isArray(input.splits) || input.splits.length > 10 || input.splits.length === 1)
        throw new DomainError("Use 2–10 parts, or remove the split", "validation_failed", 400);
      allocations = input.splits as { categoryId: number; amount: number }[];
      for (const allocation of allocations) {
        if (
          !allocation ||
          typeof allocation.amount !== "number" ||
          !Number.isFinite(allocation.amount) ||
          allocation.amount <= 0 ||
          Math.abs(allocation.amount * 100 - Math.round(allocation.amount * 100)) > 0.00001
        )
          throw new DomainError(
            "Amounts must be positive, with at most two decimals",
            "validation_failed",
            400,
          );
        await validateCategory(allocation.categoryId, "expense");
      }
      if (
        allocations.length &&
        allocations.reduce((sum, a) => sum + Math.round(a.amount * 100), 0) !==
          Math.round(Math.abs(rows[0].charged_amount) * 100)
      )
        throw new DomainError(
          "The parts must equal the original transaction",
          "validation_failed",
          400,
        );
    } else {
      for (const row of rows) await validateCategory(input.categoryId, row.kind);
    }
    const keys =
      input.remember === true && allocations === null
        ? [...new Set(rows.map((row) => normalizeMerchant(row.description)).filter(Boolean))]
        : [];
    const before = await snapshot(ids, keys);
    for (const row of rows) {
      await tx.query("DELETE FROM transaction_allocations WHERE transaction_id = $1", [row.id]);
      if (allocations) {
        for (let i = 0; i < allocations.length; i += 1) {
          const allocation = allocations[i];
          await tx.query(
            `INSERT INTO transaction_allocations (transaction_id, position, category_id, amount_cents)
             VALUES ($1, $2, $3, $4)`,
            [row.id, i, allocation.categoryId, Math.round(allocation.amount * 100)],
          );
        }
        await tx.query(
          `UPDATE transactions
              SET category_source = 'user', category_origin = 'user', needs_review = false,
                  updated_at = now(), version = version + 1
            WHERE workspace_id = $1 AND id = $2`,
          [workspaceId, row.id],
        );
      } else {
        await tx.query(
          `UPDATE transactions
              SET category_id = $3, category_source = 'user', category_origin = 'user',
                  needs_review = false, updated_at = now(), version = version + 1
            WHERE workspace_id = $1 AND id = $2`,
          [
            workspaceId,
            Number(row.id),
            typeof input.categoryId === "number" ? input.categoryId : null,
          ],
        );
      }
      if (keys.length) {
        const key = normalizeMerchant(row.description);
        if (key) {
          await tx.query(
            `INSERT INTO merchant_categories
               (workspace_id, merchant_key, category_id, kind, source, hit_count)
             VALUES ($1, $2, $3, $4, 'user', 0)
             ON CONFLICT (workspace_id, merchant_key) DO UPDATE SET
               category_id = EXCLUDED.category_id, kind = EXCLUDED.kind, source = 'user',
               updated_at = now()`,
            [
              workspaceId,
              key,
              typeof input.categoryId === "number" ? input.categoryId : null,
              String(row.kind),
            ],
          );
        }
      }
    }
    const token = crypto.randomUUID();
    const after = await snapshot(ids, keys);
    await tx.query(
      `INSERT INTO transaction_edit_history (token, workspace_id, before_json, after_json)
       VALUES ($1, $2, $3, $4)`,
      [token, workspaceId, JSON.stringify(before), JSON.stringify(after)],
    );
    await tx.query(
      "DELETE FROM transaction_edit_history WHERE created_at < now() - interval '1 day'",
    );
    await audit(tx, workspaceId, "transaction.edit", "transactions", ids.join(","), null, {
      ids,
      categoryId: input.categoryId ?? null,
      splits: allocations,
      undoToken: token,
    });
    return { success: true, undoToken: token };
  });
}
