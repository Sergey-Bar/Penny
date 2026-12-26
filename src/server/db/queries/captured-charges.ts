import "server-only";
import type { LegacyDatabase } from "@/server/db/types";

/**
 * Charges captured from a bank text message wait, as pending manual rows, for the bank sync to bring
 * the real one. Kept in its own module so the transaction query and the manual query can both read it
 * without importing each other.
 */
export const CAPTURED_PREFIX = "sms:";

/** Rows that point at a transaction and must follow it when a texted charge merges into the bank's row. */
const CHILD_TABLES = [
  "transaction_tags",
  "goal_links",
  "transaction_tasks",
  "transaction_receipts",
  "expense_shares",
  "manual_recurring_txns",
  "sheet_import_rows",
];

/**
 * After a sync: each captured charge that now has its bank twin (same amount, same card when known,
 * dated up to a week later) is folded into it, so the expense counts once. The bank row keeps the
 * captured category and note when it has none of its own. Only rows this sync run added can be a
 * twin: an older row is another charge, or a twin that already absorbed its own text.
 */
export function matchCapturedCharges(db: LegacyDatabase, ws: number, syncRunId: number): number {
  const captured = db
    .prepare(
      `SELECT id, provider, account_number AS account, date, ABS(charged_amount) AS amount, category_id AS categoryId, category_source AS categorySource, memo
       FROM transactions WHERE workspace_id=? AND dedup_hash LIKE '${CAPTURED_PREFIX}%' ORDER BY date, id`,
    )
    .all(ws) as {
    id: number;
    provider: string;
    account: string;
    date: string;
    amount: number;
    categoryId: number | null;
    categorySource: string | null;
    memo: string | null;
  }[];
  if (captured.length === 0) return 0;
  const twin = db.prepare(
    `SELECT id FROM transactions
     WHERE workspace_id=? AND sync_run_id=? AND provider NOT IN ('cash','manual') AND kind='expense'
       AND ABS(ABS(charged_amount) - ?) < 0.005
       AND substr(date,1,10) BETWEEN date(?, '-1 day') AND date(?, '+7 day')
       AND (? OR account_number = ?)
       AND id NOT IN (SELECT value FROM json_each(?))
     ORDER BY ABS(julianday(substr(date,1,10)) - julianday(?)), id LIMIT 1`,
  );
  const used: number[] = [];
  let merged = 0;
  for (const c of captured) {
    const bank = twin.get(
      ws,
      syncRunId,
      c.amount,
      c.date,
      c.date,
      c.provider === "cash" ? 1 : 0, // card unknown: any account
      c.account,
      JSON.stringify(used),
      c.date,
    ) as { id: number } | undefined;
    if (!bank) continue;
    used.push(bank.id);
    db.prepare(
      `UPDATE transactions SET
         category_id = COALESCE(category_id, ?),
         category_source = CASE WHEN category_id IS NULL THEN ? ELSE category_source END,
         memo = COALESCE(memo, ?),
         owner = COALESCE(owner, (SELECT owner FROM transactions WHERE id=?))
       WHERE id=?`,
    ).run(c.categoryId, c.categoryId == null ? null : c.categorySource, c.memo, c.id, bank.id);
    // Everything the user attached to the texted charge moves to the bank's row before it goes.
    for (const table of CHILD_TABLES)
      db.prepare(`UPDATE OR IGNORE ${table} SET transaction_id=? WHERE transaction_id=?`).run(
        bank.id,
        c.id,
      );
    // A split moves only when the bank row has none: its parts are numbered from 0 per row.
    if (!db.prepare("SELECT 1 FROM transaction_allocations WHERE transaction_id=?").get(bank.id))
      db.prepare("UPDATE transaction_allocations SET transaction_id=? WHERE transaction_id=?").run(
        bank.id,
        c.id,
      );
    db.prepare("DELETE FROM transactions WHERE id=?").run(c.id);
    merged++;
  }
  return merged;
}
