import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import { closeV3Databases } from "@/server/v3/db";

let pg: TestDatabase;
let forgetMerchant: typeof import("@/server/lib/import/forget").forgetMerchant;
let normalizeMerchant: typeof import("@/lib/merchant-normalize").normalizeMerchant;
let categoryId = 0;

beforeAll(async () => {
  pg = await createTestDatabase("penny_forget");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg.owner.query(
    "INSERT INTO workspaces (id, name, slug) VALUES (1, 'Forget', 'forget') ON CONFLICT DO NOTHING",
  );
  const cat = await pg.owner.query(
    `INSERT INTO categories (workspace_id, name, color, kind) VALUES (1, 'Groceries', '#000000', 'expense')
     RETURNING id::text AS id`,
  );
  categoryId = Number(cat.rows[0].id);
  const run = await pg.owner.query(
    `INSERT INTO sync_runs (workspace_id, provider, status, scrape_from_date, started_at)
     VALUES (1, 'file', 'completed', '1970-01-01', '1970-01-01') RETURNING id::text AS id`,
  );
  (globalThis as { __forgetRun?: number }).__forgetRun = Number(run.rows[0].id);
  ({ forgetMerchant } = await import("@/server/lib/import/forget"));
  ({ normalizeMerchant } = await import("@/lib/merchant-normalize"));
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await pg?.close();
  await stopSharedPostgres();
});

async function insertTxn(input: {
  description: string;
  chargedAmount: number;
  syncRunId: number;
  hash: string;
  categoryId: number;
  categorySource: string | null;
  categoryOrigin: string;
}): Promise<number> {
  const result = await pg.owner.query(
    `INSERT INTO transactions
       (workspace_id, account_number, date, processed_date, original_amount, original_currency,
        charged_amount, description, type, status, provider, sync_run_id, dedup_hash, kind,
        category_id, category_source, category_origin)
     VALUES (1, '1234', '2026-05-01', '2026-05-01', $1, 'ILS', $2, $3, 'normal', 'completed',
             'file', $4, $5, 'expense', $6, $7, $8)
     RETURNING id::text AS id`,
    [
      input.chargedAmount,
      input.chargedAmount,
      input.description,
      input.syncRunId,
      input.hash,
      input.categoryId,
      input.categorySource,
      input.categoryOrigin,
    ],
  );
  return Number(result.rows[0].id);
}

describe("forgetMerchant category guard", () => {
  it("keeps a hand-picked category and clears automatic and rule categories", async () => {
    const syncRunId = (globalThis as { __forgetRun?: number }).__forgetRun ?? 0;
    const description = "Corner Shop 42";
    const merchant = normalizeMerchant(description);
    await pg.owner.query(
      `INSERT INTO merchant_categories (workspace_id, merchant_key, category_id, kind, source, hit_count)
       VALUES (1, $1, $2, 'expense', 'user', 2)`,
      [merchant, categoryId],
    );

    const manual = await insertTxn({
      description,
      chargedAmount: -10,
      syncRunId,
      hash: "f-manual",
      categoryId,
      categorySource: "user",
      categoryOrigin: "ai",
    });
    const automatic = await insertTxn({
      description,
      chargedAmount: -20,
      syncRunId,
      hash: "f-auto",
      categoryId,
      categorySource: null,
      categoryOrigin: "ai",
    });
    const rule = await insertTxn({
      description,
      chargedAmount: -30,
      syncRunId,
      hash: "f-rule",
      categoryId,
      categorySource: "user",
      categoryOrigin: "rule",
    });

    const result = await forgetMerchant(1, merchant, [manual, automatic, rule]);
    expect(result.forgotten).toBe(1);

    const rows = (
      await pg.owner.query(
        `SELECT id::text AS id, category_id::text AS "categoryId",
                category_source AS "categorySource", category_origin AS "categoryOrigin"
           FROM transactions WHERE id = ANY($1::bigint[]) ORDER BY id`,
        [[manual, automatic, rule]],
      )
    ).rows as {
      id: string;
      categoryId: string | null;
      categorySource: string | null;
      categoryOrigin: string;
    }[];

    expect(Number(rows[0].id)).toBe(manual);
    expect(rows[0]).toMatchObject({
      categoryId: String(categoryId),
      categorySource: "user",
      categoryOrigin: "user",
    });
    expect(Number(rows[1].id)).toBe(automatic);
    expect(rows[1]).toMatchObject({ categoryId: null, categoryOrigin: "none" });
    expect(Number(rows[2].id)).toBe(rule);
    expect(rows[2]).toMatchObject({ categoryId: null, categoryOrigin: "none" });
  });
});
