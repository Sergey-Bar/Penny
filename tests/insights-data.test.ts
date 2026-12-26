import { describe, it, expect, beforeAll, afterAll } from "vitest";
import os from "os";
import path from "path";
import fs from "fs";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-ins-"));

const ws = 1;
let runId = 1;
let testDb: TestDatabase;
let loadInsights: typeof import("@/server/insights/data").loadInsights;

beforeAll(async () => {
  testDb = await createTestDatabase("penny_insights_data");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await testDb.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
  const run = await testDb.owner.get<{ id: string }>(
    `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
     VALUES (1, 'isracard', '2026-08-01', 'completed', '2026-08-01') RETURNING id::text AS id`,
  );
  runId = Number(run!.id);
  let hashSeq = 0;
  const add = async (
    account: string,
    opts: {
      date: string;
      processed: string;
      amount: number;
      description: string;
      provider?: string;
      status?: "completed" | "pending";
      type?: "normal" | "installments";
      installmentNumber?: number;
      installmentTotal?: number;
    },
  ): Promise<void> => {
    await testDb.owner.query(
      `INSERT INTO transactions
         (workspace_id, account_number, date, processed_date, original_amount, original_currency,
          charged_amount, charged_currency, description, type, status, provider, sync_run_id,
          dedup_hash, kind, flow_type, installment_number, installment_total)
       VALUES (1, $1, $2::date, $3::date, $4, 'ILS', $4, 'ILS', $5, $6, $7, $8, $9, $10,
         'expense', 'expense', $11, $12)`,
      [
        account,
        opts.date,
        opts.processed,
        opts.amount,
        opts.description,
        opts.type ?? "normal",
        opts.status ?? "completed",
        opts.provider ?? "isracard",
        runId,
        `ins-${hashSeq++}`,
        opts.installmentNumber ?? null,
        opts.installmentTotal ?? null,
      ],
    );
  };

  // A 12-payment installment plan billed monthly: must not look like a subscription.
  await add("1", {
    date: "2026-08-10",
    processed: "2026-09-10",
    amount: -100,
    description: "IKEA",
    type: "installments",
    installmentNumber: 1,
    installmentTotal: 12,
  });
  await add("1", {
    date: "2026-09-10",
    processed: "2026-10-10",
    amount: -100,
    description: "IKEA",
    type: "installments",
    installmentNumber: 2,
    installmentTotal: 12,
  });
  await add("1", {
    date: "2026-10-10",
    processed: "2026-11-10",
    amount: -100,
    description: "IKEA",
    type: "installments",
    installmentNumber: 3,
    installmentTotal: 12,
  });
  // A checking-account debit from a bank provider: an expense, but not a card bill.
  await add("BANK-9", {
    date: "2026-10-01",
    processed: "2026-10-01",
    amount: -5000,
    description: "Rent",
    provider: "hapoalim",
  });
  // A charge still pending on card "2" (fork style: positive amount, raw date), not yet on any statement.
  await add("2", {
    date: "2026-11-03",
    processed: "2026-11-03",
    amount: -25,
    description: "Aroma",
    status: "pending",
  });
  await add("3", {
    date: "2026-11-03",
    processed: "2026-11-03",
    amount: 200,
    description: "Refund",
    status: "pending",
  });
  await add("3", {
    date: "2026-11-03",
    processed: "2026-11-03",
    amount: -300,
    description: "Shoes",
    status: "pending",
  });
  // Israeli midnight on Oct 1 is stored as a UTC instant on Sep 30.
  await add("1", {
    date: "2026-10-01",
    processed: "2026-11-10",
    amount: -40,
    description: "Cafe",
  });
  ({ loadInsights } = await import("@/server/insights/data"));
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  await stopSharedPostgres();
});

describe("loadInsights", () => {
  it("does not report installment payments as a recurring subscription", async () => {
    expect((await loadInsights(ws, "2026-11-04")).series).toEqual([]);
  });
  it("reports charges already posted to an upcoming bill date", async () => {
    expect(
      (await loadInsights(ws, "2026-11-04")).cards.find((c) => c.account === "1")?.posted[
        "2026-11-10"
      ],
    ).toBe(140);
  });
  it("buckets a stored UTC instant into its Israeli calendar day", async () => {
    expect((await loadInsights(ws, "2026-10-15")).monthTotal).toBe(5140);
  });
  it("derives each card's billing day from its own history, not the fallback", async () => {
    expect((await loadInsights(ws, "2026-11-04", 2)).cards).toContainEqual(
      expect.objectContaining({ account: "1", billingDay: 10 }),
    );
  });
  it("adds pending charges to the card's next bill", async () => {
    const card = (await loadInsights(ws, "2026-11-04", 15)).cards.find((c) => c.account === "2");
    expect(card?.posted["2026-11-15"]).toBe(25);
  });
  it("subtracts a pending refund instead of adding it", async () => {
    const card = (await loadInsights(ws, "2026-11-04", 15)).cards.find((c) => c.account === "3");
    expect(card?.posted["2026-11-15"]).toBe(100);
  });
  it("uses the stored pending sign, not the legacy fork switch", async () => {
    const previous = process.env.PENNY_SCRAPER_FORK;
    process.env.PENNY_SCRAPER_FORK = "1";
    try {
      const card = (await loadInsights(ws, "2026-11-04", 15)).cards.find((c) => c.account === "3");
      expect(card?.posted["2026-11-15"]).toBe(100);
    } finally {
      if (previous === undefined) delete process.env.PENNY_SCRAPER_FORK;
      else process.env.PENNY_SCRAPER_FORK = previous;
    }
  });
  it("puts pending charges on the next bill, not today's, on billing day", async () => {
    const card = (await loadInsights(ws, "2026-11-15", 15)).cards.find((c) => c.account === "2");
    expect(card?.posted["2026-12-15"]).toBe(25);
    expect(card?.posted["2026-11-15"]).toBeUndefined();
  });
  it("does not treat a bank account as a card", async () => {
    expect((await loadInsights(ws, "2026-11-04")).cards.map((c) => c.account)).not.toContain(
      "BANK-9",
    );
  });
  it("projects the remaining installments", async () => {
    expect((await loadInsights(ws, "2026-11-04")).installments.length).toBe(9);
  });
  it("drops rows and pending charges from an excluded private account", async () => {
    const filtered = await loadInsights(ws, "2026-11-04", 10, ["BANK-9", "2"]);
    expect(filtered.cards.map((c) => c.account)).not.toContain("BANK-9");
    expect(filtered.cards.map((c) => c.account)).not.toContain("2");
    expect((await loadInsights(ws, "2026-10-15", 10, ["BANK-9"])).monthTotal).toBe(140);
  });
});
