import "server-only";

import { settlePersonShares, withWorkspace, type SqlClient } from "@penny/db";
import type { ExpenseShare } from "@/lib/expense-shares";

const round2 = (n: number) => Math.round(n * 100) / 100;

const SETTLED_AT_SQL = `CASE WHEN s.settled_at IS NULL THEN NULL
  ELSE to_char(s.settled_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') END AS "settledAt"`;

const CREATED_AT_SQL = `to_char(s.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS "createdAt"`;

const SHARE_COLUMNS = `s.id::text AS id, s.transaction_id::text AS "transactionId", s.person,
  s.amount::text AS amount, ${SETTLED_AT_SQL}, ${CREATED_AT_SQL}`;

interface ShareDbRow extends Record<string, unknown> {
  id: string;
  transactionId: string;
  person: string;
  amount: string;
  settledAt: string | null;
  createdAt: string;
  description?: string | null;
  date?: string | null;
}

function mapShare(row: ShareDbRow, withContext = false): ExpenseShare {
  const share: ExpenseShare = {
    id: Number(row.id),
    transactionId: Number(row.transactionId),
    person: row.person,
    amount: round2(Number(row.amount)),
    settledAt: row.settledAt ?? null,
    createdAt: row.createdAt,
  };
  if (withContext) {
    share.description = row.description ?? undefined;
    share.date = row.date ?? undefined;
  }
  return share;
}

export async function listSharesPg(
  client: SqlClient,
  workspaceId: number,
  transactionId?: number,
): Promise<ExpenseShare[]> {
  const ws = String(workspaceId);
  return withWorkspace(client, ws, async (tx) => {
    if (transactionId != null) {
      const rows = await tx.all<ShareDbRow>(
        `SELECT ${SHARE_COLUMNS} FROM expense_shares s
          WHERE s.workspace_id = $1 AND s.transaction_id = $2 ORDER BY s.id`,
        [ws, transactionId],
      );
      return rows.map((row) => mapShare(row));
    }
    const rows = await tx.all<ShareDbRow>(
      `SELECT ${SHARE_COLUMNS},
              COALESCE(t.description, s.description) AS description,
              COALESCE(to_char(t.date, 'YYYY-MM-DD'), to_char(s.date, 'YYYY-MM-DD')) AS date
         FROM expense_shares s
         LEFT JOIN transactions t ON t.id = s.transaction_id AND t.workspace_id = s.workspace_id
        WHERE s.workspace_id = $1
        ORDER BY (s.settled_at IS NOT NULL), COALESCE(t.date, s.date) DESC, s.id DESC`,
      [ws],
    );
    return rows.map((row) => mapShare(row, true));
  });
}

/** "notFound" when the transaction is not an expense in this workspace; "tooMuch" when the shares would exceed it. */
export async function addSharePg(
  client: SqlClient,
  workspaceId: number,
  transactionId: number,
  person: string,
  amount: number,
): Promise<ExpenseShare | "notFound" | "tooMuch"> {
  const ws = String(workspaceId);
  return withWorkspace(client, ws, async (tx) => {
    const txRow = await tx.get<{ amount: string; description: string; date: string }>(
      `SELECT personal_amount::text AS amount, description, to_char(date, 'YYYY-MM-DD') AS date
         FROM transactions
        WHERE workspace_id = $1 AND id = $2 AND charged_amount < 0
          AND deleted_at IS NULL
          AND UPPER(COALESCE(charged_currency, original_currency, 'ILS')) = 'ILS'
        FOR UPDATE`,
      [ws, transactionId],
    );
    if (!txRow) return "notFound";
    const openRow = await tx.get<{ open: string }>(
      `SELECT COALESCE(SUM(amount), 0)::text AS open
         FROM expense_shares WHERE workspace_id = $1 AND transaction_id = $2`,
      [ws, transactionId],
    );
    const open = round2(Number(openRow?.open ?? 0));
    if (open + amount > -Number(txRow.amount) + 0.005) return "tooMuch";
    const inserted = await tx.get<ShareDbRow>(
      `INSERT INTO expense_shares (workspace_id, transaction_id, person, amount, description, date)
       VALUES ($1, $2, $3, $4, $5, $6::date)
       RETURNING id::text AS id, transaction_id::text AS "transactionId", person,
                 amount::text AS amount,
                 CASE WHEN settled_at IS NULL THEN NULL
                   ELSE to_char(settled_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') END AS "settledAt",
                 to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS "createdAt"`,
      [ws, transactionId, person, amount, txRow.description, txRow.date],
    );
    if (!inserted) throw new Error("failed to create share");
    return mapShare(inserted);
  });
}

export async function setShareSettledPg(
  client: SqlClient,
  workspaceId: number,
  id: number,
  settled: boolean,
): Promise<boolean> {
  const ws = String(workspaceId);
  return withWorkspace(client, ws, async (tx) => {
    const result = await tx.query(
      `UPDATE expense_shares
          SET settled_at = CASE WHEN $3::boolean THEN now() ELSE NULL END
        WHERE workspace_id = $1 AND id = $2`,
      [ws, id, settled],
    );
    return (result.rowCount ?? 0) > 0;
  });
}

export async function settlePersonPg(
  client: SqlClient,
  workspaceId: number,
  person: string,
): Promise<number> {
  return settlePersonShares(client, String(workspaceId), person);
}

export async function deleteSharePg(
  client: SqlClient,
  workspaceId: number,
  id: number,
): Promise<boolean> {
  const ws = String(workspaceId);
  return withWorkspace(client, ws, async (tx) => {
    const result = await tx.query(
      "DELETE FROM expense_shares WHERE workspace_id = $1 AND id = $2",
      [ws, id],
    );
    return (result.rowCount ?? 0) > 0;
  });
}
