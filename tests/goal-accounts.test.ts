import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let db: TestDatabase;
let accounts: typeof import("@/server/db/queries/goal-accounts");
let accountA: number;
let accountB: number;
let goalA: number;
let goalB: number;
let runId: number;

const idOf = (row: { id?: string } | undefined): number => Number(row?.id);

beforeAll(async () => {
  db = await createTestDatabase("penny_goal_accounts");
  process.env.PENNY_DATABASE_URL = db.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await db.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
  accounts = await import("@/server/db/queries/goal-accounts");
});

beforeEach(async () => {
  await db.owner.query(
    `TRUNCATE goal_links, goal_account_links, goals, transactions, account_balances, accounts, sync_runs
     RESTART IDENTITY CASCADE`,
  );
  runId = idOf(
    (
      await db.owner.query(
        `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
         VALUES (1, 'manual', now(), 'completed', '2026-01-01') RETURNING id::text AS id`,
      )
    ).rows[0],
  );
  const addAccount = async (number: string, label: string) =>
    idOf(
      (
        await db.owner.query(
          `INSERT INTO accounts (workspace_id, provider, kind, number, label, currency)
           VALUES (1, 'leumi', 'bank', $1, $2, 'ILS') RETURNING id::text AS id`,
          [number, label],
        )
      ).rows[0],
    );
  accountA = await addAccount("A1", "Checking");
  accountB = await addAccount("B1", "Savings");
  const addGoal = async (name: string) =>
    idOf(
      (
        await db.owner.query(
          `INSERT INTO goals (workspace_id, name, target_amount, target_date, saved_amount, kind)
           VALUES (1, $1, 10000, '2027-01-01', 0, 'general') RETURNING id::text AS id`,
          [name],
        )
      ).rows[0],
    );
  goalA = await addGoal("Car");
  goalB = await addGoal("Trip");
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await db?.close();
  await stopSharedPostgres();
});

describe("goal account shares", () => {
  it("splits progress across accounts and keeps the latest as-of", async () => {
    await db.owner.query(
      `INSERT INTO account_balances (workspace_id, account_id, provider, account_number, balance, as_of)
       VALUES (1, $1, 'leumi', 'A1', 4000, '2026-06-01')`,
      [accountA],
    );
    await db.owner.query(
      `INSERT INTO account_balances (workspace_id, account_id, provider, account_number, balance, as_of)
       VALUES (1, $1, 'leumi', 'B1', 2000, '2026-06-02')`,
      [accountB],
    );

    expect(
      await accounts.setGoalAccountShares(1, goalA, [
        { accountId: accountA, sharePct: 50 },
        { accountId: accountB, sharePct: 25 },
      ]),
    ).toBe(true);
    expect(await accounts.listGoalAccountShares(1, goalA)).toMatchObject([
      { accountId: accountA, sharePct: 50, balance: 4000, source: "balance" },
      { accountId: accountB, sharePct: 25, balance: 2000, source: "balance" },
    ]);
    expect(await accounts.goalProgress(1, { id: goalA, targetAmount: 10000 })).toMatchObject({
      savedByShares: 2500,
      progressPct: 25,
      asOf: "2026-06-02",
    });
  });

  it("refuses to promise more than 100% of one account across goals", async () => {
    expect(
      await accounts.setGoalAccountShares(1, goalA, [{ accountId: accountA, sharePct: 60 }]),
    ).toBe(true);
    expect(
      await accounts.setGoalAccountShares(1, goalB, [{ accountId: accountA, sharePct: 50 }]),
    ).toBe(false);
    expect(
      await accounts.setGoalAccountShares(1, goalB, [{ accountId: accountA, sharePct: 40 }]),
    ).toBe(true);
  });

  it("returns no pace before six complete months and the median after", async () => {
    for (let month = 1; month <= 6; month++) {
      const date = `2026-${String(month).padStart(2, "0")}-15`;
      const txn = idOf(
        (
          await db.owner.query(
            `INSERT INTO transactions
               (workspace_id, account_number, date, processed_date, original_amount, original_currency,
                charged_amount, charged_currency, description, type, status, provider, sync_run_id,
                dedup_hash, kind)
             VALUES (1, 'A1', $1::date, $1::date, -100, 'ILS', -100, 'ILS', 'Save', 'normal',
                     'completed', 'manual', $2, $3, 'transfer')
             RETURNING id::text AS id`,
            [date, runId, `pace-${month}`],
          )
        ).rows[0],
      );
      await db.owner.query(
        "INSERT INTO goal_links (transaction_id, goal_id, contribution) VALUES ($1, $2, 100)",
        [txn, goalA],
      );
    }
    expect(await accounts.goalPace(1, goalA, "2026-07-15")).toBe(100);
    expect(await accounts.goalPace(1, goalA, "2026-05-15")).toBeNull();
  });
});
