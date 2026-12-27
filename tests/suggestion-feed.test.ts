import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-feed-"));

let feed: typeof import("@/server/insights/suggestion-feed");
let testDb: TestDatabase;
let runId = 1;
let txnSeq = 0;

beforeAll(async () => {
  testDb = await createTestDatabase("penny_suggestion_feed");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await testDb.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
  const run = await testDb.owner.get<{ id: string }>(
    `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
     VALUES (1, 'manual', '2026-01-01', 'completed', '2026-01-01') RETURNING id::text AS id`,
  );
  runId = Number(run!.id);

  const cat = async (name: string): Promise<number> => {
    const row = await testDb.owner.get<{ id: string }>(
      `INSERT INTO categories (workspace_id, name, color, kind) VALUES (1, $1, '#000000', 'expense')
       RETURNING id::text AS id`,
      [name],
    );
    return Number(row!.id);
  };
  const donations = await cat("Donations");
  const groceries = await cat("Groceries");

  const addTxn = async (input: {
    date: string;
    amount: number;
    kind: "expense" | "income";
    description: string;
    categoryId?: number | null;
  }): Promise<void> => {
    const signed = input.kind === "expense" ? -Math.abs(input.amount) : Math.abs(input.amount);
    await testDb.owner.query(
      `INSERT INTO transactions
         (workspace_id, account_number, date, processed_date, original_amount, original_currency,
          charged_amount, charged_currency, description, type, status, provider, sync_run_id,
          dedup_hash, kind, flow_type, category_id)
       VALUES (1, 'cash', $1::date, $1::date, $2, 'ILS', $2, 'ILS', $3, 'normal', 'completed',
         'manual', $4, $5, $6, $7, $8)`,
      [
        input.date,
        signed,
        input.description,
        runId,
        `feed-${txnSeq++}`,
        input.kind,
        input.kind === "income" ? "income" : "expense",
        input.categoryId ?? null,
      ],
    );
  };

  await addTxn({
    kind: "expense",
    amount: 100,
    date: "2026-11-10",
    description: "Donation",
    categoryId: donations,
  });
  await testDb.owner.query(
    `INSERT INTO category_corrections
       (workspace_id, merchant_key, description, ai_category_id, user_category_id, kind)
     VALUES (1, 'shop', 'Shop', $1, $1, 'expense')`,
    [groceries],
  );
  for (const month of ["2026-07", "2026-08", "2026-09", "2026-10"]) {
    await addTxn({
      kind: "income",
      amount: 10000,
      date: month + "-10",
      description: "Salary",
    });
  }
  for (const date of ["2026-11-05", "2026-11-05"]) {
    await addTxn({ kind: "expense", amount: 250.4, date, description: "Supermarket deal" });
  }

  const addAsset = async (
    name: string,
    type: string,
    manualValue: number,
    liquid: boolean,
    monthlyDeposit: number | null,
    details: Record<string, unknown> | null,
  ): Promise<void> => {
    await testDb.owner.query(
      `INSERT INTO assets
         (workspace_id, name, type, currency, manual_value, liquid, monthly_deposit, details)
       VALUES (1, $1, $2, 'ILS', $3, $4, $5, $6::jsonb)`,
      [name, type, manualValue, liquid, monthlyDeposit, details ? JSON.stringify(details) : null],
    );
  };
  await addAsset("Checking", "cash", 5000, true, null, null);
  await addAsset("Pension", "pension", 50_000, false, 1_000, {
    status: "active",
    lastDeposit: "2026-09-01",
    regularDeposit: 1_000,
  });
  await testDb.owner.query(
    "INSERT INTO dismissed_suggestions (workspace_id, key) VALUES (1, 'payday:10')",
  );
  feed = await import("@/server/insights/suggestion-feed");
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  await stopSharedPostgres();
});

describe("suggestion feed", () => {
  it("reads donations, rules, assets and dismissed suggestions", async () => {
    const payload = await feed.buildSuggestionFeed(1, "2026-11-30");
    expect(Array.isArray(payload.suggestions)).toBe(true);
    expect(payload.coverage.score).toBeGreaterThan(0);
    expect(payload.suggestions.length).toBeGreaterThan(0);
    expect(payload.suggestions.some((suggestion) => suggestion.type === "pensionGap")).toBe(true);
    expect(payload.dismissed).toContain("payday:10");
  });
});
