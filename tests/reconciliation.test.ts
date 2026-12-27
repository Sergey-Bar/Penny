import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { dismissReconciliation, reconciliationItems } from "@/server/db/queries/reconciliation";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

describe("reconciliation", () => {
  let db: TestDatabase;
  let envBackup: { url: string | undefined; appUrl: string | undefined };

  const seedBalance = (
    provider: string,
    accountNumber: string,
    balance: number,
    drift: number,
    asOf: string,
  ) =>
    db.owner.query(
      `INSERT INTO account_balances (workspace_id, provider, account_number, balance, drift, as_of)
       VALUES (1, $1, $2, $3, $4, $5::date)`,
      [provider, accountNumber, balance, drift, asOf],
    );

  beforeAll(async () => {
    envBackup = {
      url: process.env.PENNY_DATABASE_URL,
      appUrl: process.env.PENNY_DATABASE_APP_URL,
    };
    db = await createTestDatabase("penny_reconciliation");
    delete process.env.PENNY_DATABASE_APP_URL;
    process.env.PENNY_DATABASE_URL = db.url;
    await db.owner.query(
      "INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home') ON CONFLICT (id) DO NOTHING",
    );
  }, 180_000);

  beforeEach(async () => {
    await db.owner.query("DELETE FROM workspace_settings WHERE workspace_id = 1");
    await db.owner.query("DELETE FROM transactions WHERE workspace_id = 1");
    await db.owner.query("DELETE FROM account_balances WHERE workspace_id = 1");
    await db.owner.query("DELETE FROM sync_runs WHERE workspace_id = 1");
    const run = await db.owner.get<{ id: string }>(
      `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
       VALUES (1, 'leumi', now(), 'completed', '2026-01-01')
       RETURNING id::text AS id`,
    );
    await db.owner.query(
      `INSERT INTO transactions
         (workspace_id, account_number, date, processed_date, original_amount, original_currency,
          charged_amount, charged_currency, description, type, status, provider, sync_run_id,
          dedup_hash, kind)
       VALUES (1, '1234', '2026-06-02', '2026-06-02', -20, 'ILS', -20, 'ILS', 'Coffee',
         'normal', 'completed', 'leumi', $1, 'recon-1', 'expense')`,
      [Number(run?.id ?? 0)],
    );
    await seedBalance("leumi", "1234", 500, 25, "2026-06-01");
  });

  afterAll(async () => {
    await closeV3Databases();
    if (envBackup.url === undefined) delete process.env.PENNY_DATABASE_URL;
    else process.env.PENNY_DATABASE_URL = envBackup.url;
    if (envBackup.appUrl === undefined) delete process.env.PENNY_DATABASE_APP_URL;
    else process.env.PENNY_DATABASE_APP_URL = envBackup.appUrl;
    await db?.close();
    await stopSharedPostgres();
  }, 180_000);

  it("lists a drifting account with the transactions after its balance date", async () => {
    expect(await reconciliationItems(1)).toMatchObject([
      {
        provider: "leumi",
        accountNumber: "1234",
        drift: 25,
        asOf: "2026-06-01",
        transactions: [{ description: "Coffee", amount: -20 }],
      },
    ]);
  });

  it("dismisses one key without hiding another account", async () => {
    const [item] = await reconciliationItems(1);
    expect(await dismissReconciliation(1, item.key)).toBe(true);
    expect(await reconciliationItems(1)).toEqual([]);
    await seedBalance("max", "9999", 100, -5, "2026-06-03");
    expect(await reconciliationItems(1)).toHaveLength(1);
  });
});
