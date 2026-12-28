import "server-only";

import { isGeneric, listGenericPatterns } from "../../../lib/generic-descriptions";
import { getDb } from "../../index";
import { AUTO_CATEGORY_ELIGIBLE } from "./shared";

export function getTransactionsForCategorization(
  workspaceId: number,
  ids: number[],
): {
  id: number;
  description: string;
  chargedAmount: number;
  originalCurrency: string;
  memo: string | null;
}[] {
  if (ids.length === 0) return [];
  const placeholders = ids.map(() => "?").join(",");
  const rows = getDb()
    .prepare(
      `SELECT id, description, charged_amount as chargedAmount,
              original_currency as originalCurrency, memo
       FROM transactions WHERE workspace_id = ? AND id IN (${placeholders})`,
    )
    .all(workspaceId, ...ids) as {
    id: number;
    description: string;
    chargedAmount: number;
    originalCurrency: string;
    memo: string | null;
  }[];
  // Generic descriptions ("העברה") say nothing about the merchant: memory, dictionary and AI all skip them, so they stay in review.
  const generic = listGenericPatterns(workspaceId);
  return generic.length ? rows.filter((r) => !isGeneric(r.description, generic)) : rows;
}

export function updateTransactionCategory(
  workspaceId: number,
  id: number,
  categoryId: number,
  source: "ai" | "user",
): void {
  getDb()
    .prepare(
      `UPDATE transactions
       SET category_id = ?, category_source = ?, updated_at = datetime('now')
       WHERE workspace_id = ? AND id = ?
       AND EXISTS (SELECT 1 FROM categories c WHERE c.id = ? AND c.workspace_id = transactions.workspace_id)`,
    )
    // The category must belong to the same workspace, so a member can't point rows at another's.
    .run(categoryId, source, workspaceId, id, categoryId);
}

export function batchUpdateCategories(
  workspaceId: number,
  updates: {
    id: number;
    categoryId: number;
    aiConfidence?: number | null;
    /** memory, dictionary, pattern, rule, ai: why this row got its category. */
    origin?: string | null;
    confidence?: number | null;
    reasons?: unknown;
    needsReview?: boolean;
  }[],
): Set<number> {
  const db = getDb();
  const stmt = db.prepare(
    `UPDATE transactions
     SET category_id = ?, category_source = 'ai', ai_confidence = ?,
         category_origin = COALESCE(?, category_origin),
         category_confidence = ?,
         category_reasons_json = ?,
         needs_review = CASE WHEN ? THEN 1 ELSE needs_review END,
         updated_at = datetime('now')
     WHERE workspace_id = ? AND id = ? AND category_id IS NULL AND kind != 'transfer'
     AND ${AUTO_CATEGORY_ELIGIBLE}
     AND EXISTS (SELECT 1 FROM categories c WHERE c.id = ? AND c.workspace_id = transactions.workspace_id)`,
  );

  // Set review only for rows we actually categorize. An existing flag may be for FX or a duplicate.
  const applied = new Set<number>();
  db.transaction(() => {
    for (const update of updates) {
      const reasons =
        update.reasons == null
          ? null
          : typeof update.reasons === "string"
            ? update.reasons
            : JSON.stringify(update.reasons);
      const result = stmt.run(
        update.categoryId,
        update.aiConfidence ?? null,
        update.origin ?? null,
        update.confidence ?? update.aiConfidence ?? null,
        reasons,
        update.needsReview ? 1 : 0,
        workspaceId,
        update.id,
        update.categoryId,
      );
      if (result.changes) applied.add(update.id);
    }
  })();
  return applied;
}

export function setTransactionNeedsReview(workspaceId: number, id: number, value: boolean): void {
  getDb()
    .prepare(
      `UPDATE transactions
       SET needs_review = ?, updated_at = datetime('now')
       WHERE workspace_id = ? AND id = ?`,
    )
    .run(value ? 1 : 0, workspaceId, id);
}

/** Dismiss a suggestion: clear the proposed category but keep the merchant memory. */
export function rejectTransactionSuggestion(workspaceId: number, id: number): boolean {
  return (
    getDb()
      .prepare(
        `UPDATE transactions
         SET category_id = NULL, category_source = NULL, category_origin = 'none',
             category_confidence = NULL, needs_review = 0, updated_at = datetime('now')
         WHERE workspace_id = ? AND id = ? AND needs_review = 1`,
      )
      .run(workspaceId, id).changes > 0
  );
}

interface TransactionContext {
  id: number;
  description: string;
  categoryId: number | null;
  categorySource: "ai" | "user" | null;
  categoryOrigin?: string | null;
  categoryConfidence?: number | null;
  kind: "expense" | "income" | "transfer";
  provider: string;
}

export function getTransactionContext(workspaceId: number, id: number): TransactionContext | null {
  const row = getDb()
    .prepare(
      `SELECT id, description, category_id as categoryId,
              category_source as categorySource, category_origin as categoryOrigin,
              category_confidence as categoryConfidence, kind, provider
       FROM transactions WHERE workspace_id = ? AND id = ?`,
    )
    .get(workspaceId, id) as TransactionContext | undefined;
  return row ?? null;
}

export function batchSetNeedsReview(
  workspaceId: number,
  updates: { id: number; needsReview: boolean }[],
): void {
  if (updates.length === 0) return;
  const db = getDb();
  const stmt = db.prepare(
    `UPDATE transactions
     SET needs_review = ?, updated_at = datetime('now')
     WHERE workspace_id = ? AND id = ?`,
  );
  db.transaction(() => {
    for (const { id, needsReview } of updates) {
      stmt.run(needsReview ? 1 : 0, workspaceId, id);
    }
  })();
}

export interface NeedsReviewCount {
  categoryId: number;
  count: number;
}

export function getNeedsReviewCountByCategory(
  workspaceId: number,
  from: string,
  to: string,
): NeedsReviewCount[] {
  return getDb()
    .prepare(
      `SELECT c.category_id as categoryId, COUNT(DISTINCT c.id) as count
       FROM category_transactions c
       JOIN transactions t ON t.id = c.id
       WHERE c.workspace_id = ? AND c.date >= ? AND c.date <= ?
         AND c.status = 'completed'
         AND c.kind = 'expense'
         AND c.needs_review = 1
         AND c.category_id IS NOT NULL
         AND t.deleted_at IS NULL
         AND UPPER(COALESCE(c.charged_currency, c.original_currency, 'ILS')) = 'ILS'
       GROUP BY c.category_id`,
    )
    .all(workspaceId, from, to) as NeedsReviewCount[];
}
