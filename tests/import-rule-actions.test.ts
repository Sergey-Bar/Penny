import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { getPerformance } from "@/lib/api/misc";
import type { NormalizedRow } from "@/lib/import/types";

let db: ReturnType<typeof import("@/server/db").getDb>;
let snapshot: typeof import("@/server/bot/snapshot");
let quotes: typeof import("@/server/markets/quotes");
let rules: typeof import("@/server/db/queries/rules");
let saveImport: typeof import("@/server/lib/import/save").saveImport;
let accountId = 0;

const row = (overrides: Partial<NormalizedRow>): NormalizedRow => ({
  rowIndex: 1,
  date: "2026-05-05",
  processedDate: "2026-05-05",
  description: "Corner shop",
  amount: 100,
  kind: "expense",
  signedAmount: -100,
  refund: false,
  accountId,
  categoryId: null,
  categorySource: "none",
  tags: [],
  owner: null,
  businessSharePct: 0,
  memo: null,
  originalAmount: 100,
  originalCurrency: "ILS",
  installmentNumber: null,
  installmentTotal: null,
  identifier: null,
  balance: null,
  kindSource: "sign",
  confidence: 0.9,
  reasons: [],
  ...overrides,
});

beforeAll(async () => {
  process.env.PENNY_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "penny-import-rules-"));
  db = (await import("@/server/db")).getDb();
  snapshot = await import("@/server/bot/snapshot");
  quotes = await import("@/server/markets/quotes");
  rules = await import("@/server/db/queries/rules");
  ({ saveImport } = await import("@/server/lib/import/save"));
  const { resolveAccount } = await import("@/server/db/queries/accounts");
  accountId = resolveAccount(1, {
    provider: "leumi",
    kind: "bank",
    number: "import-rules",
    label: "Import rules",
    create: true,
  })!.account.id;
});

describe("rules on imported rows", () => {
  it("applies tags, share, note and name before the rows are saved", () => {
    rules.createRule(1, {
      conditions: [{ field: "merchant", op: "contains", value: "corner" }],
      actions: {
        addTags: ["new", "kept"],
        removeTags: ["old"],
        setOwner: null,
        setBusinessPct: 40,
        setNote: "from rule",
        setPayeeName: "Shop",
      },
    });
    rules.createRule(1, {
      conditions: [{ field: "merchant", op: "contains", value: "blank" }],
      actions: { removeTags: ["old"], setNote: null },
    });
    saveImport({
      workspaceId: 1,
      accountId,
      origin: "upload",
      rows: [
        row({ tags: ["old", "kept"] }),
        row({ rowIndex: 2, description: "Blank store", amount: 7, signedAmount: -7, memo: "bank" }),
        row({ rowIndex: 3, description: "Other", amount: 9, signedAmount: -9 }),
      ],
    } as never);
    const saved = db
      .prepare(
        `SELECT description, memo, business_share_pct AS pct,
                (SELECT group_concat(tag, ',') FROM
                  (SELECT tag FROM transaction_tags WHERE transaction_id = t.id ORDER BY tag)) AS tags
           FROM transactions t ORDER BY charged_amount`,
      )
      .all() as { description: string; memo: string | null; pct: number; tags: string | null }[];
    expect(saved[0]).toEqual({ description: "Shop", memo: "from rule", pct: 40, tags: "kept,new" });
    expect(saved.map((r) => r.description)).toEqual(["Shop", "Other", "Blank store"]);
    expect(saved[2].memo || null).toBeNull();
  });
});

describe("bot summary", () => {
  const cash = {
    safeToSpend: 1000,
    bank: 1500,
    billsDue: 500,
    salaryExpected: 0,
    until: "2026-12-31",
    daysLeft: 0,
  };

  it("lists the full picture, and says so when there was no sync yet", () => {
    const text = snapshot.formatFull({
      cash,
      monthTotal: 2500,
      topCategories: [{ name: "אוכל", total: 900 }],
      bills: [
        { date: "2026-12-10", total: 300, account: "12345678" },
        { date: "2026-12-15", total: 200 },
      ],
      subs: [{ merchant: "TV", amount: 40 }],
      lastSync: "2026-12-01T10:20:30Z",
    });
    expect(text).toContain("(כרטיס 5678)");
    expect(text).toContain("2026-12-01 10:20");
    const empty = { cash, monthTotal: 0, topCategories: [], bills: [], subs: [], lastSync: null };
    expect(snapshot.formatFull(empty, true)).toContain("•••");
    expect(snapshot.formatFull(empty)).toContain("עוד לא היה");
  });
});

describe("quote chart", () => {
  const chart = (meta: object, stamps?: number[], close?: (number | null)[]) => ({
    chart: {
      result: [{ meta, timestamp: stamps, indicators: { quote: close ? [{ close }] : [] } }],
    },
  });
  const day = (iso: string) => Date.parse(iso) / 1000;

  it("converts agorot, and takes the yearly base from the last close of last year", () => {
    const stamps = [day("2025-12-30"), day("2026-03-01"), day("2026-03-02")];
    const quote = quotes.parseChart(
      "TA",
      chart({ regularMarketPrice: 200, currency: "ILA", shortName: "TA" }, stamps, [
        100,
        null,
        150,
      ]),
      new Date("2026-03-02T12:00:00Z"),
    );
    expect(quote).toMatchObject({ price: 2, currency: "ILS", name: "TA", changeYtd: 1 });
    expect(quote?.series).toEqual([1, 1.5]);
  });

  it("handles a chart with no history, only last year's, or no price", () => {
    const now = new Date("2026-01-01T12:00:00Z");
    expect(quotes.parseChart("X", chart({ regularMarketPrice: 5 }), now)).toMatchObject({
      name: "X",
      currency: "USD",
      changeDay: null,
      changeYtd: null,
    });
    const old = chart({ regularMarketPrice: 6, longName: "Long" }, [day("2025-12-30")], [3]);
    expect(quotes.parseChart("X", old, now)).toMatchObject({ name: "Long", changeYtd: 1 });
    expect(quotes.parseChart("X", {}, now)).toBeNull();
  });
});

describe("performance request", () => {
  it("sends only the filters that were chosen", async () => {
    const urls: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      urls.push(String(url));
      return Response.json({});
    });
    await getPerformance();
    await getPerformance({ from: "2026-01-01", to: "2026-02-01", benchmark: "^GSPC" });
    vi.unstubAllGlobals();
    expect(urls[0]).not.toContain("?");
    expect(urls[1]).toContain("?from=2026-01-01&to=2026-02-01&benchmark=%5EGSPC");
  });
});
