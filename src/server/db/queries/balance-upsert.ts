import "server-only";

import type { LegacyDatabase } from "@/server/db/types";

/** The one balance-write rule for every source. */
export type BalanceSource = "sync" | "file" | "manual" | "calculated";

export interface StoredBalance {
  asOf: string | null;
  source: string | null;
}

export interface IncomingBalance {
  asOf: string;
  source: string;
}

const PRIORITY: Record<string, number> = {
  calculated: 0,
  sync: 1,
  file: 2,
  manual: 3,
};

const priorityOf = (source: string | null | undefined): number =>
  source ? (PRIORITY[source] ?? 0) : 0;

/**
 * A newer as-of always wins. On the same day the more specific writer wins: manual beats file,
 * file beats sync, and sync beats a calculated value. Equal priority means the latest write wins,
 * so a second scrape the same day replaces the first but cannot overwrite a hand-entered balance.
 */
export function shouldApplyBalance(
  stored: StoredBalance | null,
  incoming: IncomingBalance,
): boolean {
  if (!stored) return true;
  if (!stored.asOf) return true;
  if (incoming.asOf > stored.asOf) return true;
  if (incoming.asOf < stored.asOf) return false;
  return priorityOf(incoming.source) >= priorityOf(stored.source);
}

export interface BalanceWrite {
  workspaceId: number;
  accountId: number | null;
  provider: string;
  accountNumber: string;
  balance: number;
  drift?: number | null;
  source: BalanceSource;
  asOf: string;
}

/**
 * Writes one account balance through the shared rule. A linked row is matched by account_id, a
 * legacy row by provider + number while account_id is null, which keeps the two partial unique
 * indexes honest. Returns true when the balance was written.
 */
export function upsertBalance(db: LegacyDatabase, write: BalanceWrite): boolean {
  const linked = write.accountId != null;
  const stored = (
    linked
      ? db
          .prepare(
            `SELECT rowid AS id, as_of AS asOf, source, drift FROM account_balances
             WHERE workspace_id = ? AND account_id = ?`,
          )
          .get(write.workspaceId, write.accountId)
      : db
          .prepare(
            `SELECT rowid AS id, as_of AS asOf, source, drift FROM account_balances
             WHERE workspace_id = ? AND provider = ? AND account_number = ? AND account_id IS NULL`,
          )
          .get(write.workspaceId, write.provider, write.accountNumber)
  ) as { id: number; asOf: string | null; source: string | null; drift: number | null } | undefined;

  if (!shouldApplyBalance(stored ?? null, { asOf: write.asOf, source: write.source })) {
    return false;
  }

  if (stored) {
    db.prepare(
      `UPDATE account_balances
       SET provider = ?, account_number = ?, account_id = ?, balance = ?,
           drift = ?, source = ?, as_of = ?, updated_at = datetime('now')
       WHERE rowid = ?`,
    ).run(
      write.provider,
      write.accountNumber,
      write.accountId,
      write.balance,
      write.drift === undefined ? stored.drift : write.drift,
      write.source,
      write.asOf,
      stored.id,
    );
    return true;
  }

  db.prepare(
    `INSERT INTO account_balances
       (workspace_id, provider, account_number, account_id, balance, drift, source, as_of, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
  ).run(
    write.workspaceId,
    write.provider,
    write.accountNumber,
    write.accountId,
    write.balance,
    write.drift ?? null,
    write.source,
    write.asOf,
  );
  return true;
}
