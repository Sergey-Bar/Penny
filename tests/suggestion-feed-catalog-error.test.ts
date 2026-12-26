import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

vi.mock("@/server/benefits/catalog", () => ({
  getBenefitCatalog: () => {
    throw new Error("invalid catalog");
  },
}));

let feed: typeof import("@/server/insights/suggestion-feed");
let testDb: TestDatabase;
let runId = 1;
let txnSeq = 0;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-benefits-bad-"));
  testDb = await createTestDatabase("penny_suggestion_bad_catalog");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await testDb.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
  const run = await testDb.owner.get<{ id: string }>(
    `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
     VALUES (1, 'manual', '2026-01-01', 'completed', '2026-01-01') RETURNING id::text AS id`,
  );
  runId = Number(run!.id);
  const addTxn = async (
    date: string,
    amount: number,
    kind: "expense" | "income",
    description: string,
  ): Promise<void> => {
    const signed = kind === "expense" ? -Math.abs(amount) : Math.abs(amount);
    await testDb.owner.query(
      `INSERT INTO transactions
         (workspace_id, account_number, date, processed_date, original_amount, original_currency,
          charged_amount, charged_currency, description, type, status, provider, sync_run_id,
          dedup_hash, kind, flow_type)
       VALUES (1, 'cash', $1::date, $1::date, $2, 'ILS', $2, 'ILS', $3, 'normal', 'completed',
         'manual', $4, $5, $6, $7)`,
      [
        date,
        signed,
        description,
        runId,
        `bad-catalog-${txnSeq++}`,
        kind,
        kind === "income" ? "income" : "expense",
      ],
    );
  };
  for (const month of ["2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09"]) {
    await addTxn(`${month}-01`, 30, "expense", "דמי ניהול חשבון");
    await addTxn(`${month}-10`, 12_000, "income", "Salary");
  }
  feed = await import("@/server/insights/suggestion-feed");
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  await stopSharedPostgres();
});

describe("suggestion feed with a broken benefits catalog", () => {
  it("keeps suggestions working and omits only the offer matches", async () => {
    const payload = await feed.buildSuggestionFeed(1, "2026-11-30");
    expect(payload.suggestions.some((suggestion) => suggestion.type === "fees")).toBe(true);
    expect(payload.benefitMatches).toEqual([]);
  });
});
