import "server-only";

import { computeDedupHash } from "../../../lib/dedup";
import { normalizeMerchant } from "@/lib/merchant-normalize";
import { detectKind } from "../../../lib/transfers";
import { enqueueJob } from "@/server/jobs/queue";
import { getDb } from "../../index";
import { resolveAccount } from "../accounts";
import { CAPTURED_PREFIX, matchCapturedCharges } from "../captured-charges";
import { cleanDependencies } from "../imports";
import { processFileCleanup } from "../receipts";
import { requireV3Database, v3Database } from "@/server/v3/db";
import {
  dedupHashFor,
  hasCardCredential,
  legacyGetAccountByNumber,
  legacyResolveAccount,
  type InsertResult,
  type RawTransaction,
} from "./shared";
import { insertTransactionsSync, resolveAccountsForProvider } from "./writes";

/**
 * Drops rows whose provider identifier is already stored for this connection under a different
 * dedup hash: the same movement seen through another source (Wise's activity feed and its
 * statement file describe one transaction differently). Rows stored under the same hash pass,
 * so a pending row can still complete.
 */
export function withoutKnownIdentifiers<T extends RawTransaction>(
  workspaceId: number,
  credentialId: number,
  provider: string,
  transactions: T[],
): T[] {
  const ids = [
    ...new Set(
      transactions
        .map((t) => t.identifier)
        .filter((i) => i != null)
        .map(String),
    ),
  ];
  if (ids.length === 0) return transactions;
  const known = new Map<string, Set<string>>();
  const stmt = getDb().prepare(
    "SELECT identifier, dedup_hash AS hash FROM transactions WHERE workspace_id = ? AND credential_id = ? AND identifier = ?",
  );
  for (const id of ids) {
    for (const row of stmt.all(workspaceId, credentialId, id) as {
      identifier: string;
      hash: string;
    }[]) {
      known.set(row.identifier, (known.get(row.identifier) ?? new Set()).add(row.hash));
    }
  }
  // A row is stored under the legacy hash or the account-identity one (see insertTransactions);
  // the same movement under either is this row, not another source's copy.
  const accountIdStmt = getDb().prepare(
    "SELECT id FROM accounts WHERE workspace_id = ? AND provider = ? AND number = ? LIMIT 1",
  );
  return transactions.filter((t) => {
    const hashes = t.identifier == null ? undefined : known.get(String(t.identifier));
    if (!hashes || hashes.has(dedupHashFor(t))) return true;
    const accountId = (
      accountIdStmt.get(workspaceId, provider, t.accountNumber) as { id: number } | undefined
    )?.id;
    return accountId != null && hashes.has(dedupHashFor(t, `${accountId}:${provider}`));
  });
}

/**
 * Inserts a scrape and, in the same transaction, deletes pending rows of the scraped accounts that the
 * scrape no longer returns. Some scrapers emit a pending charge in a different shape (identifier, date,
 * sign) than its completed form, so the two never dedupe; rows still pending keep their hash and edits.
 */
export async function saveSyncTransactions(
  workspaceId: number,
  transactions: RawTransaction[],
  provider: string,
  credentialId: number,
  syncRunId: number,
  /** Every account the scrape returned, including ones with no rows (a voided charge leaves none). */
  scrapedAccounts: string[],
  /** Durable mode: enqueue post-processing in the same transaction as the save. */
  postProcess?: { enabled: boolean; shadow: boolean; manualOwner?: string | null },
): Promise<InsertResult & { prunedPending: number; postProcessJobId: number | null }> {
  const db = getDb();
  let preResolved: Map<string, number | null> | undefined;
  if (v3Database()) {
    preResolved = await resolveAccountsForProvider(workspaceId, transactions, provider);
  }
  const { result, prunedPending } = db.transaction(() => {
    const result = insertTransactionsSync(
      workspaceId,
      transactions,
      provider,
      credentialId,
      syncRunId,
      preResolved,
    );
    // A charge captured from a bank text folds into its bank twin here, so it never counts twice.
    matchCapturedCharges(db, workspaceId, syncRunId);
    const accounts = [...new Set(scrapedAccounts)];
    let prunedPending = 0;
    if (accounts.length > 0) {
      // Keep the hashes of rows that are still pending in *this* scrape. Do not query by
      // sync_run_id: a test or a retry can reuse the run, and then an older pending row would
      // keep itself alive forever.
      const accountIdStmt = db.prepare(
        "SELECT id FROM accounts WHERE workspace_id = ? AND provider = ? AND number = ? LIMIT 1",
      );
      const accountIdFor = (accountNumber: string): number | null =>
        preResolved
          ? (preResolved.get(accountNumber) ?? null)
          : ((accountIdStmt.get(workspaceId, provider, accountNumber) as { id: number } | undefined)
              ?.id ?? null);
      const keep = new Set<string>();
      for (const txn of transactions) {
        if (txn.status !== "pending") continue;
        keep.add(dedupHashFor(txn));
        const accountId = accountIdFor(txn.accountNumber);
        if (accountId != null) keep.add(dedupHashFor(txn, `${accountId}:${provider}`));
      }
      const keepList = [...keep];
      const accountList = accounts.map(() => "?").join(",");
      const keepClause = keepList.length
        ? `AND dedup_hash NOT IN (${keepList.map(() => "?").join(",")})`
        : "";
      prunedPending = db
        .prepare(
          `DELETE FROM transactions
           WHERE workspace_id = ? AND credential_id = ? AND status = 'pending'
             AND dedup_hash NOT LIKE '${CAPTURED_PREFIX}%'
             AND account_number IN (${accountList}) ${keepClause}`,
        )
        .run(workspaceId, credentialId, ...accounts, ...keepList).changes;
    }
    return { result, prunedPending };
  })();

  // The job lives in the PostgreSQL queue, so it is enqueued once the rows are committed.
  let postProcessJobId: number | null = null;
  if (postProcess?.enabled && result.added + result.updated + prunedPending > 0) {
    const shadow = postProcess.shadow;
    const manual = postProcess.manualOwner;
    const key = shadow
      ? `sync.post_process:${syncRunId}:v2:shadow`
      : manual
        ? `sync.post_process:${syncRunId}:manual`
        : `sync.post_process:${syncRunId}:v2`;
    postProcessJobId = (
      await enqueueJob(requireV3Database(), {
        workspaceId,
        type: "sync.post_process",
        payload: { workspaceId, syncRunId },
        idempotencyKey: key,
        shadow,
        leaseOwner: manual ?? null,
        leaseSeconds: 300,
      })
    ).id;
  }
  return { ...result, prunedPending, postProcessJobId };
}

function resolveStatementAccountLegacy(
  workspaceId: number,
  account: string,
  source: "bank" | "card",
  create = false,
  currency = "ILS",
) {
  const resolved = legacyResolveAccount(workspaceId, {
    provider: "file",
    kind: source,
    number: account,
    label: account,
    // Legacy imports carry no currency and are ILS by default. An explicit currency (from the
    // import screen or a v2 account) keeps a foreign statement in its real units.
    currency,
    create,
  });
  if (resolved && resolved.account.kind !== source) return null;
  return resolved;
}

function hasAccountRow(
  workspaceId: number,
  account: { id: number; provider: string; number: string },
): boolean {
  return (
    getDb()
      .prepare(
        "SELECT 1 FROM accounts WHERE workspace_id = ? AND id = ? AND provider = ? AND number = ? LIMIT 1",
      )
      .get(workspaceId, account.id, account.provider, account.number) !== undefined
  );
}

async function resolveStatementAccountPg(
  workspaceId: number,
  account: string,
  source: "bank" | "card",
  create = false,
  currency = "ILS",
) {
  const resolved = await resolveAccount(workspaceId, {
    provider: "file",
    kind: source,
    number: account,
    label: account,
    currency,
    create,
  });
  if (resolved && resolved.account.kind !== source) return null;
  return resolved;
}

/** Stored rows of one account from a day before `from` to a day after `to` (bank sync and earlier files alike). */
export async function storedForImport(
  workspaceId: number,
  account: string,
  from: string,
  to: string,
  source?: "bank" | "card",
  currency = "ILS",
): Promise<{ date: string; amount: number; description: string }[]> {
  if (source != null) {
    let resolved = v3Database()
      ? await resolveStatementAccountPg(workspaceId, account, source, false, currency)
      : resolveStatementAccountLegacy(workspaceId, account, source, false, currency);
    if (resolved?.account && !hasAccountRow(workspaceId, resolved.account)) {
      resolved = resolveStatementAccountLegacy(workspaceId, account, source, false, currency);
    }
    if (resolved?.ambiguous) return [];
    if (resolved) {
      const { id, number } = resolved.account;
      return getDb()
        .prepare(
          `SELECT substr(date, 1, 10) AS date, charged_amount AS amount, description FROM transactions
           WHERE workspace_id = ? AND (account_id = ? OR (account_id IS NULL AND account_number = ? AND provider = 'file'))
             AND substr(date, 1, 10) BETWEEN date(?, '-1 day') AND date(?, '+1 day')`,
        )
        .all(workspaceId, id, number, from, to) as {
        date: string;
        amount: number;
        description: string;
      }[];
    }
  }
  return getDb()
    .prepare(
      `SELECT substr(date, 1, 10) AS date, charged_amount AS amount, description FROM transactions
       WHERE workspace_id = ? AND account_number = ? AND substr(date, 1, 10) BETWEEN date(?, '-1 day') AND date(?, '+1 day')
         ${source == null ? "" : "AND account_id IS NULL AND provider = 'file'"}`,
    )
    .all(workspaceId, account, from, to) as {
    date: string;
    amount: number;
    description: string;
  }[];
}

/**
 * Inserts one imported statement as its own placeholder sync run (provider 'file'), so the
 * run id is the batch id: rules apply to it like a sync, and undo deletes exactly this batch.
 */
export async function insertFileImport(
  workspaceId: number,
  account: string,
  rows: {
    date: string;
    description: string;
    amount: number;
    seq: number;
    possibleDuplicate?: boolean;
  }[],
  /** Card statements carry refunds as positive amounts, which must stay expenses (not income). */
  source: "bank" | "card" = "bank",
  fileName: string | null = null,
  /** ISO code of the statement units; defaults to ILS for the legacy import path. */
  currency = "ILS",
): Promise<{ batchId: number; added: number }> {
  let resolved = v3Database()
    ? await resolveStatementAccountPg(workspaceId, account, source, true, currency)
    : resolveStatementAccountLegacy(workspaceId, account, source, true, currency);
  if (resolved?.account && !hasAccountRow(workspaceId, resolved.account)) {
    resolved = resolveStatementAccountLegacy(workspaceId, account, source, true, currency);
  }
  const resolvedAccount = resolved?.ambiguous ? null : (resolved?.account ?? null);
  const accountId = resolvedAccount?.id ?? null;
  // A statement belongs to one account. A foreign-currency account stays foreign until the
  // multi-currency layer converts it; labelling its units as shekels is never acceptable.
  const accountCurrency = (currency || resolvedAccount?.currency || "ILS").toUpperCase();
  const unlinkedProvider = resolvedAccount
    ? legacyGetAccountByNumber(workspaceId, resolvedAccount.provider, resolvedAccount.number)
        ?.id === accountId
      ? resolvedAccount.provider
      : null
    : null;
  const db = getDb();
  return db.transaction(() => {
    const runId = Number(
      db
        .prepare(
          "INSERT INTO sync_runs (workspace_id, provider, started_at, completed_at, status, scrape_from_date, file_name) VALUES (?, 'file', '1970-01-01', '1970-01-01', 'completed', '1970-01-01', ?)",
        )
        .run(workspaceId, fileName).lastInsertRowid,
    );
    const existingHashes = db.prepare(
      `SELECT COUNT(*) AS count
       FROM transactions
       WHERE workspace_id = ? AND dedup_hash IN (?, ?)
         AND (account_id = ? OR (account_id IS NULL AND account_number = ? AND provider = ?))`,
    );
    const stmt = db.prepare(
      `INSERT INTO transactions (workspace_id, account_number, account_id, date, processed_date, original_amount, original_currency,
         charged_amount, charged_currency, description, type, status, provider, sync_run_id, dedup_hash, dedup_sequence, kind,
         needs_review, origin, kind_source, memo_source, merchant_key)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'normal', 'completed', 'file', ?, ?, ?, ?,
         ?, 'file', 'default', 'file', ?)
       ON CONFLICT(workspace_id, dedup_hash, dedup_sequence) DO NOTHING`,
    );
    const cardExplainsBill = hasCardCredential(workspaceId);
    const existingByHash = new Map<string, number>();
    const zeroBased = new Set(
      rows.filter((r) => r.seq === 0).map((r) => JSON.stringify([r.date, r.amount, r.description])),
    );
    let added = 0;
    for (const r of rows) {
      const fields = {
        accountNumber: resolvedAccount?.number ?? account,
        date: r.date,
        originalAmount: r.amount,
        originalCurrency: accountCurrency,
        description: r.description,
      };
      const legacyHash = computeDedupHash(fields);
      const hash = resolvedAccount
        ? computeDedupHash({
            ...fields,
            accountIdentity: `${resolvedAccount.id}:${resolvedAccount.provider}`,
          })
        : legacyHash;
      // Both sync's zero-based sequences and older files' one-based sequences can be present.
      // Check the rows that existed before this import, so identical rows in this file survive.
      const sequence = zeroBased.has(JSON.stringify([r.date, r.amount, r.description]))
        ? r.seq
        : r.seq - 1;
      if (resolvedAccount) {
        let count = existingByHash.get(hash);
        if (count == null) {
          count = (
            existingHashes.get(
              workspaceId,
              legacyHash,
              hash,
              accountId,
              resolvedAccount.number,
              unlinkedProvider,
            ) as { count: number }
          ).count;
          existingByHash.set(hash, count);
        }
        if (sequence < count) continue;
      }
      // A statement has no provider type; classify it like the matching source: bank transfer
      // patterns and sign, or a card row (always an expense, refunds included).
      const kind = detectKind(
        r.description,
        source === "card" ? "isracard" : "hapoalim",
        r.amount,
        { cardExplainsBill },
      );
      added += stmt.run(
        workspaceId,
        resolvedAccount?.number ?? account,
        accountId,
        r.date,
        r.date,
        r.amount,
        accountCurrency,
        r.amount,
        accountCurrency,
        r.description,
        runId,
        hash,
        resolvedAccount ? sequence : r.seq,
        kind,
        r.possibleDuplicate || accountCurrency !== "ILS" ? 1 : 0,
        normalizeMerchant(r.description),
      ).changes;
    }
    return { batchId: runId, added };
  })();
}

/** How many rows of one import batch got a category from rules or merchant memory. */
export function countBatchCategories(
  workspaceId: number,
  batchId: number,
): { categorized: number; total: number } {
  const row = getDb()
    .prepare(
      `SELECT COUNT(*) AS total, SUM(CASE WHEN category_id IS NOT NULL THEN 1 ELSE 0 END) AS categorized
       FROM transactions WHERE workspace_id = ? AND sync_run_id = ? AND provider = 'file'`,
    )
    .get(workspaceId, batchId) as { total: number; categorized: number | null };
  return { total: row.total, categorized: row.categorized ?? 0 };
}

/** Flags uncategorized imported expenses for the review queue, the same way a sync does. */
export function flagBatchForReview(workspaceId: number, batchId: number): number {
  return getDb()
    .prepare(
      `UPDATE transactions SET needs_review = 1
       WHERE workspace_id = ? AND sync_run_id = ? AND provider = 'file'
         AND needs_review = 0 AND category_id IS NULL AND kind != 'transfer'`,
    )
    .run(workspaceId, batchId).changes;
}

/** Undo for one import: removes only that batch's rows (provider 'file'), with their children. */
export function deleteFileImport(workspaceId: number, batchId: number): number {
  const db = getDb();
  const removed = db.transaction(() => {
    const ids = (
      db
        .prepare(
          "SELECT id FROM transactions WHERE workspace_id = ? AND sync_run_id = ? AND provider = 'file'",
        )
        .all(workspaceId, batchId) as { id: number }[]
    ).map((row) => row.id);
    // Merchant memory the file taught, unless another row still uses the merchant.
    const keys = db
      .prepare(
        `SELECT DISTINCT merchant_key AS key FROM transactions
         WHERE workspace_id = ? AND sync_run_id = ? AND provider = 'file' AND merchant_key IS NOT NULL`,
      )
      .all(workspaceId, batchId) as { key: string }[];
    const stillUsed = db.prepare(
      `SELECT 1 FROM transactions
       WHERE workspace_id = ? AND merchant_key = ? AND deleted_at IS NULL
         AND NOT (sync_run_id = ? AND provider = 'file')
       LIMIT 1`,
    );
    const forget = db.prepare(
      "DELETE FROM merchant_categories WHERE workspace_id = ? AND merchant_key = ?",
    );
    for (const { key } of keys) {
      if (!stillUsed.get(workspaceId, key, batchId)) forget.run(workspaceId, key);
    }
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
    db.prepare("DELETE FROM sync_runs WHERE workspace_id = ? AND id = ? AND provider = 'file'").run(
      workspaceId,
      batchId,
    );
    return count;
  })();
  if (removed > 0) processFileCleanup();
  return removed;
}

/** Past statement imports, newest first, for the import history list. Undo is deleteFileImport. */
export function listFileImports(workspaceId: number, limit = 50) {
  return getDb()
    .prepare(
      `SELECT r.id, 'sync-' || r.id AS ref, 'sync-' || r.id AS undoRef, r.created_at AS createdAt, r.file_name AS fileName,
         MIN(t.account_number) AS account, COUNT(t.id) AS rows
       FROM sync_runs r JOIN transactions t ON t.sync_run_id = r.id AND t.provider = 'file' AND t.workspace_id = r.workspace_id
       WHERE r.workspace_id = ? AND r.provider = 'file'
       GROUP BY r.id ORDER BY r.id DESC LIMIT ?`,
    )
    .all(workspaceId, limit) as {
    id: number;
    ref: string;
    /** The pre-v2.1 name for the same namespaced reference; kept for compatibility. */
    undoRef: string;
    createdAt: string;
    fileName: string | null;
    account: string;
    rows: number;
  }[];
}
