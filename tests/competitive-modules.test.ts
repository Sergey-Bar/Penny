import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { toBeancount } from "@/lib/beancount";
import { parseWatchBalance, validateWatchAddress, watchAddressUrl } from "@/lib/crypto-address";
import { summarizeComparables, validateComparable } from "@/lib/property-comparables";
import { normalizeWithholdingRecord, reconcileWithholding } from "@/lib/withholding";
import { localOcrAvailable, runLocalOcr } from "@/server/documents/local-ocr";

let db: ReturnType<typeof import("@/server/db").getDb>;
let settings: typeof import("@/server/db/queries/settings");
let comparables: typeof import("@/server/finance/comparables");
let withholding: typeof import("@/server/tax/withholding");
let watch: typeof import("@/server/crypto/watch-only");
let performance: typeof import("@/server/db/queries/performance");
let ws = 0;

const ETH = `0x${"a".repeat(40)}`;
const SOL = "1".repeat(32);
const sale = {
  source: "Land registry",
  official: true,
  sourceUrl: "https://example.gov.il/data",
  date: "2026-01-01",
  region: "Haifa",
  price: 1_000_000,
  areaSqm: 100,
};
const record = {
  id: "a",
  year: 2025,
  source: "form106",
  kind: "income_tax",
  actual: 100,
  estimated: 120,
};

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-modules-"));
  db = (await import("@/server/db")).getDb();
  settings = await import("@/server/db/queries/settings");
  comparables = await import("@/server/finance/comparables");
  withholding = await import("@/server/tax/withholding");
  watch = await import("@/server/crypto/watch-only");
  performance = await import("@/server/db/queries/performance");
  ws = (db.prepare("SELECT id FROM workspaces LIMIT 1").get() as { id: number }).id;
});

describe("property comparables", () => {
  it.each([
    [null],
    [{ ...sale, official: false }],
    [{ ...sale, source: 1 }],
    [{ ...sale, date: "2026" }],
    [{ ...sale, region: 1 }],
    [{ ...sale, sourceUrl: "ftp://x" }],
    [{ ...sale, sourceUrl: 1 }],
    [{ ...sale, price: 0 }],
    [{ ...sale, areaSqm: "x" }],
    [{ ...sale, rooms: -1 }],
  ])("rejects %j", (row) => {
    expect(validateComparable(row)).toBeNull();
  });

  it("averages the two middle rows and stores only a fully official batch", () => {
    const rows = [sale, { ...sale, price: 2_000_000, rooms: 4 }];
    expect(summarizeComparables(rows)?.medianPricePerSqm).toBe(15_000);
    expect(comparables.comparableRange(ws)).toBeNull();
    comparables.saveComparables(ws, rows);
    expect(comparables.comparableRange(ws)?.count).toBe(2);
    expect(() => comparables.saveComparables(ws, [])).toThrow("Provide");
    expect(() => comparables.saveComparables(ws, [sale, {}])).toThrow("Only official");
    expect(comparables.listComparables(ws)).toHaveLength(2);
    for (const bad of ["{", "{}"]) {
      settings.setWorkspaceSetting(ws, "property_comparables", bad);
      expect(comparables.listComparables(ws)).toEqual([]);
    }
  });
});

describe("withholding", () => {
  it.each([
    [[]],
    [{ ...record, id: 1 }],
    [{ ...record, source: "x" }],
    [{ ...record, kind: "x" }],
    [{ ...record, actual: -1 }],
    [{ ...record, estimated: "x" }],
    [{ ...record, document: 5 }],
  ])("rejects %j", (row) => {
    expect(normalizeWithholdingRecord(row)).toBeNull();
  });

  it("reports over-withholding, and keeps the saved list when a new one is invalid", () => {
    const over = normalizeWithholdingRecord({ ...record, actual: 200, document: " 106 " })!;
    const other = { ...over, id: "b", kind: "health" as const };
    expect(over.document).toBe("106");
    expect(reconcileWithholding([over, other, { ...over, year: 2026 }])[0]).toMatchObject({
      year: 2026,
      status: "over",
    });
    expect(withholding.listWithholdingRecords(ws)).toEqual([]);
    withholding.saveWithholdingRecords(ws, [record]);
    expect(() => withholding.saveWithholdingRecords(ws, "x")).toThrow("array");
    expect(() => withholding.saveWithholdingRecords(ws, [{}])).toThrow("Invalid");
    expect(() => withholding.saveWithholdingRecords(ws, Array(501).fill(record))).toThrow("many");
    expect(withholding.listWithholdingGaps(ws)[0]).toMatchObject({ difference: -20 });
    withholding.clearWithholdingRecords(ws);
    expect(withholding.listWithholdingRecords(ws)).toEqual([]);
    for (const bad of ["{", "{}"]) {
      settings.setWorkspaceSetting(ws, "withholding_records", bad);
      expect(withholding.listWithholdingRecords(ws)).toEqual([]);
    }
  });
});

describe("watch-only wallets", () => {
  it("validates each network and builds its lookup address", () => {
    expect(validateWatchAddress("ethereum", ETH).ok).toBe(true);
    expect(validateWatchAddress("solana", SOL).ok).toBe(true);
    expect(validateWatchAddress("solana", "0").ok).toBe(false);
    expect(validateWatchAddress("bitcoin", " ").ok).toBe(false);
    expect(validateWatchAddress("bitcoin", "nope").ok).toBe(false);
    expect(validateWatchAddress("doge" as never, SOL).ok).toBe(false);
    expect(watchAddressUrl("bitcoin", "x")).toContain("blockstream.info");
    expect(watchAddressUrl("ethereum", "x")).toContain("blockchair.com");
    expect(watchAddressUrl("solana", "x")).toContain("solscan.io");
  });

  it("reads known balance shapes and leaves unknown ones empty", () => {
    expect(
      parseWatchBalance("ethereum", { data: { [ETH]: { address: { balance: 2e18 } } } }).native,
    ).toBe(2);
    expect(parseWatchBalance("ethereum", {}).native).toBeNull();
    expect(parseWatchBalance("solana", { data: { lamports: 3e9 } }).native).toBe(3);
    expect(parseWatchBalance("solana", null).native).toBeNull();
  });

  it("requires consent and keeps the last balance when the provider fails", async () => {
    const add = (input: object) => watch.addWatchOnlyWallet(ws, input as never);
    expect(() => add({ label: " ", network: "solana", address: SOL })).toThrow("label");
    expect(() => add({ label: "x", network: "doge", address: SOL })).toThrow("network");
    expect(() => add({ label: "x", network: "solana" })).toThrow("Address");
    expect(() => add({ label: "x", network: "solana", address: "0" })).toThrow("Solana");
    const wallet = add({ label: "Sol", network: "solana", address: SOL });
    const ok = (async () => Response.json({ data: { lamports: 3e9 } })) as typeof fetch;
    const down = (async () => new Response(null, { status: 500 })) as typeof fetch;
    const synced = await watch.syncWatchOnlyWallet(ws, wallet.id, {
      fetcher: ok,
      priceUsd: { solana: 10 },
    });
    expect(synced).toMatchObject({ balance: 3, valueUsd: 30 });
    await expect(watch.syncWatchOnlyWallet(ws, wallet.id, { fetcher: down })).rejects.toThrow(
      "500",
    );
    expect(watch.listWatchOnlyWallets(ws)[0].balance).toBe(3);
    settings.setWorkspaceSetting(ws, "crypto_watch_enabled", "false");
    await expect(watch.syncWatchOnlyWallet(ws, wallet.id, { fetcher: ok })).rejects.toThrow(
      "not enabled",
    );
    expect(watch.deleteWatchOnlyWallet(ws, wallet.id)).toBe(true);
    expect(watch.deleteWatchOnlyWallet(ws, wallet.id)).toBe(false);
    await expect(watch.syncWatchOnlyWallet(ws, wallet.id)).rejects.toThrow("Unknown wallet");
  });
});

describe("Beancount export", () => {
  it("handles income, transfers and missing fields", () => {
    const base = {
      id: 1,
      date: "2026-01-01",
      description: "",
      chargedAmount: 100,
      currency: "",
      account: "??",
      provider: "bank",
    };
    const text = toBeancount([
      { ...base, kind: "income", memo: "note" },
      { ...base, kind: "transfer", chargedAmount: -5 },
      { ...base, kind: "expense", chargedAmount: Number.NaN },
    ]);
    expect(text).toContain("Assets:bank:unknown  100.00 ILS\n  Income:Income");
    expect(text).toContain('"Transaction" id:1 memo:"note"');
    expect(text).toContain("Equity:Transfers  5.00 ILS");
    expect(text).toContain("Expenses:Uncategorized");
  });
});

describe("local OCR", () => {
  it("ignores a configured path that is missing or is a folder", () => {
    const old = process.env.PENNY_LOCAL_OCR_BIN;
    for (const bin of [os.tmpdir(), path.join(os.tmpdir(), "penny-no-such-ocr")]) {
      process.env.PENNY_LOCAL_OCR_BIN = bin;
      expect(localOcrAvailable()).toBe(false);
    }
    if (old === undefined) delete process.env.PENNY_LOCAL_OCR_BIN;
    else process.env.PENNY_LOCAL_OCR_BIN = old;
  });
});

describe("local OCR program", () => {
  it("passes the bytes on stdin and returns the text, or fails as unavailable", async () => {
    const old = process.env.PENNY_LOCAL_OCR_BIN;
    // Node runs the script it is given on stdin, which makes it a program every platform has.
    process.env.PENNY_LOCAL_OCR_BIN = process.execPath;
    const run = (script: string) => runLocalOcr(new TextEncoder().encode(script));
    try {
      expect(localOcrAvailable()).toBe(true);
      expect(await run("console.log(' Total 50 ')")).toBe("Total 50");
      await expect(run("process.exit(1)")).rejects.toMatchObject({
        code: "local_ocr_unavailable",
      });
    } finally {
      if (old === undefined) delete process.env.PENNY_LOCAL_OCR_BIN;
      else process.env.PENNY_LOCAL_OCR_BIN = old;
    }
  });
});

describe("billing cycle and budget schedule", () => {
  it("stores a valid card cycle only", async () => {
    const accounts = await import("@/server/db/queries/accounts");
    const { id, number } = accounts.resolveAccount(ws, {
      provider: "visa",
      kind: "card",
      number: "cycle-1",
      label: "Card",
      create: true,
    } as never)!.account as unknown as { id: number; number: string };
    expect(accounts.updateAccountCardCycle(ws, id, 29, 0)).toBe(false);
    expect(accounts.updateAccountCardCycle(ws, id, 10, 31)).toBe(false);
    expect(accounts.updateAccountCardCycle(ws, 999_999, 10, 2)).toBe(false);
    expect(accounts.updateAccountCardCycle(ws, id, 10, 2)).toBe(true);
    expect(accounts.listCardCycles(ws).get(number)).toEqual({ chargeDay: 10, postingDays: 2 });
    expect(accounts.updateAccountCardCycle(ws, id, null, 0)).toBe(true);
    expect(accounts.listCardCycles(ws).size).toBe(0);
  });

  it("keeps the old start day and the schedule in step", async () => {
    const { getPlan, savePlan } = await import("@/server/db/queries/plan");
    const plan = getPlan(ws);
    const schedule = (kind: string, anchorDay: number) =>
      ({ ...plan.budgetSchedule, kind, anchorDay }) as typeof plan.budgetSchedule;
    savePlan(ws, { ...plan, monthStartDay: 1, budgetSchedule: schedule("monthly", 1) });
    savePlan(ws, { ...plan, monthStartDay: 10, budgetSchedule: schedule("monthly", 1) });
    expect(getPlan(ws).budgetSchedule.anchorDay).toBe(10);
    savePlan(ws, { ...plan, monthStartDay: 10, budgetSchedule: schedule("monthly", 5) });
    expect(getPlan(ws).monthStartDay).toBe(5);
    savePlan(ws, { ...plan, monthStartDay: 7, budgetSchedule: schedule("semimonthly", 5) });
    expect(getPlan(ws).budgetSchedule.anchorDay).toBe(7);
  });
});

describe("portfolio performance", () => {
  it("explains why a benchmark is missing, unreadable or empty", () => {
    const put = (payload: string) =>
      db
        .prepare(
          "INSERT INTO quotes_cache (symbol, payload, fetched_at) VALUES ('TEST', ?, datetime('now')) ON CONFLICT(symbol) DO UPDATE SET payload = excluded.payload",
        )
        .run(payload);
    const meta = () =>
      performance.getPerformancePayload(ws, { benchmarkSymbol: " test " }).benchmarkMeta;
    expect(meta()).toMatchObject({ symbol: "TEST", available: false });
    expect(meta().reason).toContain("No stored");
    put("{");
    expect(meta().reason).toContain("unreadable");
    put("{}");
    expect(meta().reason).toContain("No stored");
    put(JSON.stringify({ seriesDates: ["2020-01-01"], series: [1] }));
    expect(meta().reason).toContain("overlap");
  });
});
