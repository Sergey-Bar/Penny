import crypto from "node:crypto";
import {
  MoneyError,
  addMoney,
  money,
  moneyFromDecimal,
  subMoney,
  toDecimalString,
  type Money,
} from "@penny/core/money";
import { SEED_CATEGORIES } from "@penny/core/seed-categories";
import { isISODate } from "@penny/core/dates";
import { DomainError, inWorkspace, type SqlClient, type SqlValue } from "../client";
import { assertExpectedVersion } from "../runtime/concurrency";
import { enqueueOutboxEvent } from "../jobs/outbox";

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
  if (!workspace) throw new DomainError("Unable to create the workspace", "internal", 500);

  return inWorkspace(client, workspace.id, async (tx) => {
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
  /** Exact per-currency account total; netWorth is the ILS bucket and never mixes currencies. */
  netWorthByCurrency: Record<string, string>;
  budgetsTotal: string;
  goals: { target: string; saved: string; count: number };
}

/** Parses a money value from the database, answering a typed 400 instead of a 500. */
function moneyDomain(value: string | number, currency: string): Money {
  try {
    const text =
      typeof value === "string" && value.includes(".")
        ? value.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "")
        : value;
    return moneyFromDecimal(text, currency);
  } catch (error) {
    if (error instanceof MoneyError) {
      throw new DomainError(error.message, error.code, 400);
    }
    throw error;
  }
}

function addToCurrency(map: Map<string, Money>, value: Money): void {
  const current = map.get(value.currency);
  map.set(value.currency, current ? addMoney(current, value) : value);
}

export async function getTodaySummary(
  client: SqlClient,
  workspaceId: string,
  range: { from: string; to: string },
): Promise<TodaySummary> {
  return inWorkspace(client, workspaceId, async (tx) => {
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
                    AND UPPER(COALESCE(t.charged_currency, t.original_currency, 'ILS')) = UPPER(a.currency))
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

    const totals = new Map<string, Money>();
    addToCurrency(totals, money("ILS", 0n));
    for (const account of accounts) {
      const currency = (account.currency || "ILS").toUpperCase();
      const balance = moneyDomain(account.balance ?? "0", currency);
      addToCurrency(totals, balance);
    }
    const assetMoney = moneyDomain(assets?.assets ?? "0", "ILS");
    const liabilityMoney = moneyDomain(assets?.liabilities ?? "0", "ILS");
    const ilsAccounts = totals.get("ILS") ?? money("ILS", 0n);
    const netWorth = toDecimalString(subMoney(addMoney(ilsAccounts, assetMoney), liabilityMoney));
    const netWorthByCurrency: Record<string, string> = {};
    for (const [currency, value] of [...totals.entries()].sort(([a], [b]) => a.localeCompare(b))) {
      netWorthByCurrency[currency] = currency === "ILS" ? netWorth : toDecimalString(value);
    }
    const incomeMinor = moneyDomain(month?.income ?? "0", "ILS");
    const expenseMinor = moneyDomain(month?.expense ?? "0", "ILS");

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
        income: toDecimalString(incomeMinor),
        expense: toDecimalString(expenseMinor),
        net: toDecimalString(subMoney(incomeMinor, expenseMinor)),
      },
      netWorth,
      netWorthByCurrency,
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
  return inWorkspace(client, workspaceId, async (tx) => {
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
  cardId?: number;
  cards?: ReadonlyMap<number, TransactionCardRecord>;
  includeCards?: boolean;
  limit?: number;
  offset?: number;
  /** Opaque keyset cursor returned as nextCursor by a previous page. */
  cursor?: string;
  /** Account numbers the viewer may not see (private or totals-only accounts). */
  excludeAccountNumbers?: string[];
}

export interface TransactionCardRecord {
  id: number;
  provider: string;
  currency: string;
  last4: string | null;
  nickname: string;
}

export interface TransactionCardsResult {
  cards: TransactionCardRecord[];
  canEditCards: boolean;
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
  card?: TransactionCardRecord;
}

/** NaN, Infinity or a missing value falls back; a fraction is truncated, so LIMIT/OFFSET stay valid. */
function wholeNumber(value: number | undefined, fallback: number): number {
  return value !== undefined && Number.isFinite(value) ? Math.trunc(value) : fallback;
}

export interface TransactionPage {
  transactions: TransactionRow[];
  total: number;
  nextCursor: string | null;
  hasMore: boolean;
}

function encodeTransactionCursor(date: string, id: number): string {
  return Buffer.from(JSON.stringify([date, id]), "utf8").toString("base64url");
}

function decodeTransactionCursor(cursor: string): { date: string; id: number } {
  try {
    const parsed = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")) as unknown;
    if (
      Array.isArray(parsed) &&
      parsed.length === 2 &&
      typeof parsed[0] === "string" &&
      isISODate(parsed[0]) &&
      typeof parsed[1] === "number" &&
      Number.isSafeInteger(parsed[1]) &&
      parsed[1] > 0
    ) {
      return { date: parsed[0], id: parsed[1] };
    }
  } catch {
    // Fall through to the typed bad request.
  }
  throw new DomainError("Invalid cursor", "bad_request", 400, {
    fields: { cursor: "pass the nextCursor from the previous page unchanged" },
  });
}

export async function listTransactions(
  client: SqlClient,
  workspaceId: string,
  filter: TransactionFilter = {},
): Promise<TransactionPage> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const where: string[] = ["t.workspace_id = $1", "t.deleted_at IS NULL"];
    const params: SqlValue[] = [workspaceId];
    const add = (sql: string, value: string | number | boolean) => {
      params.push(value);
      where.push(sql.replace("$?", `$${params.length}`));
    };
    if (filter.from) add("t.date >= $?", filter.from);
    if (filter.to) add("t.date <= $?", filter.to);
    // A literal search: %, _ and \ in the user's text must not act as LIKE wildcards.
    if (filter.search) {
      const escapedSearch = filter.search.replace(/[\\%_]/g, "\\$&");
      add("t.description ILIKE $? ESCAPE '\\'", `%${escapedSearch}%`);
    }
    if (filter.categoryId) add("t.category_id = $?", filter.categoryId);
    if (filter.kind) add("t.kind = $?", filter.kind);
    if (filter.owner) add("t.owner = $?", filter.owner);
    if (filter.account) add("t.account_number = $?", filter.account);
    if (filter.cardId) add("a.id = $?", filter.cardId);
    if (filter.hidden) where.push("t.is_excluded");
    if (filter.excludeAccountNumbers && filter.excludeAccountNumbers.length > 0) {
      params.push(filter.excludeAccountNumbers);
      where.push(`t.account_number <> ALL($${params.length}::text[])`);
    }
    const limit = Math.max(1, Math.min(500, wholeNumber(filter.limit, 100)));
    const offset = Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, wholeNumber(filter.offset, 0)));
    const baseWhereSql = where.join(" AND ");
    const baseParams = [...params];

    let pageWhereSql = baseWhereSql;
    const pageParams = [...params];
    if (filter.cursor) {
      const cursor = decodeTransactionCursor(filter.cursor);
      pageParams.push(cursor.date, cursor.id);
      pageWhereSql = `${baseWhereSql} AND (t.date, t.id) < ($${pageParams.length - 1}::date, $${pageParams.length}::bigint)`;
    }
    pageParams.push(limit + 1);
    const limitParam = `$${pageParams.length}`;
    const offsetParam = `$${pageParams.length + 1}`;
    if (!filter.cursor) pageParams.push(offset);
    const offsetSql = filter.cursor ? "" : ` OFFSET ${offsetParam}`;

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
      account_id: string | null;
    }>(
      `SELECT t.id::text AS id, t.date, t.description, t.memo,
              t.account_number, a.id::text AS account_id, a.label AS account_label,
              t.category_id::text AS category_id, c.name AS category_name, c.color AS category_color,
              t.charged_amount::text AS charged_amount, t.charged_currency,
              t.kind, t.flow_type, t.owner, t.is_excluded, t.needs_review, t.provider,
              t.business_share_pct
         FROM transactions t
         LEFT JOIN accounts a ON a.workspace_id = t.workspace_id AND a.number = t.account_number
           AND a.provider = t.provider
         LEFT JOIN categories c ON c.workspace_id = t.workspace_id AND c.id = t.category_id
        WHERE ${pageWhereSql}
        ORDER BY t.date DESC, t.id DESC
        LIMIT ${limitParam}${offsetSql}`,
      pageParams,
    );
    const totalJoin = filter.cardId
      ? ` LEFT JOIN accounts a ON a.workspace_id = t.workspace_id AND a.number = t.account_number
          AND a.provider = t.provider`
      : "";
    const total = await tx.get<{ n: string }>(
      `SELECT count(*)::text AS n FROM transactions t${totalJoin} WHERE ${baseWhereSql}`,
      baseParams,
    );
    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const last = pageRows[pageRows.length - 1];
    const cards =
      filter.cards ??
      (filter.includeCards || filter.cardId !== undefined
        ? new Map(
            (await readTransactionCards(tx, workspaceId)).map((card) => [card.id, card] as const),
          )
        : undefined);
    const transactions = pageRows.map((row): TransactionRow => {
      const card = cards && row.account_id !== null ? cards.get(Number(row.account_id)) : undefined;
      return {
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
        ...(card ? { card } : {}),
      };
    });
    return {
      transactions,
      total: Number(total?.n ?? 0),
      nextCursor: hasMore && last ? encodeTransactionCursor(last.date, Number(last.id)) : null,
      hasMore,
    };
  });
}

const TRANSACTION_CARD_PREFIX = "transaction_card_name:";

async function readTransactionCards(
  tx: SqlClient,
  workspaceId: string,
): Promise<TransactionCardRecord[]> {
  const rows = await tx.all<{
    id: string;
    provider: string;
    currency: string;
    number: string;
    nickname: string;
  }>(
    `SELECT a.id::text AS id, a.provider, a.currency, a.number,
            COALESCE(n.value, '') AS nickname
       FROM accounts a
       LEFT JOIN workspace_settings n
         ON n.workspace_id = a.workspace_id
        AND n.key = $2 || a.id::text
      WHERE a.workspace_id = $1
        AND a.kind = 'card'
        AND EXISTS (
          SELECT 1 FROM transactions t
           WHERE t.workspace_id = a.workspace_id
             AND t.deleted_at IS NULL
             AND (
               t.account_id = a.id
               OR (t.account_number = a.number AND t.provider = a.provider)
             )
        )
      ORDER BY a.provider, a.id`,
    [workspaceId, TRANSACTION_CARD_PREFIX],
  );
  return rows.map((row) => ({
    id: Number(row.id),
    provider: row.provider,
    currency: row.currency,
    last4: row.number.trim().match(/[0-9]{4}$/)?.[0] ?? null,
    nickname: row.nickname,
  }));
}

export async function listTransactionCards(
  client: SqlClient,
  workspaceId: string,
): Promise<TransactionCardsResult> {
  return inWorkspace(client, workspaceId, async (tx) => ({
    cards: await readTransactionCards(tx, workspaceId),
    canEditCards: true,
  }));
}

function validCardNickname(nickname: string): boolean {
  return (
    typeof nickname === "string" &&
    nickname.length <= 40 &&
    !/[\p{Cc}\p{Cf}]/u.test(nickname) &&
    nickname.replace(/[^\p{Nd}]/gu, "").length < 12
  );
}

export async function renameTransactionCard(
  client: SqlClient,
  workspaceId: string,
  id: number,
  nickname: string,
  previousNickname: string,
): Promise<void> {
  if (!validCardNickname(nickname))
    throw new DomainError("Invalid card nickname", "validation_failed", 400, {
      fields: { nickname: "up to 40 characters, no control characters, fewer than 12 digits" },
    });
  await inWorkspace(client, workspaceId, async (tx) => {
    const locked = await tx.get<{ id: string }>(
      `SELECT id::text AS id FROM accounts
        WHERE workspace_id = $1 AND id = $2 AND kind = 'card'
        FOR UPDATE`,
      [workspaceId, id],
    );
    if (!locked) throw new DomainError("Card not found", "not_found", 404);
    const card = await tx.get<{ nickname: string }>(
      `SELECT COALESCE(n.value, '') AS nickname
         FROM accounts a
         LEFT JOIN workspace_settings n
           ON n.workspace_id = a.workspace_id
          AND n.key = $3 || a.id::text
        WHERE a.workspace_id = $1 AND a.id = $2 AND a.kind = 'card'
          AND EXISTS (
            SELECT 1 FROM transactions t
             WHERE t.workspace_id = a.workspace_id
               AND t.deleted_at IS NULL
               AND (
                 t.account_id = a.id
                 OR (t.account_number = a.number AND t.provider = a.provider)
               )
          )`,
      [workspaceId, id, TRANSACTION_CARD_PREFIX],
    );
    if (!card) throw new DomainError("Card not found", "not_found", 404);
    if (card.nickname !== previousNickname) throw new DomainError("Card changed", "conflict", 409);
    await tx.query(
      `INSERT INTO workspace_settings (workspace_id, key, value, updated_at)
       VALUES ($1, $2, $3, now())
       ON CONFLICT (workspace_id, key) DO UPDATE
         SET value = excluded.value, updated_at = now()`,
      [workspaceId, `${TRANSACTION_CARD_PREFIX}${id}`, nickname.trim()],
    );
  });
}

export async function setTransactionCategory(
  client: SqlClient,
  workspaceId: string,
  transactionId: number,
  categoryId: number,
  options: { expectedVersion?: number | null } = {},
): Promise<boolean> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const category = await tx.get<{ id: string }>(
      "SELECT id FROM categories WHERE workspace_id = $1 AND id = $2",
      [workspaceId, categoryId],
    );
    if (!category) return false;
    const before = await tx.get<{ category_id: string | null; version: number }>(
      "SELECT category_id::text AS category_id, version FROM transactions WHERE workspace_id = $1 AND id = $2",
      [workspaceId, transactionId],
    );
    if (!before) return false;
    assertExpectedVersion(Number(before.version ?? 1), options.expectedVersion ?? null);
    const updated = await tx.query(
      `UPDATE transactions
          SET category_id = $3, category_source = 'user', needs_review = false,
              updated_at = now(), version = version + 1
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
  options: { expectedVersion?: number | null } = {},
): Promise<boolean> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const before = await tx.get<{ is_excluded: boolean; version: number }>(
      "SELECT is_excluded, version FROM transactions WHERE workspace_id = $1 AND id = $2",
      [workspaceId, transactionId],
    );
    if (!before) return false;
    assertExpectedVersion(Number(before.version ?? 1), options.expectedVersion ?? null);
    await tx.query(
      "UPDATE transactions SET is_excluded = $3, updated_at = now(), version = version + 1 WHERE workspace_id = $1 AND id = $2",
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
  options: { expectedVersion?: number | null } = {},
): Promise<boolean> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const before = await tx.get<{ needs_review: boolean; version: number }>(
      "SELECT needs_review, version FROM transactions WHERE workspace_id = $1 AND id = $2",
      [workspaceId, transactionId],
    );
    if (!before) return false;
    assertExpectedVersion(Number(before.version ?? 1), options.expectedVersion ?? null);
    await tx.query(
      "UPDATE transactions SET needs_review = $3, updated_at = now(), version = version + 1 WHERE workspace_id = $1 AND id = $2",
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
/**
 * Transactions marked `needs_review` that are still live (not deleted, not excluded). The Today
 * home uses this for the "what needs a decision" card.
 */
export async function countTransactionsNeedingReview(
  client: SqlClient,
  workspaceId: string,
): Promise<number> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ n: string }>(
      `SELECT COUNT(*)::text AS n FROM transactions
        WHERE workspace_id = $1 AND needs_review = true
          AND deleted_at IS NULL AND NOT is_excluded`,
      [workspaceId],
    );
    return Number(row?.n ?? 0);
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
  return inWorkspace(client, workspaceId, async (tx) => {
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
  return inWorkspace(client, workspaceId, async (tx) => {
    const account = await tx.get<{ id: string; number: string; currency: string }>(
      "SELECT id::text AS id, number, currency FROM accounts WHERE workspace_id = $1 AND number = $2 AND NOT archived",
      [workspaceId, input.accountNumber],
    );
    if (!account) throw new DomainError("Unknown account", "not_found", 404);
    if (!isISODate(input.date))
      throw new DomainError("Invalid date", "bad_request", 400, {
        fields: { date: "expected YYYY-MM-DD" },
      });
    if (!input.description.trim())
      throw new DomainError("Description is required", "validation_failed", 400, {
        fields: { description: "required" },
      });
    const minor = moneyDomain(input.amount, account.currency).minor;
    if (minor <= 0n)
      throw new DomainError("Amount must be positive", "money_magnitude", 400, {
        fields: { amount: "must be positive" },
      });
    if (input.categoryId) {
      const category = await tx.get<{ id: string }>(
        "SELECT id FROM categories WHERE workspace_id = $1 AND id = $2",
        [workspaceId, input.categoryId],
      );
      if (!category) throw new DomainError("Unknown category", "not_found", 404);
    }
    const signed = input.kind === "income" ? minor : -minor;
    const amount = toDecimalString({ currency: account.currency, minor: signed });
    const run = await tx.get<{ id: string }>(
      `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
       VALUES ($1, 'manual', now(), 'completed', $2) RETURNING id`,
      [workspaceId, input.date],
    );
    if (!run) throw new DomainError("Unable to create the transaction", "internal", 500);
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
    if (!row) throw new DomainError("Unable to create the transaction", "internal", 500);
    await tx.query(
      `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, after_json)
       VALUES ($1, 'user', 'transaction.create', 'transactions', $2, $3)`,
      [
        workspaceId,
        row.id,
        JSON.stringify({ amount, currency: account.currency, kind: input.kind }),
      ],
    );
    await enqueueOutboxEvent(tx, {
      workspaceId,
      topic: "transaction.created",
      payload: { transactionId: Number(row.id) },
    });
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
  return inWorkspace(client, workspaceId, async (tx) => {
    const label = input.label.trim();
    if (!label)
      throw new DomainError("Account label is required", "validation_failed", 400, {
        fields: { label: "required" },
      });
    const kind = input.kind ?? "bank";
    if (!["bank", "card", "other"].includes(kind))
      throw new DomainError("Invalid account kind", "bad_request", 400, {
        fields: { kind: "expected bank, card or other" },
      });
    const currency = (input.currency ?? "ILS").toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency))
      throw new DomainError("Invalid currency", "bad_request", 400, {
        fields: { currency: "expected ISO code" },
      });
    const number = input.number?.trim() || `MANUAL-${crypto.randomUUID().slice(0, 8)}`;
    const row = await tx.get<{ id: string }>(
      `INSERT INTO accounts
         (workspace_id, provider, kind, number, label, currency, is_manual, archived, ownership_share_pct, origin)
       VALUES ($1, 'manual', $2, $3, $4, $5, true, false, 100, 'self')
       RETURNING id::text AS id`,
      [workspaceId, kind, number, label, currency],
    );
    if (!row) throw new DomainError("Unable to create the account", "internal", 500);
    await tx.query(
      `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, after_json)
       VALUES ($1, 'user', 'account.create', 'accounts', $2, $3)`,
      [workspaceId, row.id, JSON.stringify({ label, kind, currency, number })],
    );
    await enqueueOutboxEvent(tx, {
      workspaceId,
      topic: "account.created",
      payload: { accountId: Number(row.id) },
    });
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
  return inWorkspace(client, workspaceId, async (tx) => {
    const name = input.name.trim();
    if (!name)
      throw new DomainError("Goal name is required", "validation_failed", 400, {
        fields: { name: "required" },
      });
    if (input.targetDate && !isISODate(input.targetDate)) {
      throw new DomainError("Invalid target date", "bad_request", 400, {
        fields: { targetDate: "expected YYYY-MM-DD" },
      });
    }
    const minor = moneyDomain(input.targetAmount, "ILS").minor;
    if (minor <= 0n)
      throw new DomainError("Target must be positive", "money_magnitude", 400, {
        fields: { targetAmount: "must be positive" },
      });
    const target = toDecimalString({ currency: "ILS", minor });
    const row = await tx.get<{ id: string }>(
      `INSERT INTO goals (workspace_id, name, target_amount, target_date, saved_amount)
       VALUES ($1, $2, $3, $4, 0) RETURNING id::text AS id`,
      [workspaceId, name, target, input.targetDate ?? null],
    );
    if (!row) throw new DomainError("Unable to create the goal", "internal", 500);
    await tx.query(
      `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, after_json)
       VALUES ($1, 'user', 'goal.create', 'goals', $2, $3)`,
      [workspaceId, row.id, JSON.stringify({ name, target, targetDate: input.targetDate ?? null })],
    );
    await enqueueOutboxEvent(tx, {
      workspaceId,
      topic: "goal.created",
      payload: { goalId: Number(row.id) },
    });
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
  return inWorkspace(client, workspaceId, async (tx) => {
    const name = input.name.trim();
    if (!name)
      throw new DomainError("Asset name is required", "validation_failed", 400, {
        fields: { name: "required" },
      });
    const minor = moneyDomain(input.value, "ILS").minor;
    if (minor < 0n)
      throw new DomainError("Asset value cannot be negative", "money_magnitude", 400, {
        fields: { value: "must not be negative" },
      });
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
    if (!row) throw new DomainError("Unable to create the asset", "internal", 500);
    await tx.query(
      `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, after_json)
       VALUES ($1, 'user', 'asset.create', 'assets', $2, $3)`,
      [
        workspaceId,
        row.id,
        JSON.stringify({ name, value, isLiability: input.isLiability ?? false }),
      ],
    );
    await enqueueOutboxEvent(tx, {
      workspaceId,
      topic: "asset.created",
      payload: { assetId: Number(row.id) },
    });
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
  return inWorkspace(client, workspaceId, async (tx) => {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(input.period))
      throw new DomainError("Invalid period", "bad_request", 400, {
        fields: { period: "expected YYYY-MM" },
      });
    const category = await tx.get<{ id: string }>(
      "SELECT id FROM categories WHERE workspace_id = $1 AND id = $2",
      [workspaceId, input.categoryId],
    );
    if (!category) throw new DomainError("Unknown category", "not_found", 404);
    const minor = moneyDomain(input.monthlyAmount, "ILS").minor;
    if (minor <= 0n)
      throw new DomainError("Budget must be positive", "money_magnitude", 400, {
        fields: { monthlyAmount: "must be positive" },
      });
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
    if (!budget || !line) throw new DomainError("Unable to save the budget", "internal", 500);
    await tx.query(
      `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, after_json)
       VALUES ($1, 'user', 'budget.upsert', 'budget_lines', $2, $3)`,
      [
        workspaceId,
        line.id,
        JSON.stringify({ categoryId: input.categoryId, amount, period: input.period }),
      ],
    );
    const budgetId = Number(budget.id);
    const lineId = Number(line.id);
    await enqueueOutboxEvent(tx, {
      workspaceId,
      topic: "budget.upserted",
      payload: { budgetId, lineId },
    });
    return { budgetId, lineId };
  });
}

export interface RegistryAccount {
  id: number;
  workspaceId: number;
  provider: string;
  kind: "bank" | "card" | "other";
  number: string;
  label: string;
  currency: string;
  isManual: boolean;
  archived: boolean;
  ownershipSharePct: number;
  origin: "self" | "joint" | "gift" | "inherited" | "other";
  cardChargeDay: number | null;
  cardPostingDays: number;
  createdAt: string;
  updatedAt: string;
}

export interface RegistryAlias {
  alias: string;
  normalized: string;
}

interface RawRegistryAccount {
  id: string;
  workspaceId: string;
  provider: string;
  kind: "bank" | "card" | "other";
  number: string;
  label: string;
  currency: string;
  isManual: boolean;
  archived: boolean;
  ownershipSharePct: number | string;
  origin: "self" | "joint" | "gift" | "inherited" | "other";
  cardChargeDay: number | string | null;
  cardPostingDays: number | string | null;
  createdAt: string;
  updatedAt: string;
}

const REGISTRY_ACCOUNT_COLUMNS = `id::text AS id, workspace_id::text AS "workspaceId", provider, kind,
  number, label, currency, is_manual AS "isManual", archived,
  ownership_share_pct::float8 AS "ownershipSharePct", origin,
  card_charge_day AS "cardChargeDay", card_posting_days AS "cardPostingDays",
  to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS "createdAt",
  to_char(updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS "updatedAt"`;

const REGISTRY_ACCOUNT_COLUMNS_A = `a.id::text AS id, a.workspace_id::text AS "workspaceId", a.provider, a.kind,
  a.number, a.label, a.currency, a.is_manual AS "isManual", a.archived,
  a.ownership_share_pct::float8 AS "ownershipSharePct", a.origin,
  a.card_charge_day AS "cardChargeDay", a.card_posting_days AS "cardPostingDays",
  to_char(a.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS "createdAt",
  to_char(a.updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS "updatedAt"`;

const registryNumber = (raw: unknown): number =>
  typeof raw === "number" ? raw : globalThis.Number(raw ?? 0);

function registryAccountOf(row: RawRegistryAccount): RegistryAccount {
  return {
    id: registryNumber(row.id),
    workspaceId: registryNumber(row.workspaceId),
    provider: row.provider,
    kind: row.kind,
    number: row.number,
    label: row.label,
    currency: row.currency,
    isManual: row.isManual === true,
    archived: row.archived === true,
    ownershipSharePct: registryNumber(row.ownershipSharePct),
    origin: row.origin,
    cardChargeDay: row.cardChargeDay == null ? null : registryNumber(row.cardChargeDay),
    cardPostingDays: registryNumber(row.cardPostingDays) || 0,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export async function listRegistryAccounts(
  client: SqlClient,
  workspaceId: string,
  options: { includeArchived?: boolean } = {},
): Promise<RegistryAccount[]> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<RawRegistryAccount>(
      `SELECT ${REGISTRY_ACCOUNT_COLUMNS} FROM accounts
        WHERE workspace_id = $1${options.includeArchived ? "" : " AND NOT archived"}
        ORDER BY kind, label`,
      [workspaceId],
    );
    return rows.map(registryAccountOf);
  });
}

export async function getRegistryAccount(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<RegistryAccount | null> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<RawRegistryAccount>(
      `SELECT ${REGISTRY_ACCOUNT_COLUMNS} FROM accounts WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id],
    );
    return row ? registryAccountOf(row) : null;
  });
}

export async function listRegistryAccountsByNumber(
  client: SqlClient,
  workspaceId: string,
  provider: string,
  number: string,
  currency?: string | null,
): Promise<RegistryAccount[]> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const normalizedCurrency = currency?.trim().toUpperCase();
    const rows = normalizedCurrency
      ? await tx.all<RawRegistryAccount>(
          `SELECT ${REGISTRY_ACCOUNT_COLUMNS} FROM accounts
            WHERE workspace_id = $1 AND provider = $2 AND number = $3 AND currency = $4
            ORDER BY accounts.id`,
          [workspaceId, provider, number, normalizedCurrency],
        )
      : await tx.all<RawRegistryAccount>(
          `SELECT ${REGISTRY_ACCOUNT_COLUMNS} FROM accounts
            WHERE workspace_id = $1 AND provider = $2 AND number = $3 ORDER BY accounts.id`,
          [workspaceId, provider, number],
        );
    return rows.map(registryAccountOf);
  });
}

export async function getRegistryAccountByAliasNormalized(
  client: SqlClient,
  workspaceId: string,
  normalizedAlias: string,
): Promise<RegistryAccount | null> {
  if (!normalizedAlias) return null;
  return inWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<RawRegistryAccount>(
      `SELECT ${REGISTRY_ACCOUNT_COLUMNS_A}
         FROM accounts a
         JOIN account_aliases al ON al.account_id = a.id AND al.workspace_id = a.workspace_id
        WHERE a.workspace_id = $1 AND al.normalized_alias = $2`,
      [workspaceId, normalizedAlias],
    );
    return row ? registryAccountOf(row) : null;
  });
}

export async function getRegistryAccountByLabel(
  client: SqlClient,
  workspaceId: string,
  label: string,
): Promise<RegistryAccount | null> {
  if (!label) return null;
  return inWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<RawRegistryAccount>(
      `SELECT ${REGISTRY_ACCOUNT_COLUMNS} FROM accounts
        WHERE workspace_id = $1 AND lower(label) = lower($2) ORDER BY accounts.id LIMIT 1`,
      [workspaceId, label],
    );
    return row ? registryAccountOf(row) : null;
  });
}

export async function findRegistryLabelCandidates(
  client: SqlClient,
  workspaceId: string,
  label: string,
  normalizedAlias: string,
  filters: {
    provider: string | null;
    currency: string;
    kind: "bank" | "card" | "other" | null;
  },
): Promise<RegistryAccount[]> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const params: SqlValue[] = [workspaceId, label, normalizedAlias];
    const conditions = [
      "a.workspace_id = $1",
      "(lower(a.label) = lower($2) OR al.normalized_alias = $3)",
    ];
    if (filters.provider) {
      params.push(filters.provider);
      conditions.push(`a.provider = $${params.length}`);
    }
    if (filters.currency) {
      params.push(filters.currency);
      conditions.push(`a.currency = $${params.length}`);
    }
    if (filters.kind) {
      params.push(filters.kind);
      conditions.push(`a.kind = $${params.length}`);
    }
    const rows = await tx.all<RawRegistryAccount>(
      `SELECT ${REGISTRY_ACCOUNT_COLUMNS_A}
         FROM accounts a
         LEFT JOIN account_aliases al ON al.account_id = a.id AND al.workspace_id = a.workspace_id
        WHERE ${conditions.join(" AND ")}
        ORDER BY a.id`,
      params,
    );
    const seen = new Map<number, RegistryAccount>();
    for (const row of rows) {
      const account = registryAccountOf(row);
      seen.set(account.id, account);
    }
    return [...seen.values()];
  });
}

export async function listRegistryAccountsByNumberOrdered(
  client: SqlClient,
  workspaceId: string,
  number: string,
  currency: string,
  providerHint: string,
): Promise<RegistryAccount[]> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const rows = currency
      ? await tx.all<RawRegistryAccount>(
          `SELECT ${REGISTRY_ACCOUNT_COLUMNS} FROM accounts
            WHERE workspace_id = $1 AND number = $2 AND currency = $3
            ORDER BY CASE WHEN provider = $4 THEN 0 WHEN kind <> 'other' THEN 1 ELSE 2 END, accounts.id`,
          [workspaceId, number, currency, providerHint],
        )
      : await tx.all<RawRegistryAccount>(
          `SELECT ${REGISTRY_ACCOUNT_COLUMNS} FROM accounts
            WHERE workspace_id = $1 AND number = $2
            ORDER BY CASE WHEN provider = $3 THEN 0 WHEN kind <> 'other' THEN 1 ELSE 2 END, accounts.id`,
          [workspaceId, number, providerHint],
        );
    return rows.map(registryAccountOf);
  });
}

export async function insertRegistryAccount(
  client: SqlClient,
  workspaceId: string,
  input: {
    provider: string;
    kind: "bank" | "card" | "other";
    number: string;
    label: string;
    currency: string;
    isManual: boolean;
  },
): Promise<RegistryAccount> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const inserted = await tx.get<{ id: string }>(
      `INSERT INTO accounts (workspace_id, provider, kind, number, label, currency, is_manual)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (workspace_id, provider, number, currency) DO NOTHING
       RETURNING id::text AS id`,
      [
        workspaceId,
        input.provider,
        input.kind,
        input.number,
        input.label,
        input.currency,
        input.isManual,
      ],
    );
    let row: RawRegistryAccount | null = null;
    if (inserted) {
      row =
        (await tx.get<RawRegistryAccount>(
          `SELECT ${REGISTRY_ACCOUNT_COLUMNS} FROM accounts WHERE workspace_id = $1 AND id = $2`,
          [workspaceId, inserted.id],
        )) ?? null;
    }
    if (!row) {
      row =
        (await tx.get<RawRegistryAccount>(
          `SELECT ${REGISTRY_ACCOUNT_COLUMNS} FROM accounts
            WHERE workspace_id = $1 AND number = $2 AND currency = $3 ORDER BY accounts.id LIMIT 1`,
          [workspaceId, input.number, input.currency],
        )) ?? null;
    }
    if (!row) {
      row =
        (await tx.get<RawRegistryAccount>(
          `SELECT ${REGISTRY_ACCOUNT_COLUMNS} FROM accounts
            WHERE workspace_id = $1 AND provider = $2 AND number = $3 AND currency = $4
            ORDER BY accounts.id LIMIT 1`,
          [workspaceId, input.provider, input.number, input.currency],
        )) ?? null;
    }
    if (!row) throw new DomainError("failed to create account", "internal", 500);
    return registryAccountOf(row);
  });
}

export async function addRegistryAliases(
  client: SqlClient,
  workspaceId: string,
  accountId: number,
  aliases: RegistryAlias[],
): Promise<void> {
  if (aliases.length === 0) return;
  await inWorkspace(client, workspaceId, async (tx) => {
    for (const entry of aliases) {
      if (!entry.alias || !entry.normalized) continue;
      await tx.query(
        `INSERT INTO account_aliases (workspace_id, account_id, alias, normalized_alias)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (workspace_id, normalized_alias) DO NOTHING`,
        [workspaceId, accountId, entry.alias, entry.normalized],
      );
    }
  });
}

export async function mergeRegistryAccounts(
  client: SqlClient,
  workspaceId: string,
  sourceId: number,
  targetId: number,
  aliases: RegistryAlias[],
): Promise<{ ok: true; moved: number }> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const moved = await tx.query(
      "UPDATE transactions SET account_id = $3 WHERE workspace_id = $1 AND account_id = $2",
      [workspaceId, sourceId, targetId],
    );
    await tx.query(
      `DELETE FROM account_aliases s
        WHERE s.workspace_id = $1 AND s.account_id = $2
          AND EXISTS (
            SELECT 1 FROM account_aliases t
             WHERE t.workspace_id = s.workspace_id AND t.account_id = $3
               AND t.normalized_alias = s.normalized_alias
          )`,
      [workspaceId, sourceId, targetId],
    );
    await tx.query(
      "UPDATE account_aliases SET account_id = $3 WHERE workspace_id = $1 AND account_id = $2",
      [workspaceId, sourceId, targetId],
    );
    await tx.query(
      `DELETE FROM account_balances s
        WHERE s.workspace_id = $1 AND s.account_id = $2
          AND EXISTS (
            SELECT 1 FROM account_balances t
             WHERE t.workspace_id = $1 AND t.account_id = $3
          )`,
      [workspaceId, sourceId, targetId],
    );
    await tx.query(
      "UPDATE account_balances SET account_id = $3 WHERE workspace_id = $1 AND account_id = $2",
      [workspaceId, sourceId, targetId],
    );
    await tx.query("DELETE FROM account_aliases WHERE workspace_id = $1 AND account_id = $2", [
      workspaceId,
      sourceId,
    ]);
    await tx.query("DELETE FROM accounts WHERE workspace_id = $1 AND id = $2", [
      workspaceId,
      sourceId,
    ]);
    for (const entry of aliases) {
      if (!entry.alias || !entry.normalized) continue;
      await tx.query(
        `INSERT INTO account_aliases (workspace_id, account_id, alias, normalized_alias)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (workspace_id, normalized_alias) DO NOTHING`,
        [workspaceId, targetId, entry.alias, entry.normalized],
      );
    }
    return { ok: true as const, moved: moved.rowCount ?? 0 };
  });
}

export async function markRegistryAccountSynced(
  client: SqlClient,
  workspaceId: string,
  accountId: number,
): Promise<void> {
  await inWorkspace(client, workspaceId, async (tx) => {
    await tx.query(
      "UPDATE accounts SET is_manual = false, updated_at = now() WHERE workspace_id = $1 AND id = $2",
      [workspaceId, accountId],
    );
  });
}

export async function updateRegistryAccountCardCycle(
  client: SqlClient,
  workspaceId: string,
  id: number,
  chargeDay: number | null,
  postingDays: number,
): Promise<boolean> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const result = await tx.query(
      `UPDATE accounts SET card_charge_day = $3, card_posting_days = $4, updated_at = now()
        WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id, chargeDay, postingDays],
    );
    return (result.rowCount ?? 0) > 0;
  });
}

export async function updateRegistryAccountOwnership(
  client: SqlClient,
  workspaceId: string,
  id: number,
  sharePct: number,
  origin: "self" | "joint" | "gift" | "inherited" | "other",
): Promise<boolean> {
  return inWorkspace(client, workspaceId, async (tx) => {
    const result = await tx.query(
      `UPDATE accounts SET ownership_share_pct = $3, origin = $4, updated_at = now()
        WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, id, sharePct, origin],
    );
    return (result.rowCount ?? 0) > 0;
  });
}
