import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let db: TestDatabase;
let care: typeof import("@/server/household/care-costs");
let ws = 1;

async function createWorkspaceRow(name: string, slug: string): Promise<number> {
  const row = await db.owner.get<{ id: string }>(
    "INSERT INTO workspaces (name, slug) VALUES ($1, $2) RETURNING id::text AS id",
    [name, slug],
  );
  return Number(row!.id);
}

beforeAll(async () => {
  db = await createTestDatabase("penny_care_costs");
  process.env.PENNY_DATABASE_URL = db.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  ws = await createWorkspaceRow("Home", "home");
  care = await import("@/server/household/care-costs");
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await db?.close();
  await stopSharedPostgres();
});

beforeEach(async () => {
  await db.owner.query("DELETE FROM care_costs");
});

describe("care costs", () => {
  it("tracks total cost, benefits and out-of-pocket by category", async () => {
    await care.createCareCost(ws, {
      person: "Dad",
      date: "2026-12-01",
      category: "home care",
      amount: 2000,
      benefit: 500,
    });
    await care.createCareCost(ws, {
      person: "Dad",
      date: "2026-12-02",
      category: "medication",
      amount: 300,
      benefit: 0,
    });
    const summary = await care.careSummary(ws);
    expect(summary).toMatchObject({ total: 2300, benefit: 500, outOfPocket: 1800 });
    expect(summary.byCategory).toEqual([
      { category: "home care", total: 2000, outOfPocket: 1500 },
      { category: "medication", total: 300, outOfPocket: 300 },
    ]);
  });

  it("caps a benefit at the cost and rejects invalid rows", async () => {
    const row = (await care.createCareCost(ws, {
      person: "Dad",
      date: "2026-12-01",
      amount: 100,
      benefit: 500,
    }))!;
    expect(row).toMatchObject({ benefit: 100, outOfPocket: 0 });
    expect(
      await care.createCareCost(ws, { person: "", date: "2026-12-01", amount: 10 }),
    ).toBeNull();
    expect(
      await care.createCareCost(ws, { person: "Dad", date: "2026-02-30", amount: 10 }),
    ).toBeNull();
    expect(
      await care.createCareCost(ws, {
        person: "Dad",
        date: "2026-12-01",
        amount: true as unknown as number,
      }),
    ).toBeNull();
    expect(
      await care.createCareCost(ws, { person: "Dad", date: "01/12/2026", amount: 10 }),
    ).toBeNull();
    expect(
      await care.createCareCost(ws, {
        person: "Dad",
        date: "2026-12-01",
        amount: 10,
        benefit: true as unknown as number,
      }),

    ).toBeNull();
  });

  it("deletes only in its workspace", async () => {
    const row = (await care.createCareCost(ws, {
      person: "Dad",
      date: "2026-12-01",
      amount: 10,
    }))!;
    const second = await createWorkspaceRow("Care second", "care-second");
    expect(await care.deleteCareCost(second, row.id)).toBe(false);
    expect(await care.deleteCareCost(ws, row.id)).toBe(true);
  });
});
