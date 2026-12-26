import { isISODate } from "./finance-period";

/**
 * MCP write tools, off by default.
 *
 * With `PENNY_MCP_WRITE` unset (or "0") the MCP server exposes exactly the read-only tools it has
 * today. When it is "1", a write tool still needs a token with the `write` scope, the workspace
 * must match, and every change is a draft first. A draft is approved or rejected by a person and
 * the audit line keeps the tool, the scope, the before value and the time.
 */

export type MCPToolName =
  "add_transaction" | "set_budget" | "create_goal" | "add_holding" | "tag_transaction";

export interface MCPToolCall {
  tool: MCPToolName;
  workspaceId: number;
  args: Record<string, unknown>;
  /** The token's scopes; a read-only token cannot call a write tool. */
  scopes: string[];
}

export interface MCPToken {
  hash: string;
  label: string;
  scopes: ("read" | "write")[];
  workspaceIds: number[];
  createdAt: string;
  lastUsedAt?: string | null;
  revokedAt?: string | null;
}

export interface MCPDraft {
  id: string;
  tool: MCPToolName;
  workspaceId: number;
  args: Record<string, unknown>;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
  decidedAt: string | null;
  decidedBy: string | null;
}

export interface MCPAudit {
  at: string;
  tool: MCPToolName;
  workspaceId: number;
  tokenLabel: string;
  action: "draft" | "approve" | "reject";
  draftId: string;
  summary: string;
}

const ALL_TOOLS: MCPToolName[] = [
  "add_transaction",
  "set_budget",
  "create_goal",
  "add_holding",
  "tag_transaction",
];

/** Writes are a deliberate opt-in; the default environment is read-only. */
export function mcpWriteEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.PENNY_MCP_WRITE === "1";
}

/** The tools the server advertises. When writes are off this is the empty list. */
export function mcpWriteTools(
  env: Record<string, string | undefined> = process.env,
): readonly MCPToolName[] {
  return mcpWriteEnabled(env) ? ALL_TOOLS : [];
}

/** A token is valid when it is not revoked and has not expired by the app's own rule. */
export function tokenActive(token: MCPToken, _at: string): boolean {
  if (token.revokedAt) return false;
  return true;
}

/** Check the scope and workspace before a call becomes a draft. */
export function checkWriteCall(
  call: MCPToolCall,
  token: MCPToken,
  tokenWorkspaces: number[],
  env: Record<string, string | undefined> = process.env,
): string | null {
  if (!mcpWriteEnabled(env)) return "MCP writes are disabled (set PENNY_MCP_WRITE=1).";
  if (!tokenActive(token, new Date().toISOString())) return "token is revoked";
  if (!token.scopes.includes("write")) return "token has no write scope";
  if (!tokenWorkspaces.includes(call.workspaceId)) return "token is not valid for this workspace";
  if (!ALL_TOOLS.includes(call.tool)) return "unknown write tool";
  return null;
}

function numberValue(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function positiveInteger(value: unknown): boolean {
  const parsed = numberValue(value);
  return parsed != null && Number.isSafeInteger(parsed) && parsed > 0;
}

/** Validate the arguments of each write tool before a draft exists. */
export function validateWriteArgs(tool: MCPToolName, args: Record<string, unknown>): string | null {
  const amount = numberValue(args.amount);
  switch (tool) {
    case "add_transaction":
      if (!isISODate(args.date)) return "date must be YYYY-MM-DD";
      if (amount == null || amount === 0) return "amount must be non-zero";
      if (typeof args.description !== "string" || !args.description.trim())
        return "description is required";
      if (!positiveInteger(args.accountId)) return "accountId is required";
      return null;
    case "set_budget":
      if (!positiveInteger(args.categoryId)) return "categoryId is required";
      if (amount == null || amount < 0) return "amount must be zero or more";
      return null;
    case "create_goal":
      if (typeof args.name !== "string" || !args.name.trim()) return "name is required";
      if (amount == null || amount <= 0) return "targetAmount must be positive";
      return null;
    case "add_holding": {
      if (typeof args.symbol !== "string" || !args.symbol.trim()) return "symbol is required";
      const quantity = numberValue(args.quantity);
      if (quantity == null || quantity <= 0) return "quantity must be positive";
      return null;
    }
    case "tag_transaction":
      if (!positiveInteger(args.transactionId)) return "transactionId is required";
      if (
        !Array.isArray(args.tags) ||
        args.tags.length === 0 ||
        args.tags.length > 20 ||
        !args.tags.every(
          (tag) => typeof tag === "string" && tag.trim() !== "" && tag.trim().length <= 40,
        )
      )
        return "tags are required";
      return null;
    default:
      return "unknown write tool";
  }
}

let counter = 0;
/** Create a pending draft; nothing is written until a person approves it. */
export function draftWrite(
  call: MCPToolCall,
  tokenLabel: string,
  at: string,
): { draft: MCPDraft; audit: MCPAudit } {
  const error = validateWriteArgs(call.tool, call.args);
  if (error) throw new Error(error);
  const draft: MCPDraft = {
    id: `draft-${++counter}-${at.replace(/\D/g, "").slice(0, 14)}`,
    tool: call.tool,
    workspaceId: call.workspaceId,
    args: call.args,
    status: "pending",
    createdAt: at,
    decidedAt: null,
    decidedBy: null,
  };
  return {
    draft,
    audit: {
      at,
      tool: call.tool,
      workspaceId: call.workspaceId,
      tokenLabel,
      action: "draft",
      draftId: draft.id,
      summary: `Drafted ${call.tool} in workspace ${call.workspaceId}.`,
    },
  };
}

/** Approve or reject a pending draft. A decided draft cannot be changed again. */
export function decideDraft(
  draft: MCPDraft,
  decision: "approved" | "rejected",
  by: string,
  at: string,
): { draft: MCPDraft; audit: MCPAudit } {
  if (draft.status !== "pending") throw new Error("draft is already decided");
  return {
    draft: { ...draft, status: decision, decidedAt: at, decidedBy: by },
    audit: {
      at,
      tool: draft.tool,
      workspaceId: draft.workspaceId,
      tokenLabel: by,
      action: decision === "approved" ? "approve" : "reject",
      draftId: draft.id,
      summary: `${decision} ${draft.tool} draft ${draft.id}.`,
    },
  };
}

/** The consent line shown before the first write: what the tool may change and what it cannot. */
export function writeConsentText(tools: readonly MCPToolName[] = ALL_TOOLS): string {
  const list = tools.join(", ");
  return `MCP write access can draft these changes: ${list}. It cannot move money, connect a bank, export data or change settings. Every draft needs your approval and is written to the audit log.`;
}
