import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { AssetInput, Quote } from "@/lib/types";

// L1: portfolio payload. Quotes, fund lists and the dwelling index are stubbed so the test is about
// the valuation / FX / cash / liability rules, not the network.
process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-portfolio-"));

vi.mock("@/server/markets/quotes", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/markets/quotes")>();
  return { ...actual, getQuotes: vi.fn() };
});
vi.mock("@/server/markets/funds", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/markets/funds")>();
  return { ...actual, loadFunds: vi.fn() };
});
vi.mock("@/server/markets/property", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/markets/property")>();
  return { ...actual, loadDwellingIndex: vi.fn() };
});

let getAssetsPayload: typeof import("@/server/markets/portfolio").getAssetsPayload;
let createAssets: typeof import("@/server/db/queries/assets").createAssets;
let listAssets: typeof import("@/server/db/queries/assets").listAssets;
let saveSnapshots: typeof import("@/server/db/queries/assets").saveSnapshots;
let listAccountBalances: typeof import("@/server/db/queries/assets").listAccountBalances;
let createWorkspace: typeof import("@/server/db/queries/workspaces").createWorkspace;
let getDb: typeof import("@/server/db").getDb;
let getQuotesMock: ReturnType<typeof vi.fn>;
let loadFundsMock: ReturnType<typeof vi.fn>;
let loadDwellingIndexMock: ReturnType<typeof vi.fn>;

let primary: Map<string, Quote | null>;
let secondary: Map<string, Quote | null>;
let quoteCalls: number;

const q = (symbol: string, price: number, currency = "ILS", extra: Partial<Quote> = {}): Quote => ({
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
  ...extra,
});

const baseAsset = (overrides: Partial<AssetInput>): AssetInput => ({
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

function createWs(name: string): number {
  return createWorkspace(name).id;
}

function addAssets(ws: number, assets: Partial<AssetInput>[]): Map<string, number> {
  createAssets(
    ws,
    assets.map((a) => baseAsset(a)),
  );
  return new Map(listAssets(ws).map((row) => [row.name, row.id]));
}

beforeAll(async () => {
  const dbMod = await import("@/server/db");
  getDb = dbMod.getDb;
  getDb();
  ({ getAssetsPayload } = await import("@/server/markets/portfolio"));
  ({ createAssets, listAssets, saveSnapshots, listAccountBalances } =
    await import("@/server/db/queries/assets"));
  ({ createWorkspace } = await import("@/server/db/queries/workspaces"));
  getQuotesMock = vi.mocked((await import("@/server/markets/quotes")).getQuotes);
  loadFundsMock = vi.mocked((await import("@/server/markets/funds")).loadFunds);
  loadDwellingIndexMock = vi.mocked((await import("@/server/markets/property")).loadDwellingIndex);
});

beforeEach(() => {
  primary = new Map();
  secondary = new Map();
  quoteCalls = 0;
  getQuotesMock.mockReset();
  getQuotesMock.mockImplementation(async (symbols: string[]) => {
    const source = quoteCalls++ === 0 ? primary : secondary;
    return new Map(symbols.map((symbol) => [symbol, source.get(symbol) ?? null]));
  });
  loadFundsMock.mockReset();
  loadFundsMock.mockResolvedValue([]);
  loadDwellingIndexMock.mockReset();
  loadDwellingIndexMock.mockResolvedValue([]);
});

describe("getAssetsPayload", () => {
  it("values live quotes with FX, splits gains, applies deferred tax and sums totals", async () => {
    const ws = createWs("Portfolio calculations");
    const ids = addAssets(ws, [
      {
        name: "Apple",
        type: "stock",
        symbol: "AAPL",
        quantity: 10,
        manualValue: null,
        costBasis: 1000,
        liquid: true,
      },
      { name: "Cash", type: "cash", manualValue: 5000 },
      { name: "Home", type: "mortgage", manualValue: 400000, liquid: false },
      { name: "Loan", type: "loan", manualValue: 50000, liquid: false },
      {
        name: "Study",
        type: "study_fund",
        manualValue: 1000,
        costBasis: 500,
        purchaseMonth: "2020-01",
        liquid: false,
      },
      {
        name: "Pension",
        type: "pension",
        manualValue: 20000,
        costBasis: 10000,
        fundId: 42,
        fundSource: "gemel",
      },
    ]);
    saveSnapshots("2026-12-03", [{ assetId: ids.get("Cash")!, valueIls: 4000 }]);

    primary.set("AAPL", q("AAPL", 200, "USD", { change12m: 0.2, changeYtd: 0.1 }));
    primary.set("^GSPC", q("^GSPC", 5000, "USD", { change12m: 0.15, changeYtd: 0.05 }));
    secondary.set("USDILS=X", q("USDILS=X", 3.5, "ILS"));
    loadFundsMock.mockResolvedValue([
      {
        id: 42,
        source: "gemel",
        name: "Fund 42",
        company: "Company",
        classification: "general",
        specialization: null,
        period: 202611,
        feeBalance: 0.5,
        feeDeposit: 0,
        ytd: 5,
        avg3y: 4,
        avg5y: 6,
        sharpe: 1,
        totalAssets: 100,
      },
    ]);

    const payload = await getAssetsPayload(ws);
    const apple = payload.assets.find((a) => a.name === "Apple")!;
    const study = payload.assets.find((a) => a.name === "Study")!;
    const pension = payload.assets.find((a) => a.name === "Pension")!;

    expect(apple).toMatchObject({
      currency: "USD",
      value: 2000,
      valueIls: 7000,
      gainIls: 6000,
      fxGainIls: null,
      quote: { price: 200, currency: "USD" },
    });
    expect(study.liquid).toBe(true);
    expect(study.gainIls).toBe(500);
    expect(pension.fund?.fund.id).toBe(42);
    expect(pension.fund?.rank5y).toBe(1);
    expect(payload.totals).toMatchObject({
      assets: 33000,
      liquid: 33000,
      liabilities: 450000,
      deferredTax: 1500,
      netWorth: -418500,
      liquidNetWorth: -18500,
    });
    expect(payload.history.at(-1)?.netWorth).toBe(-418500);
    expect(payload.benchmarks).toContainEqual({
      symbol: "^GSPC",
      change12m: 0.15,
      changeYtd: 0.05,
    });
    expect(payload.benchmarks).toContainEqual({
      symbol: "^TA125.TA",
      change12m: null,
      changeYtd: null,
    });
  });

  it("handles manual foreign values, cost FX, dwelling estimates and missing prices", async () => {
    const ws = createWs("Portfolio foreign");
    addAssets(ws, [
      {
        name: "Tesla",
        type: "stock",
        currency: "USD",
        symbol: "TSLA",
        quantity: 2,
        manualValue: null,
        costBasis: 100,
        costFx: 3,
      },
      { name: "Dollar cash", type: "cash", currency: "USD", manualValue: 100 },
      { name: "Euro cash", type: "cash", currency: "EUR", manualValue: 100 },
      {
        name: "Home indexed",
        type: "real_estate",
        manualValue: 900000,
        purchasePrice: 1000000,
        purchaseMonth: "2020-01",
      },
      {
        name: "Home no month",
        type: "real_estate",
        manualValue: 500000,
        purchasePrice: 500000,
      },
      {
        name: "Home no price",
        type: "real_estate",
        manualValue: 400000,
        purchasePrice: 0,
        purchaseMonth: "2020-01",
      },
      {
        name: "Unknown fund",
        type: "pension",
        manualValue: 5000,
        fundId: 999,
        fundSource: "pension",
      },
      { name: "Fund without source", type: "pension", manualValue: 1000, fundId: 7 },
      { name: "No quote", type: "stock", symbol: "NOPE", quantity: 1, manualValue: null },
    ]);

    primary.set("TSLA", q("TSLA", 100, "USD"));
    primary.set("USDILS=X", q("USDILS=X", 3.5, "ILS"));
    primary.set("EURILS=X", null);
    loadDwellingIndexMock.mockResolvedValue([
      { month: "2020-01", value: 100 },
      { month: "2025-01", value: 120 },
    ]);

    const payload = await getAssetsPayload(ws);
    const tesla = payload.assets.find((a) => a.name === "Tesla")!;
    const dollar = payload.assets.find((a) => a.name === "Dollar cash")!;
    const euro = payload.assets.find((a) => a.name === "Euro cash")!;
    const indexed = payload.assets.find((a) => a.name === "Home indexed")!;
    const noMonth = payload.assets.find((a) => a.name === "Home no month")!;
    const noPrice = payload.assets.find((a) => a.name === "Home no price")!;
    const unknownFund = payload.assets.find((a) => a.name === "Unknown fund")!;
    const fundNoSource = payload.assets.find((a) => a.name === "Fund without source")!;
    const noQuote = payload.assets.find((a) => a.name === "No quote")!;

    expect(tesla).toMatchObject({ value: 200, valueIls: 700, gainIls: 400, fxGainIls: 50 });
    expect(dollar.valueIls).toBe(350);
    expect(euro.valueIls).toBeNull();
    expect(indexed.estimate).toMatchObject({
      method: "index",
      value: 1200000,
      indexMonth: "2025-01",
    });
    expect(indexed.estimate?.change).toBeCloseTo(0.2, 10);
    expect(noMonth.estimate).toBeNull();
    expect(noPrice.estimate).toBeNull();
    expect(unknownFund.fund).toBeNull();
    expect(fundNoSource.fund).toBeNull();
    expect(noQuote.value).toBeNull();
    expect(noQuote.valueIls).toBeNull();
    expect(payload.totals.deferredTax).toBe(100);
    expect(payload.totals.assets).toBe(700 + 350 + 900000 + 500000 + 400000 + 5000 + 1000);
  });

  it("handles a foreign holding without a purchase FX rate and a non-liquid asset", async () => {
    const ws = createWs("Portfolio null cost fx");
    addAssets(ws, [
      {
        name: "VOO",
        type: "fund",
        currency: "USD",
        symbol: "VOO",
        quantity: 1,
        manualValue: null,
        costBasis: 100,
        costFx: null,
        liquid: true,
      },
      { name: "Locked pension", type: "pension", manualValue: 100, liquid: false },
    ]);
    primary.set("VOO", q("VOO", 120, "USD"));
    primary.set("USDILS=X", q("USDILS=X", 3.5, "ILS"));

    const payload = await getAssetsPayload(ws);
    const fund = payload.assets.find((a) => a.name === "VOO")!;
    expect(fund).toMatchObject({ valueIls: 420, gainIls: 70, fxGainIls: null });
    expect(payload.totals).toMatchObject({
      assets: 520,
      liquid: 420,
      deferredTax: 17.5,
      netWorth: 502.5,
    });
  });

  it("adds synced bank balances as cash or short-term debt and uses the provider name", async () => {
    const ws = createWs("Portfolio bank balances");
    const db = getDb();
    const insert = db.prepare(
      `INSERT INTO account_balances (workspace_id, provider, account_number, balance, source, updated_at)
       VALUES (?, ?, ?, ?, 'sync', datetime('now'))`,
    );
    insert.run(ws, "hapoalim", "12345678", 250);
    insert.run(ws, "not-a-bank", "87654321", -75);

    const payload = await getAssetsPayload(ws);
    const cash = payload.assets.find((a) => a.source === "bank" && !a.isLiability)!;
    const debt = payload.assets.find((a) => a.source === "bank" && a.isLiability)!;

    expect(cash).toMatchObject({
      id: -1,
      name: "Bank Hapoalim · 5678",
      type: "cash",
      value: 250,
      valueIls: 250,
    });
    expect(debt).toMatchObject({
      id: -2,
      name: "not-a-bank · 4321",
      type: "credit",
      value: 75,
      valueIls: 75,
    });
    expect(payload.totals).toMatchObject({
      assets: 250,
      liquid: 250,
      liabilities: 75,
      netWorth: 175,
    });
    expect(listAccountBalances(ws)).toHaveLength(2);
  });

  it("returns zero totals and null benchmarks for an empty workspace", async () => {
    const ws = createWs("Portfolio empty");
    const payload = await getAssetsPayload(ws);

    expect(payload.assets).toEqual([]);
    expect(payload.totals).toEqual({
      assets: 0,
      liquid: 0,
      liabilities: 0,
      deferredTax: 0,
      netWorth: 0,
      liquidNetWorth: 0,
    });
    expect(payload.history.at(-1)?.netWorth).toBe(0);
    expect(payload.benchmarks).toEqual([
      { symbol: "^GSPC", change12m: null, changeYtd: null },
      { symbol: "^TA125.TA", change12m: null, changeYtd: null },
    ]);
    expect(getQuotesMock).toHaveBeenCalledWith(["^GSPC", "^TA125.TA"]);
  });

  it("reports the change since the last snapshot and skips snapshots for unpriced assets", async () => {
    const ws = createWs("Portfolio changes");
    const ids = addAssets(ws, [
      { name: "Cash", type: "cash", manualValue: 500 },
      { name: "No quote", type: "stock", symbol: "MISSING", quantity: 1, manualValue: null },
    ]);
    const cashId = ids.get("Cash")!;
    saveSnapshots("2026-12-01", [{ assetId: cashId, valueIls: 100 }]);
    saveSnapshots("2026-12-02", [{ assetId: cashId, valueIls: 500 }]);

    const payload = await getAssetsPayload(ws);
    const cash = payload.assets.find((a) => a.name === "Cash")!;
    const noQuote = payload.assets.find((a) => a.name === "No quote")!;

    expect(cash.change).toEqual({
      since: "2026-12-02",
      prevIls: 100,
      changeIls: 400,
      changePct: 4,
    });
    expect(noQuote.valueIls).toBeNull();
    const snapshotCount = getDb()
      .prepare("SELECT COUNT(*) AS n FROM asset_snapshots WHERE asset_id = ?")
      .get(noQuote.id) as { n: number };
    expect(snapshotCount.n).toBe(0);
  });
});
