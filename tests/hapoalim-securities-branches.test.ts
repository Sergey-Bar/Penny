import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HTTPResponse, Page } from "puppeteer";
import {
  parseHapoalimMyTradeView,
  scrapeHapoalimSecurities,
} from "@/server/scrapers/hapoalim-securities";

// L1: Hapoalim's myTrade SPA capture. Puppeteer is replaced by a fake page; the response objects
// cross the same API boundary the real browser would.

type Handler = (response: HTTPResponse) => void;
type Evaluator = (fn: (arg: unknown) => Promise<unknown>, arg: unknown) => Promise<unknown>;

const MYTRADE = "https://login.bankhapoalim.co.il/ServerServices/mytrade/api/v2/json2";

function fakeResponse(
  url: string,
  body: unknown,
  options: {
    ok?: boolean;
    status?: number;
    headers?: Record<string, string>;
    jsonError?: Error;
  } = {},
): HTTPResponse {
  return {
    url: () => url,
    ok: () => options.ok ?? true,
    status: () => options.status ?? 200,
    request: () => ({ headers: () => options.headers ?? { session: "session-token" } }),
    json: async () => {
      if (options.jsonError) throw options.jsonError;
      return body;
    },
  } as unknown as HTTPResponse;
}

const accountsResponse = (keys: string[], headers?: Record<string, string>) =>
  fakeResponse(
    `${MYTRADE}/accounts`,
    { UserAccounts: { UserAccount: keys.map((key) => ({ "-key": key })) } },
    { headers },
  );

const viewResponse = (
  account: string,
  balance: unknown[] | null,
  headers?: Record<string, string>,
) =>
  fakeResponse(
    `${MYTRADE}/account/view?account=${encodeURIComponent(account)}&fields=x`,
    {
      View: {
        Account: { AccountPosition: { Balance: balance } },
        Meta: { Security: [] },
      },
    },
    { headers },
  );

const emptyView = [{ View: { Account: { AccountPosition: { Balance: [] } }, Meta: {} } }];

class FakePage {
  private handlers = new Set<Handler>();

  constructor(
    private responses: HTTPResponse[] = [],
    private evaluateImpl: Evaluator = () => Promise.resolve([]),
    private gotoImpl?: () => Promise<void>,
    private dispatchDelayMs = 15,
  ) {}

  on(event: string, handler: Handler): void {
    if (event === "response") this.handlers.add(handler);
  }

  off(event: string, handler: Handler): void {
    if (event === "response") this.handlers.delete(handler);
  }

  async goto(): Promise<void> {
    if (this.gotoImpl) return this.gotoImpl();
    for (const response of this.responses) {
      for (const handler of this.handlers) handler(response);
    }
    await new Promise((resolve) => setTimeout(resolve, this.dispatchDelayMs));
  }

  evaluate(fn: (arg: unknown) => Promise<unknown>, arg: unknown): Promise<unknown> {
    return this.evaluateImpl(fn, arg);
  }
}

const asPage = (page: FakePage) => page as unknown as Page;

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "log").mockImplementation(() => undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("parseHapoalimMyTradeView mapping branches", () => {
  it("maps each security type and fills defaults for missing metadata and numbers", () => {
    const rows = parseHapoalimMyTradeView("752-414771", {
      View: {
        Account: {
          AccountPosition: {
            Balance: [
              {
                EquityNumber: " etf ",
                OnlineVL: 100,
                OnlineNisVL: 100,
                OnlineNV: 3,
                AveragePriceProfitLoss: 20,
                CurrencyCode: " ils ",
                BaseRateChangePercentage: 1.5,
              },
              {
                EquityNumber: "eq",
                OnlineVL: 200,
                OnlineNisVL: Number.NaN,
                OnlineNV: Number.NaN,
                AveragePriceProfitLoss: null,
                CurrencyCode: null,
              },
              {
                EquityNumber: "bond",
                OnlineVL: 50,
                OnlineNisVL: 50,
                AveragePriceProfitLoss: 100,
              },
              {
                EquityNumber: "fund",
                OnlineVL: 10,
                OnlineNisVL: Number.NaN,
                AveragePriceProfitLoss: Number.POSITIVE_INFINITY,
                CurrencyCode: "USD",
              },
              { EquityNumber: "default", OnlineVL: 5 },
              { EquityNumber: "orphan", OnlineVL: 7 },
              { EquityNumber: "", OnlineVL: 100 },
              { EquityNumber: "zero", OnlineVL: 0 },
              { EquityNumber: "null", OnlineVL: null },
              { EquityNumber: "nan", OnlineVL: Number.NaN },
            ],
          },
        },
        Meta: {
          Security: [
            {
              "-Key": " etf ",
              ItemType: "Equity",
              IsEtf: false,
              HebName: "ETF heb",
              Symbol: "ETF",
              Exchange: "TASE",
              CurrencyCode: "USD",
            },
            {
              "-Key": "eq",
              IsEtf: true,
              HebName: "   ",
              EngName: "Equity eng",
              EngSymbol: "EQ",
              CurrencyCode: "USD",
            },
            { "-Key": "bond", ItemType: "Bond", HebName: "Bond" },
            { "-Key": "fund", ItemType: "Fund", HebName: "Fund", Exchange: null },
            { "-Key": "default" },
            { "-Key": "   ", HebName: "no key" },
          ],
        },
      },
    });

    expect(rows.map((r) => [r.equityNumber, r.type, r.name, r.currency])).toEqual([
      ["etf", "stock", "ETF heb", "ILS"],
      ["eq", "stock", "Equity eng", "USD"],
      ["bond", "bond", "Bond", "ILS"],
      ["fund", "fund", "Fund", "USD"],
      ["default", "stock", "default", "ILS"],
      ["orphan", "stock", "orphan", "ILS"],
    ]);

    expect(rows[0]).toMatchObject({
      accountNumber: "752-414771",
      quantity: 3,
      value: 100,
      valueIls: 100,
      costBasis: 80,
      symbol: null,
      details: {
        source: "hapoalim-mytrade",
        equityNumber: "etf",
        ticker: "ETF",
        exchange: "TASE",
        dailyPct: 1.5,
      },
    });
    // OnlineNisVL non-finite and USD -> no ILS value; missing cost basis stays null.
    expect(rows[1]).toMatchObject({
      quantity: null,
      valueIls: null,
      costBasis: null,
      details: { ticker: "EQ", exchange: null, dailyPct: null },
    });
    // A loss larger than the value clamps the cost basis to zero.
    expect(rows[2].costBasis).toBe(0);
    // Non-finite profit/loss is not a cost basis.
    expect(rows[3].costBasis).toBeNull();
    expect(rows[3].valueIls).toBeNull();
    expect(rows[5].details).toMatchObject({ ticker: null, exchange: null, dailyPct: null });
  });

  it("handles empty, null and partial payloads without inventing holdings", () => {
    expect(parseHapoalimMyTradeView("1", undefined)).toEqual([]);
    expect(parseHapoalimMyTradeView("1", null)).toEqual([]);
    expect(parseHapoalimMyTradeView("1", {})).toEqual([]);
    expect(parseHapoalimMyTradeView("1", { View: null })).toEqual([]);
    expect(parseHapoalimMyTradeView("1", { View: {} })).toEqual([]);
    expect(
      parseHapoalimMyTradeView("1", {
        View: { Account: { AccountPosition: { Balance: null } }, Meta: null },
      }),
    ).toEqual([]);
    expect(
      parseHapoalimMyTradeView("1", {
        View: { Account: null, Meta: { Security: null } },
      }),
    ).toEqual([]);
  });

  it("ignores metadata entries without a usable key and keeps unique keys", () => {
    const rows = parseHapoalimMyTradeView("1", {
      View: {
        Account: {
          AccountPosition: {
            Balance: [
              { EquityNumber: " A ", OnlineVL: 10 },
              { EquityNumber: "B", OnlineVL: 20 },
            ],
          },
        },
        Meta: {
          Security: [
            { "-Key": "A", HebName: "First" },
            { "-Key": " A ", HebName: "Overwritten" },
            { "-Key": null, HebName: "ignored" },
            { HebName: "no key at all" },
          ],
        },
      },
    });

    expect(rows.map((r) => [r.equityNumber, r.name])).toEqual([
      ["A", "Overwritten"],
      ["B", "B"],
    ]);
  });
});

describe("scrapeHapoalimSecurities success and completeness", () => {
  it("returns an empty list for a confirmed empty portfolio", async () => {
    const page = new FakePage([accountsResponse([])], () => Promise.resolve([]));
    await expect(
      scrapeHapoalimSecurities(asPage(page), { captureDeadlineMs: 200 }),
    ).resolves.toEqual({ securities: [], accountNumbers: [] });
  });

  it("stops as soon as every discovered account has a valid view", async () => {
    const page = new FakePage([
      accountsResponse(["111", "222"]),
      viewResponse("111", []),
      viewResponse("222", []),
    ]);

    const result = await scrapeHapoalimSecurities(asPage(page), { captureDeadlineMs: 500 });

    expect(result).toEqual({ securities: [], accountNumbers: ["111", "222"] });
  });

  it("deduplicates account keys before checking completeness", async () => {
    const page = new FakePage(
      [accountsResponse(["111", "111", "222"]), viewResponse("111", [])],
      () => Promise.resolve([{ key: "222", data: emptyView[0] }]),
    );

    const result = await scrapeHapoalimSecurities(asPage(page), { captureDeadlineMs: 600 });

    expect(result).toEqual({ securities: [], accountNumbers: ["111", "222"] });
  });

  it("uses captured session headers in the fallback fetch and accepts its valid views", async () => {
    const headers = {
      session: "session-value",
      csession: "c-session",
      "x-xsrf-token": "xsrf-value",
    };
    const seen: Record<string, string>[] = [];
    const page = new FakePage([accountsResponse(["111"], headers)], (fn, arg) => {
      vi.stubGlobal(
        "fetch",
        vi.fn(async (_url: string, init: { headers: Record<string, string> }) => {
          seen.push(init.headers);
          return { ok: true, json: async () => emptyView[0] };
        }),
      );
      return fn(arg);
    });

    const result = await scrapeHapoalimSecurities(asPage(page), { captureDeadlineMs: 600 });

    expect(result).toEqual({ securities: [], accountNumbers: ["111"] });
    expect(seen[0]).toMatchObject({
      session: "session-value",
      csession: "c-session",
      "x-xsrf-token": "xsrf-value",
    });
  });

  it("accepts a fallback view when only the x-xsrf-token header was captured", async () => {
    const page = new FakePage(
      [accountsResponse(["111"], { "x-xsrf-token": "only-xsrf" })],
      (fn, arg) => {
        vi.stubGlobal(
          "fetch",
          vi.fn(async () => ({ ok: false, json: async () => ({}) })),
        );
        return fn(arg);
      },
    );

    const result = await scrapeHapoalimSecurities(asPage(page), { captureDeadlineMs: 600 });
    expect(result).toBeUndefined();
    expect(console.warn).toHaveBeenCalled();
  });

  it("parses holdings across every discovered account", async () => {
    const balance = [
      {
        EquityNumber: "5139258",
        OnlineNV: 2,
        OnlineVL: 300,
        OnlineNisVL: 300,
        AveragePriceProfitLoss: 50,
      },
    ];
    const meta = {
      View: {
        Account: { AccountPosition: { Balance: balance } },
        Meta: { Security: [{ "-Key": "5139258", HebName: "Fund", ItemType: "Fund" }] },
      },
    };
    const page = new FakePage([
      accountsResponse(["111", "222"]),
      fakeResponse(`${MYTRADE}/account/view?account=111&fields=x`, meta),
      fakeResponse(`${MYTRADE}/account/view?account=222&fields=x`, meta),
    ]);

    const result = await scrapeHapoalimSecurities(asPage(page), { captureDeadlineMs: 500 });

    expect(result?.accountNumbers).toEqual(["111", "222"]);
    expect(result?.securities).toHaveLength(2);
    expect(result?.securities.map((s) => s.accountNumber)).toEqual(["111", "222"]);
  });
});

describe("scrapeHapoalimSecurities incompleteness and failures", () => {
  it("ignores unrelated URLs and non-ok responses", async () => {
    const page = new FakePage([
      fakeResponse("https://example.test/other", {}),
      fakeResponse(`${MYTRADE}/accounts`, {}, { ok: false, status: 503 }),
    ]);

    await expect(
      scrapeHapoalimSecurities(asPage(page), { captureDeadlineMs: 60 }),
    ).resolves.toBeUndefined();
    expect(console.warn).toHaveBeenCalled();
  });

  it("ignores myTrade responses that are neither account discovery nor a view", async () => {
    const page = new FakePage([fakeResponse(`${MYTRADE}/heartbeat`, {}), accountsResponse([])]);

    await expect(
      scrapeHapoalimSecurities(asPage(page), { captureDeadlineMs: 60 }),
    ).resolves.toEqual({ securities: [], accountNumbers: [] });
  });

  it("uses the default capture deadline when no options are given", async () => {
    const page = new FakePage([accountsResponse([])]);

    await expect(scrapeHapoalimSecurities(asPage(page))).resolves.toEqual({
      securities: [],
      accountNumbers: [],
    });
  });

  it("ignores an accounts payload whose UserAccount list is missing or malformed", async () => {
    const page = new FakePage([
      fakeResponse(`${MYTRADE}/accounts`, { UserAccounts: {} }),
      fakeResponse(`${MYTRADE}/accounts`, { UserAccounts: { UserAccount: "nope" } }),
    ]);

    await expect(
      scrapeHapoalimSecurities(asPage(page), { captureDeadlineMs: 60 }),
    ).resolves.toBeUndefined();
  });

  it("does not discover accounts when any key is missing", async () => {
    const page = new FakePage([
      fakeResponse(`${MYTRADE}/accounts`, {
        UserAccounts: { UserAccount: [{ "-key": "111" }, { "-key": "   " }] },
      }),
    ]);

    await expect(
      scrapeHapoalimSecurities(asPage(page), { captureDeadlineMs: 60 }),
    ).resolves.toBeUndefined();
  });

  it("requires account discovery to finish", async () => {
    const page = new FakePage([viewResponse("111", [])]);

    await expect(
      scrapeHapoalimSecurities(asPage(page), { captureDeadlineMs: 80 }),
    ).resolves.toBeUndefined();
    expect(console.warn).toHaveBeenCalledWith(
      "[scraper] hapoalim myTrade: account discovery did not complete",
    );
  });

  it("rejects views captured outside account discovery", async () => {
    const page = new FakePage([viewResponse("111", []), accountsResponse([])]);

    await expect(
      scrapeHapoalimSecurities(asPage(page), { captureDeadlineMs: 120 }),
    ).resolves.toBeUndefined();
    expect(console.warn).toHaveBeenCalledWith(
      "[scraper] hapoalim myTrade: views exist outside account discovery",
    );
  });

  it("returns undefined when an account view is null or has a non-array balance", async () => {
    const page = new FakePage([
      accountsResponse(["111", "222"]),
      fakeResponse(`${MYTRADE}/account/view?account=111`, { View: { Account: null } }),
      viewResponse("222", null),
    ]);

    await expect(
      scrapeHapoalimSecurities(asPage(page), { captureDeadlineMs: 100 }),
    ).resolves.toBeUndefined();
  });

  it("ignores a view URL without an account parameter", async () => {
    const page = new FakePage([
      accountsResponse(["111"]),
      fakeResponse(`${MYTRADE}/account/view?fields=x`, emptyView[0]),
    ]);

    await expect(
      scrapeHapoalimSecurities(asPage(page), { captureDeadlineMs: 100 }),
    ).resolves.toBeUndefined();
  });

  it("swallows a malformed response URL and a malformed JSON body", async () => {
    const page = new FakePage([
      accountsResponse(["111"]),
      fakeResponse("not a url /account/view?account=111", {}),
      fakeResponse(`${MYTRADE}/account/view?account=111`, {}, { jsonError: new Error("bad json") }),
    ]);

    await expect(
      scrapeHapoalimSecurities(asPage(page), { captureDeadlineMs: 120 }),
    ).resolves.toBeUndefined();
  });

  it("returns undefined when missing views cannot be fetched without session headers", async () => {
    const page = new FakePage([accountsResponse(["111"], {})]);

    await expect(
      scrapeHapoalimSecurities(asPage(page), { captureDeadlineMs: 300 }),
    ).resolves.toBeUndefined();
  });

  it("returns undefined when the capture deadline expires before the fallback", async () => {
    const page = new FakePage([accountsResponse(["111"])]);

    await expect(
      scrapeHapoalimSecurities(asPage(page), { captureDeadlineMs: 25 }),
    ).resolves.toBeUndefined();
  });

  it("returns undefined when the fallback resolves no result in time", async () => {
    const page = new FakePage([accountsResponse(["111"])], () => new Promise(() => undefined));

    const started = Date.now();
    await expect(
      scrapeHapoalimSecurities(asPage(page), { captureDeadlineMs: 400 }),
    ).resolves.toBeUndefined();
    expect(Date.now() - started).toBeGreaterThanOrEqual(250);
  });

  it("rejects a fallback result whose view is not usable", async () => {
    const page = new FakePage([accountsResponse(["111"])], () =>
      Promise.resolve([
        { key: "111", data: { View: { Account: null } } },
        { key: "111", data: null },
      ]),
    );

    await expect(
      scrapeHapoalimSecurities(asPage(page), { captureDeadlineMs: 400 }),
    ).resolves.toBeUndefined();
  });

  it("returns undefined when the fallback evaluate rejects", async () => {
    const page = new FakePage([accountsResponse(["111"])], () =>
      Promise.reject(new Error("evaluate crashed")),
    );

    await expect(
      scrapeHapoalimSecurities(asPage(page), { captureDeadlineMs: 400 }),
    ).resolves.toBeUndefined();
  });

  it("aborts the in-page fallback fetch and leaves the capture incomplete", async () => {
    const page = new FakePage([accountsResponse(["111", "222"])], (fn, arg) => {
      vi.stubGlobal(
        "fetch",
        vi.fn(
          (_url: string, init: { signal: AbortSignal }) =>
            new Promise((_resolve, reject) => {
              init.signal.addEventListener("abort", () => reject(new Error("aborted")));
            }),
        ),
      );
      return fn({ ...(arg as Record<string, unknown>), timeoutMs: 5 });
    });

    const result = await scrapeHapoalimSecurities(asPage(page), { captureDeadlineMs: 400 });
    expect(result).toBeUndefined();
  });

  it("continues the fallback after one fetch fails and leaves that account incomplete", async () => {
    let call = 0;
    const page = new FakePage([accountsResponse(["111", "222"])], (fn, arg) => {
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => {
          call += 1;
          if (call === 1) throw new Error("network");
          return { ok: true, json: async () => emptyView[0] };
        }),
      );
      return fn(arg);
    });

    const result = await scrapeHapoalimSecurities(asPage(page), { captureDeadlineMs: 600 });
    expect(call).toBe(2);
    expect(result).toBeUndefined();
    expect(console.warn).toHaveBeenCalledWith("[scraper] hapoalim myTrade: capture incomplete");
  });

  it("returns undefined when navigation throws, and always removes the listener", async () => {
    const page = new FakePage(
      [],
      () => Promise.resolve([]),
      () => Promise.reject(new Error("navigation failed")),
    );
    const off = vi.spyOn(page, "off");

    await expect(
      scrapeHapoalimSecurities(asPage(page), { captureDeadlineMs: 100 }),
    ).resolves.toBeUndefined();
    expect(off).toHaveBeenCalledWith("response", expect.any(Function));
  });

  it("stringifies a non-Error navigation rejection", async () => {
    const page = new FakePage(
      [],
      () => Promise.resolve([]),
      () => Promise.reject("navigation failed as a string"),
    );

    await expect(
      scrapeHapoalimSecurities(asPage(page), { captureDeadlineMs: 100 }),
    ).resolves.toBeUndefined();
    expect(console.warn).toHaveBeenCalledWith(
      "[scraper] hapoalim myTrade failed (non-fatal):",
      "navigation failed as a string",
    );
  });
});
