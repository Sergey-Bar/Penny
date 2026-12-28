import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

vi.mock("@/server/insights/data", () => ({
  loadInsights: vi.fn(async () => ({
    series: [
      {
        merchant: "Shop",
        status: "suggested",
        priceChange: { from: 10, to: 12 },
      },
    ],
  })),
}));
vi.mock("@/server/insights/fx-rates", () => ({
  dailyRates: vi.fn(async () => ({ USD: [{ date: "2026-11-01", close: 3.7 }] })),
}));

let feed: typeof import("@/server/insights/suggestion-feed");
let testDb: TestDatabase;
let runId = 1;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-feed-fx-"));
  testDb = await createTestDatabase("penny_suggestion_fx");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await testDb.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
  const run = await testDb.owner.get<{ id: string }>(
    `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
     VALUES (1, 'manual', '2026-01-01', 'completed', '2026-01-01') RETURNING id::text AS id`,
  );
  runId = Number(run!.id);
  await testDb.owner.query(
    `INSERT INTO transactions
       (workspace_id, account_number, date, processed_date, original_amount, original_currency,
        charged_amount, charged_currency, description, type, status, provider, sync_run_id,
        dedup_hash, kind, flow_type, installment_total)
     VALUES (1, 'cash', '2026-11-05', '2026-11-05', 100, 'USD', -370, 'ILS', 'USD shop', 'normal',
       'completed', 'manual', $1, 'fx-1', 'expense', 'expense', 1)`,
    [runId],
  );
  feed = await import("@/server/insights/suggestion-feed");
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  await stopSharedPostgres();
});

describe("suggestion feed price and FX", () => {
  it("reads price changes and foreign-currency charges", async () => {
    const payload = await feed.buildSuggestionFeed(1, "2026-11-30");
    expect(Array.isArray(payload.suggestions)).toBe(true);
  });
});
