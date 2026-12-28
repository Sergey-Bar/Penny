import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-accounts-"));

let forecast: typeof import("@/server/insights/accounts-forecast");
let testDb: TestDatabase;
let workspace = 1;
let runId = 1;

beforeAll(async () => {
  testDb = await createTestDatabase("penny_accounts_forecast");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  const ws = await testDb.owner.get<{ id: string }>(
    `INSERT INTO workspaces (name, slug) VALUES ('Forecast', 'forecast') RETURNING id::text AS id`,
  );
  workspace = Number(ws!.id);
  const run = await testDb.owner.get<{ id: string }>(
    `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
     VALUES ($1, 'max', '2026-01-01', 'completed', '2026-01-01') RETURNING id::text AS id`,
    [workspace],
  );
  runId = Number(run!.id);
  forecast = await import("@/server/insights/accounts-forecast");
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  await stopSharedPostgres();
});

async function addBalance(account: string, provider: string, balance: number): Promise<void> {
  await testDb.owner.query(
    `INSERT INTO account_balances (workspace_id, provider, account_number, balance, drift, updated_at)
     VALUES ($1, $2, $3, $4, NULL, '2026-01-14')`,
    [workspace, provider, account, balance],
  );
}

async function addCard(
  card: string,
  provider: string,
  date: string,
  amount: number,
): Promise<void> {
  await testDb.owner.query(
    `INSERT INTO transactions
       (workspace_id, account_number, date, processed_date, original_amount, original_currency,
        charged_amount, charged_currency, description, type, status, provider, sync_run_id,
        kind, dedup_hash, flow_type)
     VALUES ($1, $2, $3::date, $3::date, $4, 'ILS', $4, 'ILS', 'Card charge', 'normal', 'completed',
       $5, $6, 'expense', $7, 'expense')`,
    [workspace, card, date, amount, provider, runId, `card-${card}-${date}`],
  );
}

async function setSetting(key: string, value: string): Promise<void> {
  await testDb.owner.query(
    `INSERT INTO workspace_settings (workspace_id, key, value)
     VALUES ($1, $2, $3)
     ON CONFLICT (workspace_id, key) DO UPDATE SET value = excluded.value, updated_at = now()`,
    [workspace, key, value],
  );
}

describe("buildAccountsForecast", () => {
  it("returns null when the workspace has no synced bank balance", async () => {
    expect(await forecast.buildAccountsForecast(workspace, "2026-01-15")).toBeNull();
  });

  it("builds a payload with banks, cards and inferred card links", async () => {
    await addBalance("1001", "leumi", 12_000);
    await addBalance("2002", "hapoalim", 4_000);
    await addCard("9999", "max", "2026-01-05", -500);
    await addCard("8888", "isracard", "2026-01-06", -300);

    const payload = await forecast.buildAccountsForecast(workspace, "2026-01-15", 30);
    expect(payload).not.toBeNull();
    expect(payload!.accounts.length).toBeGreaterThanOrEqual(2);
    expect(payload!.cardBanks.length).toBeGreaterThanOrEqual(2);
    expect(payload!.cardBanks.every((link) => link.inferred)).toBe(true);
  });

  it("saves only a link between an existing card and an existing bank", async () => {
    expect(await forecast.saveCardBankMapping(workspace, "9999", "1001")).toBe(true);
    expect(await forecast.saveCardBankMapping(workspace, "9999", "missing-bank")).toBe(false);
    expect(await forecast.saveCardBankMapping(workspace, "missing-card", "1001")).toBe(false);

    const payload = await forecast.buildAccountsForecast(workspace, "2026-01-15", 30);
    const linked = payload!.cardBanks.find((link) => link.card === "9999");
    expect(linked).toMatchObject({ bank: "1001", inferred: false });

    expect(await forecast.saveCardBankMapping(workspace, "9999", null)).toBe(true);
    const after = await forecast.buildAccountsForecast(workspace, "2026-01-15", 30);
    expect(after!.cardBanks.find((link) => link.card === "9999")?.inferred).toBe(true);
  });

  it("ignores a stored mapping that points at a removed bank", async () => {
    await setSetting("forecast_card_banks", JSON.stringify({ "9999": "gone" }));
    const payload = await forecast.buildAccountsForecast(workspace, "2026-01-15", 30);
    expect(payload!.cardBanks.find((link) => link.card === "9999")?.bank).not.toBe("gone");
  });

  it("counts a card bill dated today unless a matching bank transfer paid it", async () => {
    await addCard("7777", "max", "2026-01-15", -250);
    const due = await forecast.buildAccountsForecast(workspace, "2026-01-15", 30);
    expect(due!.events.find((e) => e.card === "7777" && e.date === "2026-01-15")).toMatchObject({
      amount: -250,
    });
    const linked = due!.cardBanks.find((link) => link.card === "7777")!;
    const bank = due!.accounts.find((a) => a.account === linked.bank)!;
    expect(bank.points[0]).toMatchObject({
      date: "2026-01-15",
      expected: bank.startBalance - 250,
    });

    await testDb.owner.query(
      `INSERT INTO transactions
         (workspace_id, account_number, date, processed_date, original_amount, original_currency,
          charged_amount, charged_currency, description, type, status, provider, sync_run_id,
          kind, dedup_hash, flow_type)
       VALUES ($1, $2, '2026-01-15', '2026-01-15', -250, 'ILS', -250, 'ILS', 'card settlement',
         'normal', 'completed', 'leumi', $3, 'transfer', 'transfer-7777', 'transfer_internal')`,
      [workspace, linked.bank, runId],
    );

    const paid = await forecast.buildAccountsForecast(workspace, "2026-01-15", 30);
    expect(paid!.events.find((e) => e.card === "7777" && e.date === "2026-01-15")).toBeUndefined();
    const paidBank = paid!.accounts.find((a) => a.account === linked.bank)!;
    expect(paidBank.points[0].expected).toBe(paidBank.startBalance);
  });
});
