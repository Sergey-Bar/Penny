import "server-only";

import { getDb } from "@/server/db";
import { isSafeColumn, quoteIdent } from "@/lib/export-safety";

/**
 * A readable workspace copy, not a backup. Secrets, sessions, credentials and raw AI chats are
 * deliberately absent; binaries (receipts, policy PDFs) stay in the encrypted backup.
 *
 * Every table that carries `workspace_id` must appear in exactly one of the two lists below. The
 * export/wipe gate reads the live schema and fails when a new table is not classified, so a table
 * cannot silently miss both the export and the wipe.
 */
export const EXPORTED_TABLES = [
  "workspaces",
  "workspace_members",
  "profiles",
  "workspace_settings",
  "categories",
  "accounts",
  "account_aliases",
  "account_balances",
  "account_shares",
  "transactions",
  "transaction_tags",
  "transaction_links",
  "transaction_receipts",
  "import_batches",
  "sheet_imports",
  "import_profiles",
  "rules",
  "category_corrections",
  "excluded_merchants",
  "merchant_categories",
  "generic_descriptions",
  "budgets",
  "member_budgets",
  "budget_lines",
  "budget_periods",
  "assets",
  "holding_trades",
  "tax_lots",
  "tax_sales",
  "tax_dividends",
  "goals",
  "goal_rules",
  "planned_items",
  "periodic_expenses",
  "periodic_dismissed",
  "manual_recurring",
  "commitments",
  "insurance_policies",
  "insurance_documents",
  "pension_reports",
  "pension_sync_logs",
  "credit_scores",
  "net_worth_daily",
  "net_worth_manual",
  "resource_snapshots",
  "market_watchlist",
  "price_alerts",
  "flow_matches",
  "expense_shares",
  "settle_entries",
  "person_loans",
  "person_loan_events",
  "external_payments",
  "external_account_links",
  "transfer_destinations",
  "watch_only_wallets",
  "care_costs",
  "child_support",
  "managed_persons",
  "vault_documents",
  "document_inbox",
  "dismissed_suggestions",
  "insight_state",
  "insight_snapshots",
  "savings_done",
  "reconcile_dismissed",
  "decision_log",
  "calendar_reminders",
  "mcp_drafts",
  "onboarding_progress",
  "onboarding_events",
  "synced_preferences",
  "audit_log",
  "control_audit",
  "legacy_notes",
  "pip_memory",
  "pip_briefings",
  "pip_feedback",
  "pip_consents",
  "sync_runs",
  "payees",
  "payee_aliases",
] as const;

/** Tables that belong to a workspace but are not exported or deleted with it. */
export const OMITTED_WORKSPACE_TABLES: Record<string, string> = {
  access_audit: "Security audit for account access; retained, not part of the readable export.",
  bank_credentials:
    "Encrypted bank secrets; the encrypted backup carries them, the export does not.",
  device_tokens: "Session tokens.",
  idempotency_keys: "Transient retry cache.",
  import_pending: "Transient watched-folder queue.",
  jobs: "Transient job queue.",
  pension_connections: "Encrypted pension credentials and sessions.",
  provider_health: "Transient provider-health cache.",
  reconcile_undo: "Short-lived undo token.",
  sms_proposals: "Short-lived Telegram save proposals.",
  api_tokens: "Hashed local API tokens; secrets never exported.",
  webhook_endpoints: "Webhook URLs and signing secrets; secrets never exported.",
  webhook_deliveries: "Transient webhook delivery queue.",
  transaction_edit_history: "Short-lived undo token.",
  pip_agent_runs: "Raw AI run telemetry.",
  pip_approvals: "Pending AI approval payloads.",
  pip_eval_runs: "Raw AI evaluation telemetry.",
  pip_messages: "Raw AI chat messages.",
  pip_threads: "Raw AI chat threads.",
  pip_tool_calls: "Raw AI tool arguments and results.",
  workspace_member_links: "Authentication-subject mapping; not household data.",
};

/** Child tables that carry workspace data through a parent row. */
const CHILD_TABLES: { table: string; parent: string; key: string }[] = [
  { table: "transaction_allocations", parent: "transactions", key: "transaction_id" },
  { table: "import_batch_rows", parent: "import_batches", key: "batch_id" },
];

export interface WorkspaceExport {
  version: 1;
  exportedAt: string;
  workspaceId: number;
  manifest: { table: string; rows: number }[];
  tables: Record<string, Record<string, unknown>[]>;
  omitted: {
    secrets: true;
    credentials: true;
    sessions: true;
    rawAiChats: true;
    binaries: true;
  };
}

function tableColumns(table: string): string[] {
  return (getDb().pragma(`table_info(${quoteIdent(table)})`) as { name: string }[])
    .map((column) => column.name)
    .filter(isSafeColumn);
}

export function exportWorkspace(workspaceId: number): WorkspaceExport {
  const db = getDb();
  const tables: Record<string, Record<string, unknown>[]> = {};

  for (const table of EXPORTED_TABLES) {
    const columns = tableColumns(table);
    if (columns.length === 0) continue;
    const select = columns.map(quoteIdent).join(", ");
    const hasWorkspaceId = columns.includes("workspace_id");
    const where = table === "workspaces" ? "id = ?" : hasWorkspaceId ? "workspace_id = ?" : null;
    if (!where) continue;
    tables[table] = db
      .prepare(`SELECT ${select} FROM ${quoteIdent(table)} WHERE ${where}`)
      .all(workspaceId) as Record<string, unknown>[];
  }

  for (const child of CHILD_TABLES) {
    const columns = tableColumns(child.table);
    if (columns.length === 0) continue;
    const select = columns.map(quoteIdent).join(", ");
    tables[child.table] = db
      .prepare(
        `SELECT ${select} FROM ${quoteIdent(child.table)}
         WHERE ${quoteIdent(child.key)} IN (
           SELECT id FROM ${quoteIdent(child.parent)} WHERE workspace_id = ?
         )`,
      )
      .all(workspaceId) as Record<string, unknown>[];
  }

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    workspaceId,
    manifest: Object.entries(tables).map(([table, rows]) => ({ table, rows: rows.length })),
    tables,
    omitted: {
      secrets: true,
      credentials: true,
      sessions: true,
      rawAiChats: true,
      binaries: true,
    },
  };
}
