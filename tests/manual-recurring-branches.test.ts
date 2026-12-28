import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

vi.mock("@/server/lib/date-utils", () => ({
  israelToday: () => "2023-06-01",
  addDays: () => "2022-01-01",
}));

import {
  buildManualSeries,
  createManualRecurring,
  ManualRecurringError,
  type AttachedTxn,
  type ManualItem,
} from "@/server/insights/manual-recurring";

const baseItem = (patch: Partial<ManualItem> = {}): ManualItem => ({
  id: 1,
  name: "Rent",
  account: "123",
  currency: "ILS",
  cadence: "monthly",
  amount: null,
  dayOfMonth: null,
  startDate: "2024-01-10",
  ...patch,
});

const txn = (id: number, date: string, amount: number, description = "Rent"): AttachedTxn => ({
  id,
  date,
  amount,
  description,
});

let pg: TestDatabase;
let api: ReturnType<typeof createManualRecurring>;

const insertTxn = async (
  id: number,
  opts: {
    date?: string;
    amount?: number;
    description?: string;
    account?: string;
    excluded?: boolean;
    workspace?: number;
  } = {},
) => {
  const ws = opts.workspace ?? 1;
  await pg.owner.query(
    `INSERT INTO transactions
       (id, workspace_id, date, processed_date, original_amount, original_currency,
        charged_amount, charged_currency, description, type, status, provider, sync_run_id,
        dedup_hash, kind, is_excluded, account_number, flow_type)
     VALUES ($1, $2, $3::date, $3::date, $4, 'ILS', $4, 'ILS', $5, 'normal', 'completed',
       'manual', $6, $7, 'expense', $8, $9, 'expense')`,
    [
      id,
      ws,
      opts.date ?? "2024-01-01",
      opts.amount ?? -100,
      opts.description ?? "Rent",
      ws,
      `txn-${id}-${ws}`,
      opts.excluded === true,
      opts.account ?? "123",
    ],
  );
};

const insertItem = async (
  patch: Partial<ManualItem> & { workspace?: number; deletedAt?: string | null } = {},
) => {
  const item = baseItem(patch);
  const row = await pg.owner.get<{ id: number }>(
    `INSERT INTO manual_recurring
       (workspace_id, name, account, currency, cadence, amount, day_of_month, start_date, deleted_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::date, $9)
     RETURNING id::int AS id`,
    [
      patch.workspace ?? 1,
      item.name,
      item.account,
      item.currency,
      item.cadence,
      item.amount,
      item.dayOfMonth,
      item.startDate,
      patch.deletedAt ?? null,
    ],
  );
  return row!.id;
};

beforeAll(async () => {
  pg = await createTestDatabase("penny_manual_recurring");
  process.env.PENNY_DATABASE_URL = pg.url;
  delete process.env.PENNY_DATABASE_APP_URL;
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  delete process.env.PENNY_DATABASE_APP_URL;
  await pg?.close();
  await stopSharedPostgres();
});

beforeEach(async () => {
  await pg.owner.query(
    "TRUNCATE manual_recurring, manual_recurring_txns, transactions, sync_runs, workspaces RESTART IDENTITY CASCADE",
  );
  await pg.owner.query(
    `INSERT INTO workspaces (id, name, slug)
     VALUES (1, 'Manual', 'manual'), (2, 'Other', 'other')`,
  );
  await pg.owner.query(
    `INSERT INTO sync_runs (id, workspace_id, provider, started_at, status, scrape_from_date)
     VALUES (1, 1, 'manual', now(), 'completed', '2024-01-01'),
            (2, 2, 'manual', now(), 'completed', '2024-01-01')`,
  );
  api = createManualRecurring(pg.owner, 1);
});

describe("buildManualSeries", () => {
  it("sorts attached charges, averages absolute amounts and uses the latest date", () => {
    const series = buildManualSeries(baseItem(), [
      txn(2, "2024-03-05T10:00:00", -100),
      txn(1, "2024-01-05", -200),
    ]);
    expect(series).toEqual({
      manualId: 1,
      merchant: "Rent",
      account: "123",
      currency: "ILS",
      cadence: "monthly",
      expectedAmount: 150,
      occurrences: 2,
      lastDate: "2024-03-05",
      status: "suggested",
    });
  });

  it("uses the override amount even when zero", () => {
    expect(buildManualSeries(baseItem({ amount: 0 }), [])).toMatchObject({
      expectedAmount: 0,
      occurrences: 0,
      lastDate: "2024-01-10",
    });
  });

  it("clamps a day-of-month override to the length of the latest month", () => {
    const series = buildManualSeries(baseItem({ dayOfMonth: 31 }), [txn(1, "2024-02-10", -10)]);
    expect(series.lastDate).toBe("2024-02-29");
    expect(
      buildManualSeries(baseItem({ dayOfMonth: 31 }), [txn(1, "2023-02-10", -10)]).lastDate,
    ).toBe("2023-02-28");
  });

  it("ignores the day override for weekly items", () => {
    expect(
      buildManualSeries(baseItem({ cadence: "weekly", dayOfMonth: 15 }), [
        txn(1, "2024-02-10", -10),
      ]).lastDate,
    ).toBe("2024-02-10");
  });

  it("has no mean when nothing is attached and keeps the start date", () => {
    expect(buildManualSeries(baseItem({ dayOfMonth: 5 }), [])).toMatchObject({
      expectedAmount: 0,
      occurrences: 0,
      lastDate: "2024-01-05",
    });
  });
});

describe("createManualRecurring validation", () => {
  it("creates a complete item and returns its id", async () => {
    const id = await api.create({
      name: "  Rent  ",
      account: " 123 ",
      cadence: "monthly",
      amount: 100,
      dayOfMonth: 10,
      startDate: "2024-01-10",
    });
    expect(id).toBe(1);
    expect((await api.list())[0]).toMatchObject({
      id,
      name: "Rent",
      account: " 123 ",
      cadence: "monthly",
      amount: 100,
      dayOfMonth: 10,
      startDate: "2024-01-10",
      transactions: [],
    });
  });

  it("accepts null optional values and defaults the account", async () => {
    const id = await api.create({
      name: "Gym",
      account: null,
      cadence: "weekly",
      amount: null,
      dayOfMonth: null,
      startDate: "2024-02-01",
    });
    expect((await api.list())[0]).toMatchObject({
      id,
      account: "",
      amount: null,
      dayOfMonth: null,
    });
  });

  it("truncates a long account and name", async () => {
    const id = await api.create({
      name: "n".repeat(80),
      account: "a".repeat(100),
      cadence: "yearly",
      startDate: "2024-02-01",
    });
    const item = (await api.list())[0];
    expect(item.account).toHaveLength(40);
    expect(item.name).toHaveLength(80);
    expect(id).toBe(1);
  });

  it("rejects bad names", async () => {
    await expect(api.create({ cadence: "monthly", startDate: "2024-01-01" })).rejects.toThrow(
      ManualRecurringError,
    );
    await expect(
      api.create({ name: 5 as unknown as string, cadence: "monthly", startDate: "2024-01-01" }),
    ).rejects.toThrow(ManualRecurringError);
    await expect(
      api.create({ name: "  ", cadence: "monthly", startDate: "2024-01-01" }),
    ).rejects.toThrow("Name is required");
    await expect(
      api.create({ name: "x".repeat(81), cadence: "monthly", startDate: "2024-01-01" }),
    ).rejects.toThrow("Name is required");
  });

  it("rejects bad accounts, cadences, amounts, days and dates", async () => {
    const ok = { name: "A", cadence: "monthly", startDate: "2024-01-01" };
    await expect(api.create({ ...ok, account: 5 as unknown as string })).rejects.toThrow(
      "Invalid account",
    );
    await expect(api.create({ ...ok, cadence: "daily" })).rejects.toThrow("Invalid cadence");
    await expect(api.create({ ...ok, cadence: undefined })).rejects.toThrow("Invalid cadence");
    await expect(api.create({ ...ok, amount: 0 })).rejects.toThrow("Amount must be positive");
    await expect(api.create({ ...ok, amount: -1 })).rejects.toThrow("Amount must be positive");
    await expect(api.create({ ...ok, amount: Number.NaN })).rejects.toThrow(
      "Amount must be positive",
    );
    await expect(api.create({ ...ok, amount: "5" as unknown as number })).rejects.toThrow(
      "Amount must be positive",
    );
    await expect(api.create({ ...ok, dayOfMonth: 0 })).rejects.toThrow("Day must be 1");
    await expect(api.create({ ...ok, dayOfMonth: 32 })).rejects.toThrow("Day must be 1");
    await expect(api.create({ ...ok, dayOfMonth: 1.5 })).rejects.toThrow("Day must be 1");
    await expect(api.create({ ...ok, dayOfMonth: "1" as unknown as number })).rejects.toThrow(
      "Day must be 1",
    );
    await expect(api.create({ ...ok, startDate: "01/01/2024" })).rejects.toThrow(
      "Invalid start date",
    );
    await expect(api.create({ ...ok, startDate: "2024-02-30" })).rejects.toThrow(
      "Invalid start date",
    );
    await expect(api.create({ ...ok, startDate: 20240101 as unknown as string })).rejects.toThrow(
      "Invalid start date",
    );
  });

  it("lists only the current workspace and excludes soft-deleted items", async () => {
    await insertItem({ name: "Mine" });
    await insertItem({ name: "Other", workspace: 2 });
    await insertItem({ name: "Gone", deletedAt: "2024-01-01T00:00:00Z" });
    expect((await api.list()).map((i) => i.name)).toEqual(["Mine"]);
  });
});

describe("update, delete and attach", () => {
  it("ignores an empty patch", async () => {
    const id = await api.create({ name: "Rent", cadence: "monthly", startDate: "2024-01-01" });
    await expect(api.update(id, {})).resolves.toBeUndefined();
  });

  it("updates every mutable field", async () => {
    const id = await api.create({ name: "Rent", cadence: "monthly", startDate: "2024-01-01" });
    await api.update(id, {
      name: "New name",
      account: "999",
      cadence: "weekly",
      amount: 50,
      dayOfMonth: 2,
      startDate: "2024-03-01",
    });
    expect((await api.list())[0]).toMatchObject({
      name: "New name",
      account: "999",
      cadence: "weekly",
      amount: 50,
      dayOfMonth: 2,
      startDate: "2024-03-01",
    });
  });

  it("rejects unknown and malformed ids", async () => {
    await expect(api.update(Number.NaN, { name: "x" })).rejects.toThrow("Invalid series");
    await expect(api.update(1.5, { name: "x" })).rejects.toThrow("Invalid series");
    await expect(api.update("1" as unknown as number, { name: "x" })).rejects.toThrow(
      "Invalid series",
    );
    await expect(api.update(99, { name: "x" })).rejects.toThrow("Series not found");
  });

  it("soft deletes and restores", async () => {
    const id = await api.create({ name: "Rent", cadence: "monthly", startDate: "2024-01-01" });
    await api.setDeleted(id, true);
    expect(await api.list()).toEqual([]);
    await api.setDeleted(id, false);
    expect(await api.list()).toHaveLength(1);
    await expect(api.setDeleted(99, true)).rejects.toThrow("Series not found");
  });

  it("attaches and detaches real transactions, ignoring duplicates", async () => {
    const id = await api.create({ name: "Rent", cadence: "monthly", startDate: "2024-01-01" });
    await insertTxn(10, { date: "2024-02-01", amount: -100 });
    await api.setAttached(id, 10, true);
    await api.setAttached(id, 10, true);
    expect((await api.list())[0].transactions).toHaveLength(1);
    await api.setAttached(id, 10, false);
    expect((await api.list())[0].transactions).toHaveLength(0);
  });

  it("rejects a bad or foreign transaction id", async () => {
    const id = await api.create({ name: "Rent", cadence: "monthly", startDate: "2024-01-01" });
    await expect(api.setAttached(id, "10" as unknown as number, true)).rejects.toThrow(
      "Transaction not found",
    );
    await expect(api.setAttached(id, 1.5, true)).rejects.toThrow("Transaction not found");
    await insertTxn(11, { workspace: 2 });
    await expect(api.setAttached(id, 11, true)).rejects.toThrow("Transaction not found");
    await expect(api.setAttached(99, 11, true)).rejects.toThrow("Series not found");
  });

  it("collects owned transaction ids for insights and excludes them from candidates", async () => {
    const id = await api.create({ name: "Rent", cadence: "monthly", startDate: "2024-01-01" });
    await insertTxn(10, { date: "2024-02-01", amount: -100, description: "Rent" });
    await insertTxn(11, { date: "2024-02-02", amount: -100, description: "Rent" });
    await api.setAttached(id, 10, true);
    const insights = await api.forInsights();
    expect(insights.owned).toEqual(new Set([10]));
    expect(insights.series[0].occurrences).toBe(1);
    expect((await api.candidates(id)).map((t) => t.id)).toEqual([11]);
  });
});

describe("candidates", () => {
  it("filters by account, sign, exclusion, age and attachment, name match first", async () => {
    const id = await api.create({
      name: "Rent",
      account: "123",
      cadence: "monthly",
      startDate: "2024-01-01",
    });
    await insertTxn(1, { date: "2024-05-01", description: "Rent may" });
    await insertTxn(2, { date: "2024-06-01", description: "Something else" });
    await insertTxn(3, { date: "2024-06-02", description: "Rent other account", account: "999" });
    await insertTxn(4, { date: "2021-12-31", description: "Rent old" });
    await insertTxn(5, { date: "2024-06-03", description: "Rent excluded", excluded: true });
    await insertTxn(6, { date: "2024-06-04", amount: 100, description: "Rent income" });
    await insertTxn(7, { date: "2024-06-05", description: "Rent attached" });
    await insertTxn(8, { date: "2024-07-01", description: "Rent july" });
    await api.setAttached(id, 7, true);

    expect((await api.candidates(id)).map((t) => t.id)).toEqual([8, 1, 2]);
    expect((await api.candidates(id))[0]).toEqual({
      id: 8,
      date: "2024-07-01",
      amount: -100,
      description: "Rent july",
    });
  });

  it("shows every account for an item with a blank account", async () => {
    const id = await api.create({
      name: "Rent",
      account: "",
      cadence: "monthly",
      startDate: "2024-01-01",
    });
    await insertTxn(1, { date: "2024-01-01", account: "123" });
    await insertTxn(2, { date: "2024-02-01", account: "999" });
    expect((await api.candidates(id)).map((t) => t.id)).toEqual([2, 1]);
  });

  it("caps the result at 30", async () => {
    const id = await api.create({ name: "Rent", cadence: "monthly", startDate: "2024-01-01" });
    for (let i = 0; i < 35; i++) await insertTxn(100 + i);
    expect(await api.candidates(id)).toHaveLength(30);
  });

  it("rejects malformed or unknown ids", async () => {
    await expect(api.candidates(Number.NaN)).rejects.toThrow("Invalid series");
    await expect(api.candidates(99)).rejects.toThrow("Series not found");
  });
});
