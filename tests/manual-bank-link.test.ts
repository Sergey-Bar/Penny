import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let pg: TestDatabase;
const ws = 1;
let bankId: number;
let manualId: number;
let syncRuns: number;
let mod: typeof import("@/server/finance/reconcile");

const day = new Date().toISOString().slice(0, 10);

beforeAll(async () => {
  pg = await createTestDatabase("penny_manual_link");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  mod = await import("@/server/finance/reconcile");
  await pg.owner.query(
    "INSERT INTO workspaces (id, name, slug) VALUES (1, 'Manual link', 'manual-link')",
  );
  const category = await pg.owner.get<{ id: number }>(
    `INSERT INTO categories (workspace_id, name, color, kind)
     VALUES (1, 'Food', '#fff', 'expense') RETURNING id::int AS id`,
  );
  const cred = (await pg.owner.get<{ id: number }>(
    `INSERT INTO bank_credentials (workspace_id, provider, label, credentials_encrypted, iv, auth_tag)
       VALUES (1, 'hapoalim', 'hapoalim', '\\x00'::bytea, '\\x00'::bytea, '\\x00'::bytea) RETURNING id::int AS id`,
  ))!.id;
  const run = async (provider: string) =>
    (await pg.owner.get<{ id: number }>(
      `INSERT INTO sync_runs (workspace_id, provider, credential_id, started_at, status, scrape_from_date)
         VALUES (1, $1, $2, $3::date, 'completed', $3::date) RETURNING id::int AS id`,
      [provider, cred, day],
    ))!.id;
  const bankRun = await run("hapoalim");
  const manualRun = await run("manual");
  const insert = async (provider: string, syncRunId: number) =>
    (await pg.owner.get<{ id: number }>(
      `INSERT INTO transactions
           (workspace_id, account_number, date, processed_date, original_amount, original_currency,
            charged_amount, charged_currency, description, type, status, provider, sync_run_id,
            credential_id, dedup_hash, kind)
         VALUES (1, '1234', $1::date, $1::date, -50, 'ILS', -50, 'ILS', 'Supermarket', 'normal',
           'completed', $2, $3, $4, $5, 'expense') RETURNING id::int AS id`,
      [day, provider, syncRunId, cred, `manual-link-${provider}`],
    ))!.id;
  bankId = await insert("hapoalim", bankRun);
  manualId = await insert("manual", manualRun);
  syncRuns = (await pg.owner.get<{ n: number }>(
    "SELECT COUNT(*)::int AS n FROM sync_runs WHERE workspace_id=1",
  ))!.n;
  await pg.owner.query(
    "UPDATE transactions SET category_id=$1, category_source='user' WHERE id=$2",
    [category!.id, manualId],
  );
  await pg.owner.query(
    "INSERT INTO transaction_tags (workspace_id, transaction_id, tag) VALUES (1, $1, 'cash')",
    [manualId],
  );
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg?.close();
  await stopSharedPostgres();
});

describe("manual-to-bank linking (P-22)", () => {
  it("pairs a manual row with its bank twin and offers the bank row as the keeper", async () => {
    const rows = (
      await pg.owner.all<{
        id: number;
        account: string;
        currency: string;
        amount: number;
        date: string;
        status: "completed" | "pending";
        provider: string;
        syncRunId: number;
        description: string;
      }>(
        `SELECT id::int AS id, account_number AS account, charged_currency AS currency,
                charged_amount::float8 AS amount, to_char(date, 'YYYY-MM-DD') AS date, status,
                provider, sync_run_id::int AS "syncRunId", description
           FROM transactions WHERE workspace_id=$1 AND NOT is_excluded`,
        [ws],
      )
    ).map((r) => ({ ...r, id: Number(r.id), syncRunId: Number(r.syncRunId) }));
    const pairs = mod.findDuplicatePairs(rows, new Set());
    const pair = pairs.find((p) => [p.a.id, p.b.id].includes(bankId));
    expect(pair).toBeDefined();
    expect(pair!.keepId).toBe(bankId);
  });

  it("merges into the bank row, carries the manual metadata and does not re-download", async () => {
    const reconcile = mod.createReconcile(pg.owner, ws);
    await reconcile.merge(bankId, manualId);

    const visible = await pg.owner.get<{ n: number }>(
      "SELECT COUNT(*)::int AS n FROM transactions WHERE workspace_id=$1 AND NOT is_excluded",
      [ws],
    );
    expect(visible!.n).toBe(1);
    const category = await pg.owner.get<{ id: number | null }>(
      "SELECT category_id::int AS id FROM transactions WHERE id=$1",
      [bankId],
    );
    expect(category!.id).not.toBeNull();
    const tags = await pg.owner.all<{ tag: string }>(
      "SELECT tag FROM transaction_tags WHERE transaction_id=$1",
      [bankId],
    );
    expect(tags.map((row) => row.tag)).toContain("cash");

    const after = await pg.owner.get<{ n: number }>(
      "SELECT COUNT(*)::int AS n FROM sync_runs WHERE workspace_id=1",
    );
    expect(after!.n).toBe(syncRuns);
  });
});
