import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { closeV3Databases } from "@/server/v3/db";
import { createTestDatabase, stopSharedPostgres, type TestDatabase } from "./v3/helpers/postgres";

import {
  createTaxDividend,
  createTaxLot,
  listTaxLots,
  sellTaxLots,
  taxSummary,
} from "@/server/tax/center";

let db: TestDatabase;
const ws = 1;
const second = 2;

beforeAll(async () => {
  db = await createTestDatabase("penny_tax");
  process.env.PENNY_DATABASE_URL = db.url;
  delete process.env.PENNY_DATABASE_APP_URL;
  await db.owner.query(
    `INSERT INTO workspaces (id, name, slug)
     VALUES (1, 'Home', 'home'), (2, 'Tax second', 'tax-second')`,
  );
});

afterAll(async () => {
  await closeV3Databases();
  delete process.env.PENNY_DATABASE_URL;
  await db?.close();
  await stopSharedPostgres();
});

beforeEach(async () => {
  await db.owner.query("DELETE FROM tax_sales; DELETE FROM tax_lots; DELETE FROM tax_dividends;");
});

describe("tax center", () => {
  it("reads typed numbers and rejects text that is not a number", async () => {
    const lot = { name: "Acme", symbol: "ACME", acquiredAt: "2024-01-10", costIls: 1000 };
    expect(await createTaxLot(ws, { ...lot, quantity: "10" as unknown as number })).not.toBeNull();
    expect(await createTaxLot(ws, { ...lot, quantity: "ten" as unknown as number })).toBeNull();
    expect(await createTaxLot(ws, { ...lot, quantity: "" as unknown as number })).toBeNull();
  });

  it("matches a sale FIFO across lots and computes nominal, real and tax", async () => {
    await createTaxLot(ws, {
      name: "Acme",
      symbol: "ACME",
      acquiredAt: "2024-01-10",
      quantity: 10,
      costIls: 1000,
    });
    await createTaxLot(ws, {
      name: "Acme",
      symbol: "ACME",
      acquiredAt: "2024-06-10",
      quantity: 5,
      costIls: 750,
    });

    const result = (await sellTaxLots(ws, {
      symbol: "ACME",
      soldAt: "2026-02-01",
      quantity: 12,
      proceedsIls: 2400,
      cpiFactor: 1.1,
      withholdingPct: 25,
    }))!;
    expect(result.unallocated).toBe(0);
    expect(result.sales).toHaveLength(2);
    const summary = await taxSummary(ws);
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
    expect((await listTaxLots(ws)).find((lot) => lot.acquiredAt === "2024-06-10")).toMatchObject({
      soldQuantity: 2,
      remainingQuantity: 3,
    });
  });

  it("reports units that had no open lot instead of inventing a cost", async () => {
    await createTaxLot(ws, {
      name: "Acme",
      acquiredAt: "2024-01-10",
      quantity: 3,
      costIls: 300,
    });
    const result = (await sellTaxLots(ws, {
      name: "Acme",
      soldAt: "2026-02-01",
      quantity: 5,
      proceedsIls: 500,
    }))!;
    expect(result.unallocated).toBe(2);
    expect(result.sales).toHaveLength(1);
    expect((await listTaxLots(ws))[0].remainingQuantity).toBe(0);
  });

  it("sums dividends with their withheld tax", async () => {
    await createTaxDividend(ws, {
      name: "Acme",
      paidAt: "2026-03-01",
      grossIls: 400,
      taxWithheldIls: 100,
    });
    await createTaxDividend(ws, {
      name: "Beta",
      paidAt: "2026-04-01",
      grossIls: 100,
      taxWithheldIls: 25,
    });
    expect(await taxSummary(ws)).toMatchObject({ dividendsGross: 500, dividendsTax: 125 });
  });

  it("rejects invalid lots, sales and dividends", async () => {
    expect(
      await createTaxLot(ws, {
        name: "",
        acquiredAt: "2024-01-01",
        quantity: 1,
        costIls: 10,
      }),
    ).toBeNull();
    expect(
      await createTaxLot(ws, {
        name: "Bad date",
        acquiredAt: "01/01/2024",
        quantity: 1,
        costIls: 10,
      }),
    ).toBeNull();
    expect(
      await sellTaxLots(ws, {
        name: "Acme",
        soldAt: "2024-01-01",
        quantity: -1,
        proceedsIls: 10,
      }),
    ).toBeNull();
    expect(
      await createTaxDividend(ws, { name: "Acme", paidAt: "2024-01-01", grossIls: -1 }),
    ).toBeNull();
    expect(
      await createTaxLot(ws, {
        name: "Bad day",
        acquiredAt: "2024-02-30",
        quantity: 1,
        costIls: 10,
      }),
    ).toBeNull();
    expect(
      await createTaxLot(ws, {
        name: "Boolean",
        acquiredAt: "2024-01-01",
        quantity: true as unknown as number,
        costIls: 10,
      }),
    ).toBeNull();
  });

  it("does not expose another workspace's lots", async () => {
    await createTaxLot(ws, {
      name: "Private",
      acquiredAt: "2024-01-01",
      quantity: 1,
      costIls: 10,
    });
    expect(await listTaxLots(second)).toEqual([]);
    expect((await taxSummary(second)).lots).toBe(0);
  });
});
