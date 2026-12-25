import "server-only";

import { randomUUID } from "node:crypto";
import { getDb } from "@/server/db";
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
  tracked: number;
  assetId: number | null;
  archived: number;
  createdAt: string;
}

const SELECT = `id, workspace_id AS workspaceId, name, kind, tracked, asset_id AS assetId,
  archived, created_at AS createdAt`;

const toDestination = (row: DestinationRow): TransferDestination => ({
  ...row,
  tracked: row.tracked === 1,
  archived: row.archived === 1,
});

function assertAsset(workspaceId: number, assetId: number | null): void {
  if (assetId == null) return;
  const found = getDb()
    .prepare("SELECT 1 FROM assets WHERE id = ? AND workspace_id = ?")
    .get(assetId, workspaceId);
  if (!found) throw new Error("Unknown asset");
}

export function listTransferDestinations(workspaceId: number): TransferDestination[] {
  return (
    getDb()
      .prepare(
        `SELECT ${SELECT} FROM transfer_destinations WHERE workspace_id = ? ORDER BY archived, name COLLATE NOCASE, id`,
      )
      .all(workspaceId) as DestinationRow[]
  ).map(toDestination);
}

export function createTransferDestination(
  workspaceId: number,
  input: { name: string; kind?: string; tracked?: boolean; assetId?: number | null },
): number {
  const name = input.name?.trim();
  if (!name || name.length > 80) throw new Error("Destination name is required");
  const kind = (input.kind ?? "person").trim().slice(0, 30) || "person";
  const tracked = input.tracked === true;
  const assetId = tracked ? (input.assetId ?? null) : null;
  assertAsset(workspaceId, assetId);
  const id = getDb()
    .prepare(
      `INSERT INTO transfer_destinations (workspace_id, name, kind, tracked, asset_id)
       VALUES (?, ?, ?, ?, ?)`,
    )
    .run(workspaceId, name, kind, tracked ? 1 : 0, assetId).lastInsertRowid as number;
  writeAudit({
    workspaceId,
    actor: "user",
    action: "destination.create",
    entityType: "transfer_destinations",
    entityId: String(id),
    after: { name, kind, tracked, assetId },
  });
  return id;
}

export function updateTransferDestination(
  workspaceId: number,
  id: number,
  input: {
    name?: string;
    kind?: string;
    tracked?: boolean;
    assetId?: number | null;
    archived?: boolean;
  },
): boolean {
  const current = listTransferDestinations(workspaceId).find((d) => d.id === id);
  if (!current) return false;
  const name = input.name !== undefined ? input.name.trim() : current.name;
  if (!name || name.length > 80) throw new Error("Destination name is required");
  const tracked = input.tracked ?? current.tracked;
  const assetId = tracked ? (input.assetId !== undefined ? input.assetId : current.assetId) : null;
  assertAsset(workspaceId, assetId);
  const changed = getDb()
    .prepare(
      `UPDATE transfer_destinations
          SET name = ?, kind = ?, tracked = ?, asset_id = ?, archived = ?, updated_at = datetime('now')
        WHERE id = ? AND workspace_id = ?`,
    )
    .run(
      name,
      input.kind ?? current.kind,
      tracked ? 1 : 0,
      assetId,
      (input.archived ?? current.archived) ? 1 : 0,
      id,
      workspaceId,
    ).changes;
  if (changed > 0)
    writeAudit({
      workspaceId,
      actor: "user",
      action: "destination.update",
      entityType: "transfer_destinations",
      entityId: String(id),
      before: current,
      after: { ...current, name, tracked, assetId, archived: input.archived ?? current.archived },
    });
  return changed > 0;
}

export function deleteTransferDestination(workspaceId: number, id: number): boolean {
  const current = listTransferDestinations(workspaceId).find((d) => d.id === id);
  if (!current) return false;
  const used = getDb()
    .prepare("SELECT 1 FROM transactions WHERE workspace_id = ? AND destination_id = ? LIMIT 1")
    .get(workspaceId, id);
  if (used) {
    // Never orphan a marked row; archive instead.
    return updateTransferDestination(workspaceId, id, { archived: true });
  }
  const changed = getDb()
    .prepare("DELETE FROM transfer_destinations WHERE id = ? AND workspace_id = ?")
    .run(id, workspaceId).changes;
  if (changed > 0)
    writeAudit({
      workspaceId,
      actor: "user",
      action: "destination.delete",
      entityType: "transfer_destinations",
      entityId: String(id),
      before: current,
    });
  return changed > 0;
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

function loadTxn(workspaceId: number, id: number): TxnRow | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT id, charged_amount AS chargedAmount, kind, flow_type AS flowType,
              destination_id AS destinationId, category_id AS categoryId, description
         FROM transactions WHERE id = ? AND workspace_id = ?`,
    )
    .get(id, workspaceId) as Omit<TxnRow, "tags"> | undefined;
  if (!row) return null;
  const tags = (
    db
      .prepare(
        "SELECT tag FROM transaction_tags WHERE workspace_id = ? AND transaction_id = ? ORDER BY tag",
      )
      .all(workspaceId, id) as { tag: string }[]
  ).map((t) => t.tag);
  return { ...row, tags };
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
export function previewTransactionDestination(
  workspaceId: number,
  transactionId: number,
  destinationId: number | null,
) {
  const txn = loadTxn(workspaceId, transactionId);
  if (!txn) throw new Error("Unknown transaction");
  const destination =
    destinationId == null
      ? null
      : (listTransferDestinations(workspaceId).find((d) => d.id === destinationId) ?? null);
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

interface AssetEffect {
  assetId: number;
  before: number;
  after: number;
}

/** Marks or unmarks a recipient explicitly (never automatic) and records an undo token. */
export function markTransactionDestination(
  workspaceId: number,
  transactionId: number,
  destinationId: number | null,
): { undoToken: string; preview: ReturnType<typeof previewTransactionDestination> } {
  const preview = previewTransactionDestination(workspaceId, transactionId, destinationId);
  const txn = loadTxn(workspaceId, transactionId)!;
  const destination =
    destinationId == null
      ? null
      : (listTransferDestinations(workspaceId).find((d) => d.id === destinationId) ?? null);
  const planned = planMark(txn, destination);
  const db = getDb();
  const undoToken = randomUUID();
  // Marking the same recipient again changes nothing; moving or clearing a mark takes the amount
  // back out of the asset it was added to.
  const assetEffects: AssetEffect[] = [];
  if (txn.destinationId !== destinationId) {
    const previous = listTransferDestinations(workspaceId).find((d) => d.id === txn.destinationId);
    const deltas = new Map<number, number>();
    const add = (d: TransferDestination | null | undefined, delta: number) => {
      if (d?.tracked && d.assetId != null)
        deltas.set(d.assetId, (deltas.get(d.assetId) ?? 0) + delta);
    };
    if (txn.flowType === "transfer_external") add(previous, txn.chargedAmount);
    add(destination, -txn.chargedAmount);
    for (const [assetId, delta] of deltas) {
      const asset = db
        .prepare("SELECT manual_value AS value FROM assets WHERE id = ? AND workspace_id = ?")
        .get(assetId, workspaceId) as { value: number } | undefined;
      if (!asset) continue;
      const before = Number(asset.value) || 0;
      assetEffects.push({ assetId, before, after: Math.max(0, before + delta) });
    }
  }
  db.transaction(() => {
    db.prepare(
      `INSERT INTO reconcile_undo (token, workspace_id, before_json) VALUES (?, ?, ?)`,
    ).run(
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
        assetEffects,
      }),
    );
    db.prepare(
      `UPDATE transactions
          SET destination_id = ?, flow_type = ?, kind = ?, updated_at = datetime('now')
        WHERE id = ? AND workspace_id = ?`,
    ).run(destinationId, planned.flowType, planned.kind, transactionId, workspaceId);
    if (!destination?.tracked) {
      db.prepare(
        "DELETE FROM transaction_tags WHERE workspace_id = ? AND transaction_id = ? AND tag LIKE 'dest:%'",
      ).run(workspaceId, transactionId);
      if (planned.addTag)
        db.prepare(
          "INSERT OR IGNORE INTO transaction_tags (workspace_id, transaction_id, tag) VALUES (?, ?, ?)",
        ).run(workspaceId, transactionId, planned.addTag);
    }
    for (const effect of assetEffects)
      db.prepare("UPDATE assets SET manual_value = ? WHERE id = ? AND workspace_id = ?").run(
        effect.after,
        effect.assetId,
        workspaceId,
      );
  })();
  writeAudit({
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
export function undoTransactionDestination(workspaceId: number, token: string): void {
  const db = getDb();
  db.transaction(() => {
    const entry = db
      .prepare(
        `SELECT before_json FROM reconcile_undo WHERE token = ? AND workspace_id = ?
           AND created_at >= datetime('now', '-1 day')`,
      )
      .get(token, workspaceId) as { before_json: string } | undefined;
    if (!entry) throw new Error("Undo expired or already used");
    const parsed = JSON.parse(entry.before_json) as {
      kind?: string;
      rows?: UndoRow[];
      assetEffects?: AssetEffect[];
    };
    if (parsed.kind !== "destination" || !parsed.rows?.[0]) throw new Error("Unknown undo token");
    const row = parsed.rows[0];
    db.prepare(
      `UPDATE transactions SET flow_type = ?, kind = ?, destination_id = ?, updated_at = datetime('now')
        WHERE id = ? AND workspace_id = ?`,
    ).run(row.flowType, row.kind, row.destinationId, row.id, workspaceId);
    db.prepare("DELETE FROM transaction_tags WHERE workspace_id = ? AND transaction_id = ?").run(
      workspaceId,
      row.id,
    );
    for (const tag of row.tags)
      db.prepare(
        "INSERT OR IGNORE INTO transaction_tags (workspace_id, transaction_id, tag) VALUES (?, ?, ?)",
      ).run(workspaceId, row.id, tag);
    for (const effect of parsed.assetEffects ?? [])
      db.prepare("UPDATE assets SET manual_value = ? WHERE id = ? AND workspace_id = ?").run(
        effect.before,
        effect.assetId,
        workspaceId,
      );
    db.prepare("DELETE FROM reconcile_undo WHERE token = ?").run(token);
  })();
  writeAudit({
    workspaceId,
    actor: "user",
    action: "transaction.destination.undo",
    entityType: "reconcile_undo",
    entityId: token,
  });
}
