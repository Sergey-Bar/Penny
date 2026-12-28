import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let home: typeof import("@/server/db/queries/home");
let facts: typeof import("@/server/finance/facts");
let pg: TestDatabase;
const ws = 1;

beforeAll(async () => {
  pg = await createTestDatabase("penny_refunds");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  home = await import("@/server/db/queries/home");
  facts = await import("@/server/finance/facts");
  await pg.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Refund', 'refund')");
  await pg.owner.query(
    `INSERT INTO bank_credentials (workspace_id, provider, label, credentials_encrypted, iv, auth_tag)
     VALUES (1, 'isracard', 'T', '\\x00'::bytea, '\\x00'::bytea, '\\x00'::bytea)`,
  );
  await pg.owner.query(
    `INSERT INTO sync_runs (id, workspace_id, provider, started_at, status, scrape_from_date)
     VALUES (1, 1, 'isracard', '2026-10-01', 'completed', '2026-10-01')`,
  );
  await pg.owner.query(
    `INSERT INTO transactions
       (workspace_id, account_number, date, processed_date, original_amount, original_currency,
        charged_amount, charged_currency, description, type, status, provider, sync_run_id,
        credential_id, dedup_hash, kind)
     VALUES (1, '1234', '2026-11-02', '2026-11-02', -500, 'ILS', -500, 'ILS', 'Amazon',
             'normal', 'completed', 'isracard', 1, 1, 'refund-1', 'expense'),
            (1, '1234', '2026-11-02', '2026-11-02', 200, 'ILS', 200, 'ILS', 'Amaz0n refund',
             'normal', 'completed', 'isracard', 1, 1, 'refund-2', 'expense')`,
  );
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg?.close();
  await stopSharedPostgres();
  delete process.env.PENNY_DATA_DIR;
});

describe("refunds reduce spending totals", () => {
  it("nets a card refund against the charge instead of adding to spend", async () => {
    const client = pg.owner;
    const cash = await facts.cashBetween(client, ws, "2026-11-01", "2026-11-30");
    expect(await facts.spendBetween(client, ws, "2026-11-01", "2026-11-30")).toBe(300);
    expect(cash).toMatchObject({ income: 0, spend: 300, net: -300 });
    const flow = await home.getCashFlow(ws, "2026-11-01", "2026-11-30");
    expect(flow).toMatchObject({ income: 0, expenses: 300 });
  });

  it("counts low-confidence AI categories on the 1-7 scale the prompt uses", async () => {
    const setConfidence = async (score: number) => {
      await pg.owner.query(
        "UPDATE transactions SET ai_confidence = $1, category_source = 'ai' WHERE workspace_id = 1 AND description = 'Amazon'",
        [score],
      );
    };

    await setConfidence(3);
    expect((await home.getNeedsAttentionCounts(ws)).lowConfidence).toBe(1);
    await setConfidence(6);
    expect((await home.getNeedsAttentionCounts(ws)).lowConfidence).toBe(0);
  });
});
