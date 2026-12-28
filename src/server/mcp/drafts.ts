import "server-only";

import {
  applyMcpDraft,
  createMcpDraft,
  decideMcpDraft,
  getMcpDraft,
  listMcpDrafts,
  type McpDraftRow,
} from "@penny/db";
import { requireV3Database } from "@/server/v3/db";

/**
 * Applying an approved MCP draft.
 *
 * A draft is a JSON record of one of the five allowed writes. Applying it calls the same query the
 * screen calls, then writes one audit row with `actor: "mcp"`, the before value and an undo
 * payload. Nothing here can delete, move money, change settings or touch credentials.
 */

export type { McpDraftRow };

export async function createDraft(
  workspaceId: number,
  tool: string,
  args: Record<string, unknown>,
): Promise<McpDraftRow> {
  return createMcpDraft(requireV3Database(), String(workspaceId), tool, args);
}

export async function getDraft(workspaceId: number, id: number): Promise<McpDraftRow | null> {
  return getMcpDraft(requireV3Database(), String(workspaceId), id);
}

export async function listDrafts(
  workspaceId: number,
  status?: McpDraftRow["status"],
): Promise<McpDraftRow[]> {
  return listMcpDrafts(requireV3Database(), String(workspaceId), status);
}

export async function decideDraft(
  workspaceId: number,
  id: number,
  decision: "approved" | "rejected",
  by: string,
): Promise<McpDraftRow | null> {
  return decideMcpDraft(requireV3Database(), String(workspaceId), id, decision, by);
}

/** Apply an approved draft once. Applying twice is refused by the status check. */
export async function applyDraft(
  workspaceId: number,
  id: number,
): Promise<{ ok: true; draft: McpDraftRow } | { ok: false; error: string }> {
  return applyMcpDraft(requireV3Database(), String(workspaceId), id);
}
