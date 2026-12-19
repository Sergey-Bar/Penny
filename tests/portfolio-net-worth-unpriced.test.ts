import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { AssetInput, Quote } from "@/lib/types";

// A failed quote or FX fetch must not record a day where the holding is worth 0 in the history.
process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-nw-unpriced-"));

const quotes = vi.hoisted(() => ({ map: new Map<string, Quote | null>() }));
vi.mock("@/server/markets/quotes", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/markets/quotes")>();
  return {
    ...actual,
    getQuotes: vi.fn(
      async (symbols: string[]) => new Map(symbols.map((s) => [s, quotes.map.get(s) ?? null])),
    ),
  };
});

let getAssetsPayload: typeof import("@/server/markets/portfolio").getAssetsPayload;
let createAssets: typeof import("@/server/db/queries/assets").createAssets;
let createWorkspace: typeof import("@/server/db/queries/workspaces").createWorkspace;
let getDb: typeof import("@/server/db").getDb;

const quote = (symbol: string, price: number, currency: string): Quote => ({
  symbol,
  name: symbol,
  price,
  currency,
  changeDay: null,
  changeYtd: null,
  change12m: null,
  series: [],
  asOf: "2026-12-05T00:00:00.000Z",
  stale: false,
});

const asset = (overrides: Partial<AssetInput>): AssetInput => ({
  name: "Asset",
  type: "cash",
  currency: "ILS",
  symbol: null,
  quantity: null,
  manualValue: 0,
  costBasis: null,
  liquid: true,
  note: null,
  feeDeposit: null,
  feeBalance: null,
  monthlyDeposit: null,
  interestRate: null,
  monthlyPayment: null,
  ...overrides,
});

const dailyRows = (ws: number) =>
  (
    getDb().prepare("SELECT COUNT(*) AS n FROM net_worth_daily WHERE workspace_id = ?").get(ws) as {
      n: number;
    }
  ).n;

beforeAll(async () => {
  getDb = (await import("@/server/db")).getDb;
  getDb();
  ({ getAssetsPayload } = await import("@/server/markets/portfolio"));
  ({ createAssets } = await import("@/server/db/queries/assets"));
  ({ createWorkspace } = await import("@/server/db/queries/workspaces"));
});

beforeEach(() => quotes.map.clear());

describe("daily net worth with unpriced holdings", () => {
  it("skips the day when a quote fails, and saves it once the price is back", async () => {
    const ws = createWorkspace("Unpriced quote").id;
    createAssets(ws, [
      asset({ name: "Cash", manualValue: 1000 }),
      asset({ name: "Apple", type: "stock", symbol: "AAPL", quantity: 2, manualValue: null }),
    ]);
    await getAssetsPayload(ws);
    expect(dailyRows(ws)).toBe(0);

    quotes.map.set("AAPL", quote("AAPL", 100, "ILS"));
    const payload = await getAssetsPayload(ws);
    expect(dailyRows(ws)).toBe(1);
    expect(payload.history.at(-1)?.netWorth).toBe(1200);
  });

  it("skips the day when the FX rate fails", async () => {
    const ws = createWorkspace("Unpriced fx").id;
    createAssets(ws, [asset({ name: "Dollars", currency: "USD", manualValue: 100 })]);
    await getAssetsPayload(ws);
    expect(dailyRows(ws)).toBe(0);
  });

  it("still saves when a symbol has no quantity entered (nothing to price)", async () => {
    const ws = createWorkspace("No quantity").id;
    createAssets(ws, [
      asset({ name: "Cash", manualValue: 500 }),
      asset({ name: "Watch", type: "stock", symbol: "WATCH", quantity: null, manualValue: null }),
    ]);
    await getAssetsPayload(ws);
    expect(dailyRows(ws)).toBe(1);
  });
});
