import Database from "better-sqlite3";
import { beforeEach, describe, expect, it, vi } from "vitest";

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

let db: Database.Database;
let api: ReturnType<typeof createManualRecurring>;

const insertTxn = (
  id: number,
  opts: {
    date?: string;
    amount?: number;
    description?: string;
    account?: string;
    excluded?: boolean;
    workspace?: number;
  } = {},
) =>
  db
    .prepare(
      `INSERT INTO transactions (id, workspace_id, date, charged_amount, description, is_excluded, account_number)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      id,
      opts.workspace ?? 1,
      opts.date ?? "2024-01-01",
      opts.amount ?? -100,
      opts.description ?? "Rent",
      opts.excluded ? 1 : 0,
      opts.account ?? "123",
    );

const insertItem = (
  patch: Partial<ManualItem> & { workspace?: number; deletedAt?: string | null } = {},
) => {
  const item = baseItem(patch);
  db.prepare(
    `INSERT INTO manual_recurring
       (workspace_id, name, account, currency, cadence, amount, day_of_month, start_date, deleted_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    patch.workspace ?? 1,
    item.name,
    item.account,
    item.currency,
    item.cadence,
    item.amount,
    item.dayOfMonth,
    item.startDate,
    patch.deletedAt ?? null,
  );
  const row = db.prepare("SELECT last_insert_rowid() AS id").get() as { id: number };
  return row.id;
};

beforeEach(() => {
  db = new Database(":memory:");
  db.exec(`
    CREATE TABLE manual_recurring (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      workspace_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      account TEXT DEFAULT '',
      currency TEXT DEFAULT 'ILS',
      cadence TEXT NOT NULL,
      amount REAL,
      day_of_month INTEGER,
      start_date TEXT NOT NULL,
      deleted_at TEXT
    );
    CREATE TABLE transactions (
      id INTEGER PRIMARY KEY,
      workspace_id INTEGER NOT NULL,
      date TEXT NOT NULL,
      charged_amount REAL NOT NULL,
      description TEXT DEFAULT '',
      is_excluded INTEGER DEFAULT 0,
      account_number TEXT DEFAULT ''
    );
    CREATE TABLE manual_recurring_txns (
      series_id INTEGER NOT NULL,
      transaction_id INTEGER NOT NULL,
      UNIQUE(series_id, transaction_id)
    );
  `);
  api = createManualRecurring(db, 1);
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
  it("creates a complete item and returns its id", () => {
    const id = api.create({
      name: "  Rent  ",
      account: " 123 ",
      cadence: "monthly",
      amount: 100,
      dayOfMonth: 10,
      startDate: "2024-01-10",
    });
    expect(id).toBe(1);
    expect(api.list()[0]).toMatchObject({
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

  it("accepts null optional values and defaults the account", () => {
    const id = api.create({
      name: "Gym",
      account: null,
      cadence: "weekly",
      amount: null,
      dayOfMonth: null,
      startDate: "2024-02-01",
    });
    expect(api.list()[0]).toMatchObject({ id, account: "", amount: null, dayOfMonth: null });
  });

  it("truncates a long account and name", () => {
    const id = api.create({
      name: "n".repeat(80),
      account: "a".repeat(100),
      cadence: "yearly",
      startDate: "2024-02-01",
    });
    const item = api.list()[0];
    expect(item.account).toHaveLength(40);
    expect(item.name).toHaveLength(80);
    expect(id).toBe(1);
  });

  it("rejects bad names", () => {
    expect(() => api.create({ cadence: "monthly", startDate: "2024-01-01" })).toThrow(
      ManualRecurringError,
    );
    expect(() =>
      api.create({ name: 5 as unknown as string, cadence: "monthly", startDate: "2024-01-01" }),
    ).toThrow(ManualRecurringError);
    expect(() => api.create({ name: "  ", cadence: "monthly", startDate: "2024-01-01" })).toThrow(
      "Name is required",
    );
    expect(() =>
      api.create({ name: "x".repeat(81), cadence: "monthly", startDate: "2024-01-01" }),
    ).toThrow("Name is required");
  });

  it("rejects bad accounts, cadences, amounts, days and dates", () => {
    const ok = { name: "A", cadence: "monthly", startDate: "2024-01-01" };
    expect(() => api.create({ ...ok, account: 5 as unknown as string })).toThrow("Invalid account");
    expect(() => api.create({ ...ok, cadence: "daily" })).toThrow("Invalid cadence");
    expect(() => api.create({ ...ok, cadence: undefined })).toThrow("Invalid cadence");
    expect(() => api.create({ ...ok, amount: 0 })).toThrow("Amount must be positive");
    expect(() => api.create({ ...ok, amount: -1 })).toThrow("Amount must be positive");
    expect(() => api.create({ ...ok, amount: Number.NaN })).toThrow("Amount must be positive");
    expect(() => api.create({ ...ok, amount: "5" as unknown as number })).toThrow(
      "Amount must be positive",
    );
    expect(() => api.create({ ...ok, dayOfMonth: 0 })).toThrow("Day must be 1");
    expect(() => api.create({ ...ok, dayOfMonth: 32 })).toThrow("Day must be 1");
    expect(() => api.create({ ...ok, dayOfMonth: 1.5 })).toThrow("Day must be 1");
    expect(() => api.create({ ...ok, dayOfMonth: "1" as unknown as number })).toThrow(
      "Day must be 1",
    );
    expect(() => api.create({ ...ok, startDate: "01/01/2024" })).toThrow("Invalid start date");
    expect(() => api.create({ ...ok, startDate: "2024-02-30" })).toThrow("Invalid start date");
    expect(() => api.create({ ...ok, startDate: 20240101 as unknown as string })).toThrow(
      "Invalid start date",
    );
  });

  it("lists only the current workspace and excludes soft-deleted items", () => {
    insertItem({ name: "Mine" });
    insertItem({ name: "Other", workspace: 2 });
    insertItem({ name: "Gone", deletedAt: "2024-01-01T00:00:00Z" });
    expect(api.list().map((i) => i.name)).toEqual(["Mine"]);
  });
});

describe("update, delete and attach", () => {
  it("ignores an empty patch", () => {
    const id = api.create({ name: "Rent", cadence: "monthly", startDate: "2024-01-01" });
    expect(api.update(id, {})).toBeUndefined();
  });

  it("updates every mutable field", () => {
    const id = api.create({ name: "Rent", cadence: "monthly", startDate: "2024-01-01" });
    api.update(id, {
      name: "New name",
      account: "999",
      cadence: "weekly",
      amount: 50,
      dayOfMonth: 2,
      startDate: "2024-03-01",
    });
    expect(api.list()[0]).toMatchObject({
      name: "New name",
      account: "999",
      cadence: "weekly",
      amount: 50,
      dayOfMonth: 2,
      startDate: "2024-03-01",
    });
  });

  it("rejects unknown and malformed ids", () => {
    expect(() => api.update(Number.NaN, { name: "x" })).toThrow("Invalid series");
    expect(() => api.update(1.5, { name: "x" })).toThrow("Invalid series");
    expect(() => api.update("1" as unknown as number, { name: "x" })).toThrow("Invalid series");
    expect(() => api.update(99, { name: "x" })).toThrow("Series not found");
  });

  it("soft deletes and restores", () => {
    const id = api.create({ name: "Rent", cadence: "monthly", startDate: "2024-01-01" });
    api.setDeleted(id, true);
    expect(api.list()).toEqual([]);
    api.setDeleted(id, false);
    expect(api.list()).toHaveLength(1);
    expect(() => api.setDeleted(99, true)).toThrow("Series not found");
  });

  it("attaches and detaches real transactions, ignoring duplicates", () => {
    const id = api.create({ name: "Rent", cadence: "monthly", startDate: "2024-01-01" });
    insertTxn(10, { date: "2024-02-01", amount: -100 });
    api.setAttached(id, 10, true);
    api.setAttached(id, 10, true);
    expect(api.list()[0].transactions).toHaveLength(1);
    api.setAttached(id, 10, false);
    expect(api.list()[0].transactions).toHaveLength(0);
  });

  it("rejects a bad or foreign transaction id", () => {
    const id = api.create({ name: "Rent", cadence: "monthly", startDate: "2024-01-01" });
    expect(() => api.setAttached(id, "10" as unknown as number, true)).toThrow(
      "Transaction not found",
    );
    expect(() => api.setAttached(id, 1.5, true)).toThrow("Transaction not found");
    insertTxn(11, { workspace: 2 });
    expect(() => api.setAttached(id, 11, true)).toThrow("Transaction not found");
    expect(() => api.setAttached(99, 11, true)).toThrow("Series not found");
  });

  it("collects owned transaction ids for insights and excludes them from candidates", () => {
    const id = api.create({ name: "Rent", cadence: "monthly", startDate: "2024-01-01" });
    insertTxn(10, { date: "2024-02-01", amount: -100, description: "Rent" });
    insertTxn(11, { date: "2024-02-02", amount: -100, description: "Rent" });
    api.setAttached(id, 10, true);
    const insights = api.forInsights();
    expect(insights.owned).toEqual(new Set([10]));
    expect(insights.series[0].occurrences).toBe(1);
    expect(api.candidates(id).map((t) => t.id)).toEqual([11]);
  });
});

describe("candidates", () => {
  it("filters by account, sign, exclusion, age and attachment, name match first", () => {
    const id = api.create({
      name: "Rent",
      account: "123",
      cadence: "monthly",
      startDate: "2024-01-01",
    });
    insertTxn(1, { date: "2024-05-01", description: "Rent may" });
    insertTxn(2, { date: "2024-06-01", description: "Something else" });
    insertTxn(3, { date: "2024-06-02", description: "Rent other account", account: "999" });
    insertTxn(4, { date: "2021-12-31", description: "Rent old" });
    insertTxn(5, { date: "2024-06-03", description: "Rent excluded", excluded: true });
    insertTxn(6, { date: "2024-06-04", amount: 100, description: "Rent income" });
    insertTxn(7, { date: "2024-06-05", description: "Rent attached" });
    insertTxn(8, { date: "2024-07-01", description: "Rent july" });
    api.setAttached(id, 7, true);

    expect(api.candidates(id).map((t) => t.id)).toEqual([8, 1, 2]);
    expect(api.candidates(id)[0]).toEqual({
      id: 8,
      date: "2024-07-01",
      amount: -100,
      description: "Rent july",
    });
  });

  it("shows every account for an item with a blank account", () => {
    const id = api.create({
      name: "Rent",
      account: "",
      cadence: "monthly",
      startDate: "2024-01-01",
    });
    insertTxn(1, { date: "2024-01-01", account: "123" });
    insertTxn(2, { date: "2024-02-01", account: "999" });
    expect(api.candidates(id).map((t) => t.id)).toEqual([2, 1]);
  });

  it("caps the result at 30", () => {
    const id = api.create({ name: "Rent", cadence: "monthly", startDate: "2024-01-01" });
    for (let i = 0; i < 35; i++) insertTxn(100 + i);
    expect(api.candidates(id)).toHaveLength(30);
  });

  it("rejects malformed or unknown ids", () => {
    expect(() => api.candidates(Number.NaN)).toThrow("Invalid series");
    expect(() => api.candidates(99)).toThrow("Series not found");
  });
});
