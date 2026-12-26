import type Database from "better-sqlite3";
import type { SqlClient } from "@penny/db";

interface PgTransactionRow {
  id: string;
  workspace_id: string;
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
  provider: string;
  sync_run_id: string;
  dedup_hash: string;
  dedup_sequence: number;
  kind: string;
  needs_review: boolean;
  is_excluded: boolean;
  category_id: string | null;
  category_source: string | null;
  owner: string | null;
  business_share_pct: number;
  flow_type: string;
  merchant_key: string | null;
  description_source: string;
  memo_source: string;
  deleted_at: string | null;
  credential_id: string | null;
  origin: string;
  linked_txn_id: string | null;
  transfer_pair_id: string | null;
}

interface NormalizedTransaction {
  id: number;
  workspace_id: number;
  account_number: string;
  date: string;
  processed_date: string;
  original_amount: number;
  original_currency: string;
  charged_amount: number;
  charged_currency: string | null;
  description: string;
  memo: string | null;
  type: string;
  status: string;
  provider: string;
  sync_run_id: number;
  dedup_hash: string;
  dedup_sequence: number;
  kind: string;
  needs_review: number;
  is_excluded: number;
  category_id: number | null;
  category_source: string | null;
  owner: string | null;
  business_share_pct: number;
  flow_type: string;
  merchant_key: string | null;
  description_source: string;
  memo_source: string;
  deleted_at: string | null;
  credential_id: number | null;
  origin: string;
  linked_txn_id: number | null;
  transfer_pair_id: number | null;
}

const PG_SELECT = `SELECT id::text AS id, workspace_id::text AS workspace_id, account_number,
       to_char(date, 'YYYY-MM-DD') AS date, to_char(processed_date, 'YYYY-MM-DD') AS processed_date,
       original_amount::text AS original_amount, original_currency,
       charged_amount::text AS charged_amount, charged_currency, description, memo, type, status,
       provider, sync_run_id::text AS sync_run_id, dedup_hash, dedup_sequence, kind, needs_review,
       is_excluded, category_id::text AS category_id, category_source, owner, business_share_pct,
       flow_type, merchant_key, description_source, memo_source,
       to_char(deleted_at, 'YYYY-MM-DD HH24:MI:SS') AS deleted_at,
       credential_id::text AS credential_id, origin, linked_txn_id::text AS linked_txn_id,
       transfer_pair_id::text AS transfer_pair_id
  FROM transactions`;

const n = (value: unknown): number => Number(value ?? 0);
const nn = (value: unknown): number | null => (value == null ? null : Number(value));

function normalize(row: PgTransactionRow): NormalizedTransaction {
  return {
    ...row,
    id: n(row.id),
    workspace_id: n(row.workspace_id),
    original_amount: n(row.original_amount),
    charged_amount: n(row.charged_amount),
    sync_run_id: n(row.sync_run_id),
    needs_review: row.needs_review ? 1 : 0,
    is_excluded: row.is_excluded ? 1 : 0,
    category_id: nn(row.category_id),
    business_share_pct: n(row.business_share_pct),
    credential_id: nn(row.credential_id),
    linked_txn_id: nn(row.linked_txn_id),
    transfer_pair_id: nn(row.transfer_pair_id),
  };
}

const COLUMNS = [
  "id",
  "workspace_id",
  "account_number",
  "date",
  "processed_date",
  "original_amount",
  "original_currency",
  "charged_amount",
  "charged_currency",
  "description",
  "memo",
  "type",
  "status",
  "provider",
  "sync_run_id",
  "dedup_hash",
  "dedup_sequence",
  "kind",
  "needs_review",
  "is_excluded",
  "category_id",
  "category_source",
  "owner",
  "business_share_pct",
  "flow_type",
  "merchant_key",
  "description_source",
  "memo_source",
  "deleted_at",
  "credential_id",
  "origin",
  "linked_txn_id",
  "transfer_pair_id",
] as const;

function ensureSqliteSyncRun(sqlite: Database.Database, row: NormalizedTransaction): void {
  sqlite
    .prepare(
      `INSERT OR IGNORE INTO sync_runs
         (id, workspace_id, provider, started_at, status, scrape_from_date)
       VALUES (?, ?, ?, '1970-01-01', 'completed', '1970-01-01')`,
    )
    .run(row.sync_run_id, row.workspace_id, row.provider);
}

function upsertSqliteTransaction(sqlite: Database.Database, row: NormalizedTransaction): void {
  ensureSqliteSyncRun(sqlite, row);
  const placeholders = COLUMNS.map(() => "?").join(", ");
  const updates = COLUMNS.filter((column) => column !== "id")
    .map((column) => `${column} = excluded.${column}`)
    .join(", ");
  sqlite
    .prepare(
      `INSERT INTO transactions (${COLUMNS.join(", ")})
       VALUES (${placeholders})
       ON CONFLICT(id) DO UPDATE SET ${updates}`,
    )
    .run(...COLUMNS.map((column) => row[column]));
}

/** Mirrors one PostgreSQL row into a legacy SQLite fixture (for still-SQLite query modules). */
export async function copyPgTransactionToSqlite(
  client: SqlClient,
  sqlite: Database.Database,
  workspaceId: number,
  transactionId: number,
): Promise<void> {
  const row = await client.get<PgTransactionRow>(
    `${PG_SELECT} WHERE workspace_id = $1 AND id = $2`,
    [String(workspaceId), transactionId],
  );
  if (!row) return;
  upsertSqliteTransaction(sqlite, normalize(row));
}

/** Mirrors every transaction of one workspace from PostgreSQL into SQLite. */
export async function copyPgTransactionsToSqlite(
  client: SqlClient,
  sqlite: Database.Database,
  workspaceId: number,
): Promise<void> {
  const rows = await client.all<PgTransactionRow>(
    `${PG_SELECT} WHERE workspace_id = $1 ORDER BY id`,
    [String(workspaceId)],
  );
  for (const row of rows) upsertSqliteTransaction(sqlite, normalize(row));
}

/** Mirrors transaction_links rows from PostgreSQL into SQLite. */
export async function copyPgTransactionLinksToSqlite(
  client: SqlClient,
  sqlite: Database.Database,
  workspaceId: number,
): Promise<void> {
  const rows = await client.all<{
    credit_id: string;
    expense_id: string;
    prev_kind: string;
    prev_category_id: string | null;
    prev_business_share_pct: number;
  }>(
    `SELECT credit_id::text AS credit_id, expense_id::text AS expense_id, prev_kind,
            prev_category_id::text AS prev_category_id, prev_business_share_pct
       FROM transaction_links WHERE workspace_id = $1 ORDER BY id`,
    [String(workspaceId)],
  );
  sqlite.prepare("DELETE FROM transaction_links WHERE workspace_id = ?").run(workspaceId);
  const insert = sqlite.prepare(
    `INSERT INTO transaction_links
       (workspace_id, credit_id, expense_id, prev_kind, prev_category_id, prev_business_share_pct)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );
  for (const row of rows) {
    insert.run(
      workspaceId,
      Number(row.credit_id),
      Number(row.expense_id),
      row.prev_kind,
      nn(row.prev_category_id),
      row.prev_business_share_pct,
    );
  }
}

/**
 * Mirrors SQLite transaction state back into PostgreSQL for tests whose subject is a still-SQLite
 * module (paybacks). Links are cleared first so the share-update trigger cannot overwrite the
 * restored credit while its fields are copied; call {@link copySqliteTransactionLinksToPg} next.
 */
export async function copySqliteTransactionsToPg(
  client: SqlClient,
  sqlite: Database.Database,
  workspaceId: number,
): Promise<void> {
  await client.query("DELETE FROM transaction_links WHERE workspace_id = $1", [
    String(workspaceId),
  ]);
  const rows = sqlite
    .prepare(
      `SELECT id, kind, category_id, business_share_pct, flow_type
         FROM transactions WHERE workspace_id = ? ORDER BY id`,
    )
    .all(workspaceId) as {
    id: number;
    kind: string;
    category_id: number | null;
    business_share_pct: number;
    flow_type: string;
  }[];
  for (const row of rows) {
    await client.query(
      `UPDATE transactions
          SET kind = $3, category_id = $4, business_share_pct = $5, flow_type = $6,
              updated_at = now()
        WHERE workspace_id = $1 AND id = $2`,
      [
        String(workspaceId),
        row.id,
        row.kind,
        row.category_id,
        row.business_share_pct,
        row.flow_type,
      ],
    );
  }
}

/** Mirrors transaction_links rows from SQLite into PostgreSQL. */
export async function copySqliteTransactionLinksToPg(
  client: SqlClient,
  sqlite: Database.Database,
  workspaceId: number,
): Promise<void> {
  await client.query("DELETE FROM transaction_links WHERE workspace_id = $1", [
    String(workspaceId),
  ]);
  const rows = sqlite
    .prepare(
      `SELECT credit_id, expense_id, prev_kind, prev_category_id, prev_business_share_pct
         FROM transaction_links WHERE workspace_id = ? ORDER BY id`,
    )
    .all(workspaceId) as {
    credit_id: number;
    expense_id: number;
    prev_kind: string;
    prev_category_id: number | null;
    prev_business_share_pct: number;
  }[];
  for (const row of rows) {
    await client.query(
      `INSERT INTO transaction_links
         (workspace_id, credit_id, expense_id, prev_kind, prev_category_id, prev_business_share_pct)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        String(workspaceId),
        row.credit_id,
        row.expense_id,
        row.prev_kind,
        row.prev_category_id,
        row.prev_business_share_pct,
      ],
    );
  }
}
