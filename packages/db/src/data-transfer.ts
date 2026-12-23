import { withWorkspace, type SqlClient } from "./client";

const SENSITIVE_COLUMN =
  /(token|secret|password|passphrase|api_?key|private_key|public_key|credential|hash|salt|endpoint|push_token|encryption)/i;
const EXPORT_DENY = new Set([
  "access_attempts",
  "access_audit",
  "access_ip_attempts",
  "bank_credentials",
  "device_access_lookup",
  "device_access_tokens",
  "device_pairing_challenges",
  "device_refresh_lookup",
  "device_refresh_tokens",
  "device_token_lookup",
  "device_tokens",
  "devices",
  "export_jobs",
  "idempotency_keys",
  "job_attempts",
  "jobs",
  "outbox_events",
  "push_subscriptions",
  "runtime_locks",
  "settings",
  "two_factor_challenges",
  "user_sessions",
  "workspace_member_links",
  "workspace_members",
]);
/** Tables the export never includes, sorted for the Exit preview and manifest. */
export const EXPORT_EXCLUDED_TABLES: readonly string[] = [...EXPORT_DENY].sort();
// Tables without workspace_id, exported through the parent that owns them: [parent, foreign key].
const CHILD_TABLES: Record<string, [string, string]> = {
  asset_snapshots: ["assets", "asset_id"],
  child_support_payments: ["child_support", "support_id"],
  goal_account_links: ["goals", "goal_id"],
  goal_links: ["goals", "goal_id"],
  import_batch_rows: ["import_batches", "batch_id"],
  manual_recurring_txns: ["manual_recurring", "series_id"],
  sheet_import_rows: ["sheet_imports", "sheet_import_id"],
  transaction_allocations: ["transactions", "transaction_id"],
  transaction_tasks: ["transactions", "transaction_id"],
};
const WIPE_KEEP = new Set([
  "workspaces",
  "workspace_members",
  "workspace_member_links",
  "profiles",
  "categories",
]);
const WIPE_WORDS = new Set(["delete", "מחיקה"]);

function quoteIdent(name: string): string {
  if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new Error(`[data] unsafe identifier: ${name}`);
  return `"${name}"`;
}

async function workspaceTables(client: SqlClient): Promise<string[]> {
  const rows = await client.all<{ table_name: string }>(
    `SELECT c.table_name
       FROM information_schema.columns c
       JOIN information_schema.tables t
         ON t.table_schema = c.table_schema AND t.table_name = c.table_name
      WHERE c.table_schema = 'public' AND c.column_name = 'workspace_id'
        AND t.table_type = 'BASE TABLE'
      ORDER BY c.table_name`,
  );
  return rows.map((row) => row.table_name);
}

async function safeColumns(client: SqlClient, table: string): Promise<string[]> {
  const rows = await client.all<{ column_name: string; data_type: string }>(
    `SELECT column_name, data_type FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = $1
      ORDER BY ordinal_position`,
    [table],
  );
  return rows
    .filter((row) => row.data_type !== "bytea")
    .map((row) => row.column_name)
    .filter((column) => !SENSITIVE_COLUMN.test(column) && column !== "workspace_id");
}

export interface WorkspaceExport {
  format: "penny-workspace-v3";
  version: 1;
  exportedAt: string;
  workspaceId: string;
  workspace: Record<string, unknown> | null;
  tables: Record<string, Array<Record<string, unknown>>>;
}

/** Tables whose rows describe household documents; the Exit manifest reports their count. */
export const EXPORT_DOCUMENT_TABLES = [
  "document_inbox",
  "insurance_documents",
  "vault_documents",
] as const;

export interface WorkspaceExportPreview {
  format: "penny-workspace-v3";
  workspaceId: string;
  totalRows: number;
  tables: Array<{ table: string; rows: number }>;
  documents: number;
  /** Tables and kinds of fields intentionally left out (credentials, devices, tokens, settings). */
  excluded: string[];
}

/** Dry-run of the full export: per-table row counts and the document count, with no writes. */
export async function previewWorkspaceExport(
  client: SqlClient,
  workspaceId: string | number | bigint,
): Promise<WorkspaceExportPreview> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const allowed = (await workspaceTables(tx)).filter((table) => !EXPORT_DENY.has(table));
    const rows = await counts(tx, allowed, String(workspaceId));
    const present = rows.filter((row) => row.rows > 0);
    return {
      format: "penny-workspace-v3",
      workspaceId: String(workspaceId),
      totalRows: rows.reduce((sum, row) => sum + row.rows, 0),
      tables: present,
      documents: present
        .filter((row) => (EXPORT_DOCUMENT_TABLES as readonly string[]).includes(row.table))
        .reduce((sum, row) => sum + row.rows, 0),
      excluded: [...EXPORT_DENY].sort(),
    };
  });
}

/**
 * Exports every business table for one workspace, inside its RLS transaction. Auth material, bank
 * credentials, push endpoints, settings and token hashes are excluded by table and column name; the
 * caller never receives a secret or a device credential.
 */
export async function exportWorkspaceData(
  client: SqlClient,
  workspaceId: string | number | bigint,
  actor: string | null = null,
): Promise<WorkspaceExport> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const workspaceColumns = await safeColumns(tx, "workspaces");
    const workspace = await tx.get<Record<string, unknown>>(
      `SELECT ${workspaceColumns.map(quoteIdent).join(", ")} FROM workspaces WHERE id = $1`,
      [String(workspaceId)],
    );
    const tables: Record<string, Array<Record<string, unknown>>> = {};
    for (const table of await workspaceTables(tx)) {
      if (EXPORT_DENY.has(table)) continue;
      const columns = await safeColumns(tx, table);
      if (columns.length === 0) continue;
      const rows = await tx.all<Record<string, unknown>>(
        `SELECT ${columns.map(quoteIdent).join(", ")}
           FROM ${quoteIdent(table)}
          WHERE workspace_id = $1`,
        [String(workspaceId)],
      );
      tables[table] = rows;
    }
    for (const [table, [parent, key]] of Object.entries(CHILD_TABLES)) {
      const columns = await safeColumns(tx, table);
      tables[table] = await tx.all<Record<string, unknown>>(
        `SELECT ${columns.map((column) => `c.${quoteIdent(column)}`).join(", ")}
           FROM ${quoteIdent(table)} c
          WHERE EXISTS (SELECT 1 FROM ${quoteIdent(parent)} p
                         WHERE p.id = c.${quoteIdent(key)} AND p.workspace_id = $1)`,
        [String(workspaceId)],
      );
    }
    await tx.query(
      `INSERT INTO audit_log
         (workspace_id, actor, action, entity_type, entity_id, before_json, after_json)
       VALUES ($1, $2, 'data.export', 'workspace', $3, '{}'::jsonb, $4)`,
      [
        String(workspaceId),
        actor ?? "user",
        String(workspaceId),
        JSON.stringify({ tables: Object.keys(tables) }),
      ],
    );
    return {
      format: "penny-workspace-v3",
      version: 1,
      exportedAt: new Date().toISOString(),
      workspaceId: String(workspaceId),
      workspace: workspace ?? null,
      tables,
    };
  });
}

export interface WipePreview {
  workspaceId: string;
  totalRows: number;
  tables: Array<{ table: string; rows: number }>;
  kept: string[];
}

async function deleteOrder(client: SqlClient, tables: string[]): Promise<string[]> {
  const include = new Set(tables);
  const edges = await client.all<{ child: string; parent: string }>(
    `SELECT child.relname AS child, parent.relname AS parent
       FROM pg_constraint con
       JOIN pg_class child ON child.oid = con.conrelid
       JOIN pg_class parent ON parent.oid = con.confrelid
       JOIN pg_namespace n ON n.oid = child.relnamespace
      WHERE con.contype = 'f' AND n.nspname = 'public'
        AND child.relname = ANY($1) AND parent.relname = ANY($1)`,
    [tables],
  );
  const children = new Map<string, Set<string>>();
  for (const edge of edges) {
    const set = children.get(edge.parent) ?? new Set<string>();
    set.add(edge.child);
    children.set(edge.parent, set);
  }
  const order: string[] = [];
  const visiting = new Set<string>();
  const done = new Set<string>();
  const visit = (table: string) => {
    if (done.has(table)) return;
    if (visiting.has(table)) return;
    visiting.add(table);
    for (const child of children.get(table) ?? []) visit(child);
    visiting.delete(table);
    done.add(table);
    order.push(table);
  };
  for (const table of tables) visit(table);
  return order.filter((table) => include.has(table));
}

async function counts(
  client: SqlClient,
  tables: string[],
  workspaceId: string,
): Promise<Array<{ table: string; rows: number }>> {
  const result: Array<{ table: string; rows: number }> = [];
  for (const table of tables) {
    const row = await client.get<{ n: string }>(
      `SELECT count(*)::text AS n FROM ${quoteIdent(table)} WHERE workspace_id = $1`,
      [workspaceId],
    );
    result.push({ table, rows: Number(row?.n ?? 0) });
  }
  return result;
}

/** Preview exactly which rows a wipe would delete; no writes. */
export async function previewWorkspaceWipe(
  client: SqlClient,
  workspaceId: string | number | bigint,
): Promise<WipePreview> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const tables = (await workspaceTables(tx)).filter((table) => !WIPE_KEEP.has(table));
    const rows = await counts(tx, tables, String(workspaceId));
    return {
      workspaceId: String(workspaceId),
      totalRows: rows.reduce((sum, row) => sum + row.rows, 0),
      tables: rows.filter((row) => row.rows > 0),
      kept: [...WIPE_KEEP],
    };
  });
}

interface WipeResult extends WipePreview {
  deletedRows: number;
}

export type WipeOutcome =
  | { kind: "blocked" }
  | { kind: "preview"; preview: WipePreview }
  | { kind: "wiped"; result: WipeResult };

/**
 * Deletes the workspace's financial and operational data in FK order inside one RLS transaction.
 * The workspace, members, profiles and category seed stay so the app remains usable; credentials,
 * devices, tokens, settings and sync history are removed. `{ dryRun: true }` returns the preview and
 * the typed confirmation is required here, not only in the UI.
 */
export async function wipeWorkspaceData(
  client: SqlClient,
  workspaceId: string | number | bigint,
  input: unknown,
  options: { beforeDelete?: () => Promise<unknown> | unknown } = {},
): Promise<WipeOutcome> {
  const body =
    input && typeof input === "object" ? (input as { confirm?: unknown; dryRun?: unknown }) : null;
  if (body?.dryRun === true) {
    return { kind: "preview", preview: await previewWorkspaceWipe(client, workspaceId) };
  }
  const confirm = typeof body?.confirm === "string" ? body.confirm.trim().toLowerCase() : "";
  if (!WIPE_WORDS.has(confirm)) return { kind: "blocked" };
  // A throw here (e.g. the backup failed) stops the wipe before any row is deleted.
  await options.beforeDelete?.();
  const id = String(workspaceId);
  const result = await withWorkspace(client, workspaceId, async (tx) => {
    // A wipe is an explicit authorized deletion of the household's data; the append-only trigger
    // allows audit DELETE only when this transaction-local setting is on.
    await tx.query("SELECT set_config('app.audit_retention', 'on', true)");
    const tables = (await workspaceTables(tx)).filter((table) => !WIPE_KEEP.has(table));
    const order = await deleteOrder(tx, tables);
    const rows = await counts(tx, order, id);
    for (const table of order) {
      await tx.query(`DELETE FROM ${quoteIdent(table)} WHERE workspace_id = $1`, [id]);
    }
    const deleted = rows.reduce((sum, row) => sum + row.rows, 0);
    await tx.query(
      `INSERT INTO audit_log
         (workspace_id, actor, action, entity_type, entity_id, before_json, after_json)
       VALUES ($1, 'user', 'data.wipe', 'workspace', $2, $3, '{}'::jsonb)`,
      [id, id, JSON.stringify({ totalRows: deleted, tables: rows.filter((row) => row.rows > 0) })],
    );
    return {
      workspaceId: id,
      totalRows: deleted,
      deletedRows: deleted,
      tables: rows.filter((row) => row.rows > 0),
      kept: [...WIPE_KEEP],
    };
  });
  return { kind: "wiped", result };
}
