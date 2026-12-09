import "server-only";

import { getGlobalSetting, setGlobalSetting } from "@/server/db/queries/settings";

/**
 * MCP write access is a global, deliberate opt-in. Off unless a person turned it on in Settings.
 * The flag is independent from the read token: the read token never gains write scope.
 */
export const MCP_WRITE_SETTING = "mcp_write";

export function mcpWriteEnabled(): boolean {
  return getGlobalSetting(MCP_WRITE_SETTING) === "true";
}

export function setMcpWriteEnabled(enabled: boolean): void {
  setGlobalSetting(MCP_WRITE_SETTING, enabled ? "true" : "false");
}

export type McpWriteTool =
  | "penny_set_category"
  | "penny_add_transaction"
  | "penny_create_rule"
  | "penny_add_note"
  | "penny_add_tag";

export const MCP_WRITE_TOOLS: readonly McpWriteTool[] = [
  "penny_set_category",
  "penny_add_transaction",
  "penny_create_rule",
  "penny_add_note",
  "penny_add_tag",
];

export function isMcpWriteTool(value: unknown): value is McpWriteTool {
  return typeof value === "string" && (MCP_WRITE_TOOLS as readonly string[]).includes(value);
}

const positiveInt = (value: unknown) => {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : null;
};

/** Validate one write call before a draft exists. Returns an error message or null. */
export function validateMcpWrite(tool: McpWriteTool, args: Record<string, unknown>): string | null {
  switch (tool) {
    case "penny_set_category": {
      if (!positiveInt(args.transactionId)) return "transactionId is required";
      if (!positiveInt(args.categoryId)) return "categoryId is required";
      return null;
    }
    case "penny_add_transaction": {
      if (typeof args.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(args.date))
        return "date must be YYYY-MM-DD";
      const amount = Number(args.amount);
      if (!Number.isFinite(amount) || amount === 0) return "amount must be non-zero";
      if (typeof args.description !== "string" || !args.description.trim())
        return "description is required";
      if (!positiveInt(args.accountId)) return "accountId is required";
      if (args.kind != null && args.kind !== "expense" && args.kind !== "income")
        return "kind must be expense or income";
      return null;
    }
    case "penny_create_rule": {
      if (typeof args.value !== "string" || !args.value.trim()) return "value is required";
      if (args.field !== "merchant" && args.field !== "account")
        return "field must be merchant or account";
      if (!positiveInt(args.categoryId)) return "categoryId is required";
      return null;
    }
    case "penny_add_note": {
      if (!positiveInt(args.transactionId)) return "transactionId is required";
      if (typeof args.note !== "string" || !args.note.trim()) return "note is required";
      if (args.note.length > 2000) return "note is too long";
      return null;
    }
    case "penny_add_tag": {
      if (!positiveInt(args.transactionId)) return "transactionId is required";
      if (!Array.isArray(args.tags) || args.tags.length === 0) return "tags are required";
      if (args.tags.some((tag) => typeof tag !== "string" || !tag.trim()))
        return "every tag must be text";
      return null;
    }
  }
}

/** The one-line consent shown before the switch can be turned on. */
export function mcpWriteConsentText(): string {
  return "MCP writes can draft five changes: set a category, add a manual transaction, create a rule, add a note and add tags. Nothing is applied until you approve the draft. There is no delete, no money movement, no settings change and no credential access.";
}

/** The write tools the MCP server advertises: none while the flag is off. */
export function mcpWriteTools(): readonly McpWriteTool[] {
  return mcpWriteEnabled() ? MCP_WRITE_TOOLS : [];
}
