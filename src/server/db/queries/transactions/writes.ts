import "server-only";

import type Database from "better-sqlite3";
import { roundCents } from "@/lib/money";
import { normalizeMerchant } from "@/lib/merchant-normalize";
import { israelDay } from "@/server/lib/date-utils";
import { detectKind } from "../../../lib/transfers";
import { getDb } from "../../index";
import { accountKindForProvider, markAccountSynced, resolveAccount } from "../accounts";
import { cleanDependencies } from "../imports";
import { processFileCleanup } from "../receipts";
import { v3Database } from "@/server/v3/db";
import {
  dedupHashFor,
  hasCardCredential,
  legacyMarkAccountSynced,
  legacyResolveAccount,
  type InsertResult,
  type RawTransaction,
} from "./shared";

export async function insertTransactions(
  workspaceId: number,
  transactions: RawTransaction[],
  provider: string,
  credentialId: number,
  syncRunId: number,
): Promise<InsertResult> {
  if (!v3Database()) {
    return insertTransactionsSync(workspaceId, transactions, provider, credentialId, syncRunId);
  }
  const resolved = await resolveAccountsForProvider(workspaceId, transactions, provider);
  return insertTransactionsSync(
    workspaceId,
    transactions,
    provider,
    credentialId,
    syncRunId,
    resolved,
  );
}

export async function resolveAccountsForProvider(
  workspaceId: number,
  transactions: RawTransaction[],
  provider: string,
): Promise<Map<string, number | null>> {
  const resolved = new Map<string, number | null>();
  for (const accountNumber of new Set(transactions.map((txn) => txn.accountNumber))) {
    const match = await resolveAccount(workspaceId, {
      provider,
      kind: accountKindForProvider(provider),
      number: accountNumber,
      label: accountNumber,
      create: true,
    });
    const id = match?.ambiguous ? null : (match?.account.id ?? null);
    if (id != null) await markAccountSynced(workspaceId, id);
    resolved.set(accountNumber, id);
  }
  return resolved;
}

export function insertTransactionsSync(
  workspaceId: number,
  transactions: RawTransaction[],
  provider: string,
  credentialId: number,
  syncRunId: number,
  preResolved?: Map<string, number | null>,
): InsertResult {
  const db = getDb();
  let added = 0;
  let updated = 0;
  const cardExplainsBill = hasCardCredential(workspaceId);

  const occurrenceCounts = new Map<string, number>();
  const usedTwinIds = new Set<number>();
  const accountIds = new Map<string, number | null>();
  const sqliteAccountStmt = db.prepare(
    "SELECT 1 FROM accounts WHERE workspace_id = ? AND id = ? AND provider = ? AND number = ? LIMIT 1",
  );
  const accountIdFor = (accountNumber: string): number | null => {
    if (accountIds.has(accountNumber)) return accountIds.get(accountNumber) ?? null;
    if (preResolved) {
      const pgId = preResolved.get(accountNumber) ?? null;
      if (
        pgId != null &&
        sqliteAccountStmt.get(workspaceId, pgId, provider, accountNumber) !== undefined
      ) {
        accountIds.set(accountNumber, pgId);
        return pgId;
      }
    }
    const resolved = legacyResolveAccount(workspaceId, {
      provider,
      kind: accountKindForProvider(provider),
      number: accountNumber,
      label: accountNumber,
      create: true,
    });
    const id = resolved?.ambiguous ? null : (resolved?.account.id ?? null);
    if (id != null) legacyMarkAccountSynced(workspaceId, id);
    accountIds.set(accountNumber, id);
    preResolved?.set(accountNumber, id);
    return id;
  };

  const existingAtStmt = db.prepare(
    "SELECT 1 FROM transactions WHERE workspace_id = ? AND dedup_hash = ? AND dedup_sequence = ? AND (account_id IS ? OR (account_id IS NULL AND account_number = ? AND provider = ?)) LIMIT 1",
  );
  const existingUnlinkedAtStmt = db.prepare(
    "SELECT 1 FROM transactions WHERE workspace_id = ? AND dedup_hash = ? AND dedup_sequence = ? AND account_id IS NULL AND account_number = ? AND provider = ? LIMIT 1",
  );

  const insertStmt = db.prepare(`
    INSERT INTO transactions (
      workspace_id, account_number, account_id, date, processed_date, original_amount, original_currency,
      charged_amount, charged_currency, description, memo, type, status,
      identifier, installment_number, installment_total, provider, credential_id,
      sync_run_id, dedup_hash, dedup_sequence, kind, merchant_key, is_excluded
    ) VALUES (
      @workspaceId, @accountNumber, @accountId, @date, @processedDate, @originalAmount, @originalCurrency,
      @chargedAmount, @chargedCurrency, @description, @memo, @type, @status,
      @identifier, @installmentNumber, @installmentTotal, @provider, @credentialId,
      @syncRunId, @dedupHash, @dedupSequence, @kind, @merchantKey, @isExcluded
    )
    ON CONFLICT(workspace_id, dedup_hash, dedup_sequence) DO UPDATE SET
      status = CASE WHEN transactions.status = 'pending' THEN excluded.status ELSE transactions.status END,
      charged_amount = CASE WHEN transactions.status = 'pending' THEN excluded.charged_amount ELSE transactions.charged_amount END,
      processed_date = CASE WHEN transactions.status = 'pending' THEN excluded.processed_date ELSE transactions.processed_date END,
      merchant_key = CASE WHEN transactions.merchant_key IS NULL THEN excluded.merchant_key ELSE transactions.merchant_key END,
      kind = transactions.kind,
      updated_at = CASE WHEN transactions.status = 'pending' THEN datetime('now') ELSE transactions.updated_at END
  `);

  // A row an imported statement already stored (same account and amount, a day apart at most) becomes this
  // synced row in place, so its category, notes and tags stay and it is not counted twice. The bank's version wins.
  // Only the resolved account, an unlinked row, or a row still on a statement (file) account may
  // be adopted; a statement row already linked to another bank account belongs to that account.
  const fileTwinStmt = db.prepare(
    `SELECT t.id FROM transactions t
     LEFT JOIN accounts a ON a.id = t.account_id
     WHERE t.workspace_id = ? AND t.provider = 'file' AND t.account_number = ? AND t.charged_amount = ?
       AND abs(julianday(substr(t.date, 1, 10)) - julianday(substr(?, 1, 10))) <= 1
       AND (t.account_id IS NULL OR t.account_id = ? OR a.provider = 'file')
     ORDER BY abs(julianday(substr(t.date, 1, 10)) - julianday(substr(?, 1, 10))) LIMIT 1`,
  );
  const exactFileTwin = db.prepare(
    `SELECT id FROM transactions
     WHERE workspace_id = ? AND dedup_hash = ? AND dedup_sequence = ?
       AND provider = 'file' AND account_id = ?`,
  );
  const adoptStmt = db.prepare(`
    UPDATE transactions SET
      date = @date, processed_date = @processedDate, original_amount = @originalAmount, original_currency = @originalCurrency,
      charged_amount = @chargedAmount, charged_currency = @chargedCurrency,
      description = CASE WHEN transactions.description_source = 'user' THEN transactions.description ELSE @description END,
      description_source = CASE WHEN transactions.description_source = 'user' THEN 'user' ELSE 'sync' END,
      memo = CASE WHEN transactions.memo_source = 'user' THEN transactions.memo ELSE @memo END,
      memo_source = CASE WHEN transactions.memo_source = 'user' THEN 'user' ELSE 'sync' END,
      type = @type, status = @status, identifier = @identifier, installment_number = @installmentNumber,
      installment_total = @installmentTotal, provider = @provider, credential_id = @credentialId,
      sync_run_id = @syncRunId, dedup_hash = @dedupHash, dedup_sequence = @dedupSequence, updated_at = datetime('now'),
      origin = 'sync', adopted_at = datetime('now'),
      is_excluded = CASE WHEN @isExcluded = 1 THEN 1 ELSE transactions.is_excluded END,
      merchant_key = CASE WHEN transactions.description_source = 'user' THEN transactions.merchant_key ELSE @merchantKey END,
      account_id = COALESCE(@accountId, account_id)
    WHERE id = @id`);

  const batchInsert = db.transaction(() => {
    for (const txn of transactions) {
      const accountId = accountIdFor(txn.accountNumber);
      // Keep the legacy account-number hash when this account already has such a row, so an
      // upgrade does not duplicate history. New rows hash the account identity so two providers
      // with the same number no longer collide. An existing occurrence is matched on either
      // hash: a legacy row stays on its hash, while a file row stored under the identity hash
      // is adopted instead of inserting a third copy.
      const legacyHash = dedupHashFor(txn);
      const identityHash =
        accountId == null ? legacyHash : dedupHashFor(txn, `${accountId}:${provider}`);
      const occurrenceKey = `${legacyHash}|${identityHash}`;
      const sequence = occurrenceCounts.get(occurrenceKey) ?? 0;
      occurrenceCounts.set(occurrenceKey, sequence + 1);
      const existsAt = (hash: string): boolean =>
        accountId == null
          ? existingUnlinkedAtStmt.get(workspaceId, hash, sequence, txn.accountNumber, provider) !==
            undefined
          : existingAtStmt.get(
              workspaceId,
              hash,
              sequence,
              accountId,
              txn.accountNumber,
              provider,
            ) !== undefined;
      const legacyExists = identityHash !== legacyHash && existsAt(legacyHash);
      const identityExists = existsAt(identityHash);
      const hash = legacyExists && !identityExists ? legacyHash : identityHash;
      const exists = legacyExists || identityExists;

      const kind = detectKind(txn.description, provider, txn.chargedAmount, { cardExplainsBill });

      const params = {
        workspaceId,
        accountNumber: txn.accountNumber,
        accountId,
        // Scrapers send UTC instants (Israeli midnight is 21:00/22:00Z the day before); stored as the Israeli day so
        // every date-range query and month grouping sees the right day. The dedup hash above still uses the raw value.
        date: israelDay(txn.date),
        processedDate: txn.processedDate ? israelDay(txn.processedDate) : txn.processedDate,
        originalAmount: txn.originalAmount,
        originalCurrency: txn.originalCurrency,
        chargedAmount: txn.chargedAmount,
        chargedCurrency: txn.chargedCurrency ?? null,
        description: txn.description,
        memo: txn.memo ?? null,
        type: txn.type,
        status: txn.status,
        identifier: txn.identifier != null ? String(txn.identifier) : null,
        installmentNumber: txn.installmentNumber ?? null,
        installmentTotal: txn.installmentTotal ?? null,
        provider,
        credentialId,
        syncRunId: syncRunId,
        dedupHash: hash,
        dedupSequence: sequence,
        kind,
        merchantKey: normalizeMerchant(txn.description),
        isExcluded: txn.excluded ? 1 : 0,
      };

      let twin = exists
        ? (exactFileTwin.get(workspaceId, hash, sequence, accountId) as { id: number } | undefined)
        : (fileTwinStmt.get(
            workspaceId,
            txn.accountNumber,
            roundCents(txn.chargedAmount),
            params.date,
            accountId,
            params.date,
          ) as { id: number } | undefined);
      if (twin && usedTwinIds.has(twin.id)) twin = undefined;
      if (twin) {
        usedTwinIds.add(twin.id);
        adoptStmt.run({ ...params, id: twin.id });
        updated++;
      } else {
        const result = insertStmt.run(params);
        if (!exists) added++;
        else if (result.changes > 0) updated++;
      }
    }
  });

  batchInsert();
  return { added, updated };
}

export function setTransactionKind(
  workspaceId: number,
  id: number,
  kind: "expense" | "income" | "transfer",
): void {
  getDb()
    .prepare(
      `UPDATE transactions
       SET kind = ?, updated_at = datetime('now')
       WHERE workspace_id = ? AND id = ?`,
    )
    .run(kind, workspaceId, id);
}

export function setTransactionTags(workspaceId: number, id: number, tags: string[]): boolean {
  const db = getDb();
  const exists = db
    .prepare("SELECT 1 FROM transactions WHERE workspace_id = ? AND id = ?")
    .get(workspaceId, id);
  if (!exists) return false;
  const insert = db.prepare(
    "INSERT OR IGNORE INTO transaction_tags (workspace_id, transaction_id, tag) VALUES (?, ?, ?)",
  );
  db.transaction(() => {
    db.prepare("DELETE FROM transaction_tags WHERE workspace_id = ? AND transaction_id = ?").run(
      workspaceId,
      id,
    );
    for (const tag of tags) insert.run(workspaceId, id, tag);
  })();
  return true;
}

export function setTransactionOwner(
  workspaceId: number,
  id: number,
  owner: string | null,
): boolean {
  return (
    getDb()
      .prepare(
        "UPDATE transactions SET owner = ?, updated_at = datetime('now') WHERE workspace_id = ? AND id = ?",
      )
      .run(owner, workspaceId, id).changes > 0
  );
}

/** Renames a tag on every transaction; transactions that already carry the new name keep one copy. */
export function renameTag(workspaceId: number, from: string, to: string): number {
  const db = getDb();
  return db.transaction(() => {
    const moved = db
      .prepare("UPDATE OR IGNORE transaction_tags SET tag = ? WHERE workspace_id = ? AND tag = ?")
      .run(to, workspaceId, from).changes;
    db.prepare("DELETE FROM transaction_tags WHERE workspace_id = ? AND tag = ?").run(
      workspaceId,
      from,
    );
    return moved;
  })();
}

/** Removes a tag from every transaction (the transactions stay). */
export function deleteTag(workspaceId: number, tag: string): number {
  return getDb()
    .prepare("DELETE FROM transaction_tags WHERE workspace_id = ? AND tag = ?")
    .run(workspaceId, tag).changes;
}

/** Logs cash spending as a manual expense (provider 'cash', account 'cash'). Returns the new id. */
export function insertCashExpense(
  workspaceId: number,
  amount: number,
  description: string,
  date: string,
  owner: string | null,
): number {
  const db = getDb();
  // transactions.sync_run_id is NOT NULL, so cash rows share one placeholder run per workspace,
  // dated 1970 so it never shows up as the "latest sync".
  let run = db
    .prepare("SELECT id FROM sync_runs WHERE workspace_id = ? AND provider = 'cash' LIMIT 1")
    .get(workspaceId) as { id: number } | undefined;
  if (!run) {
    const r = db
      .prepare(
        "INSERT INTO sync_runs (workspace_id, provider, started_at, completed_at, status, scrape_from_date) VALUES (?, 'cash', '1970-01-01', '1970-01-01', 'completed', '1970-01-01')",
      )
      .run(workspaceId);
    run = { id: Number(r.lastInsertRowid) };
  }
  const r = db
    .prepare(
      `INSERT INTO transactions (workspace_id, account_number, date, processed_date, original_amount, original_currency,
         charged_amount, charged_currency, description, type, status, provider, sync_run_id, dedup_hash, kind, owner, merchant_key,
         description_source)
       VALUES (?, 'cash', ?, ?, ?, 'ILS', ?, 'ILS', ?, 'normal', 'completed', 'cash', ?, ?, 'expense', ?, ?, 'user')`,
    )
    .run(
      workspaceId,
      date,
      date,
      -amount,
      -amount,
      description,
      run.id,
      `cash:${crypto.randomUUID()}`,
      owner,
      normalizeMerchant(description),
    );
  return Number(r.lastInsertRowid);
}

export function deleteCashExpense(workspaceId: number, id: number): boolean {
  return (
    getDb()
      .prepare("DELETE FROM transactions WHERE workspace_id = ? AND id = ? AND provider = 'cash'")
      .run(workspaceId, id).changes > 0
  );
}

export function addSettleEntry(
  workspaceId: number,
  counterpart: string,
  date: string,
  amount: number,
): number {
  return Number(
    getDb()
      .prepare(
        "INSERT INTO settle_entries (workspace_id, counterpart, date, amount) VALUES (?, ?, ?, ?)",
      )
      .run(workspaceId, counterpart, date, amount).lastInsertRowid,
  );
}

export function deleteSettleEntry(workspaceId: number, id: number): boolean {
  return (
    getDb()
      .prepare("DELETE FROM settle_entries WHERE workspace_id = ? AND id = ?")
      .run(workspaceId, id).changes > 0
  );
}

/** Trash (101): a user deletion is reversible; sync/import pruning stays a hard delete. */
export function softDeleteTransaction(
  workspaceId: number,
  id: number,
  db: Database.Database = getDb(),
): boolean {
  return (
    db
      .prepare(
        "UPDATE transactions SET deleted_at = datetime('now'), updated_at = datetime('now') WHERE workspace_id = ? AND id = ? AND deleted_at IS NULL",
      )
      .run(workspaceId, id).changes > 0
  );
}

export function restoreTransaction(
  workspaceId: number,
  id: number,
  db: Database.Database = getDb(),
): boolean {
  return (
    db
      .prepare(
        "UPDATE transactions SET deleted_at = NULL, updated_at = datetime('now') WHERE workspace_id = ? AND id = ? AND deleted_at IS NOT NULL",
      )
      .run(workspaceId, id).changes > 0
  );
}

/** Removes trashed rows older than the grace period (default 30 days). */
export function purgeDeletedTransactions(
  workspaceId: number,
  days = 30,
  db: Database.Database = getDb(),
): number {
  const horizon = `-${Math.max(1, Math.trunc(days))} days`;
  const removed = db.transaction(() => {
    const ids = (
      db
        .prepare(
          `SELECT id FROM transactions
           WHERE workspace_id = ? AND deleted_at IS NOT NULL AND deleted_at < datetime('now', ?)`,
        )
        .all(workspaceId, horizon) as { id: number }[]
    ).map((row) => row.id);
    if (ids.length === 0) return 0;
    cleanDependencies(workspaceId, ids, db);
    let count = 0;
    for (let i = 0; i < ids.length; i += 5000) {
      const chunk = ids.slice(i, i + 5000);
      count += db
        .prepare(
          `DELETE FROM transactions WHERE workspace_id = ? AND id IN (${chunk.map(() => "?").join(",")})`,
        )
        .run(workspaceId, ...chunk).changes;
    }
    return count;
  })();
  if (removed > 0) processFileCleanup();
  return removed;
}
