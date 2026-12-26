import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { NormalizedRow } from "@/lib/import/types";
import type { SqlValue } from "@penny/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import { closeV3Databases } from "@/server/v3/db";
import { normalizeMerchant } from "@/lib/merchant-normalize";

process.env.PENNY_DATA_DIR = `${process.env.TEMP ?? process.env.TMP ?? "."}/penny-save-cov-${process.pid}`;

let pg: TestDatabase;
let save: typeof import("@/server/lib/import/save");
let accountCounter = 0;

const query = (sql: string, params: SqlValue[] = []) => pg.owner.query(sql, params);
const first = async (sql: string, params: SqlValue[] = []) => (await query(sql, params)).rows[0];

const row = (accountId: number, overrides: Record<string, unknown> = {}): NormalizedRow => ({
  rowIndex: 1,
  date: "2024-05-05",
  processedDate: "2024-05-05",
  description: "Coverage row",
  amount: 100,
  kind: "expense",
  signedAmount: -100,
  refund: false,
  accountId,
  categoryId: null,
  categorySource: "none",
  tags: [],
  owner: null,
  businessSharePct: 0,
  memo: null,
  originalAmount: 100,
  originalCurrency: "ILS",
  installmentNumber: null,
  installmentTotal: null,
  identifier: null,
  balance: null,
  kindSource: "sign",
  confidence: 0.9,
  reasons: [],
  ...overrides,
});

async function account(provider = "leumi") {
  accountCounter += 1;
  const result = await query(
    `INSERT INTO accounts (workspace_id, provider, kind, number, label, currency)
     VALUES (1, $1, 'bank', $2, $3, 'ILS') RETURNING id::text AS id, number, provider`,
    [provider, `cov-${accountCounter}`, `Coverage ${accountCounter}`],
  );
  return {
    id: Number(result.rows[0].id),
    number: result.rows[0].number as string,
    provider: result.rows[0].provider as string,
  };
}

async function insertStored(input: {
  accountId: number;
  accountNumber: string;
  date: string;
  description: string;
  dedupHash: string;
  dedupSequence?: number;
}) {
  const run = await query(
    `INSERT INTO sync_runs (workspace_id, provider, status, scrape_from_date, started_at)
     VALUES (1, 'leumi', 'completed', '1970-01-01', '2026-01-01') RETURNING id::text AS id`,
  );
  await query(
    `INSERT INTO transactions
       (workspace_id, account_number, account_id, date, processed_date, original_amount,
        original_currency, charged_amount, description, type, status, provider, sync_run_id,
        dedup_hash, dedup_sequence, kind)
     VALUES (1, $1, $2, $3, $3, -100, 'ILS', -100, $4, 'normal', 'completed', 'leumi', $5, $6, $7, 'expense')`,
    [
      input.accountNumber,
      input.accountId,
      input.date,
      input.description,
      Number(run.rows[0].id),
      input.dedupHash,
      input.dedupSequence ?? 0,
    ],
  );
}

async function insertRule(actions: Record<string, unknown>, contains: string) {
  await query(
    `INSERT INTO rules (workspace_id, conditions_json, actions_json, match_mode, stop_on_match, priority, enabled)
     VALUES (1, $1::jsonb, $2::jsonb, 'all', true, 0, true)`,
    [
      JSON.stringify([{ field: "merchant", op: "contains", value: contains }]),
      JSON.stringify(actions),
    ],
  );
}

beforeAll(async () => {
  pg = await createTestDatabase("penny_save_cov");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home') ON CONFLICT DO NOTHING");
  await query(
    `INSERT INTO categories (workspace_id, name, color, kind) VALUES
       (1, 'Groceries', '#000000', 'expense'), (1, 'Salary', '#000000', 'income')
     ON CONFLICT DO NOTHING`,
  );
  save = await import("@/server/lib/import/save");
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await pg?.close();
  await stopSharedPostgres();
});

beforeEach(async () => {
  delete process.env.PENNY_BACKEND_V2;
  await query("DELETE FROM rules WHERE workspace_id = 1");
});

describe("import save coverage", () => {
  it("applies every rule action, handles null note/payee and missing row accounts", async () => {
    const acc = await account();
    await insertRule(
      {
        addTags: ["r1", "r2", " "],
        removeTags: ["remove-me", "missing"],
        setOwner: null,
        setBusinessPct: 25,
        setNote: "rule note",
        setPayeeName: "Renamed Merchant",
        excludeFromReports: true,
      },
      "action merchant",
    );
    await insertRule({ setNote: null, setPayeeName: null, addTags: ["x"] }, "empty payee row");
    await insertStored({
      accountId: acc.id,
      accountNumber: acc.number,
      date: "2024-05-05",
      description: "Blank hash stored",
      dedupHash: "",
    });

    const saved = await save.saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [
        row(acc.id, {
          rowIndex: 1,
          description: "Action merchant row",
          tags: ["keep", "remove-me", "r1"],
          kindSource: "sign",
        }),
        row(acc.id, {
          rowIndex: 2,
          description: "Empty payee row",
        }),
        row(999_999, {
          rowIndex: 3,
          description: "Missing account row",
        }),
      ],
    });
    expect(saved.errors).toBe(2);

    const stored = await first(
      `SELECT description, memo, owner, business_share_pct AS "businessPct", is_excluded AS excluded
         FROM transactions WHERE import_batch_id = $1 AND description = 'Renamed Merchant'`,
      [saved.batchId],
    );
    expect(stored).toMatchObject({
      description: "Renamed Merchant",
      memo: "rule note",
      owner: null,
      businessPct: 25,
      excluded: true,
    });
    const tags = (
      await query(
        `SELECT t.tag FROM transaction_tags t
           JOIN transactions tx ON tx.id = t.transaction_id
          WHERE tx.import_batch_id = $1 AND tx.description = 'Renamed Merchant' ORDER BY t.tag`,
        [saved.batchId],
      )
    ).rows.map((entry) => entry.tag);
    expect(tags).toEqual(["keep", "r1", "r2"]);

    const emptyRow = await first(
      `SELECT description, memo FROM transactions
        WHERE import_batch_id = $1 AND import_row_index = 2`,
      [saved.batchId],
    );
    expect(emptyRow).toBeUndefined();
  });

  it("honors the env backend mode when enqueueing post-commit jobs", async () => {
    const acc = await account();
    process.env.PENNY_BACKEND_V2 = "shadow";
    const saved = await save.saveImport({
      workspaceId: 1,
      accountId: acc.id,
      origin: "upload",
      rows: [row(acc.id, { description: "Env backend row" })],
    });
    expect(saved.added).toBe(1);
    const jobs = (
      await import("@/server/db")
    )
      .getDb()
      .prepare("SELECT type, shadow FROM jobs WHERE workspace_id = 1 AND type = 'import.finalize'")
      .all();
    expect(jobs).toEqual([{ type: "import.finalize", shadow: 1 }]);
  });

  it("categorizes uncategorized rows with leaf, parent, missing and mismatched memory", async () => {
    await query("INSERT INTO workspaces (id, name, slug) VALUES (2, 'Categorize', 'categorize') ON CONFLICT DO NOTHING");
    await query("INSERT INTO workspaces (id, name, slug) VALUES (3, 'Foreign', 'foreign') ON CONFLICT DO NOTHING");
    const leaf = Number(
      (
        await query(
          `INSERT INTO categories (workspace_id, name, color, kind)
           VALUES (2, 'Cov Leaf', '#000000', 'expense') RETURNING id::text AS id`,
        )
      ).rows[0].id,
    );
    const parent = Number(
      (
        await query(
          `INSERT INTO categories (workspace_id, name, color, kind, parent_id)
           VALUES (2, 'Cov Parent', '#000000', 'expense', NULL) RETURNING id::text AS id`,
        )
      ).rows[0].id,
    );
    await query(
      `INSERT INTO categories (workspace_id, name, color, kind, parent_id)
       VALUES (2, 'Cov Child', '#000000', 'expense', $1)`,
      [parent],
    );
    const income = Number(
      (
        await query(
          `INSERT INTO categories (workspace_id, name, color, kind)
           VALUES (2, 'Cov Income', '#000000', 'income') RETURNING id::text AS id`,
        )
      ).rows[0].id,
    );
    await query(
      `INSERT INTO categories (workspace_id, name, color, kind)
       VALUES (2, 'Food Delivery', '#000000', 'expense')`,
    );

    const run = await query(
      `INSERT INTO sync_runs (workspace_id, provider, status, scrape_from_date, started_at)
       VALUES (2, 'leumi', 'completed', '1970-01-01', '2026-01-01') RETURNING id::text AS id`,
    );
    const runId = Number(run.rows[0].id);
    let hashSeq = 0;
    const addTxn = async (description: string, kind = "expense") =>
      Number(
        (
          await query(
            `INSERT INTO transactions
               (workspace_id, account_number, date, processed_date, original_amount, original_currency,
                charged_amount, description, type, status, provider, sync_run_id, dedup_hash,
                dedup_sequence, kind)
             VALUES (2, 'C-1', '2026-02-01', '2026-02-01', -10, 'ILS', -10, $1, 'normal',
                     'completed', 'leumi', $2, $3, 0, $4)
             RETURNING id::text AS id`,
            [description, runId, `cov-hash-${hashSeq++}`, kind],
          )
        ).rows[0].id,
      );

    const remember = async (merchant: string, categoryId: number, kind: "expense" | "income") => {
      await query(
        `INSERT INTO merchant_categories (workspace_id, merchant_key, category_id, kind, source)
         VALUES (2, $1, $2, $3, 'user')
         ON CONFLICT (workspace_id, merchant_key) DO UPDATE SET category_id = excluded.category_id, kind = excluded.kind`,
        [normalizeMerchant(merchant), categoryId, kind],
      );
    };

    const foreign = Number(
      (
        await query(
          `INSERT INTO categories (workspace_id, name, color, kind)
           VALUES (3, 'Foreign Cov', '#000000', 'expense') RETURNING id::text AS id`,
        )
      ).rows[0].id,
    );
    await remember("CovLeafMemory", leaf, "expense");
    await remember("CovParentMemory", parent, "expense");
    await remember("CovMissingMemory", foreign, "expense");
    await remember("CovKindMismatch", income, "income");
    await remember("CovOtherKindMemory", income, "expense");

    const leafTxn = await addTxn("CovLeafMemory");
    const parentTxn = await addTxn("CovParentMemory");
    const missingTxn = await addTxn("CovMissingMemory");
    const mismatchTxn = await addTxn("CovKindMismatch");
    await addTxn("CovOtherKindMemory");

    await query(
      `INSERT INTO workspace_settings (workspace_id, key, value, updated_at)
       VALUES (2, 'categorization_mode', 'review', now())
       ON CONFLICT (workspace_id, key) DO UPDATE SET value = excluded.value`,
    );
    const done = await save.categorizeWorkspaceLocally(2, pg.owner);
    console.log(
      "DEBUG done",
      done,
      (await query("SELECT id::text, category_id::text, kind, description FROM transactions WHERE workspace_id = 2"))
        .rows,
      (await query("SELECT merchant_key, category_id::text, kind FROM merchant_categories WHERE workspace_id = 2"))
        .rows,
      (await query("SELECT id::text, name, kind, parent_id::text FROM categories WHERE workspace_id = 2"))
        .rows,
      (await query("SELECT key, value FROM workspace_settings WHERE workspace_id = 2")).rows,
    );

    const catOf = async (id: number) =>
      (
        await first(
          "SELECT category_id::text AS categoryId, needs_review AS \"needsReview\" FROM transactions WHERE id = $1",
          [id],
        )
      ) as { categoryId: string | null; needsReview: boolean };
    expect(Number((await catOf(leafTxn)).categoryId)).toBe(leaf);
    expect(Number((await catOf(parentTxn)).categoryId)).toBe(parent);
    expect((await catOf(parentTxn)).needsReview).toBe(true);
    expect((await catOf(missingTxn)).categoryId).toBeNull();
    expect((await catOf(mismatchTxn)).categoryId).toBeNull();

    await query(
      `UPDATE workspace_settings SET value = 'hybrid'
        WHERE workspace_id = 2 AND key = 'categorization_mode'`,
    );
    const dictionaryTxn = await addTxn("Wolt");
    const unknownIncome = await addTxn("Unknown income merchant", "income");
    await save.categorizeWorkspaceLocally(2, pg.owner);
    expect(Number((await catOf(dictionaryTxn)).categoryId)).toBeGreaterThan(0);
    expect((await catOf(dictionaryTxn)).needsReview).toBe(false);
    expect((await catOf(unknownIncome)).categoryId).toBeNull();
    expect(addTxn).toBeTypeOf("function");
  });
});
