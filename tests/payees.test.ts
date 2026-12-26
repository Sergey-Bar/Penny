import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import {
  addPayeeAlias,
  assignPayee,
  backfillPayees,
  createPayee,
  listPayees,
  mergePayees,
  payeeReport,
  previewPayeeMerge,
} from "@/server/db/queries/payees";

let db: TestDatabase;
let runId = 0;

beforeAll(async () => {
  db = await createTestDatabase("penny_payees");
  process.env.PENNY_DATABASE_URL = db.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await db.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
  await db.owner.query(
    "INSERT INTO categories (id, workspace_id, name, color) VALUES (1, 1, 'Food', '#000000')",
  );
  const run = await db.owner.get<{ id: string }>(
    `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
     VALUES (1, 'manual', now(), 'completed', '2026-01-01') RETURNING id::text AS id`,
  );
  runId = Number(run?.id ?? 0);
});

beforeEach(async () => {
  await db.owner.query(
    "DELETE FROM payee_aliases WHERE workspace_id = 1; DELETE FROM payees WHERE workspace_id = 1; DELETE FROM transactions WHERE workspace_id = 1;",
  );
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await db?.close();
  await stopSharedPostgres();
});

async function addExpense(merchantKey: string, amount: number, hash: string): Promise<number> {
  const row = await db.owner.get<{ id: string }>(
    `INSERT INTO transactions
       (workspace_id, account_number, date, processed_date, original_amount, original_currency,
        charged_amount, charged_currency, description, type, status, provider, sync_run_id,
        dedup_hash, kind, merchant_key)
     VALUES (1, 'A1', '2026-05-02', '2026-05-02', $1, 'ILS', $1, 'ILS', 'Shop', 'normal',
       'completed', 'manual', $2, $3, 'expense', $4)
     RETURNING id::text AS id`,
    [-amount, runId, hash, merchantKey],
  );
  return Number(row?.id ?? 0);
}

describe("payees", () => {
  it("creates one payee per name and updates defaults on repeat", async () => {
    const a = await createPayee(1, "Supermarket", { defaultKind: "expense" });
    const b = await createPayee(1, "Supermarket", { defaultCategoryId: 1 });
    expect(b.id).toBe(a.id);
    expect(b.defaultCategoryId).toBe(1);
    expect(await listPayees(1)).toHaveLength(1);
  });

  it("adds aliases without rewriting history", async () => {
    const payee = await createPayee(1, "Supermarket");
    expect(await addPayeeAlias(1, payee.id, "שופרסל")).toBe(true);
    expect(await addPayeeAlias(1, payee.id, "שופרסל")).toBe(false);
    expect(
      await db.owner.all(
        "SELECT raw_pattern AS raw FROM payee_aliases WHERE workspace_id = 1 AND payee_id = $1",
        [payee.id],
      ),
    ).toEqual([{ raw: "שופרסל" }]);
  });

  it("previews and merges a payee into another", async () => {
    const source = await createPayee(1, "AMZN MKTP");
    const target = await createPayee(1, "Amazon");
    await addPayeeAlias(1, source.id, "AMZN");
    const txn = await addExpense("amzn", 100, "p1");
    await assignPayee(1, txn, source.id);

    expect(await previewPayeeMerge(1, source.id, target.id)).toMatchObject({
      aliases: ["AMZN"],
      transactions: 1,
    });
    expect(await mergePayees(1, source.id, target.id)).toEqual({ aliases: 1, transactions: 1 });
    expect((await listPayees(1)).map((payee) => payee.name)).toEqual(["Amazon"]);
    expect(
      await db.owner.get('SELECT payee_id AS "payeeId" FROM transactions WHERE id = $1', [txn]),
    ).toEqual({ payeeId: String(target.id) });
    expect(
      await db.owner.get(
        "SELECT COUNT(*)::int AS count FROM payee_aliases WHERE workspace_id = 1 AND payee_id = $1",
        [target.id],
      ),
    ).toEqual({ count: 1 });
  });

  it("backfills missing payees from merchant keys and reports spend", async () => {
    await addExpense("supermarket", 100, "b1");
    await addExpense("supermarket", 50, "b2");
    await addExpense("cafe", 20, "b3");
    expect(await backfillPayees(1)).toEqual({ created: 2, assigned: 3 });
    expect(await backfillPayees(1)).toEqual({ created: 0, assigned: 0 });

    const report = await payeeReport(1, "2026-05-01", "2026-05-31");
    expect(report.find((row) => row.name === "supermarket")).toMatchObject({
      transactions: 2,
      spend: 150,
    });
  });
});
