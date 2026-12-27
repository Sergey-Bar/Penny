import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { trackerSpend } from "@/server/db/queries/tracker-spend";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let pg: TestDatabase;

async function addExpense(
  description: string,
  amount: number,
  hash: string,
  account = "A1",
): Promise<number> {
  const row = await pg.owner.get<{ id: string }>(
    `INSERT INTO transactions
       (workspace_id, account_number, date, processed_date, original_amount, original_currency,
        charged_amount, charged_currency, description, type, status, provider, sync_run_id,
        dedup_hash, kind)
     VALUES (1, $1, '2026-05-10', '2026-05-10', $2, 'ILS', $2, 'ILS', $3, 'normal', 'completed',
             'manual', 1, $4, 'expense')
     RETURNING id::text AS id`,
    [account, -amount, description, hash],
  );
  return Number(row!.id);
}

beforeAll(async () => {
  pg = await createTestDatabase("penny_tracker_spend");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg.owner.query(
    "INSERT INTO workspaces (id, name, slug) VALUES (1, 'Tracker spend', 'tracker-spend')",
  );
  await pg.owner.query(
    `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
     VALUES (1, 'manual', '2026-01-01', 'completed', '2026-01-01')`,
  );
  const a = await addExpense("Shop", 100, "tag-1", "A1");
  const b = await addExpense("Cafe", 25, "tag-2", "A2");
  await pg.owner.query(
    "INSERT INTO transaction_tags (workspace_id, transaction_id, tag) VALUES (1, $1, 'food')",
    [a],
  );
  await pg.owner.query(
    "INSERT INTO transaction_tags (workspace_id, transaction_id, tag) VALUES (1, $1, 'food')",
    [b],
  );
  const payee = await pg.owner.get<{ id: string }>(
    "INSERT INTO payees (workspace_id, name) VALUES (1, 'Cafe') RETURNING id::text AS id",
  );
  await pg.owner.query("UPDATE transactions SET payee_id = $1 WHERE id = $2", [
    Number(payee!.id),
    b,
  ]);
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg?.close();
  await stopSharedPostgres();
});

describe("tracker dimension spend", () => {
  it("sums by tag, account and payee", async () => {
    expect(await trackerSpend(1, "2026-05-01", "2026-05-31", "tag", "food")).toBe(125);
    expect(await trackerSpend(1, "2026-05-01", "2026-05-31", "account", "A2")).toBe(25);
    expect(await trackerSpend(1, "2026-05-01", "2026-05-31", "payee", "cafe")).toBe(25);
    expect(await trackerSpend(1, "2026-05-01", "2026-05-31", "category", "food")).toBe(0);
  });
});
