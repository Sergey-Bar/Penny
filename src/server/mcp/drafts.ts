import "server-only";

import { getDb } from "@/server/db";
import { writeAudit } from "@/server/audit/audit";
import { editTransactions } from "@/server/db/queries/transaction-edits";
import { createRule } from "@/server/db/queries/rules";
import { setTransactionTags } from "@/server/db/queries/transactions";
import {
  createManualTransaction,
  updateTransactionFields,
} from "@/server/db/queries/manual-transactions";
import { normalizeTag } from "@/lib/tags";

/**
 * Applying an approved MCP draft.
 *
 * A draft is a JSON record of one of the five allowed writes. Applying it calls the same query the
 * screen calls, then writes one audit row with `actor: "mcp"`, the before value and an undo
 * payload. Nothing here can delete, move money, change settings or touch credentials.
 */

export interface McpDraftRow {
  id: number;
  workspaceId: number;
  tool: string;
  args: Record<string, unknown>;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
  decidedAt: string | null;
  decidedBy: string | null;
  appliedAt: string | null;
  undo: unknown;
}

interface Row {
  id: number;
  workspace_id: number;
  tool: string;
  args_json: string;
  status: "pending" | "approved" | "rejected";
  created_at: string;
  decided_at: string | null;
  decided_by: string | null;
  applied_at: string | null;
  undo_json: string | null;
}

const rowOf = (row: Row): McpDraftRow => ({
  id: row.id,
  workspaceId: row.workspace_id,
  tool: row.tool,
  args: JSON.parse(row.args_json) as Record<string, unknown>,
  status: row.status,
  createdAt: row.created_at,
  decidedAt: row.decided_at,
  decidedBy: row.decided_by,
  appliedAt: row.applied_at,
  undo: row.undo_json ? (JSON.parse(row.undo_json) as unknown) : null,
});

export function createDraft(
  workspaceId: number,
  tool: string,
  args: Record<string, unknown>,
): McpDraftRow {
  const result = getDb()
    .prepare("INSERT INTO mcp_drafts (workspace_id, tool, args_json) VALUES (?, ?, ?)")
    .run(workspaceId, tool, JSON.stringify(args));
  return getDraft(workspaceId, Number(result.lastInsertRowid))!;
}

export function getDraft(workspaceId: number, id: number): McpDraftRow | null {
  const row = getDb()
    .prepare("SELECT * FROM mcp_drafts WHERE workspace_id = ? AND id = ?")
    .get(workspaceId, id) as Row | undefined;
  return row ? rowOf(row) : null;
}

export function listDrafts(workspaceId: number, status?: McpDraftRow["status"]): McpDraftRow[] {
  const db = getDb();
  const rows = status
    ? (db
        .prepare(
          "SELECT * FROM mcp_drafts WHERE workspace_id = ? AND status = ? ORDER BY created_at DESC, id DESC",
        )
        .all(workspaceId, status) as Row[])
    : (db
        .prepare(
          "SELECT * FROM mcp_drafts WHERE workspace_id = ? ORDER BY created_at DESC, id DESC",
        )
        .all(workspaceId) as Row[]);
  return rows.map(rowOf);
}

export function decideDraft(
  workspaceId: number,
  id: number,
  decision: "approved" | "rejected",
  by: string,
): McpDraftRow | null {
  const draft = getDraft(workspaceId, id);
  if (!draft || draft.status !== "pending") return null;
  getDb()
    .prepare(
      "UPDATE mcp_drafts SET status = ?, decided_at = datetime('now'), decided_by = ? WHERE workspace_id = ? AND id = ?",
    )
    .run(decision, by, workspaceId, id);
  writeAudit({
    workspaceId,
    actor: "mcp",
    action: `mcp.${decision}`,
    entityType: "mcp_drafts",
    entityId: id,
    after: { tool: draft.tool, args: draft.args },
  });
  return getDraft(workspaceId, id);
}

/** Apply an approved draft once. Applying twice is refused by the status check. */
export function applyDraft(
  workspaceId: number,
  id: number,
): { ok: true; draft: McpDraftRow } | { ok: false; error: string } {
  const draft = getDraft(workspaceId, id);
  if (!draft) return { ok: false, error: "draft not found" };
  if (draft.status !== "approved") return { ok: false, error: "draft is not approved" };
  if (draft.appliedAt) return { ok: false, error: "draft was already applied" };
  const db = getDb();
  const args = draft.args;
  let undo: unknown = null;
  try {
    db.transaction(() => {
      switch (draft.tool) {
        case "penny_set_category": {
          const transactionId = Number(args.transactionId);
          const previous = db
            .prepare("SELECT category_id FROM transactions WHERE workspace_id = ? AND id = ?")
            .get(workspaceId, transactionId) as { category_id: number | null } | undefined;
          if (!previous) throw new Error("transaction not found");
          editTransactions(db, workspaceId, {
            ids: [transactionId],
            categoryId: Number(args.categoryId),
          });
          undo = { transactionId, categoryId: previous.category_id };
          break;
        }
        case "penny_add_transaction": {
          const kind = args.kind === "income" ? "income" : "expense";
          const newId = createManualTransaction(
            db,
            workspaceId,
            {
              kind,
              date: String(args.date),
              amount: Math.abs(Number(args.amount)),
              description: String(args.description),
              account: args.accountId != null ? String(args.accountId) : "cash",
            },
            [],
          );
          undo = { transactionId: newId };
          break;
        }
        case "penny_create_rule": {
          const ruleId = createRule(workspaceId, {
            field: args.field === "merchant" ? "merchant" : "account",
            op: "contains",
            value: String(args.value),
            categoryId: Number(args.categoryId),
          });
          undo = { ruleId };
          break;
        }
        case "penny_add_note": {
          const transactionId = Number(args.transactionId);
          const previous = db
            .prepare("SELECT memo FROM transactions WHERE workspace_id = ? AND id = ?")
            .get(workspaceId, transactionId) as { memo: string | null } | undefined;
          if (!previous) throw new Error("transaction not found");
          updateTransactionFields(
            db,
            workspaceId,
            transactionId,
            { memo: String(args.note).slice(0, 500) },
            [],
          );
          undo = { transactionId, memo: previous.memo };
          break;
        }
        case "penny_add_tag": {
          const transactionId = Number(args.transactionId);
          const previous = db
            .prepare(
              "SELECT tag FROM transaction_tags WHERE workspace_id = ? AND transaction_id = ?",
            )
            .all(workspaceId, transactionId) as { tag: string }[];
          const tags = (args.tags as unknown[])
            .map((tag) => normalizeTag(tag))
            .filter((tag): tag is string => Boolean(tag));
          setTransactionTags(workspaceId, transactionId, [
            ...new Set([...previous.map((row) => row.tag), ...tags]),
          ]);
          undo = { transactionId, tags: previous.map((row) => row.tag) };
          break;
        }
        default:
          throw new Error("unknown tool");
      }
      db.prepare(
        "UPDATE mcp_drafts SET applied_at = datetime('now'), undo_json = ? WHERE workspace_id = ? AND id = ?",
      ).run(undo ? JSON.stringify(undo) : null, workspaceId, id);
    })();
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
  writeAudit({
    workspaceId,
    actor: "mcp",
    action: `mcp.${draft.tool}`,
    entityType: "mcp_drafts",
    entityId: id,
    after: { tool: draft.tool, args, undo },
  });
  return { ok: true, draft: getDraft(workspaceId, id)! };
}
