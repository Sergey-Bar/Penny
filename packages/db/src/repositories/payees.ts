import { withWorkspace, type SqlClient } from "../client";

export interface Payee {
  id: number;
  name: string;
  defaultCategoryId: number | null;
  defaultKind: "expense" | "income" | "transfer" | null;
  createdAt: string;
}

export interface PayeeMergePreview {
  source: Payee;
  target: Payee;
  aliases: string[];
  transactions: number;
}

export interface PayeeReportRow {
  payeeId: number;
  name: string;
  transactions: number;
  spend: number;
}

export class PayeeError extends Error {
  constructor(readonly code: "invalid" | "not-found") {
    super(code === "not-found" ? "Payee not found" : "Invalid payee request");
    this.name = "PayeeError";
  }
}

const COLUMNS = `id::text AS id, name, default_category_id::text AS default_category_id,
  default_kind, created_at::text AS created_at`;

type Row = {
  id: string;
  name: string;
  default_category_id: string | null;
  default_kind: Payee["defaultKind"];
  created_at: string;
};

const payeeOf = (row: Row): Payee => ({
  id: Number(row.id),
  name: row.name,
  defaultCategoryId: row.default_category_id == null ? null : Number(row.default_category_id),
  defaultKind: row.default_kind,
  createdAt: row.created_at,
});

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
     VALUES ($1, 'user', $2, 'payees', $3, $4, $5)`,
    [
      workspaceId,
      action,
      String(entityId),
      before == null ? null : JSON.stringify(before),
      after == null ? null : JSON.stringify(after),
    ],
  );
}

export async function listPayees(client: SqlClient, workspaceId: string): Promise<Payee[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<Row>(
      `SELECT ${COLUMNS} FROM payees WHERE workspace_id = $1 ORDER BY LOWER(name)`,
      [workspaceId],
    );
    return rows.map(payeeOf);
  });
}

async function getPayee(tx: SqlClient, workspaceId: string, id: number): Promise<Payee | null> {
  const row = await tx.get<Row>(
    `SELECT ${COLUMNS} FROM payees WHERE workspace_id = $1 AND id = $2`,
    [workspaceId, id],
  );
  return row ? payeeOf(row) : null;
}

async function createInTx(
  tx: SqlClient,
  workspaceId: string,
  name: string,
  options: { defaultCategoryId?: number | null; defaultKind?: Payee["defaultKind"] } = {},
): Promise<Payee> {
  const clean = name.trim();
  if (!clean) throw new PayeeError("invalid");
  const row = await tx.get<Row>(
    `INSERT INTO payees (workspace_id, name, default_category_id, default_kind)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (workspace_id, name) DO UPDATE SET
       default_category_id = COALESCE(excluded.default_category_id, payees.default_category_id),
       default_kind = COALESCE(excluded.default_kind, payees.default_kind),
       updated_at = now()
     RETURNING ${COLUMNS}`,
    [workspaceId, clean, options.defaultCategoryId ?? null, options.defaultKind ?? null],
  );
  if (!row) throw new PayeeError("invalid");
  return payeeOf(row);
}

export async function createPayee(
  client: SqlClient,
  workspaceId: string,
  name: string,
  options: { defaultCategoryId?: number | null; defaultKind?: Payee["defaultKind"] } = {},
): Promise<Payee> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const payee = await createInTx(tx, workspaceId, name, options);
    await audit(tx, workspaceId, "payee.create", payee.id, null, payee);
    return payee;
  });
}

export async function addPayeeAlias(
  client: SqlClient,
  workspaceId: string,
  payeeId: number,
  rawPattern: string,
  sourceKey?: string | null,
): Promise<boolean> {
  const pattern = rawPattern.trim();
  if (!pattern) throw new PayeeError("invalid");
  return withWorkspace(client, workspaceId, async (tx) => {
    const exists = await tx.get<{ id: string }>(
      "SELECT id FROM payees WHERE workspace_id = $1 AND id = $2",
      [workspaceId, payeeId],
    );
    if (!exists) throw new PayeeError("not-found");
    const result = await tx.query(
      `INSERT INTO payee_aliases (workspace_id, payee_id, source_key, raw_pattern)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (workspace_id, payee_id, raw_pattern) DO NOTHING`,
      [workspaceId, payeeId, sourceKey ?? null, pattern],
    );
    if ((result.rowCount ?? 0) > 0)
      await audit(tx, workspaceId, "payee.alias", payeeId, null, { pattern, sourceKey });
    return (result.rowCount ?? 0) > 0;
  });
}

export async function assignPayee(
  client: SqlClient,
  workspaceId: string,
  transactionId: number,
  payeeId: number | null,
): Promise<boolean> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const before = await tx.get<{ payee_id: string | null }>(
      "SELECT payee_id::text AS payee_id FROM transactions WHERE workspace_id = $1 AND id = $2",
      [workspaceId, transactionId],
    );
    if (!before) return false;
    await tx.query(
      "UPDATE transactions SET payee_id = $3, updated_at = now() WHERE workspace_id = $1 AND id = $2",
      [workspaceId, transactionId, payeeId],
    );
    await audit(tx, workspaceId, "payee.assign", transactionId, before, { payeeId });
    return true;
  });
}

export async function previewPayeeMerge(
  client: SqlClient,
  workspaceId: string,
  sourceId: number,
  targetId: number,
): Promise<PayeeMergePreview | null> {
  if (sourceId === targetId) return null;
  return withWorkspace(client, workspaceId, async (tx) => {
    const source = await getPayee(tx, workspaceId, sourceId);
    const target = await getPayee(tx, workspaceId, targetId);
    if (!source || !target) return null;
    const aliases = await tx.all<{ raw: string }>(
      "SELECT raw_pattern AS raw FROM payee_aliases WHERE workspace_id = $1 AND payee_id = $2",
      [workspaceId, sourceId],
    );
    const count = await tx.get<{ count: string }>(
      "SELECT COUNT(*)::text AS count FROM transactions WHERE workspace_id = $1 AND payee_id = $2",
      [workspaceId, sourceId],
    );
    return {
      source,
      target,
      aliases: aliases.map((row) => row.raw),
      transactions: Number(count?.count ?? 0),
    };
  });
}

export async function mergePayees(
  client: SqlClient,
  workspaceId: string,
  sourceId: number,
  targetId: number,
): Promise<{ aliases: number; transactions: number } | null> {
  if (sourceId === targetId) return null;
  return withWorkspace(client, workspaceId, async (tx) => {
    const source = await getPayee(tx, workspaceId, sourceId);
    const target = await getPayee(tx, workspaceId, targetId);
    if (!source || !target) return null;
    const aliasResult = await tx.query(
      `INSERT INTO payee_aliases (workspace_id, payee_id, source_key, raw_pattern)
       SELECT workspace_id, $2, source_key, raw_pattern FROM payee_aliases
       WHERE workspace_id = $1 AND payee_id = $3
       ON CONFLICT (workspace_id, payee_id, raw_pattern) DO NOTHING`,
      [workspaceId, targetId, sourceId],
    );
    const txnResult = await tx.query(
      "UPDATE transactions SET payee_id = $3 WHERE workspace_id = $1 AND payee_id = $2",
      [workspaceId, sourceId, targetId],
    );
    await tx.query("DELETE FROM payee_aliases WHERE workspace_id = $1 AND payee_id = $2", [
      workspaceId,
      sourceId,
    ]);
    await tx.query("DELETE FROM payees WHERE workspace_id = $1 AND id = $2", [
      workspaceId,
      sourceId,
    ]);
    const moved = {
      aliases: aliasResult.rowCount ?? 0,
      transactions: txnResult.rowCount ?? 0,
    };
    await audit(tx, workspaceId, "payee.merge", sourceId, source, { ...moved, targetId });
    return moved;
  });
}

/** Lazy backfill: one payee per merchant key, only for rows that still have none. */
export async function backfillPayees(
  client: SqlClient,
  workspaceId: string,
): Promise<{ created: number; assigned: number }> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{ key: string }>(
      `SELECT merchant_key AS key FROM transactions
        WHERE workspace_id = $1 AND payee_id IS NULL AND merchant_key IS NOT NULL AND merchant_key <> ''
        GROUP BY merchant_key`,
      [workspaceId],
    );
    let created = 0;
    let assigned = 0;
    for (const row of rows) {
      const existing = await tx.get<{ id: string }>(
        "SELECT id FROM payees WHERE workspace_id = $1 AND LOWER(name) = LOWER($2)",
        [workspaceId, row.key],
      );
      const payeeId = existing
        ? Number(existing.id)
        : (await createInTx(tx, workspaceId, row.key)).id;
      if (!existing) created++;
      const assignedRows = await tx.query(
        `UPDATE transactions SET payee_id = $3
          WHERE workspace_id = $1 AND payee_id IS NULL AND merchant_key = $2`,
        [workspaceId, row.key, payeeId],
      );
      assigned += assignedRows.rowCount ?? 0;
    }
    if (created > 0 || assigned > 0)
      await audit(tx, workspaceId, "payee.backfill", "batch", null, { created, assigned });
    return { created, assigned };
  });
}

export async function payeeReport(
  client: SqlClient,
  workspaceId: string,
  from: string,
  to: string,
): Promise<PayeeReportRow[]> {
  return withWorkspace(client, workspaceId, async (tx) => {
    const rows = await tx.all<{
      payeeId: string;
      name: string;
      transactions: string;
      spend: string;
    }>(
      `SELECT p.id::text AS "payeeId", p.name, COUNT(t.id)::text AS transactions,
              ROUND(COALESCE(SUM(-t.personal_amount), 0), 2)::text AS spend
         FROM payees p
         LEFT JOIN transactions t ON t.payee_id = p.id AND t.workspace_id = p.workspace_id
           AND t.date >= $1::date AND t.date <= $2::date AND t.status = 'completed'
           AND NOT t.is_excluded AND t.deleted_at IS NULL AND t.kind = 'expense'
        WHERE p.workspace_id = $3
        GROUP BY p.id, p.name ORDER BY spend DESC, LOWER(p.name)`,
      [from, to, workspaceId],
    );
    return rows.map((row) => ({
      payeeId: Number(row.payeeId),
      name: row.name,
      transactions: Number(row.transactions),
      spend: Number(row.spend),
    }));
  });
}
