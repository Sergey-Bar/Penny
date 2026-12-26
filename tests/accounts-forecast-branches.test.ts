import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addDays, addMonths, israelToday } from "@/lib/dates";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-accounts-branches-"));

let forecast: typeof import("@/server/insights/accounts-forecast");
let testDb: TestDatabase;
let wsSeq = 0;
let today = "";
let txnSeq = 0;

async function createWorkspace(name: string): Promise<{ workspace: number; run: number }> {
  const ws = await testDb.owner.get<{ id: string }>(
    `INSERT INTO workspaces (name, slug) VALUES ($1, $2) RETURNING id::text AS id`,
    [name, `${name}-${wsSeq++}`],
  );
  const workspace = Number(ws!.id);
  const run = await testDb.owner.get<{ id: string }>(
    `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
     VALUES ($1, 'leumi', $2, 'completed', $3) RETURNING id::text AS id`,
    [workspace, today, addMonths(today, -12)],
  );
  return { workspace, run: Number(run!.id) };
}

async function addBalance(
  workspace: number,
  account: string,
  provider: string,
  balance: number,
): Promise<void> {
  await testDb.owner.query(
    `INSERT INTO account_balances (workspace_id, provider, account_number, balance, updated_at, drift)
     VALUES ($1, $2, $3, $4, $5, NULL)`,
    [workspace, provider, account, balance, today],
  );
}

async function addTxn(
  workspace: number,
  run: number,
  input: {
    account: string;
    provider: string;
    date: string;
    amount: number;
    description: string;
    kind?: "expense" | "income" | "transfer";
    processed?: string;
  },
): Promise<void> {
  const kind = input.kind ?? (input.amount > 0 ? "income" : "expense");
  const flowType =
    kind === "income" ? "income" : kind === "transfer" ? "transfer_internal" : "expense";
  await testDb.owner.query(
    `INSERT INTO transactions
       (workspace_id, account_number, date, processed_date, original_amount, original_currency,
        charged_amount, charged_currency, description, type, status, provider, sync_run_id,
        dedup_hash, kind, flow_type)
     VALUES ($1, $2, $3::date, $4::date, $5, 'ILS', $5, 'ILS', $6, 'normal', 'completed', $7, $8, $9, $10, $11)`,
    [
      workspace,
      input.account,
      input.date,
      input.processed ?? input.date,
      input.amount,
      input.description,
      input.provider,
      run,
      `forecast-branch-${txnSeq++}`,
      kind,
      flowType,
    ],
  );
}

beforeAll(async () => {
  testDb = await createTestDatabase("penny_accounts_branches");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  forecast = await import("@/server/insights/accounts-forecast");
  today = israelToday();
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  await stopSharedPostgres();
});

describe("accounts forecast inputs", () => {
  it("adds salary, recurring debits and planned purchases to the bank balance", async () => {
    const { workspace, run } = await createWorkspace("forecast-inputs");
    await addBalance(workspace, "1234", "leumi", 5_000);
    await addTxn(workspace, run, {
      account: "1234",
      provider: "leumi",
      date: addMonths(today, -1),
      amount: 9_000,
      description: "Employer",
      kind: "income",
    });
    for (const month of [-3, -2, -1]) {
      await addTxn(workspace, run, {
        account: "1234",
        provider: "leumi",
        date: addMonths(today, month),
        amount: -80,
        description: "Insurance Co",
      });
    }
    for (const day of [-21, -14, -7]) {
      await addTxn(workspace, run, {
        account: "1234",
        provider: "leumi",
        date: addDays(today, day),
        amount: -30,
        description: "Gym",
      });
    }
    for (const month of [-24, -12, 0]) {
      await addTxn(workspace, run, {
        account: "1234",
        provider: "leumi",
        date: addMonths(today, month),
        amount: -100,
        description: "Domain",
      });
    }
    await testDb.owner.query(
      `INSERT INTO planned_items (workspace_id, description, amount, date, account, account_kind, installments, status)
       VALUES ($1, 'Laptop', 2000, $2::date, '1234', 'bank', 1, 'planned')`,
      [workspace, addDays(today, 10)],
    );

    const payload = await forecast.buildAccountsForecast(workspace, today, 30);
    expect(payload).not.toBeNull();
    const income = payload!.events.filter((e) => e.kind === "income");
    expect(income.some((e) => e.account === "1234" && e.amount === 3_000)).toBe(true);
    expect(payload!.events.some((e) => e.kind === "recurring")).toBe(true);
    expect(payload!.events.some((e) => e.kind === "planned" && e.name.includes("Laptop"))).toBe(
      true,
    );
  });

  it("maps a card bill to the bank that pays it and removes it when a transfer paid it today", async () => {
    const { workspace, run } = await createWorkspace("forecast-card-bill");
    await addBalance(workspace, "1234", "leumi", 5_000);
    await addTxn(workspace, run, {
      account: "9999",
      provider: "max",
      date: today,
      processed: today,
      amount: -300,
      description: "Groceries",
    });
    await addTxn(workspace, run, {
      account: "1234",
      provider: "leumi",
      date: addDays(today, -2),
      amount: -300,
      description: "MAX card payment",
      kind: "transfer",
    });

    const before = await forecast.buildAccountsForecast(workspace, today, 30);
    expect(before!.cardBanks.find((link) => link.card === "9999")).toMatchObject({
      bank: "1234",
      inferred: true,
    });
    expect(before!.events.some((e) => e.kind === "card" && e.card === "9999")).toBe(true);

    await addTxn(workspace, run, {
      account: "1234",
      provider: "leumi",
      date: today,
      amount: -300,
      description: "MAX settlement",
      kind: "transfer",
    });
    const after = await forecast.buildAccountsForecast(workspace, today, 30);
    expect(after!.events.some((e) => e.kind === "card" && e.card === "9999")).toBe(false);
  });

  it("chooses the bank named by each card's brand when two cards are linked", async () => {
    const { workspace, run } = await createWorkspace("forecast-two-cards");
    await addBalance(workspace, "1111", "leumi", 8_000);
    await addBalance(workspace, "2222", "hapoalim", 3_000);
    await addTxn(workspace, run, {
      account: "9999",
      provider: "max",
      date: addMonths(today, -1),
      amount: -100,
      description: "Groceries",
    });
    await addTxn(workspace, run, {
      account: "8888",
      provider: "isracard",
      date: addMonths(today, -1),
      amount: -80,
      description: "Books",
    });
    await addTxn(workspace, run, {
      account: "1111",
      provider: "leumi",
      date: addDays(today, -10),
      amount: -100,
      description: "MAX card payment",
      kind: "transfer",
    });
    await addTxn(workspace, run, {
      account: "2222",
      provider: "hapoalim",
      date: addDays(today, -10),
      amount: -80,
      description: "ISRACARD settlement",
      kind: "transfer",
    });

    const payload = await forecast.buildAccountsForecast(workspace, today, 30);
    expect(payload!.cardBanks.find((link) => link.card === "9999")?.bank).toBe("1111");
    expect(payload!.cardBanks.find((link) => link.card === "8888")?.bank).toBe("2222");
  });

  it("falls back to the largest bank when one card has no payment history", async () => {
    const { workspace, run } = await createWorkspace("forecast-primary");
    await addBalance(workspace, "1111", "leumi", 500);
    await addBalance(workspace, "2222", "hapoalim", 9_000);
    await addTxn(workspace, run, {
      account: "9999",
      provider: "max",
      date: addMonths(today, -1),
      amount: -100,
      description: "Groceries",
    });

    const payload = await forecast.buildAccountsForecast(workspace, today, 30);
    expect(payload!.accounts.map((a) => a.account).sort()).toEqual(["1111", "2222"]);
    expect(payload!.cardBanks.find((link) => link.card === "9999")).toMatchObject({
      bank: "2222",
      inferred: true,
    });
  });

  it("uses generic card payments for a lone card and ignores a malformed saved mapping", async () => {
    const { workspace, run } = await createWorkspace("forecast-single-card");
    await addBalance(workspace, "1111", "leumi", 1_000);
    await addTxn(workspace, run, {
      account: "9999",
      provider: "max",
      date: addMonths(today, -1),
      amount: -100,
      description: "Groceries",
    });
    await addTxn(workspace, run, {
      account: "1111",
      provider: "leumi",
      date: addDays(today, -10),
      amount: -100,
      description: "ISRACARD settlement",
      kind: "transfer",
    });
    await testDb.owner.query(
      `INSERT INTO workspace_settings (workspace_id, key, value)
       VALUES ($1, 'forecast_card_banks', '{not json')
       ON CONFLICT (workspace_id, key) DO UPDATE SET value = excluded.value, updated_at = now()`,
      [workspace],
    );

    const payload = await forecast.buildAccountsForecast(workspace, today, 30);
    expect(payload!.cardBanks.find((link) => link.card === "9999")).toMatchObject({
      bank: "1111",
      inferred: true,
    });
  });
});
