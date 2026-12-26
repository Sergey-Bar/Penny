import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { averagingMonths, findAnomalies } from "@/server/insights/anomalies";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

// A new user's default sync window is 3 months back from today, so on Dec 19 it opens on Sep 19:
// September is partial. Averages must divide by the months that are really there, not by a fixed 3.
process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-short-history-"));

const TODAY = "2026-12-19";
const PRIOR = ["2026-11", "2026-10", "2026-09"];

let testDb: TestDatabase;
let forecast: typeof import("@/server/insights/accounts-forecast");
let insights: typeof import("@/server/insights/data");
let seq = 0;

beforeAll(async () => {
  testDb = await createTestDatabase("penny_short_history");
  process.env.PENNY_DATABASE_URL = testDb.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  forecast = await import("@/server/insights/accounts-forecast");
  insights = await import("@/server/insights/data");
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await testDb?.close();
  await stopSharedPostgres();
});

async function workspace(): Promise<{ ws: number; run: number }> {
  const wsRow = await testDb.owner.get<{ id: string }>(
    `INSERT INTO workspaces (name, slug) VALUES ('w', $1) RETURNING id::text AS id`,
    [`short-${seq++}`],
  );
  const ws = Number(wsRow!.id);
  const run = await testDb.owner.get<{ id: string }>(
    `INSERT INTO sync_runs (workspace_id, provider, started_at, status, scrape_from_date)
     VALUES ($1, 'leumi', $2, 'completed', '2026-09-19') RETURNING id::text AS id`,
    [ws, TODAY],
  );
  return { ws, run: Number(run!.id) };
}

async function txn(
  ws: number,
  run: number,
  t: {
    account: string;
    provider: string;
    date: string;
    amount: number;
    description?: string;
    processed?: string;
    status?: "completed" | "pending";
    originalAmount?: number;
    originalCurrency?: string;
    chargedCurrency?: string | null;
  },
): Promise<void> {
  const kind = t.amount > 0 ? "income" : "expense";
  const flowType = kind === "income" ? "income" : "expense";
  await testDb.owner.query(
    `INSERT INTO transactions
       (workspace_id, account_number, date, processed_date, original_amount, original_currency,
        charged_amount, charged_currency, description, type, status, provider, sync_run_id,
        dedup_hash, kind, flow_type)
     VALUES ($1, $2, $3::date, $4::date, $5, $6, $7, $8, $9, 'normal', $10, $11, $12, $13, $14, $15)`,
    [
      ws,
      t.account,
      t.date,
      t.processed ?? t.date,
      t.originalAmount ?? t.amount,
      t.originalCurrency ?? "ILS",
      t.amount,
      t.chargedCurrency === undefined ? "ILS" : t.chargedCurrency,
      t.description ?? `Shop ${seq}`,
      t.status ?? "completed",
      t.provider,
      run,
      `short-${seq++}`,
      kind,
      flowType,
    ],
  );
}

describe("averagingMonths", () => {
  it("drops a partial first month", () => {
    expect(averagingMonths(PRIOR, "2026-09-19")).toEqual(["2026-11", "2026-10"]);
  });
  it("keeps all months for a long history or a first month that starts on the 1st", () => {
    expect(averagingMonths(PRIOR, "2025-12-03")).toEqual(PRIOR);
    expect(averagingMonths(PRIOR, "2026-09-01")).toEqual(PRIOR);
    expect(averagingMonths(PRIOR, undefined)).toEqual(PRIOR);
  });
  it("uses the partial months as they are when no month is full", () => {
    expect(averagingMonths(PRIOR, "2026-11-05")).toEqual(["2026-11"]);
    expect(averagingMonths(PRIOR, "2026-12-02")).toEqual(PRIOR);
  });
});

describe("findAnomalies with a short history", () => {
  const x = (date: string, amount: number, category = "Groceries") => ({
    merchant: `m-${date}`,
    category,
    amount,
    date,
  });
  it("does not flag a normal month as a spike when September is partial", () => {
    const txns = [
      x("2026-09-19", -40, "Other"),
      x("2026-10-05", -1000),
      x("2026-11-05", -1000),
      x("2026-12-05", -1100),
    ];
    expect(findAnomalies(txns, TODAY).filter((a) => a.type === "category_spike")).toEqual([]);
  });
  it("keeps the 3-month mean for a long history", () => {
    const txns = [
      x("2026-01-05", -100),
      x("2026-09-05", -300),
      x("2026-10-05", -600),
      x("2026-11-05", -900),
      x("2026-12-05", -1000),
    ];
    const [spike] = findAnomalies(txns, TODAY).filter((a) => a.type === "category_spike");
    expect(spike.usual).toBe(600);
  });
});

describe("account forecast salary", () => {
  const salaryEvents = async (ws: number) =>
    (await forecast.buildAccountsForecast(ws, TODAY, 30))!.events.filter(
      (e) => e.kind === "income" && e.account === "B1",
    );

  async function bank(ws: number): Promise<void> {
    await testDb.owner.query(
      `INSERT INTO account_balances (workspace_id, provider, account_number, balance, updated_at, drift)
       VALUES ($1, 'leumi', 'B1', 1000, $2::date, NULL)`,
      [ws, TODAY],
    );
  }

  it("averages a 15,000 salary to 15,000 when the window opened on Sep 19", async () => {
    const { ws, run } = await workspace();
    await bank(ws);
    await txn(ws, run, { account: "B1", provider: "leumi", date: "2026-09-19", amount: -50 });
    for (const m of ["2026-10", "2026-11", "2026-12"])
      await txn(ws, run, {
        account: "B1",
        provider: "leumi",
        date: `${m}-10`,
        amount: 15_000,
      });
    const events = await salaryEvents(ws);
    expect(events.length).toBeGreaterThan(0);
    expect(events.every((e) => e.amount === 15_000)).toBe(true);
  });

  it("keeps the 3-month average for 12 months of history", async () => {
    const { ws, run } = await workspace();
    await bank(ws);
    for (let m = 1; m <= 12; m++)
      await txn(ws, run, {
        account: "B1",
        provider: "leumi",
        date: `2026-${String(m).padStart(2, "0")}-10`,
        amount: m === 9 ? 12_000 : m === 11 ? 18_000 : 15_000,
      });
    expect((await salaryEvents(ws)).every((e) => e.amount === (12_000 + 15_000 + 18_000) / 3)).toBe(
      true,
    );
  });
});

describe("card forecast inputs", () => {
  it("averages card spend over the full months only", async () => {
    const { ws, run } = await workspace();
    await txn(ws, run, { account: "C1", provider: "max", date: "2026-09-19", amount: -100 });
    await txn(ws, run, { account: "C1", provider: "max", date: "2026-10-04", amount: -3000 });
    await txn(ws, run, { account: "C1", provider: "max", date: "2026-11-07", amount: -3000 });
    const card = (await insights.loadInsights(ws, TODAY)).cards.find((c) => c.account === "C1")!;
    expect(card.avgDiscretionary).toBe(3000);
  });

  it("counts a pending Cal charge in a foreign currency at the card's settled rate", async () => {
    const { ws, run } = await workspace();
    await txn(ws, run, {
      account: "D1",
      provider: "cal",
      date: "2026-11-03",
      processed: "2026-12-02",
      amount: -370,
      originalAmount: -100,
      originalCurrency: "USD",
    });
    // Cal sends pending foreign charges in the original currency with no charged currency.
    await txn(ws, run, {
      account: "D1",
      provider: "cal",
      date: "2026-12-15",
      status: "pending",
      amount: -20,
      originalAmount: -20,
      originalCurrency: "USD",
      chargedCurrency: null,
    });
    const card = (await insights.loadInsights(ws, TODAY)).cards.find((c) => c.account === "D1")!;
    expect(Object.values(card.posted)).toEqual([74]);
  });

  it("leaves a pending foreign charge out when no rate is known", async () => {
    const { ws, run } = await workspace();
    await txn(ws, run, {
      account: "E1",
      provider: "cal",
      date: "2026-12-15",
      status: "pending",
      amount: -20,
      originalAmount: -20,
      originalCurrency: "EUR",
      chargedCurrency: null,
    });
    const card = (await insights.loadInsights(ws, TODAY)).cards.find((c) => c.account === "E1");
    expect(card?.posted ?? {}).toEqual({});
  });
});
