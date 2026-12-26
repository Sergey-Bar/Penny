import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

let db: TestDatabase;
let snapshots: typeof import("@/server/household/snapshots");
let ws = 1;

beforeAll(async () => {
  db = await createTestDatabase("penny_household_snapshots");
  process.env.PENNY_DATABASE_URL = db.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  const row = await db.owner.get<{ id: string }>(
    "INSERT INTO workspaces (name, slug) VALUES ('Home', 'home') RETURNING id::text AS id",
  );
  ws = Number(row!.id);
  snapshots = await import("@/server/household/snapshots");
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await db?.close();
  await stopSharedPostgres();
});

describe("resource snapshots", () => {
  it("copies totals and ownership without changing later edits", async () => {
    await db.owner.query(
      `INSERT INTO assets
         (workspace_id, name, type, currency, manual_value, liquid, is_liability, ownership_share_pct, origin)
       VALUES
         ($1, 'Cash', 'cash', 'ILS', 1000, true, false, 50, 'joint'),
         ($1, 'Pension', 'pension', 'ILS', 5000, false, false, 100, 'self'),
         ($1, 'Mortgage', 'mortgage', 'ILS', 2000, false, true, 100, 'self')`,
      [ws],
    );

    const snapshot = await snapshots.takeResourceSnapshot(ws, "Before separation");
    expect(snapshot).toMatchObject({
      label: "Before separation",
      netWorth: 4000,
      liquidValue: 1000,
      lockedValue: 5000,
      householdShare: 3500,
    });
    expect(snapshot.items).toHaveLength(3);

    await db.owner.query(
      "UPDATE assets SET manual_value = 1, ownership_share_pct = 10 WHERE workspace_id = $1 AND name = 'Cash'",
      [ws],
    );
    expect((await snapshots.listResourceSnapshots(ws))[0]).toMatchObject({
      netWorth: 4000,
      householdShare: 3500,
      items: expect.arrayContaining([
        expect.objectContaining({ name: "Cash", value: 1000, ownershipSharePct: 50 }),
      ]),
    });
  });

  it("does not expose another workspace's snapshots", async () => {
    const row = await db.owner.get<{ id: string }>(
      "INSERT INTO workspaces (name, slug) VALUES ('Household second', 'household-second') RETURNING id::text AS id",
    );
    expect(await snapshots.listResourceSnapshots(Number(row!.id))).toEqual([]);
  });
});
