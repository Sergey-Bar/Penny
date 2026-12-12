import "server-only";

import { getDb } from "../../index";

/** Every tagged, counted transaction (for tag totals and breakdowns). */
export function getTagRows(workspaceId: number): import("@/lib/tags").TagRow[] {
  return getDb()
    .prepare(
      `SELECT tt.tag, t.personal_amount AS amount, t.date, c.name AS category
       FROM transaction_tags tt
       JOIN transactions t ON t.id = tt.transaction_id
       LEFT JOIN categories c ON c.id = t.category_id
       WHERE tt.workspace_id = ? AND t.is_excluded = 0 AND t.kind != 'transfer'`,
    )
    .all(workspaceId) as import("@/lib/tags").TagRow[];
}

/** Currencies in use: transactions by original currency plus assets, with how many of each. */
export function getCurrencyUsage(
  workspaceId: number,
): { currency: string; transactions: number; assets: number }[] {
  return getDb()
    .prepare(
      `SELECT currency, SUM(tx) AS transactions, SUM(asset) AS assets FROM (
         SELECT UPPER(original_currency) AS currency, 1 AS tx, 0 AS asset FROM transactions WHERE workspace_id = ? AND original_currency IS NOT NULL AND original_currency != ''
         UNION ALL
         SELECT UPPER(currency), 0, 1 FROM assets WHERE workspace_id = ? AND currency IS NOT NULL AND currency != ''
       ) GROUP BY currency ORDER BY transactions + assets DESC`,
    )
    .all(workspaceId, workspaceId) as { currency: string; transactions: number; assets: number }[];
}

/** Every merchant (transaction description) with its count, spend and last date, most used first. */
export function getMerchantRows(
  workspaceId: number,
): { merchant: string; count: number; total: number; last: string }[] {
  return getDb()
    .prepare(
      `SELECT description AS merchant, COUNT(*) AS count, ROUND(SUM(personal_amount), 2) AS total, MAX(date) AS last
       FROM transactions
       WHERE workspace_id = ? AND is_excluded = 0 AND kind != 'transfer'
       GROUP BY description ORDER BY count DESC, merchant LIMIT 1000`,
    )
    .all(workspaceId) as { merchant: string; count: number; total: number; last: string }[];
}

export function getOwnerRows(
  workspaceId: number,
  from: string,
  to: string,
): import("@/lib/tags").OwnerRow[] {
  return getDb()
    .prepare(
      `SELECT SUM(spend) AS amount, owner, account_number AS accountNumber
       FROM v_spend_rows
       WHERE workspace_id = ? AND date >= ? AND date <= ?
       GROUP BY owner, account_number`,
    )
    .all(workspaceId, from, to) as import("@/lib/tags").OwnerRow[];
}

export function getAccountNumbers(
  workspaceId: number,
): { accountNumber: string; label: string | null; provider: string; currency: string | null }[] {
  return getDb()
    .prepare(
      `SELECT t.account_number AS accountNumber, MAX(bc.label) AS label, MAX(t.provider) AS provider,
              MAX(a.currency) AS currency
       FROM transactions t
       LEFT JOIN bank_credentials bc ON bc.id = t.credential_id
       LEFT JOIN accounts a ON a.workspace_id = t.workspace_id AND a.number = t.account_number
       WHERE t.workspace_id = ? AND t.provider NOT IN ('cash', 'manual')
       GROUP BY t.account_number ORDER BY t.account_number`,
    )
    .all(workspaceId) as {
    accountNumber: string;
    label: string | null;
    provider: string;
    currency: string | null;
  }[];
}

/** Candidate rows for the cash wallet; walletBalance() does the exact classification. */
export function getWalletRows(workspaceId: number, from: string): import("@/lib/tags").WalletRow[] {
  return getDb()
    .prepare(
      `SELECT t.personal_amount AS amount, t.description, c.name AS categoryName, t.provider
       FROM transactions t LEFT JOIN categories c ON c.id = t.category_id
       WHERE t.workspace_id = ? AND t.date >= ? AND t.personal_amount < 0 AND t.is_excluded = 0
         AND t.deleted_at IS NULL
         AND UPPER(COALESCE(t.charged_currency, t.original_currency, 'ILS')) = 'ILS'
         AND (t.provider = 'cash' OR c.name = 'Cash & ATM' OR t.description LIKE '%כספומט%'
              OR t.description LIKE '%משיכת מזומן%' OR t.description LIKE '%ATM%')`,
    )
    .all(workspaceId, from) as import("@/lib/tags").WalletRow[];
}

/** Counted expenses after `from` (exclusive) for the split ledger. */
export function getSettleRows(
  workspaceId: number,
  from: string,
): import("@/lib/settle").SettleRow[] {
  return getDb()
    .prepare(
      `SELECT id, date, charged_amount AS amount, owner, account_number AS accountNumber, description
       FROM transactions
       WHERE workspace_id = ? AND date > ? AND kind = 'expense' AND is_excluded = 0 AND charged_amount != 0
       ORDER BY date DESC`,
    )
    .all(workspaceId, from) as import("@/lib/settle").SettleRow[];
}

export function listSettleEntries(workspaceId: number): import("@/lib/settle").SettleEntry[] {
  return getDb()
    .prepare(
      "SELECT id, counterpart, date, amount FROM settle_entries WHERE workspace_id = ? ORDER BY date DESC, id DESC",
    )
    .all(workspaceId) as import("@/lib/settle").SettleEntry[];
}

/** Counted expenses (and refunds) in [from, to] with owner and category, for per-child views. */
export function getChildRows(
  workspaceId: number,
  from: string,
  to: string,
): {
  id: number;
  date: string;
  amount: number;
  owner: string | null;
  accountNumber: string;
  description: string;
  category: string | null;
}[] {
  return getDb()
    .prepare(
      `SELECT t.id, t.date, t.charged_amount AS amount, t.owner, t.account_number AS accountNumber, t.description, c.name AS category
       FROM transactions t LEFT JOIN categories c ON c.id = t.category_id
       WHERE t.workspace_id = ? AND t.date >= ? AND t.date <= ? AND t.kind = 'expense' AND t.is_excluded = 0
         AND t.deleted_at IS NULL
       ORDER BY t.date DESC`,
    )
    .all(workspaceId, from, to) as ReturnType<typeof getChildRows>;
}

export function listDeletedTransactions(
  workspaceId: number,
  limit = 100,
): Array<{
  id: number;
  date: string;
  description: string;
  chargedAmount: number;
  chargedCurrency: string | null;
  deletedAt: string;
}> {
  return getDb()
    .prepare(
      `SELECT id, date, description, charged_amount AS chargedAmount,
              charged_currency AS chargedCurrency, deleted_at AS deletedAt
       FROM transactions
       WHERE workspace_id = ? AND deleted_at IS NOT NULL
       ORDER BY deleted_at DESC, id DESC LIMIT ?`,
    )
    .all(workspaceId, limit) as ReturnType<typeof listDeletedTransactions>;
}
