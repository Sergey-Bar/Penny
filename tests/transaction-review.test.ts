import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-review-"));

let db: ReturnType<typeof import("@/server/db/index").getDb>;
let queries: typeof import("@/server/db/queries/transactions");

beforeAll(async () => {
  db = (await import("@/server/db/index")).getDb();
  queries = await import("@/server/db/queries/transactions");
});

function addSuggestion(): number {
  const run = Number(
    db
      .prepare(
        `INSERT INTO sync_runs (workspace_id, provider, started_at, completed_at, status, scrape_from_date)
         VALUES (1, 'leumi', datetime('now'), datetime('now'), 'completed', '1970-01-01')`,
      )
      .run().lastInsertRowid,
  );
  const category = db
    .prepare("SELECT id FROM categories WHERE workspace_id = 1 AND kind = 'expense' LIMIT 1")
    .get() as { id: number };
  return Number(
    db
      .prepare(
        `INSERT INTO transactions
           (workspace_id, account_number, date, processed_date, original_amount, original_currency,
            charged_amount, charged_currency, description, type, status, provider, sync_run_id,
            dedup_hash, dedup_sequence, kind, category_id, category_origin, category_confidence,
            needs_review)
         VALUES (1, 'R-1', '2026-01-01', '2026-01-01', -10, 'ILS', -10, 'ILS', 'Suggested row',
                 'normal', 'completed', 'leumi', ?, ?, 0, 'expense', ?, 'memory', 0.9, 1)`,
      )
      .run(run, `review-${Math.random()}`, category.id).lastInsertRowid,
  );
}

describe("rejectTransactionSuggestion", () => {
  it("clears the proposed category and the review flag", () => {
    const id = addSuggestion();
    expect(queries.rejectTransactionSuggestion(1, id)).toBe(true);
    expect(queries.getTransactionContext(1, id)).toMatchObject({
      categoryId: null,
      categoryOrigin: "none",
    });
    const row = db
      .prepare("SELECT needs_review AS needsReview FROM transactions WHERE id = ?")
      .get(id) as {
      needsReview: number;
    };
    expect(row.needsReview).toBe(0);
  });

  it("refuses a row that is not in review", () => {
    const id = addSuggestion();
    db.prepare("UPDATE transactions SET needs_review = 0 WHERE id = ?").run(id);
    expect(queries.rejectTransactionSuggestion(1, id)).toBe(false);
  });
});
