import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

let getDb: typeof import("@/server/db").getDb;
let care: typeof import("@/server/household/care-costs");
let createWorkspace: typeof import("@/server/db/queries/workspaces").createWorkspace;
let ws = 1;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-care-"));
  getDb = (await import("@/server/db")).getDb;
  care = await import("@/server/household/care-costs");
  createWorkspace = (await import("@/server/db/queries/workspaces")).createWorkspace;
  ws = (getDb().prepare("SELECT id FROM workspaces LIMIT 1").get() as { id: number }).id;
});

beforeEach(() => {
  getDb().prepare("DELETE FROM care_costs").run();
});

describe("care costs", () => {
  it("tracks total cost, benefits and out-of-pocket by category", () => {
    care.createCareCost(ws, {
      person: "Dad",
      date: "2026-12-01",
      category: "home care",
      amount: 2000,
      benefit: 500,
    });
    care.createCareCost(ws, {
      person: "Dad",
      date: "2026-12-02",
      category: "medication",
      amount: 300,
      benefit: 0,
    });
    const summary = care.careSummary(ws);
    expect(summary).toMatchObject({ total: 2300, benefit: 500, outOfPocket: 1800 });
    expect(summary.byCategory).toEqual([
      { category: "home care", total: 2000, outOfPocket: 1500 },
      { category: "medication", total: 300, outOfPocket: 300 },
    ]);
  });

  it("caps a benefit at the cost and rejects invalid rows", () => {
    const row = care.createCareCost(ws, {
      person: "Dad",
      date: "2026-12-01",
      amount: 100,
      benefit: 500,
    })!;
    expect(row).toMatchObject({ benefit: 100, outOfPocket: 0 });
    expect(care.createCareCost(ws, { person: "", date: "2026-12-01", amount: 10 })).toBeNull();
    expect(care.createCareCost(ws, { person: "Dad", date: "01/12/2026", amount: 10 })).toBeNull();
    expect(care.createCareCost(ws, { person: "Dad", date: "2026-02-30", amount: 10 })).toBeNull();
    expect(
      care.createCareCost(ws, {
        person: "Dad",
        date: "2026-12-01",
        amount: true as unknown as number,
      }),
    ).toBeNull();
    expect(
      care.createCareCost(ws, {
        person: "Dad",
        date: "2026-12-01",
        amount: 10,
        benefit: true as unknown as number,
      }),
    ).toBeNull();
  });

  it("deletes only in its workspace", () => {
    const row = care.createCareCost(ws, {
      person: "Dad",
      date: "2026-12-01",
      amount: 10,
    })!;
    const second = createWorkspace("Care second").id;
    expect(care.deleteCareCost(second, row.id)).toBe(false);
    expect(care.deleteCareCost(ws, row.id)).toBe(true);
  });
});
