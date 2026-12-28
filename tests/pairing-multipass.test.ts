import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

import { reconcileFlows } from "@/server/finance/pairing";

let pg: TestDatabase;
let sequence = 0;

beforeAll(async () => {
  pg = await createTestDatabase("penny_pairing_multipass");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg?.close();
  await stopSharedPostgres();
});

async function txn(input: {
  account: string;
  date: string;
  amount: number;
  description: string;
  kind: "expense" | "income" | "transfer";
  flowType: "expense" | "income" | "transfer_internal" | null;
}) {
  sequence += 1;
  const row = await pg.owner.get<{ id: number }>(
    `INSERT INTO transactions
       (workspace_id, account_number, date, processed_date, original_amount, original_currency,
        charged_amount, charged_currency, description, type, status, provider, sync_run_id,
        dedup_hash, kind, flow_type)
     VALUES (1, $1, $2::date, $2::date, $3, 'ILS', $3, 'ILS', $4, 'normal', 'completed', 'hapoalim', 1, $5, $6, $7)
     RETURNING id::int AS id`,
    [
      input.account,
      input.date,
      input.amount,
      input.description,
      `pair-${sequence}`,
      input.kind,
      input.flowType,
    ],
  );
  return row!.id;
}

const row = async (id: number) => {
  const r = await pg.owner.get<{ flow_type: string; linked: number | null; pair: number | null }>(
    `SELECT flow_type, linked_txn_id::int AS linked, transfer_pair_id::int AS pair
       FROM transactions WHERE id = $1`,
    [id],
  );
  return r!;
};

beforeEach(async () => {
  await pg.owner.query(
    "TRUNCATE transactions, flow_matches, sync_runs, workspaces RESTART IDENTITY CASCADE",
  );
  await pg.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Flows', 'flows')");
  await pg.owner.query(
    `INSERT INTO sync_runs (id, workspace_id, provider, started_at, status, scrape_from_date)
     VALUES (1, 1, 'hapoalim', now(), 'completed', '2026-01-01')`,
  );
  sequence = 0;
});

describe("reconcileFlows across syncs", () => {
  it("links a repayment to a drawdown that was labelled in an earlier pass", async () => {
    const drawdown = await txn({
      account: "B1",
      date: "2026-01-01",
      amount: 20_000,
      description: "הלוואה",
      kind: "transfer",
      flowType: "income",
    });
    await reconcileFlows(pg.owner, 1);
    expect(await row(drawdown)).toMatchObject({ flow_type: "loan_drawdown", linked: null });

    const repayment = await txn({
      account: "B1",
      date: "2026-01-10",
      amount: -900,
      description: "החזר הלוואה",
      kind: "expense",
      flowType: "expense",
    });
    expect((await reconcileFlows(pg.owner, 1)).loansLinked).toBe(1);
    expect(await row(repayment)).toMatchObject({ flow_type: "loan_repayment", linked: drawdown });
  });

  it("does not pair an already paired transfer recipient with a real payment", async () => {
    await txn({
      account: "B1",
      date: "2026-02-01",
      amount: 2_000,
      description: "העברה מבנק",
      kind: "income",
      flowType: "income",
    });
    await txn({
      account: "A1",
      date: "2026-02-02",
      amount: -2_000,
      description: "העברה לבנק",
      kind: "expense",
      flowType: "expense",
    });
    expect((await reconcileFlows(pg.owner, 1)).transfersPaired).toBe(1);

    const payment = await txn({
      account: "C1",
      date: "2026-02-03",
      amount: -2_000,
      description: "קבלן",
      kind: "expense",
      flowType: "expense",
    });
    expect((await reconcileFlows(pg.owner, 1)).transfersPaired).toBe(0);
    expect(await row(payment)).toMatchObject({ flow_type: "expense", pair: null });
  });
});
