// Reconciliation repository (PostgreSQL).

import { withWorkspace, type SqlClient } from "../client";
import { getWorkspaceSetting, setWorkspaceSetting } from "./settings";

/** Balance drift is the bank's number minus the ledger's; anything above a cent needs a human. */
export interface ReconciliationItem {
  key: string;
  provider: string;
  accountNumber: string;
  currency: string;
  balance: number;
  asOf: string;
  drift: number;
  transactions: {
    id: number;
    date: string;
    description: string;
    amount: number;
    status: string;
  }[];
}

const SETTING = "reconcile_dismissed_v1";
const TOLERANCE = 0.01;

const num = (raw: unknown): number => (typeof raw === "number" ? raw : Number(raw ?? 0));

async function dismissed(client: SqlClient, workspaceId: string): Promise<Set<string>> {
  try {
    const raw = await getWorkspaceSetting(client, workspaceId, SETTING);
    const parsed = JSON.parse(raw ?? "[]") as unknown;
    return new Set(
      Array.isArray(parsed)
        ? parsed.filter((value): value is string => typeof value === "string")
        : [],
    );
  } catch {
    return new Set();
  }
}

type BalanceRow = {
  provider: string;
  accountNumber: string;
  balance: string | number;
  asOf: string;
  drift: string | number;
  currency: string;
};

type TransactionRow = {
  id: string | number;
  date: string;
  description: string;
  amount: string | number;
  status: string;
};

export async function getReconciliationItems(
  client: SqlClient,
  workspaceId: string,
): Promise<ReconciliationItem[]> {
  const skip = await dismissed(client, workspaceId);
  return withWorkspace(client, workspaceId, async (tx) => {
    const balances = await tx.all<BalanceRow>(
      `SELECT b.provider, b.account_number AS "accountNumber",
              b.balance::text AS balance,
              COALESCE(
                b.as_of::text,
                to_char(b.updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')
              ) AS "asOf",
              b.drift::text AS drift,
              COALESCE(a.currency, 'ILS') AS currency
         FROM account_balances b
         LEFT JOIN accounts a ON a.id = b.account_id AND a.workspace_id = b.workspace_id
        WHERE b.workspace_id = $1 AND b.drift IS NOT NULL AND ABS(b.drift) >= $2
          AND NOT EXISTS (
            SELECT 1 FROM account_balances newer
             WHERE newer.workspace_id = b.workspace_id
               AND COALESCE(newer.account_id, -1) = COALESCE(b.account_id, -1)
               AND newer.account_number = b.account_number
               AND newer.provider = b.provider
               AND COALESCE(newer.as_of, newer.updated_at) > COALESCE(b.as_of, b.updated_at)
          )
        ORDER BY ABS(b.drift) DESC`,
      [workspaceId, TOLERANCE],
    );

    const items: ReconciliationItem[] = [];
    for (const balance of balances) {
      const asOf = String(balance.asOf);
      const key = `${balance.provider}|${balance.accountNumber}|${asOf}`;
      if (skip.has(key)) continue;
      const transactions = await tx.all<TransactionRow>(
        `SELECT id::text AS id, to_char(date, 'YYYY-MM-DD') AS date, description,
                charged_amount::text AS amount, status
           FROM transactions
          WHERE workspace_id = $1 AND provider = $2 AND account_number = $3
            AND date >= $4::date AND status IN ('completed', 'pending') AND deleted_at IS NULL
          ORDER BY date DESC, id DESC LIMIT 25`,
        [workspaceId, balance.provider, balance.accountNumber, asOf.slice(0, 10)],
      );
      items.push({
        key,
        provider: balance.provider,
        accountNumber: balance.accountNumber,
        currency: balance.currency,
        balance: num(balance.balance),
        asOf,
        drift: Math.round(num(balance.drift) * 100) / 100,
        transactions: transactions.map((row) => ({
          id: num(row.id),
          date: row.date,
          description: row.description,
          amount: num(row.amount),
          status: row.status,
        })),
      });
    }
    return items;
  });
}

export async function dismissReconciliationKey(
  client: SqlClient,
  workspaceId: string,
  key: string,
): Promise<boolean> {
  if (!key || key.length > 300) return false;
  const current = await dismissed(client, workspaceId);
  current.add(key);
  await setWorkspaceSetting(client, workspaceId, SETTING, JSON.stringify([...current].slice(-200)));
  return true;
}
