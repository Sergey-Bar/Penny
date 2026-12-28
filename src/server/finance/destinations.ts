import "server-only";

import { randomUUID } from "node:crypto";
import type { SqlClient } from "@penny/db";
import { writeAudit } from "@/server/audit/audit";
import { classifyFlow, type FlowType } from "@/lib/flows";
import { normalizeTag } from "@/lib/tags";

export interface TransferDestination {
  id: number;
  workspaceId: number;
  name: string;
  kind: string;
  tracked: boolean;
  assetId: number | null;
  archived: boolean;
  createdAt: string;
}

interface DestinationRow {
  id: number;
  workspaceId: number;
  name: string;
  kind: string;
  tracked: boolean;
  assetId: number | null;
  archived: boolean;
  createdAt: string;
}

const SELECT = `"id"::int AS "id", "workspace_id"::int AS "workspaceId", "name", "kind", "tracked",
  "asset_id"::int AS "assetId", "archived",
  to_char("created_at" AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "createdAt"`;

const toDestination = (row: DestinationRow): TransferDestination => ({
  ...row,
  id: Number(row.id),
  workspaceId: Number(row.workspaceId),
  assetId: row.assetId == null ? null : Number(row.assetId),
  tracked: row.tracked === true,
  archived: row.archived === true,
});

async function assertAsset(
  client: SqlClient,
  workspaceId: number,
  assetId: number | null,
): Promise<void> {
  if (assetId == null) return;
  const found = await client.get("SELECT 1 FROM assets WHERE id = $1 AND workspace_id = $2", [
    assetId,
    workspaceId,
  ]);
  if (!found) throw new Error("Unknown asset");
}

export async function listTransferDestinations(
  client: SqlClient,
  workspaceId: number,
): Promise<TransferDestination[]> {
  const rows = (await client.all(
    `SELECT ${SELECT} FROM transfer_destinations WHERE "workspace_id" = $1
       ORDER BY "archived", lower("name"), "id"`,
    [workspaceId],
  )) as DestinationRow[];
  return rows.map(toDestination);
}

export async function createTransferDestination(
  client: SqlClient,
  workspaceId: number,
  input: { name: string; kind?: string; tracked?: boolean; assetId?: number | null },
): Promise<number> {
  const name = input.name?.trim();
  if (!name || name.length > 80) throw new Error("Destination name is required");
  const kind = (input.kind ?? "person").trim().slice(0, 30) || "person";
  const tracked = input.tracked === true;
  const assetId = tracked ? (input.assetId ?? null) : null;
  await assertAsset(client, workspaceId, assetId);
  const { rows } = await client.query<{ id: number }>(
    `INSERT INTO transfer_destinations (workspace_id, name, kind, tracked, asset_id)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id::int AS id`,
    [workspaceId, name, kind, tracked, assetId],
  );
  const id = Number(rows[0].id);
  await writeAudit({
    workspaceId,
    actor: "user",
    action: "destination.create",
    entityType: "transfer_destinations",
    entityId: String(id),
    after: { name, kind, tracked, assetId },
  });
  return id;
}

export async function updateTransferDestination(
  client: SqlClient,
  workspaceId: number,
  id: number,
  input: {
    name?: string;
    kind?: string;
    tracked?: boolean;
    assetId?: number | null;
    archived?: boolean;
  },
): Promise<boolean> {
  const current = (await listTransferDestinations(client, workspaceId)).find((d) => d.id === id);
  if (!current) return false;
  const name = input.name !== undefined ? input.name.trim() : current.name;
  if (!name || name.length > 80) throw new Error("Destination name is required");
  const tracked = input.tracked ?? current.tracked;
  const assetId = tracked ? (input.assetId !== undefined ? input.assetId : current.assetId) : null;
  await assertAsset(client, workspaceId, assetId);
  const { rowCount } = await client.query(
    `UPDATE transfer_destinations
        SET name = $1, kind = $2, tracked = $3, asset_id = $4, archived = $5, updated_at = now()
      WHERE id = $6 AND workspace_id = $7`,
    [
      name,
      input.kind ?? current.kind,
      tracked,
      assetId,
      input.archived ?? current.archived,
      id,
      workspaceId,
    ],
  );
  if ((rowCount ?? 0) > 0)
    await writeAudit({
      workspaceId,
      actor: "user",
      action: "destination.update",
      entityType: "transfer_destinations",
      entityId: String(id),
      before: current,
      after: { ...current, name, tracked, assetId, archived: input.archived ?? current.archived },
    });
  return (rowCount ?? 0) > 0;
}

export async function deleteTransferDestination(
  client: SqlClient,
  workspaceId: number,
  id: number,
): Promise<boolean> {
  const current = (await listTransferDestinations(client, workspaceId)).find((d) => d.id === id);
  if (!current) return false;
  const used = await client.get(
    "SELECT 1 FROM transactions WHERE workspace_id = $1 AND destination_id = $2 LIMIT 1",
    [workspaceId, id],
  );
  if (used) {
    // Never orphan a marked row; archive instead.
    return updateTransferDestination(client, workspaceId, id, { archived: true });
  }
  const { rowCount } = await client.query(
    "DELETE FROM transfer_destinations WHERE id = $1 AND workspace_id = $2",
    [id, workspaceId],
  );
  if ((rowCount ?? 0) > 0)
    await writeAudit({
      workspaceId,
      actor: "user",
      action: "destination.delete",
      entityType: "transfer_destinations",
      entityId: String(id),
      before: current,
    });
  return (rowCount ?? 0) > 0;
}

interface TxnRow {
  id: number;
  chargedAmount: number;
  kind: "expense" | "income" | "transfer";
  flowType: FlowType;
  destinationId: number | null;
  categoryId: number | null;
  description: string;
  tags: string[];
}

async function loadTxn(client: SqlClient, workspaceId: number, id: number): Promise<TxnRow | null> {
  const row = (await client.get(
    `SELECT id::int AS id, charged_amount::float8 AS "chargedAmount", kind, flow_type AS "flowType",
            destination_id::int AS "destinationId", category_id::int AS "categoryId", description
       FROM transactions WHERE id = $1 AND workspace_id = $2`,
    [id, workspaceId],
  )) as Omit<TxnRow, "tags"> | undefined;
  if (!row) return null;
  const tags = (
    await client.all<{ tag: string }>(
      "SELECT tag FROM transaction_tags WHERE workspace_id = $1 AND transaction_id = $2 ORDER BY tag",
      [workspaceId, id],
    )
  ).map((t) => t.tag);
  return { ...row, id: Number(row.id), chargedAmount: Number(row.chargedAmount), tags };
}

function planMark(
  txn: TxnRow,
  destination: TransferDestination | null,
): { flowType: FlowType; kind: TxnRow["kind"]; addTag: string | null; removeTag: string | null } {
  if (!destination) {
    const kind = txn.kind === "transfer" ? ("expense" as const) : txn.kind;
    return {
      flowType: classifyFlow({ kind, chargedAmount: txn.chargedAmount }),
      kind,
      addTag: null,
      removeTag: txn.tags.find((tag) => tag.startsWith("dest:")) ?? null,
    };
  }
  const destTag = normalizeTag(`dest:${destination.name}`);
  if (destination.tracked)
    return { flowType: "transfer_external", kind: "transfer", addTag: null, removeTag: null };
  // Untracked recipient (parent support, contractor): a real expense with a recipient tag.
  return {
    flowType: txn.flowType === "transfer_external" ? "expense" : txn.flowType,
    kind: txn.kind === "transfer" ? "expense" : txn.kind,
    addTag: destTag,
    removeTag: null,
  };
}

/** Preview before/after without writing; used by the confirmation sheet. */
export async function previewTransactionDestination(
  client: SqlClient,
  workspaceId: number,
  transactionId: number,
  destinationId: number | null,
) {
  const txn = await loadTxn(client, workspaceId, transactionId);
  if (!txn) throw new Error("Unknown transaction");
  const destination =
    destinationId == null
      ? null
      : ((await listTransferDestinations(client, workspaceId)).find(
          (d) => d.id === destinationId,
        ) ?? null);
  if (destinationId != null && !destination) throw new Error("Unknown destination");
  const planned = planMark(txn, destination);
  return {
    transactionId,
    destinationId,
    before: {
      flowType: txn.flowType,
      kind: txn.kind,
      destinationId: txn.destinationId,
      tags: txn.tags,
    },
    after: {
      flowType: planned.flowType,
      kind: planned.kind,
      destinationId,
      countedInSpending: !destination?.tracked,
      removedFromBudget: destination?.tracked === true,
      tags: destination?.tracked
        ? txn.tags
        : [
            ...txn.tags.filter((x) => !x.startsWith("dest:")),
            ...(planned.addTag ? [planned.addTag] : []),
          ],
    },
  };
}

interface UndoRow {
  id: number;
  flowType: FlowType;
  kind: string;
  destinationId: number | null;
  tags: string[];
}

/** Marks or unmarks a recipient explicitly (never automatic) and records an undo token. */
export async function markTransactionDestination(
  client: SqlClient,
  workspaceId: number,
  transactionId: number,
  destinationId: number | null,
): Promise<{
  undoToken: string;
  preview: Awaited<ReturnType<typeof previewTransactionDestination>>;
}> {
  const preview = await previewTransactionDestination(
    client,
    workspaceId,
    transactionId,
    destinationId,
  );
  const txn = (await loadTxn(client, workspaceId, transactionId))!;
  const destination =
    destinationId == null
      ? null
      : ((await listTransferDestinations(client, workspaceId)).find(
          (d) => d.id === destinationId,
        ) ?? null);
  const planned = planMark(txn, destination);
  const undoToken = randomUUID();
  let assetEffect: { assetId: number; before: number; after: number } | null = null;
  if (destination?.tracked && destination.assetId != null) {
    const asset = await client.get<{ value: number }>(
      "SELECT manual_value::float8 AS value FROM assets WHERE id = $1 AND workspace_id = $2",
      [destination.assetId, workspaceId],
    );
    if (asset) {
      const before = Number(asset.value) || 0;
      const delta = -txn.chargedAmount;
      assetEffect = { assetId: destination.assetId, before, after: Math.max(0, before + delta) };
    }
  }
  await client.transaction(async (tx) => {
    await tx.query(
      "INSERT INTO reconcile_undo (token, workspace_id, before_json) VALUES ($1, $2, $3)",
      [
        undoToken,
        workspaceId,
        JSON.stringify({
          kind: "destination",
          rows: [
            {
              id: txn.id,
              flowType: txn.flowType,
              kind: txn.kind,
              destinationId: txn.destinationId,
              tags: txn.tags,
            } satisfies UndoRow,
          ],
          assetEffect,
        }),
      ],
    );
    await tx.query(
      `UPDATE transactions
          SET destination_id = $1, flow_type = $2, kind = $3, updated_at = now()
        WHERE id = $4 AND workspace_id = $5`,
      [destinationId, planned.flowType, planned.kind, transactionId, workspaceId],
    );
    if (!destination?.tracked) {
      await tx.query(
        "DELETE FROM transaction_tags WHERE workspace_id = $1 AND transaction_id = $2 AND tag LIKE $3",
        [workspaceId, transactionId, "dest:%"],
      );
      if (planned.addTag)
        await tx.query(
          "INSERT INTO transaction_tags (workspace_id, transaction_id, tag) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING",
          [workspaceId, transactionId, planned.addTag],
        );
    }
    if (assetEffect)
      await tx.query("UPDATE assets SET manual_value = $1 WHERE id = $2 AND workspace_id = $3", [
        assetEffect.after,
        assetEffect.assetId,
        workspaceId,
      ]);
  });
  await writeAudit({
    workspaceId,
    actor: "user",
    action: "transaction.destination",
    entityType: "transactions",
    entityId: String(transactionId),
    before: preview.before,
    after: preview.after,
  });
  return { undoToken, preview };
}

/** Restores the transaction and tracked asset to their exact state before the manual mark. */
export async function undoTransactionDestination(
  client: SqlClient,
  workspaceId: number,
  token: string,
): Promise<void> {
  await client.transaction(async (tx) => {
    const entry = await tx.get<{ before_json: string | Record<string, unknown> }>(
      `SELECT before_json FROM reconcile_undo WHERE token = $1 AND workspace_id = $2
         AND created_at >= now() - interval '1 day'`,
      [token, workspaceId],
    );
    if (!entry) throw new Error("Undo expired or already used");
    const parsed = (
      typeof entry.before_json === "string" ? JSON.parse(entry.before_json) : entry.before_json
    ) as {
      kind?: string;
      rows?: UndoRow[];
      assetEffect?: { assetId: number; before: number; after: number } | null;
    };
    if (parsed.kind !== "destination" || !parsed.rows?.[0]) throw new Error("Unknown undo token");
    const row = parsed.rows[0];
    await tx.query(
      `UPDATE transactions SET flow_type = $1, kind = $2, destination_id = $3, updated_at = now()
        WHERE id = $4 AND workspace_id = $5`,
      [row.flowType, row.kind, row.destinationId, row.id, workspaceId],
    );
    await tx.query("DELETE FROM transaction_tags WHERE workspace_id = $1 AND transaction_id = $2", [
      workspaceId,
      row.id,
    ]);
    for (const tag of row.tags)
      await tx.query(
        "INSERT INTO transaction_tags (workspace_id, transaction_id, tag) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING",
        [workspaceId, row.id, tag],
      );
    if (parsed.assetEffect)
      await tx.query("UPDATE assets SET manual_value = $1 WHERE id = $2 AND workspace_id = $3", [
        parsed.assetEffect.before,
        parsed.assetEffect.assetId,
        workspaceId,
      ]);
    await tx.query("DELETE FROM reconcile_undo WHERE token = $1", [token]);
  });
  await writeAudit({
    workspaceId,
    actor: "user",
    action: "transaction.destination.undo",
    entityType: "reconcile_undo",
    entityId: token,
  });
}
