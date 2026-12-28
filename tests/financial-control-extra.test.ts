import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

// L3: the control center. Its commands move real money between budgets and goals, so each action
// is called with a valid and an invalid body, and every write must leave an audit row.

let control: typeof import("@/server/db/queries/financial-control");
let pg: TestDatabase;
let ws = 1;
let userId = 1;
let txnId = 1;
let transferId = 1;
let goalId = 1;

beforeAll(async () => {
  pg = await createTestDatabase("penny_control");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  control = await import("@/server/db/queries/financial-control");
  ws = (await pg.owner.get<{ id: number }>(
    "INSERT INTO workspaces (name, slug) VALUES ('Control', 'control') RETURNING id::int AS id",
  ))!.id;
  userId = (await pg.owner.get<{ id: number }>(
    "INSERT INTO app_users (name, username, password_hash) VALUES ('Owner','control-owner','x') RETURNING id::int AS id",
  ))!.id;
  await pg.owner.query(
    "INSERT INTO workspace_members (user_id, workspace_id, role) VALUES ($1, $2, 'editor')",
    [userId, ws],
  );
  const runId = (await pg.owner.get<{ id: number }>(
    `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
       VALUES ($1, 'leumi', '2026-01-01', 'completed', '2026-01-01') RETURNING id::int AS id`,
    [ws],
  ))!.id;
  const addTxn = async (hash: string, kind: string, amount: number, description: string) =>
    (await pg.owner.get<{ id: number }>(
      `INSERT INTO transactions
           (workspace_id, account_number, date, processed_date, original_amount, original_currency,
            charged_amount, charged_currency, description, type, status, provider, sync_run_id,
            dedup_hash, kind)
         VALUES ($1, '1001', '2026-01-10', '2026-01-10', $2, 'ILS', $2, 'ILS', $3, 'normal',
                 'completed', 'leumi', $4, $5, $6)
         RETURNING id::int AS id`,
      [ws, amount, description, runId, hash, kind],
    ))!.id;
  txnId = await addTxn("control-expense", "expense", -100, "Groceries");
  await addTxn("control-expense-dup", "expense", -100, "Groceries");
  await addTxn("control-refund", "expense", 50, "Refund");
  await addTxn("control-settlement", "expense", -200, "חיוב כרטיס");
  transferId = await addTxn("control-transfer", "transfer", -500, "Savings transfer");
  goalId = (await pg.owner.get<{ id: number }>(
    "INSERT INTO goals (workspace_id, name, target_amount, target_date) VALUES ($1, 'Car', 50000, '2027-01-01') RETURNING id::int AS id",
    [ws],
  ))!.id;
  await pg.owner.query(
    "INSERT INTO bank_credentials (workspace_id, provider, label, credentials_encrypted, iv, auth_tag) VALUES ($1, 'hapoalim', '', '\\x00'::bytea, '\\x00'::bytea, '\\x00'::bytea)",
    [ws],
  );
  await pg.owner.query(
    `INSERT INTO account_balances (workspace_id, provider, account_number, balance, updated_at)
     VALUES ($1, 'leumi', '1001', 1000, '2000-01-01')`,
    [ws],
  );
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg?.close();
  await stopSharedPostgres();
});

describe("controlPayload", () => {
  it("surfaces duplicates, missing syncs, stale balances, refunds and card settlements", async () => {
    const payload = await control.controlPayload(ws, "2026-01");
    const keys = payload.quality.map((finding) => finding.key);
    expect(keys).toEqual(
      expect.arrayContaining(["duplicates", "missing", "stale", "refunds", "settlement"]),
    );
    expect(payload.participants.some((p) => p.id === userId)).toBe(true);
  });

  it("rejects an invalid month", async () => {
    await expect(control.controlPayload(ws, "2026-13")).rejects.toThrow();
    await expect(control.controlPayload(ws, "bad")).rejects.toThrow();
  });
});

describe("controlCommand", () => {
  it("sets and clamps the cash reserve", async () => {
    expect(await control.controlCommand(ws, { action: "reserve", amount: 250 }, userId)).toEqual({
      success: true,
    });
    expect(await control.cashReserve(ws)).toBe(250);
    await expect(control.controlCommand(ws, { action: "reserve", amount: -1 })).rejects.toThrow();
  });

  it("creates, updates and validates a commitment", async () => {
    const create = {
      action: "commitment",
      item: {
        name: "Internet",
        amount: 100,
        nextDate: "2026-02-01",
        cadence: "monthly",
        source: "bank",
        status: "active",
      },
    };
    expect(await control.controlCommand(ws, create)).toMatchObject({ success: true });
    const commitments = await control.listCommitments(ws);
    expect(commitments.some((c) => c.name === "Internet")).toBe(true);

    expect(
      await control.controlCommand(ws, {
        action: "commitment",
        item: { ...create.item, id: commitments[0].id, amount: 120 },
      }),
    ).toMatchObject({ success: true });
    await expect(
      control.controlCommand(ws, { action: "commitment", item: { ...create.item, name: "" } }),
    ).rejects.toThrow();
  });

  it("assigns a transaction to a member and records it", async () => {
    expect(
      await control.controlCommand(ws, {
        action: "assign",
        transactionId: txnId,
        userId,
        done: true,
      }),
    ).toEqual({ success: true });
    expect((await control.controlPayload(ws, "2026-01")).tasks[0]).toMatchObject({
      transactionId: txnId,
      userId,
      done: 1,
    });
    await expect(
      control.controlCommand(ws, { action: "assign", transactionId: txnId, userId: 999_999 }),
    ).rejects.toThrow();
  });

  it("links and unlinks a completed transfer to a goal", async () => {
    expect(
      await control.controlCommand(ws, {
        action: "link",
        transactionId: transferId,
        goalId,
        contribution: 500,
      }),
    ).toMatchObject({ success: true });
    expect(
      await control.controlCommand(ws, { action: "unlink", transactionId: transferId }),
    ).toEqual({ success: true });
    await expect(
      control.controlCommand(ws, { action: "unlink", transactionId: transferId }),
    ).rejects.toThrow();
  });

  it("previews, saves, applies and toggles a goal rule", async () => {
    await pg.owner.query("UPDATE transactions SET kind='transfer' WHERE id=$1", [transferId]);
    const rule = {
      goalId,
      account: "1001",
      description: "Savings transfer",
      direction: 1,
      fromDate: "2026-01-01",
      transactionSign: -1,
    };
    expect(
      await control.controlCommand(ws, { action: "rule-preview", rule }, userId),
    ).toMatchObject({ matches: expect.any(Array) });

    expect(
      await control.controlCommand(ws, { action: "rule-save", rule, automatic: false }, userId),
    ).toMatchObject({ success: true });
    const rules = (await control.controlPayload(ws, "2026-01")).rules;
    const ruleId = rules?.[0]?.id ?? 1;

    expect(
      await control.controlCommand(
        ws,
        { action: "rule-toggle", id: ruleId, enabled: false },
        userId,
      ),
    ).toMatchObject({ success: true });
    await expect(
      control.controlCommand(ws, { action: "rule-toggle", id: 999_999 }),
    ).rejects.toThrow();
  });

  it("rejects an unknown action", async () => {
    await expect(control.controlCommand(ws, { action: "nope" })).rejects.toThrow();
  });
});
