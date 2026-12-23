import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

let getDb: typeof import("@/server/db").getDb;
let tax: typeof import("@/server/tax/center");
let createWorkspace: typeof import("@/server/db/queries/workspaces").createWorkspace;
let ws = 1;

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-tax-"));
  getDb = (await import("@/server/db")).getDb;
  tax = await import("@/server/tax/center");
  createWorkspace = (await import("@/server/db/queries/workspaces")).createWorkspace;
  ws = (getDb().prepare("SELECT id FROM workspaces LIMIT 1").get() as { id: number }).id;
});

beforeEach(() => {
  getDb().prepare("DELETE FROM tax_sales").run();
  getDb().prepare("DELETE FROM tax_lots").run();
  getDb().prepare("DELETE FROM tax_dividends").run();
});

describe("tax center", () => {
  it("reads typed numbers and rejects text that is not a number", () => {
    const lot = { name: "Acme", symbol: "ACME", acquiredAt: "2024-01-10", costIls: 1000 };
    expect(tax.createTaxLot(ws, { ...lot, quantity: "10" as unknown as number })).not.toBeNull();
    expect(tax.createTaxLot(ws, { ...lot, quantity: "ten" as unknown as number })).toBeNull();
    expect(tax.createTaxLot(ws, { ...lot, quantity: "" as unknown as number })).toBeNull();
  });

  it("matches a sale FIFO across lots and computes nominal, real and tax", () => {
    tax.createTaxLot(ws, {
      name: "Acme",
      symbol: "ACME",
      acquiredAt: "2024-01-10",
      quantity: 10,
      costIls: 1000,
    })!;
    tax.createTaxLot(ws, {
      name: "Acme",
      symbol: "ACME",
      acquiredAt: "2024-06-10",
      quantity: 5,
      costIls: 750,
    })!;

    const result = tax.sellTaxLots(ws, {
      symbol: "ACME",
      soldAt: "2026-02-01",
      quantity: 12,
      proceedsIls: 2400,
      cpiFactor: 1.1,
      withholdingPct: 25,
    })!;
    expect(result.unallocated).toBe(0);
    expect(result.sales).toHaveLength(2);
    const summary = tax.taxSummary(ws);
    expect(summary).toMatchObject({
      proceeds: 2400,
      cost: 1300,
      indexedCost: 1430,
      gain: 1100,
      realGain: 970,
      tax: 275,
      lots: 2,
      remainingCost: 450,
    });
    expect(tax.listTaxLots(ws).find((lot) => lot.acquiredAt === "2024-06-10")).toMatchObject({
      soldQuantity: 2,
      remainingQuantity: 3,
    });
  });

  it("reports units that had no open lot instead of inventing a cost", () => {
    tax.createTaxLot(ws, {
      name: "Acme",
      acquiredAt: "2024-01-10",
      quantity: 3,
      costIls: 300,
    })!;
    const result = tax.sellTaxLots(ws, {
      name: "Acme",
      soldAt: "2026-02-01",
      quantity: 5,
      proceedsIls: 500,
    })!;
    expect(result.unallocated).toBe(2);
    expect(result.sales).toHaveLength(1);
    expect(tax.listTaxLots(ws)[0].remainingQuantity).toBe(0);
  });

  it("sums dividends with their withheld tax", () => {
    tax.createTaxDividend(ws, {
      name: "Acme",
      paidAt: "2026-03-01",
      grossIls: 400,
      taxWithheldIls: 100,
    });
    tax.createTaxDividend(ws, {
      name: "Beta",
      paidAt: "2026-04-01",
      grossIls: 100,
      taxWithheldIls: 25,
    });
    expect(tax.taxSummary(ws)).toMatchObject({ dividendsGross: 500, dividendsTax: 125 });
  });

  it("rejects invalid lots, sales and dividends", () => {
    expect(
      tax.createTaxLot(ws, {
        name: "",
        acquiredAt: "2024-01-01",
        quantity: 1,
        costIls: 10,
      }),
    ).toBeNull();
    expect(
      tax.createTaxLot(ws, {
        name: "Bad date",
        acquiredAt: "01/01/2024",
        quantity: 1,
        costIls: 10,
      }),
    ).toBeNull();
    expect(
      tax.sellTaxLots(ws, {
        name: "Acme",
        soldAt: "2024-01-01",
        quantity: -1,
        proceedsIls: 10,
      }),
    ).toBeNull();
    expect(
      tax.createTaxDividend(ws, { name: "Acme", paidAt: "2024-01-01", grossIls: -1 }),
    ).toBeNull();
    expect(
      tax.createTaxLot(ws, {
        name: "Bad day",
        acquiredAt: "2024-02-30",
        quantity: 1,
        costIls: 10,
      }),
    ).toBeNull();
    expect(
      tax.createTaxLot(ws, {
        name: "Boolean",
        acquiredAt: "2024-01-01",
        quantity: true as unknown as number,
        costIls: 10,
      }),
    ).toBeNull();
  });

  it("does not expose another workspace's lots", () => {
    const second = createWorkspace("Tax second").id;
    tax.createTaxLot(ws, {
      name: "Private",
      acquiredAt: "2024-01-01",
      quantity: 1,
      costIls: 10,
    });
    expect(tax.listTaxLots(second)).toEqual([]);
    expect(tax.taxSummary(second).lots).toBe(0);
  });
});
