import { describe, expect, it, beforeAll } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";

let getDb: typeof import("@/server/db/index").getDb;
let categorizeLocally: typeof import("@/server/sync/categorize-local").categorizeLocally;
let normalizeMerchant: typeof import("@/server/lib/merchant-memory").normalizeMerchant;
let runId = 1;
let hashSeq = 0;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-categorize-local-"));
  getDb = (await import("@/server/db/index")).getDb;
  ({ categorizeLocally } = await import("@/server/sync/categorize-local"));
  ({ normalizeMerchant } = await import("@/server/lib/merchant-memory"));
  const db = getDb();
  const existing = db.prepare("SELECT id FROM sync_runs LIMIT 1").get() as
    { id: number } | undefined;
  runId =
    existing?.id ??
    Number(
      db
        .prepare(
          `INSERT INTO sync_runs (workspace_id, provider, started_at, completed_at, status, scrape_from_date)
           VALUES (1, 'leumi', datetime('now'), datetime('now'), 'completed', '1970-01-01')`,
        )
        .run().lastInsertRowid,
    );
});

function addTransaction(description: string): number {
  const db = getDb();
  return Number(
    db
      .prepare(
        `INSERT INTO transactions
           (workspace_id, account_number, date, processed_date, original_amount, original_currency,
            charged_amount, charged_currency, description, type, status, provider, sync_run_id, dedup_hash,
            dedup_sequence, kind, category_id)
         VALUES (1, 'LOCAL-1', '2024-02-01', '2024-02-01', -10, 'ILS', -10, 'ILS', ?, 'normal',
                 'completed', 'leumi', ?, ?, 0, 'expense', NULL)`,
      )
      .run(description, runId, `hash-${description}-${hashSeq++}`).lastInsertRowid,
  );
}

describe("categorizeLocally", () => {
  it("uses merchant memory, then the dictionary, and leaves unknown rows alone", () => {
    const db = getDb();
    const groceries = db
      .prepare(
        "SELECT id FROM categories WHERE workspace_id = 1 AND kind = 'expense' AND name = 'Groceries'",
      )
      .get() as { id: number };
    const restaurants = db
      .prepare(
        "SELECT id FROM categories WHERE workspace_id = 1 AND kind = 'expense' AND name = 'Restaurants'",
      )
      .get() as { id: number };
    db.prepare(
      `INSERT INTO merchant_categories (workspace_id, merchant_key, category_id, kind, source)
       VALUES (1, ?, ?, 'expense', 'user')`,
    ).run(normalizeMerchant("מרקאט"), restaurants.id);
    // A remembered row whose remembered kind does not match the row kind must be ignored.
    db.prepare(
      `INSERT INTO merchant_categories (workspace_id, merchant_key, category_id, kind, source)
       VALUES (1, ?, ?, 'income', 'user')`,
    ).run(normalizeMerchant("חנות עם זיכרון"), groceries.id);

    const memoryRow = addTransaction("מרקאט");
    const dictionaryRow = addTransaction("שופרסל דיל");
    const unknownRow = addTransaction("חנות עם זיכרון");
    const unchanged = addTransaction("ספק לא מוכר בעליל");

    const done = categorizeLocally(1);
    expect(done).toBeGreaterThanOrEqual(2);
    const rows = db
      .prepare("SELECT id, category_id AS categoryId FROM transactions WHERE id IN (?, ?, ?, ?)")
      .all(memoryRow, dictionaryRow, unknownRow, unchanged) as {
      id: number;
      categoryId: number | null;
    }[];
    const byId = new Map(rows.map((row) => [row.id, row.categoryId]));
    expect(byId.get(memoryRow)).toBe(restaurants.id);
    expect(byId.get(dictionaryRow)).toBe(groceries.id);
    expect(byId.get(unknownRow)).toBeNull();
    expect(byId.get(unchanged)).toBeNull();
    const hits = db
      .prepare("SELECT hit_count AS hits FROM merchant_categories WHERE merchant_key = ?")
      .get(normalizeMerchant("מרקאט")) as { hits: number };
    expect(hits.hits).toBe(1);
  });

  it("is a no-op when nothing is uncategorized", () => {
    expect(categorizeLocally(1)).toBe(0);
  });
});

describe("categorizeLocally parent memory", () => {
  it("applies a remembered parent category instead of dropping it", () => {
    const db = getDb();
    const parent = db
      .prepare(
        `INSERT INTO categories (workspace_id, parent_id, name, color, icon, kind, budget_mode)
         VALUES (1, NULL, 'Parent Test', '#000000', NULL, 'expense', 'budgeted')`,
      )
      .run().lastInsertRowid as number;
    // A true parent is not a leaf; without a child the leaves-only list would include it.
    db.prepare(
      `INSERT INTO categories (workspace_id, parent_id, name, color, icon, kind, budget_mode)
       VALUES (1, ?, 'Child Test', '#000000', NULL, 'expense', 'budgeted')`,
    ).run(parent);
    const merchant = "parent merchant test";
    db.prepare(
      `INSERT INTO merchant_categories (workspace_id, merchant_key, category_id, kind, source)
       VALUES (1, ?, ?, 'expense', 'user')`,
    ).run(normalizeMerchant(merchant), parent);
    const txn = addTransaction(merchant);
    categorizeLocally(1);
    expect(
      db.prepare("SELECT category_id AS categoryId FROM transactions WHERE id = ?").get(txn),
    ).toEqual({ categoryId: parent });
  });
});

describe("categorizeLocally foreign memory", () => {
  it("ignores a remembered category that is not in this workspace", () => {
    const db = getDb();
    db.prepare(
      "INSERT OR IGNORE INTO workspaces (id, name, slug) VALUES (2, 'Other', 'other')",
    ).run();
    const foreign = Number(
      db
        .prepare(
          `INSERT INTO categories (workspace_id, parent_id, name, color, icon, kind, budget_mode)
           VALUES (2, NULL, 'Foreign Category', '#000000', NULL, 'expense', 'budgeted')`,
        )
        .run().lastInsertRowid,
    );
    const merchant = "foreign memory merchant";
    db.prepare(
      `INSERT INTO merchant_categories (workspace_id, merchant_key, category_id, kind, source)
       VALUES (1, ?, ?, 'expense', 'user')`,
    ).run(normalizeMerchant(merchant), foreign);
    const txn = addTransaction(merchant);
    categorizeLocally(1);
    expect(
      db.prepare("SELECT category_id AS categoryId FROM transactions WHERE id = ?").get(txn),
    ).toEqual({ categoryId: null });
  });
});

describe("categorizeLocally modes", () => {
  function setMode(mode: string) {
    getDb()
      .prepare(
        `INSERT INTO workspace_settings (workspace_id, key, value, updated_at)
         VALUES (1, 'categorization_mode', ?, datetime('now'))
         ON CONFLICT(workspace_id, key) DO UPDATE SET value = excluded.value`,
      )
      .run(mode);
  }

  function row(id: number) {
    return getDb()
      .prepare(
        "SELECT category_id AS categoryId, category_origin AS origin, needs_review AS needsReview FROM transactions WHERE id = ?",
      )
      .get(id) as { categoryId: number | null; origin: string | null; needsReview: number };
  }

  it("hybrid writes a dictionary hit and sends merchant memory to review", () => {
    const db = getDb();
    setMode("hybrid");
    const dictionary = addTransaction("שופרסל דיל");
    const memory = addTransaction("מרקאט");
    expect(categorizeLocally(1)).toBeGreaterThanOrEqual(2);
    expect(row(dictionary)).toMatchObject({ origin: "dictionary", needsReview: 0 });
    expect(row(memory)).toMatchObject({ origin: "memory", needsReview: 1 });
    const reasons = db
      .prepare("SELECT category_reasons_json AS reasons FROM transactions WHERE id = ?")
      .get(memory) as { reasons: string };
    expect(JSON.parse(reasons.reasons)).toContainEqual({ code: "suggestedForReview" });
  });

  it("review queues every inferred category", () => {
    setMode("review");
    const dictionary = addTransaction("שופרסל דיל");
    const memory = addTransaction("מרקאט");
    expect(categorizeLocally(1)).toBeGreaterThanOrEqual(2);
    expect(row(dictionary).needsReview).toBe(1);
    expect(row(memory).needsReview).toBe(1);
  });

  it("auto writes merchant memory without a review flag", () => {
    setMode("auto");
    const memory = addTransaction("מרקאט");
    expect(categorizeLocally(1)).toBeGreaterThanOrEqual(1);
    expect(row(memory)).toMatchObject({ origin: "memory", needsReview: 0 });
    setMode("hybrid");
  });
});

describe("automatic category safeguards", () => {
  function split(id: number, categoryId: number) {
    getDb()
      .prepare(
        `INSERT INTO transaction_allocations(transaction_id, position, category_id, amount_cents)
       VALUES (?, 1, ?, 601), (?, 2, NULL, 399)`,
      )
      .run(id, categoryId, id);
  }

  function allocations(id: number) {
    return getDb()
      .prepare(
        "SELECT amount_cents FROM transaction_allocations WHERE transaction_id = ? ORDER BY position",
      )
      .pluck()
      .all(id);
  }

  function category() {
    return getDb()
      .prepare("SELECT id FROM categories WHERE workspace_id=1 AND name='Restaurants'")
      .pluck()
      .get() as number;
  }

  it("keeps review flags on dictionary matches and skips manual blanks and reconciled splits", () => {
    const db = getDb();
    const reviewed = addTransaction("שופרסל דיל");
    const manual = addTransaction("שופרסל דיל");
    const allocated = addTransaction("שופרסל דיל");
    db.prepare("UPDATE transactions SET needs_review = 1 WHERE id = ?").run(reviewed);
    db.prepare("UPDATE transactions SET category_source = 'user' WHERE id = ?").run(manual);
    split(allocated, category());

    expect(categorizeLocally(1)).toBe(1);
    expect(categorizeLocally(1)).toBe(0);
    expect(
      db
        .prepare("SELECT category_origin, needs_review FROM transactions WHERE id = ?")
        .get(reviewed),
    ).toEqual({ category_origin: "dictionary", needs_review: 1 });
    expect(
      db
        .prepare("SELECT category_id FROM transactions WHERE id IN (?, ?)")
        .pluck()
        .all(manual, allocated),
    ).toEqual([null, null]);
    expect(allocations(allocated)).toEqual([601, 399]);
  });

  it("credits only the matched legacy merchant key once across replays", async () => {
    const { normalizeMerchantV1 } = await import("@/lib/merchant-normalize");
    const db = getDb();
    const description = "PAYPAL *SyntheticStore";
    const key = normalizeMerchantV1(description);
    expect(key).not.toBe(normalizeMerchant(description));
    db.prepare(
      `INSERT INTO merchant_categories (workspace_id, merchant_key, category_id, kind, source)
      VALUES (1, ?, ?, 'expense', 'user')`,
    ).run(key, category());
    addTransaction(description);
    split(addTransaction(description), category());
    expect(categorizeLocally(1)).toBe(1);
    expect(categorizeLocally(1)).toBe(0);
    expect(
      db
        .prepare("SELECT hit_count FROM merchant_categories WHERE merchant_key = ?")
        .pluck()
        .get(key),
    ).toBe(1);
  });

  it("reports only applied suggestions when a split or another choice supersedes a preview", async () => {
    const { POST } = await import("@/app/api/categorize/apply/route");
    const ids = Array.from({ length: 3 }, () => addTransaction("SyntheticPreview"));
    split(ids[0], category());
    getDb().prepare("UPDATE transactions SET category_id = ? WHERE id = ?").run(category(), ids[1]);
    const assignments = ids.map((transactionId) => ({
      transactionId,
      categoryName: "Groceries",
      isNew: false,
    }));
    const response = await POST(
      new Request("http://localhost/api/categorize/apply", {
        method: "POST",
        body: JSON.stringify({ assignments }),
      }),
    );
    expect(await response.json()).toMatchObject({ appliedCount: 1, skippedCount: 2 });
    expect(allocations(ids[0])).toEqual([601, 399]);
  });

  it("protects allocations in rule preview, sync, retroactive application and undo", async () => {
    const rules = await import("@/server/db/queries/rules");
    const db = getDb();
    const name = "SyntheticSplit";
    const categoryId = category();
    const rule = { field: "merchant", op: "equals", value: name, categoryId } as const;
    const allocated = addTransaction(name);
    const reviewed = addTransaction(name);
    split(allocated, categoryId);
    db.prepare("UPDATE transactions SET needs_review = 1 WHERE id = ?").run(reviewed);
    rules.createRule(1, rule);
    expect(rules.previewRule(1, rule).count).toBe(1);
    expect(rules.applyRulesToSyncRun(1, runId)).toBe(1);
    expect(
      db.prepare("SELECT category_id, needs_review FROM transactions WHERE id = ?").get(reviewed),
    ).toEqual({ category_id: categoryId, needs_review: 1 });
    expect(rules.applyRuleToPast(1, { ...rule, categoryId: undefined, kind: "transfer" })).toBe(0);

    const later = addTransaction(name);
    const sibling = addTransaction(name);
    const { applied, undoToken } = rules.applyRuleToPastWithUndo(1, rule);
    expect(applied).toBe(2);
    split(later, categoryId);
    expect(() => rules.undoRuleApplication(1, undoToken!)).toThrow(/split/);
    expect(
      db.prepare("SELECT category_id FROM transactions WHERE id = ?").pluck().get(sibling),
    ).toBe(categoryId);
    expect(allocations(allocated)).toEqual([601, 399]);
    expect(allocations(later)).toEqual([601, 399]);
  });
});
