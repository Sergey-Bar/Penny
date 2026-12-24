import { addDays, isISODate } from "@penny/core/dates";
import {
  cardTiming,
  isOverdue,
  nextPayment,
  plannedCandidates,
  plannedPayments,
  plannedSpend,
  type CardTiming,
  type PlannedAccountKind,
  type PlannedCharge,
  type PlannedItem,
  type PlannedItemView,
  type PlannedPayload,
  type PlannedStatus,
} from "@penny/core/planned";
import { isBankProvider } from "@penny/core/providers";
import { withWorkspace, type SqlClient } from "../client";

export interface PlannedInput {
  id?: number;
  description: string;
  amount: number;
  date: string;
  account: string | null;
  installments: number;
  matchPattern: string | null;
  categoryId: number | null;
  owner: string | null;
  notes: string | null;
  status?: PlannedStatus;
}

export interface PlannedQuery {
  /** YYYY-MM-DD in the household's zone. */
  today: string;
  billingDay?: number;
}

export type PlannedFailure =
  | "unknown-account"
  | "unknown-category"
  | "invalid-owner"
  | "not-found"
  | "invalid-id"
  | "invalid-status";

export class PlannedError extends Error {
  constructor(readonly code: PlannedFailure) {
    super(`[planned] ${code}`);
    this.name = "PlannedError";
  }
}

type Row = Record<string, unknown>;

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const int = (v: unknown): number | null => (v == null ? null : Number(v));
const jsonIds = (v: unknown): number[] => {
  try {
    const parsed = typeof v === "string" ? JSON.parse(v) : v;
    return Array.isArray(parsed) ? parsed.map(Number).filter((n) => Number.isInteger(n)) : [];
  } catch {
    return [];
  }
};

function itemOf(row: Row): PlannedItem {
  return {
    id: Number(row.id),
    description: String(row.description),
    amount: Number(row.amount),
    date: String(row.date).slice(0, 10),
    account: str(row.account),
    accountKind: row.account_kind as PlannedAccountKind,
    installments: Number(row.installments) || 1,
    matchPattern: str(row.match_pattern),
    categoryId: int(row.category_id),
    owner: str(row.owner),
    notes: str(row.notes),
    status: row.status as PlannedStatus,
    matchedTxnId: int(row.matched_txn_id),
    rejectedTxnIds: jsonIds(row.rejected_txn_ids),
  };
}

async function allItems(tx: SqlClient, workspaceId: string): Promise<PlannedItem[]> {
  const rows = await tx.all<Row>(
    `SELECT id::text AS id, description, amount::text AS amount, date::text AS date, account,
            account_kind, installments, match_pattern, category_id::text AS category_id, owner,
            notes, status, matched_txn_id::text AS matched_txn_id, rejected_txn_ids
       FROM planned_items WHERE workspace_id = $1
      ORDER BY status = 'planned' DESC, date, id`,
    [workspaceId],
  );
  return rows.map(itemOf);
}

/** Real expenses of the last ~400 days: enough for card timing and every planned window. */
async function loadCharges(
  tx: SqlClient,
  workspaceId: string,
  today: string,
): Promise<PlannedCharge[]> {
  const rows = await tx.all<{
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
  return rows
    .map((row) => ({ ...row, id: Number(row.id), amount: Number(row.amount) }))
    .filter((row) => row.amount > 0);
}

function timingsFor(
  items: PlannedItem[],
  charges: PlannedCharge[],
  fallbackDay: number,
): Map<number, CardTiming | null> {
  const out = new Map<number, CardTiming | null>();
  for (const item of items) {
    out.set(
      item.id,
      item.accountKind === "card" && item.account
        ? cardTiming(charges, item.account, fallbackDay)
        : null,
    );
  }
  return out;
}

export async function getPlannedPayload(
  client: SqlClient,
  workspaceId: string,
  query: PlannedQuery,
): Promise<PlannedPayload> {
  const { today, billingDay = 10 } = query;
  if (!isISODate(today)) throw new Error("[planned] today must be YYYY-MM-DD");
  const safeBillingDay = Math.min(
    31,
    Math.max(1, Number.isFinite(billingDay) ? Math.trunc(billingDay) : 10),
  );
  return withWorkspace(client, workspaceId, async (tx) => {
    const all = await allItems(tx, workspaceId);
    const charges = await loadCharges(tx, workspaceId, today);
    const timings = timingsFor(all, charges, safeBillingDay);
    const claimed = new Set(
      all.map((item) => item.matchedTxnId).filter((id): id is number => id != null),
    );
    const items: PlannedItemView[] = all.map((item) => {
      const payments = plannedPayments(item, timings.get(item.id) ?? null);
      const candidates =
        item.status === "planned"
          ? plannedCandidates(item, charges, claimed).sort((a, b) => a.daysOff - b.daysOff)
          : [];
      return {
        ...item,
        payments,
        nextPayment: nextPayment(payments, today),
        candidates,
        overdue: isOverdue(item, today),
      };
    });
    const active = items.filter((item) => item.status === "planned");
    const monthEnd = `${addDays(today, 30).slice(0, 7)}-31`;
    const upcoming = plannedSpend(active, timings, today, monthEnd, today).reduce(
      (sum, payment) => sum + payment.amount,
      0,
    );
    const accountRows = await tx.all<{ account: string; provider: string }>(
      `SELECT DISTINCT account_number AS account, provider
         FROM transactions WHERE workspace_id = $1
        ORDER BY provider, account_number`,
      [workspaceId],
    );
    return {
      items,
      accounts: accountRows.map((row) => ({
        account: row.account,
        provider: row.provider,
        kind: isBankProvider(row.provider) ? "bank" : "card",
      })),
      totals: {
        planned: active.length,
        matched: items.filter((item) => item.status === "matched").length,
        overdue: active.filter((item) => item.overdue).length,
        upcoming: Math.round(upcoming),
      },
    };
  });
}

/** Household members for the owner picker; the legacy settings JSON is the one source. */
export async function listHouseholdMembers(
  client: SqlClient,
  workspaceId: string,
): Promise<{ id: string; name: string }[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ value: string }>(
      "SELECT value FROM workspace_settings WHERE workspace_id = $1 AND key = 'household'",
      [workspaceId],
    );
    try {
      const household = JSON.parse(row?.value ?? "{}") as {
        members?: { id?: unknown; name?: unknown }[];
      };
      if (!Array.isArray(household.members)) return [];
      return household.members.map((member) => ({
        id: String(member.id),
        name:
          typeof member.name === "string" && member.name.trim() ? member.name : String(member.id),
      }));
    } catch {
      return [];
    }
  });
}

async function memberIds(tx: SqlClient, workspaceId: string): Promise<string[]> {
  const row = await tx.get<{ value: string }>(
    "SELECT value FROM workspace_settings WHERE workspace_id = $1 AND key = 'household'",
    [workspaceId],
  );
  try {
    const household = JSON.parse(row?.value ?? "{}") as { members?: { id?: unknown }[] };
    return Array.isArray(household.members) ? household.members.map((m) => String(m.id)) : [];
  } catch {
    return [];
  }
}

async function accountKind(
  tx: SqlClient,
  workspaceId: string,
  account: string | null,
): Promise<PlannedAccountKind> {
  if (!account) return "manual";
  const row = await tx.get<{ provider: string }>(
    `SELECT provider FROM transactions WHERE workspace_id = $1 AND account_number = $2 LIMIT 1`,
    [workspaceId, account],
  );
  if (!row) throw new PlannedError("unknown-account");
  return isBankProvider(row.provider) ? "bank" : "card";
}

async function audit(
  tx: SqlClient,
  workspaceId: string,
  action: string,
  entityId: string | number,
  before: unknown,
  after: unknown,
): Promise<void> {
  await tx.query(
    `INSERT INTO audit_log (workspace_id, actor, action, entity_type, entity_id, before_json, after_json)
     VALUES ($1, 'user', $2, 'planned_items', $3, $4, $5)`,
    [
      workspaceId,
      action,
      String(entityId),
      before == null ? null : JSON.stringify(before),
      after == null ? null : JSON.stringify(after),
    ],
  );
}

export async function savePlannedItem(
  client: SqlClient,
  workspaceId: string,
  input: PlannedInput,
): Promise<number> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const kind = await accountKind(tx, workspaceId, input.account);
    if (input.categoryId != null) {
      const category = await tx.get<{ id: string }>(
        "SELECT id FROM categories WHERE workspace_id = $1 AND id = $2",
        [workspaceId, input.categoryId],
      );
      if (!category) throw new PlannedError("unknown-category");
    }
    if (input.owner != null) {
      const ids = await memberIds(tx, workspaceId);
      if (input.owner !== "shared" && !ids.includes(input.owner))
        throw new PlannedError("invalid-owner");
    }
    const values = {
      description: input.description,
      amount: input.amount.toFixed(2),
      date: input.date,
      account: input.account,
      account_kind: kind,
      installments: input.installments,
      match_pattern: input.matchPattern,
      category_id: input.categoryId,
      owner: input.owner,
      notes: input.notes,
      status: input.status ?? "planned",
    };
    const columns = Object.keys(values) as (keyof typeof values)[];
    if (input.id != null) {
      const before = await tx.get<Row>(
        "SELECT * FROM planned_items WHERE workspace_id = $1 AND id = $2",
        [workspaceId, input.id],
      );
      if (!before) throw new PlannedError("not-found");
      const updated = await tx.query(
        `UPDATE planned_items SET ${columns.map((column, i) => `${column} = $${i + 3}`).join(", ")},
                updated_at = now()
          WHERE workspace_id = $1 AND id = $2`,
        [workspaceId, input.id, ...columns.map((column) => values[column])],
      );
      if ((updated.rowCount ?? 0) === 0) throw new PlannedError("not-found");
      await audit(tx, workspaceId, "planned.update", input.id, before, values);
      return input.id;
    }
    const row = await tx.get<{ id: string }>(
      `INSERT INTO planned_items (workspace_id, ${columns.join(", ")})
       VALUES ($1, ${columns.map((_, i) => `$${i + 2}`).join(", ")})
       RETURNING id::text AS id`,
      [workspaceId, ...columns.map((column) => values[column])],
    );
    if (!row) throw new PlannedError("not-found");
    await audit(tx, workspaceId, "planned.create", row.id, null, values);
    return Number(row.id);
  });
}

export async function deletePlannedItem(
  client: SqlClient,
  workspaceId: string,
  id: number,
): Promise<boolean> {
  if (!Number.isInteger(id)) throw new PlannedError("invalid-id");
  return withWorkspace(client, workspaceId, async (tx) => {
    const before = await tx.get<Row>(
      "SELECT * FROM planned_items WHERE workspace_id = $1 AND id = $2",
      [workspaceId, id],
    );
    if (!before) return false;
    await tx.query("DELETE FROM planned_items WHERE workspace_id = $1 AND id = $2", [
      workspaceId,
      id,
    ]);
    await audit(tx, workspaceId, "planned.delete", id, before, null);
    return true;
  });
}

export async function setPlannedStatus(
  client: SqlClient,
  workspaceId: string,
  id: number,
  status: PlannedStatus,
): Promise<boolean> {
  if (!Number.isInteger(id)) throw new PlannedError("invalid-id");
  if (!["planned", "matched", "cancelled"].includes(status))
    throw new PlannedError("invalid-status");
  return withWorkspace(client, workspaceId, async (tx) => {
    const before = await tx.get<{ status: PlannedStatus }>(
      "SELECT status FROM planned_items WHERE workspace_id = $1 AND id = $2",
      [workspaceId, id],
    );
    if (!before) return false;
    const updated = await tx.query(
      "UPDATE planned_items SET status = $3, updated_at = now() WHERE workspace_id = $1 AND id = $2",
      [workspaceId, id, status],
    );
    if ((updated.rowCount ?? 0) === 0) return false;
    await audit(tx, workspaceId, "planned.status", id, { status: before.status }, { status });
    return true;
  });
}

interface LinkResult {
  before: PlannedItem;
  txnIds: number[];
}

/**
 * Links a planned item to the real row that charged it. The item stops counting, and the category,
 * owner and memo chosen in advance move to the real row and its installments.
 */
async function linkInTx(
  tx: SqlClient,
  workspaceId: string,
  itemId: number,
  txnId: number,
): Promise<LinkResult | null> {
  const itemRow = await tx.get<Row>(
    "SELECT * FROM planned_items WHERE workspace_id = $1 AND id = $2",
    [workspaceId, itemId],
  );
  if (!itemRow) return null;
  const item = itemOf(itemRow);
  const txRow = await tx.get<{
    id: string;
    account: string;
    description: string;
    total: number | null;
    date: string;
  }>(
    `SELECT id::text AS id, account_number AS account, description, installment_total AS total,
            date::text AS date
       FROM transactions WHERE workspace_id = $1 AND id = $2`,
    [workspaceId, txnId],
  );
  if (!txRow) return null;
  const rows =
    txRow.total && txRow.total > 1
      ? (
          await tx.all<{ id: string }>(
            `SELECT id::text AS id FROM transactions
              WHERE workspace_id = $1 AND account_number = $2 AND description = $3
                AND installment_total = $4 AND date >= $5::date`,
            [workspaceId, txRow.account, txRow.description, txRow.total, addDays(item.date, -7)],
          )
        ).map((row) => Number(row.id))
      : [Number(txRow.id)];
  await tx.query(
    `UPDATE planned_items
        SET status = 'matched', matched_txn_id = $3, updated_at = now()
      WHERE workspace_id = $1 AND id = $2`,
    [workspaceId, itemId, txnId],
  );
  for (const id of rows) {
    if (item.categoryId != null)
      await tx.query(
        "UPDATE transactions SET category_id = $3 WHERE workspace_id = $1 AND id = $2",
        [workspaceId, id, item.categoryId],
      );
    if (item.owner != null)
      await tx.query(
        "UPDATE transactions SET owner = COALESCE(owner, $3) WHERE workspace_id = $1 AND id = $2",
        [workspaceId, id, item.owner],
      );
    if (item.notes)
      await tx.query(
        "UPDATE transactions SET memo = COALESCE(memo, $3) WHERE workspace_id = $1 AND id = $2",
        [workspaceId, id, item.notes],
      );
  }
  return { before: item, txnIds: rows };
}

export async function linkPlannedItem(
  client: SqlClient,
  workspaceId: string,
  itemId: number,
  txnId: number,
): Promise<boolean> {
  if (!Number.isInteger(itemId)) throw new PlannedError("invalid-id");
  return withWorkspace(client, workspaceId, async (tx) => {
    const result = await linkInTx(tx, workspaceId, itemId, txnId);
    if (!result) return false;
    await audit(
      tx,
      workspaceId,
      "planned.link",
      itemId,
      { status: result.before.status, matchedTxnId: result.before.matchedTxnId },
      { status: "matched", matchedTxnId: txnId, txnIds: result.txnIds },
    );
    return true;
  });
}

export async function unlinkPlannedItem(
  client: SqlClient,
  workspaceId: string,
  itemId: number,
): Promise<boolean> {
  if (!Number.isInteger(itemId)) throw new PlannedError("invalid-id");
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ matched_txn_id: string | null; rejected_txn_ids: string | null }>(
      "SELECT matched_txn_id::text AS matched_txn_id, rejected_txn_ids FROM planned_items WHERE workspace_id = $1 AND id = $2",
      [workspaceId, itemId],
    );
    if (!row) return false;
    const matched = row.matched_txn_id == null ? null : Number(row.matched_txn_id);
    const rejected = [
      ...new Set([...jsonIds(row.rejected_txn_ids), ...(matched != null ? [matched] : [])]),
    ];
    await tx.query(
      `UPDATE planned_items
          SET status = 'planned', matched_txn_id = NULL, rejected_txn_ids = $3, updated_at = now()
        WHERE workspace_id = $1 AND id = $2`,
      [workspaceId, itemId, JSON.stringify(rejected)],
    );
    await audit(
      tx,
      workspaceId,
      "planned.unlink",
      itemId,
      { status: "matched", matchedTxnId: matched },
      { status: "planned", rejectedTxnIds: rejected },
    );
    return true;
  });
}

export async function rejectPlannedCandidate(
  client: SqlClient,
  workspaceId: string,
  itemId: number,
  txnId: number,
): Promise<boolean> {
  if (!Number.isInteger(itemId)) throw new PlannedError("invalid-id");
  return withWorkspace(client, workspaceId, async (tx) => {
    const row = await tx.get<{ rejected_txn_ids: string | null }>(
      "SELECT rejected_txn_ids FROM planned_items WHERE workspace_id = $1 AND id = $2",
      [workspaceId, itemId],
    );
    if (!row) return false;
    const rejected = [...new Set([...jsonIds(row.rejected_txn_ids), txnId])];
    await tx.query(
      "UPDATE planned_items SET rejected_txn_ids = $3, updated_at = now() WHERE workspace_id = $1 AND id = $2",
      [workspaceId, itemId, JSON.stringify(rejected)],
    );
    await audit(
      tx,
      workspaceId,
      "planned.reject",
      itemId,
      { rejectedTxnIds: jsonIds(row.rejected_txn_ids) },
      { rejectedTxnIds: rejected },
    );
    return true;
  });
}

/** Matches items whose window has exactly one candidate. Several candidates are left to the user. */
export async function matchPlanned(
  client: SqlClient,
  workspaceId: string,
  query: PlannedQuery,
): Promise<{ matched: number; ambiguous: number }> {
  const { today } = query;
  return withWorkspace(client, workspaceId, async (tx) => {
    const items = (await allItems(tx, workspaceId)).filter((item) => item.status === "planned");
    if (!items.length) return { matched: 0, ambiguous: 0 };
    const from = addDays(
      items.reduce((min, item) => (item.date < min ? item.date : min), items[0].date),
      -7,
    );
    const to = addDays(
      items.reduce((max, item) => (item.date > max ? item.date : max), items[0].date),
      30,
    );
    const charges = (await loadCharges(tx, workspaceId, today)).filter(
      (charge) => charge.date >= from && charge.date <= to,
    );
    const claimed = new Set(
      (
        await tx.all<{ matched_txn_id: string }>(
          "SELECT matched_txn_id::text AS matched_txn_id FROM planned_items WHERE workspace_id = $1 AND matched_txn_id IS NOT NULL",
          [workspaceId],
        )
      ).map((row) => Number(row.matched_txn_id)),
    );
    let matched = 0;
    let ambiguous = 0;
    for (const item of items) {
      const candidates = plannedCandidates(item, charges, claimed);
      if (candidates.length === 1) {
        if (await linkInTx(tx, workspaceId, item.id, candidates[0].id)) {
          claimed.add(candidates[0].id);
          matched++;
        }
      } else if (candidates.length > 1) {
        ambiguous++;
      }
    }
    if (matched > 0 || ambiguous > 0)
      await audit(tx, workspaceId, "planned.match", "batch", null, { matched, ambiguous, today });
    return { matched, ambiguous };
  });
}
