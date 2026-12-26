import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-benefits-feed-"));

let feed: typeof import("@/server/insights/suggestion-feed");
let catalogModule: typeof import("@/server/benefits/catalog");
let testDb: TestDatabase;
let emptyWorkspace = 2;
let runId = 1;
let txnSeq = 0;

beforeAll(async () => {
  testDb = await createTestDatabase("penny_suggestion_benefits");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await testDb.owner.query(
    `INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home'), (2, 'No data', 'no-data')`,
  );
  const run = await testDb.owner.get<{ id: string }>(
    `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
     VALUES (1, 'manual', '2026-01-01', 'completed', '2026-01-01') RETURNING id::text AS id`,
  );
  runId = Number(run!.id);
  emptyWorkspace = 2;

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
        `benefits-feed-${txnSeq++}`,
        kind,
        kind === "income" ? "income" : "expense",
      ],
    );
  };

  for (const month of ["2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09"]) {
    await addTxn(`${month}-01`, 30, "expense", "דמי ניהול חשבון");
    await addTxn(`${month}-10`, 12_000, "income", "Salary");
  }
  await testDb.owner.query(
    `INSERT INTO assets (workspace_id, name, type, currency, manual_value, liquid)
     VALUES (1, 'Checking', 'cash', 'ILS', 20000, true)`,
  );
  feed = await import("@/server/insights/suggestion-feed");
  catalogModule = await import("@/server/benefits/catalog");
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  await stopSharedPostgres();
});

async function setPersonalization(value: string): Promise<void> {
  await testDb.owner.query(
    `INSERT INTO workspace_settings (workspace_id, key, value) VALUES (1, 'benefit_personalization', $1)
     ON CONFLICT (workspace_id, key) DO UPDATE SET value = excluded.value, updated_at = now()`,
    [value],
  );
}

describe("suggestion feed benefits", () => {
  it("includes data-backed benefit matches", async () => {
    const payload = await feed.buildSuggestionFeed(1, "2026-12-07");
    expect(Array.isArray(payload.benefitMatches)).toBe(true);
    expect(payload.benefitMatches.length).toBeGreaterThan(0);
    expect(payload.benefitMatches.some((match) => match.benefitId === "onezero-bank")).toBe(true);
    expect(payload.benefitPersonalization).toBe(true);
  });

  it("does not duplicate a match", async () => {
    const payload = await feed.buildSuggestionFeed(1, "2026-12-07");
    const ids = payload.benefitMatches.map((match) => match.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("hides expired offers from the feed", async () => {
    const catalog = catalogModule
      .getBenefitCatalog()
      .map((offer) =>
        offer.id === "onezero-bank" ? { ...offer, validUntil: "2026-01-01" } : offer,
      );
    const payload = await feed.buildSuggestionFeed(1, "2026-12-07", { catalog });
    expect(payload.benefitMatches.some((match) => match.benefitId === "onezero-bank")).toBe(false);
  });

  it("filters dismissed benefit matches", async () => {
    await testDb.owner.query(
      `INSERT INTO dismissed_suggestions (workspace_id, key) VALUES (1, 'benefit:onezero-bank')
       ON CONFLICT DO NOTHING`,
    );
    const payload = await feed.buildSuggestionFeed(1, "2026-12-07");
    expect(payload.benefitMatches.some((match) => match.benefitId === "onezero-bank")).toBe(false);
    await testDb.owner.query(
      "DELETE FROM dismissed_suggestions WHERE workspace_id = 1 AND key = $1",
      ["benefit:onezero-bank"],
    );
  });

  it("returns no matches when personalized benefits are off", async () => {
    await setPersonalization("false");
    const payload = await feed.buildSuggestionFeed(1, "2026-12-07");
    expect(payload.benefitMatches).toEqual([]);
    expect(payload.benefitPersonalization).toBe(false);
    await setPersonalization("true");
  });

  it("returns an empty list when there is no data", async () => {
    const payload = await feed.buildSuggestionFeed(emptyWorkspace, "2026-12-07");
    expect(payload.benefitMatches).toEqual([]);
  });
});
