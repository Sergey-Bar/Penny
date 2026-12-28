import { afterAll, beforeAll, expect, it } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import {
  controlCommand,
  controlPayload,
  previewGoalRule,
  applyAutomaticGoalRules,
} from "@/server/db/queries/financial-control";
import { cashAhead } from "@/lib/cash-ahead";
import { commitmentDates, validDay } from "@/lib/financial-control";

let pg: TestDatabase;
const ws = 1;

const saved = async () =>
  (await pg.owner.get<{ savedAmount: number }>(
    `SELECT (g.saved_amount + COALESCE((SELECT SUM(l.contribution) FROM goal_links l WHERE l.goal_id = g.id), 0))::float8 AS "savedAmount"
         FROM goals g WHERE g.workspace_id = $1 ORDER BY g.id LIMIT 1`,
    [ws],
  ))!.savedAmount;

beforeAll(async () => {
  pg = await createTestDatabase("penny_control_core");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Control', 'control')");
  await pg.owner.query(
    "INSERT INTO goals (id, workspace_id, name, target_amount, target_date, saved_amount) VALUES (1, 1, 'Goal', 10000, '2027-01-01', 1000)",
  );
  await pg.owner.query(
    `INSERT INTO sync_runs (id, workspace_id, provider, status, scrape_from_date, started_at)
     VALUES (1, 1, 'test', 'completed', '2026-01-01', '2026-11-01')`,
  );
  const insert = async (id: number, amount: number, description: string, kind: string) =>
    pg.owner.query(
      `INSERT INTO transactions
         (id, workspace_id, account_number, date, processed_date, original_amount, original_currency,
          charged_amount, charged_currency, description, type, status, provider, sync_run_id,
          dedup_hash, kind)
       VALUES ($1, 1, '123', '2026-11-01', '2026-11-01', $2, 'ILS', $2, 'ILS', $3, 'normal',
         'completed', 'test', 1, $4, $5)`,
      [id, amount, description, `control-${id}`, kind],
    );
  await insert(1, -100, "Savings", "transfer");
  await insert(2, 50, "Other", "transfer");
  await insert(3, -200, "Groceries", "expense");
  await insert(4, 40, "Refund", "expense");
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg?.close();
  await stopSharedPostgres();
});

it("deducts card bills, bank obligations and explicit cash reserves, not expected salary", () => {
  const result = cashAhead({
    today: "2026-11-01",
    payday: 10,
    bank: 10000,
    bills: [{ date: "2026-11-05", total: 1000 }],
    monthlyIncome: 20000,
    incomeSoFar: 0,
    bankDebits: [
      { date: "2026-11-04", total: 2000 },
      { date: "2026-11-20", total: 999 },
    ],
    reservedCash: 500,
  });
  expect(result.safeToSpend).toBe(6500);
});
it("rejects invalid dates and projects monthly renewals without month overflow", () => {
  expect(validDay("2026-02-30")).toBe(false);
  expect(
    commitmentDates(
      { nextDate: "2026-01-31", cadence: "monthly", status: "active" },
      "2026-02-01",
      "2026-03-31",
    ),
  ).toEqual(["2026-02-28", "2026-03-31"]);
});
it("links deposits and withdrawals without changing the opening goal balance", async () => {
  await controlCommand(1, { action: "link", transactionId: 1, goalId: 1, contribution: 100 });
  await controlCommand(1, { action: "link", transactionId: 2, goalId: 1, contribution: -50 });
  expect(await saved()).toBe(1050);
  await expect(
    controlCommand(2, { action: "link", transactionId: 1, goalId: 1, contribution: 100 }),
  ).rejects.toThrow();
  await expect(
    controlCommand(1, { action: "link", transactionId: 1, goalId: 1, contribution: 101 }),
  ).rejects.toThrow();
  await expect(
    controlCommand(1, {
      action: "link",
      transactionId: true,
      goalId: 1,
      contribution: 10,
    }),
  ).rejects.toThrow();
  await expect(
    controlCommand(1, {
      action: "link",
      transactionId: 1,
      goalId: 1,
      contribution: true,
    }),
  ).rejects.toThrow();
});
it("previews before applying and permits conflict-safe undo", async () => {
  const rule = {
    goalId: 1,
    account: "123",
    description: "Savings",
    direction: 1,
    fromDate: "2026-01-01",
  };
  // Clear the manual links so the preview has one match.
  await pg.owner.query("DELETE FROM goal_links");
  const matches = await previewGoalRule(1, rule);
  expect(matches).toHaveLength(1);
  await expect(
    controlCommand(1, { action: "rule-apply", rule, expectedIds: [2] }),
  ).rejects.toThrow();
  const result = (await controlCommand(1, {
    action: "rule-apply",
    rule,
    expectedIds: matches.map((m) => m.transactionId),
  })) as unknown as { undoId: number };
  expect(await saved()).toBe(1100);
  await expect(controlCommand(1, { action: "undo-rule", id: true })).rejects.toThrow();
  await controlCommand(1, { action: "undo-rule", id: result.undoId });
  expect(await saved()).toBe(1000);
});
it("does not execute nonautomatic rules and applies opted-in rules idempotently", async () => {
  await pg.owner.query("DELETE FROM goal_links");
  await pg.owner.query(
    "INSERT INTO goal_rules(workspace_id,goal_id,account,description,direction,from_date,automatic) VALUES (1,1,'123','Savings',1,'2026-01-01',false)",
  );
  await applyAutomaticGoalRules(1);
  expect(await saved()).toBe(1000);
  await pg.owner.query("UPDATE goal_rules SET automatic=true");
  await applyAutomaticGoalRules(1);
  await applyAutomaticGoalRules(1);
  expect(await saved()).toBe(1100);
});
it("nets refunds consistently in reports and category budgets", async () => {
  const payload = await controlPayload(1, "2026-11");
  expect(payload.drivers.reduce((s, d) => s + d.current, 0)).toBe(160);
  const row = await pg.owner.get<{ total: number }>(
    `SELECT COALESCE(SUM(-t.personal_amount), 0)::float8 AS total
       FROM category_transactions t JOIN transactions tx ON tx.id = t.id
      WHERE t.workspace_id = 1 AND t.kind = 'expense' AND t.status = 'completed'
        AND NOT t.is_excluded AND tx.deleted_at IS NULL
        AND t.date::text BETWEEN '2026-11-01' AND '2026-11-30'`,
  );
  expect(row!.total).toBe(160);
});
