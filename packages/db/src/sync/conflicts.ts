export type SyncDecision = "apply" | "review" | "reject";

const MONEY_ENTITIES = new Set([
  "account",
  "account_balance",
  "transaction",
  "transaction_allocation",
  "transfer",
  "budget",
  "budget_line",
  "goal",
  "asset",
  "holding",
  "holding_trade",
  "liability",
  "loan",
  "insurance_policy",
  "document",
  "payee",
  "category",
  "rule",
  "planned_item",
  "recurring",
  "accounts",
  "account_balances",
  "transactions",
  "transaction_allocations",
  "transfers",
  "budgets",
  "budget_lines",
  "goals",
  "assets",
  "holdings",
  "holding_trades",
  "liabilities",
  "loans",
  "insurance_policies",
  "documents",
  "payees",
  "categories",
  "rules",
  "planned_items",
]);

export function isMoneyEntity(entityType: string): boolean {
  return MONEY_ENTITIES.has(entityType);
}

/**
 * Money is review-first: a client change based on an older server version never overwrites silently.
 * A base version above the server's is not proof of being current (it may be forged or from a
 * restored server), so money applies only on an exact match.
 * Metadata (theme, filters, layout) is last-write-wins and does not need a human decision.
 */
export function decideSyncConflict(input: {
  entityType: string;
  baseVersion: number;
  serverVersion: number;
}): SyncDecision {
  if (input.baseVersion === input.serverVersion) return "apply";
  return isMoneyEntity(input.entityType) ? "review" : "apply";
}

export function conflictReason(input: {
  entityType: string;
  baseVersion: number;
  serverVersion: number;
}): string {
  if (input.baseVersion === input.serverVersion) return "up_to_date";
  if (!isMoneyEntity(input.entityType)) return "metadata_last_write_wins";
  return input.baseVersion > input.serverVersion ? "base_version_ahead" : "money_version_changed";
}
