import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parseHousehold } from "@/lib/household";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

let calendar: typeof import("@/server/calendar/calendar");
let reminders: typeof import("@/server/calendar/reminders");
let periodic: typeof import("@/server/db/queries/periodic");
let plan: typeof import("@/server/db/queries/plan");
let planned: typeof import("@/server/db/queries/planned");
let insurance: typeof import("@/server/db/queries/insurance");
let assets: typeof import("@/server/db/queries/assets");
let settings: typeof import("@/server/db/queries/settings");
let db: TestDatabase;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-cal-"));
  db = await createTestDatabase("penny_calendar");
  process.env.PENNY_DATABASE_URL = db.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await db.owner.query("INSERT INTO workspaces (id, name, slug) VALUES (1, 'Home', 'home')");
  const dbModule = await import("@/server/db");
  const { runMigrations } = await import("@/server/db/migrate");
  runMigrations(dbModule.getDb());
  calendar = await import("@/server/calendar/calendar");
  reminders = await import("@/server/calendar/reminders");
  periodic = await import("@/server/db/queries/periodic");
  plan = await import("@/server/db/queries/plan");
  planned = await import("@/server/db/queries/planned");
  insurance = await import("@/server/db/queries/insurance");
  assets = await import("@/server/db/queries/assets");
  settings = await import("@/server/db/queries/settings");
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await db?.close();
  await stopSharedPostgres();
});

describe("calendar with a database", () => {
  it("merges a custom reminder with derived tax deadlines", async () => {
    periodic.upsertPeriodic(1, {
      name: "Internet",
      amount: 100,
      everyMonths: 1,
      nextDue: "2026-04",
      savedSoFar: 0,
      autoKey: null,
    });
    plan.upsertGoal(1, {
      name: "Trip",
      targetAmount: 5000,
      targetDate: "2026-05",
      savedAmount: 100,
    });
    planned.upsertPlanned(1, {
      description: "Laptop",
      amount: 3000,
      date: "2026-06-01",
      account: null,
      installments: 1,
      matchPattern: null,
      categoryId: null,
      owner: null,
      notes: null,
    });
    insurance.upsertInsurancePolicy(1, {
      name: "Life",
      kind: "life",
      provider: null,
      monthlyPremium: 80,
      renewalMonth: "2026-07",
      insured: null,
      policyNumber: null,
      paymentAccount: null,
      matchPattern: null,
      startDate: null,
      endDate: null,
      coverage: null,
      deductible: null,
      agentName: null,
      agentPhone: null,
      notes: null,
      archived: false,
    });
    const id = await reminders.addReminder(1, { title: "Renew", date: "2026-04-01" });
    const events = await calendar.getCalendar(1, "2026-01-01", "2026-12-31", "2026-01-01");
    expect(events.some((event) => event.title === "Renew" && event.sourceId === id)).toBe(true);
    expect(events.some((event) => event.source === "tax_pack")).toBe(true);
    expect(events.some((event) => event.source === "periodic" && event.date === "2026-04-01")).toBe(
      true,
    );
    expect(events.some((event) => event.source === "goal" && event.date === "2026-05-01")).toBe(
      true,
    );
    expect(events.some((event) => event.source === "planned")).toBe(true);
    expect(events.some((event) => event.source === "insurance")).toBe(true);
    const tripId = await reminders.addReminder(1, {
      title: "Winter trip",
      date: "2026-12-29",
      endDate: "2027-01-03",
    });
    const january = await calendar.getCalendar(1, "2027-01-01", "2027-01-31", "2027-01-01");
    expect(
      january.some((event) => event.title === "Winter trip" && event.sourceId === tripId),
    ).toBe(true);
    expect(await reminders.deleteReminder(1, tripId)).toBe(true);
    expect(await reminders.deleteReminder(1, id)).toBe(true);
    expect(
      (await calendar.getCalendar(1, "2026-01-01", "2026-12-31", "2026-01-01")).some(
        (event) => event.source === "calendar_reminders" && event.sourceId === id,
      ),
    ).toBe(false);
  });

  it("puts each study fund's liquidity date on the calendar with its amount", async () => {
    assets.createAssets(1, [
      {
        name: "Study fund",
        type: "study_fund",
        currency: "ILS",
        symbol: null,
        quantity: null,
        manualValue: 42_000,
        costBasis: null,
        liquid: false,
        note: null,
        feeDeposit: null,
        feeBalance: null,
        monthlyDeposit: null,
        interestRate: null,
        monthlyPayment: null,
        purchaseMonth: "2020-01",
      },
    ]);
    const events = await calendar.getCalendar(1, "2026-01-01", "2026-12-31", "2026-01-01");
    const liquidity = events.find((event) => event.source === "pension_liquidity");
    expect(liquidity).toMatchObject({
      date: "2026-01-01",
      title: "Study fund",
      amount: 42_000,
      href: "/investments",
    });
  });

  it("puts aliyah benefit end dates on the calendar", async () => {
    settings.updateAppSettings(1, {
      household: parseHousehold({ aliyahDate: "2024-01-15" }),
    });
    const events = await calendar.getCalendar(1, "2024-01-01", "2032-12-31", "2026-01-01");
    const aliyah = events.find((event) => event.source === "aliyah");
    expect(aliyah).toMatchObject({ date: "2025-01-14", href: "/life" });
    expect(events.some((event) => event.id === "aliyah:creditYear3")).toBe(true);
    settings.updateAppSettings(1, { household: parseHousehold({}) });
  });

  it("rejects invalid reminders", async () => {
    await expect(reminders.addReminder(1, { title: "", date: "2026-04-01" })).rejects.toThrow();
    await expect(
      reminders.addReminder(1, { title: undefined as never, date: "2026-04-01" }),
    ).rejects.toThrow(/title is required/);
    await expect(
      reminders.addReminder(1, { title: 42 as never, date: "2026-04-01" }),
    ).rejects.toThrow(/title is required/);
    await expect(reminders.addReminder(1, { title: "x", date: "2026-02-30" })).rejects.toThrow();
    await expect(
      reminders.addReminder(1, {
        title: "x",
        date: "2026-04-10",
        endDate: "2026-04-09",
      }),
    ).rejects.toThrow(/before/);
  });
});
