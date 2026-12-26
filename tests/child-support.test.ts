import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { supportSchedule } from "@/lib/child-support";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let db: TestDatabase;
let support: typeof import("@/server/household/child-support");
let ws = 1;

beforeAll(async () => {
  db = await createTestDatabase("penny_child_support");
  process.env.PENNY_DATABASE_URL = db.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  const row = await db.owner.get<{ id: string }>(
    "INSERT INTO workspaces (name, slug) VALUES ('Home', 'home') RETURNING id::text AS id",
  );
  ws = Number(row!.id);
  support = await import("@/server/household/child-support");
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await db?.close();
  await stopSharedPostgres();
});

describe("child support", () => {
  it("counts months, compounds the annual index and shows arrears", () => {
    const schedule = supportSchedule({
      baseMonthly: 1000,
      annualIndexPct: 10,
      startDate: "2025-01-01",
      throughDate: "2026-12-31",
      payments: [
        { paidAt: "2025-02-01", amount: 2500 },
        { paidAt: "2025-03-01", amount: 2500 },
      ],
    });
    expect(schedule).toMatchObject({
      months: 24,
      currentMonthly: 1100,
      expected: 25200,
      paid: 5000,
      arrears: 20200,
    });
  });

  it("stores an arrangement and its payments, and computes the schedule", async () => {
    const arrangement = (await support.createChildSupport(ws, {
      payer: "Dana",
      recipient: "Noa",
      startDate: "2026-01-01",
      baseMonthly: 1200,
      annualIndexPct: 0,
    }))!;
    expect(arrangement.schedule.currentMonthly).toBe(1200);
    expect(
      await support.addChildSupportPayment(ws, arrangement.id, {
        paidAt: "2026-02-01",
        amount: 1200,
      }),
    ).toBe(true);
    const again = (await support.listChildSupport(ws, "2026-03-31")).find(
      (row) => row.id === arrangement.id,
    )!;
    expect(again.schedule).toMatchObject({ expected: 3600, paid: 1200, arrears: 2400 });
    expect(await support.deleteChildSupport(ws, arrangement.id)).toBe(true);
  });

  it("rejects an invalid arrangement or payment", async () => {
    expect(
      await support.createChildSupport(ws, {
        payer: "",
        recipient: "Noa",
        startDate: "2026-01-01",
        baseMonthly: 1000,
      }),
    ).toBeNull();
    const arrangement = (await support.createChildSupport(ws, {
      payer: "Dana",
      recipient: "Noa",
      startDate: "2026-01-01",
      baseMonthly: 1000,
    }))!;
    expect(
      await support.addChildSupportPayment(ws, arrangement.id, { paidAt: "xx", amount: 10 }),
    ).toBe(false);
    expect(
      await support.addChildSupportPayment(ws, 99999, { paidAt: "2026-01-01", amount: 10 }),
    ).toBe(false);
  });
});
