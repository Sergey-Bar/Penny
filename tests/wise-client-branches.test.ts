import { afterEach, describe, expect, it, vi } from "vitest";
import {
  accountNamer,
  activityToRow,
  connectWise,
  loadRates,
  parseActivityAmount,
  rateOn,
  rowsToAccounts,
  statementProfile,
  WiseClient,
} from "@/server/wise/client";

const API = "https://api.wise.com";

function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

function text(body: string, status = 200) {
  return new Response(body, { status, headers: { "content-type": "text/plain" } });
}

function mock(handler: (url: string, init?: RequestInit) => Response | Promise<Response>) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fn = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    return handler(url, init);
  };
  return { fn: fn as typeof fetch, calls };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Wise client branches", () => {
  it("validates the token and reads JSON with bearer auth", async () => {
    expect(() => new WiseClient(undefined)).toThrow(/token is missing/);
    expect(() => new WiseClient("   ")).toThrow(/token is missing/);

    const { fn, calls } = mock(() => json({ ok: true }));
    const client = new WiseClient("  tok  ", fn);
    await expect(client.get("/v2/profiles")).resolves.toEqual({ ok: true });
    expect(calls[0].url).toBe(`${API}/v2/profiles`);
    expect((calls[0].init?.headers as Record<string, string>).Authorization).toBe("Bearer tok");
  });

  it("maps HTTP status text, malformed JSON and transport failures", async () => {
    const { fn } = mock((url) => {
      const path = new URL(url).pathname;
      if (path === "/401") return text("denied", 401);
      if (path === "/403-detail") return text("detail", 403);
      if (path === "/403-empty") return text("", 403);
      if (path === "/429") return text("slow", 429);
      if (path === "/500") return text("down", 500);
      if (path === "/500-empty") return text("", 500);
      if (path === "/418") return text("teapot", 418);
      return text("not json");
    });
    const client = new WiseClient("tok", fn);

    for (const [path, message, status] of [
      ["/401", /rejected the API token/, 401],
      ["/403-detail", /refused the request.*detail/, 403],
      ["/403-empty", /refused the request \(HTTP 403\)\.$/, 403],
      ["/429", /rate limit reached/, 429],
      ["/500", /request failed \(HTTP 500\).*down/, 500],
      ["/500-empty", /request failed \(HTTP 500\)\.$/, 500],
      ["/418", /request failed \(HTTP 418\).*teapot/, 418],
    ] as const) {
      try {
        await client.get(path);
        throw new Error("expected an HTTP failure");
      } catch (error) {
        expect(error).toBeInstanceOf(Error);
        expect((error as Error).message).toMatch(message);
        expect((error as { status: number }).status).toBe(status);
      }
    }

    await expect(client.get("/bad-json")).rejects.toThrow(/not JSON/);

    const errorTransport = new WiseClient("tok", (async () => {
      throw new Error("offline");
    }) as typeof fetch);
    await expect(errorTransport.get("/x")).rejects.toThrow(/unreachable: offline/);

    const stringTransport = new WiseClient("tok", (async () => {
      throw "down";
    }) as typeof fetch);
    await expect(stringTransport.get("/x")).rejects.toThrow(/unreachable: down/);
  });

  it("reads signs, tags, separators and rejects unreadable amounts", () => {
    expect(parseActivityAmount(undefined)).toBeNull();
    expect(parseActivityAmount("hello")).toBeNull();
    expect(parseActivityAmount("0 EUR")).toBeNull();
    expect(parseActivityAmount("+ 5 USD")).toEqual({ amount: 5, currency: "USD" });
    expect(parseActivityAmount("− 5 USD")).toEqual({ amount: -5, currency: "USD" });
    expect(parseActivityAmount("<b>1,234.50</b> USD")).toEqual({
      amount: -1234.5,
      currency: "USD",
    });
    expect(parseActivityAmount("<positive>12 EUR</positive>")).toEqual({
      amount: 12,
      currency: "EUR",
    });
    expect(parseActivityAmount("12 EUR", "<positive>In</positive>")).toEqual({
      amount: 12,
      currency: "EUR",
    });
  });

  it("maps activity edge cases to rows or nulls", () => {
    const base = {
      createdOn: "2026-01-05T08:00:00.000Z",
      status: "COMPLETED",
      type: "CARD_PAYMENT",
      title: "Cafe",
      primaryAmount: "4.20 EUR",
    };

    expect(activityToRow({ ...base, createdOn: undefined })).toBeNull();
    expect(activityToRow({ ...base, status: undefined })).toBeNull();
    expect(activityToRow({ ...base, status: "MYSTERY" })).toBeNull();
    expect(activityToRow({ ...base, type: "INTERBALANCE" })).toBeNull();
    expect(activityToRow({ ...base, primaryAmount: undefined })).toBeNull();
    expect(activityToRow({ ...base, status: "PENDING" })?.status).toBe("pending");
    expect(activityToRow({ ...base, status: "in_progress" })?.status).toBe("pending");

    expect(
      activityToRow({
        ...base,
        title: "",
        description: "<i>Details</i>",
        resource: { type: "CARD_TRANSACTION" },
      }),
    ).toMatchObject({
      description: "Details",
      memo: undefined,
      identifier: undefined,
    });

    expect(
      activityToRow({
        ...base,
        title: "",
        description: "",
        type: "CARD_PAYMENT",
        resource: { type: "CARD_TRANSACTION", id: 0 },
      }),
    ).toMatchObject({
      description: "CARD_PAYMENT",
      identifier: "CARD_TRANSACTION-0",
    });

    expect(
      activityToRow({ ...base, title: "Title", description: "Other", resource: null }),
    ).toMatchObject({
      identifier: undefined,
      memo: "Other",
    });

    expect(activityToRow({ ...base, title: "", description: "", type: undefined })).toMatchObject({
      description: "Wise transaction",
    });
  });

  it("keeps the schedule, skips ILS rates and falls back to the earliest rate", () => {
    expect(rateOn([], "2026-01-01")).toBeNull();
    expect(rateOn([{ day: "2026-01-03", rate: 4.2 }], "2026-01-01")).toBe(4.2);

    const accounts = rowsToAccounts(
      [
        {
          date: "2026-01-02",
          amount: -10,
          currency: "eur",
          description: "Cafe",
          status: "completed",
        },
        {
          date: "2026-01-03",
          amount: 100,
          currency: "ILS",
          description: "Dana",
          status: "completed",
        },
        {
          date: "2026-01-04",
          amount: 20,
          currency: "EUR",
          description: "Shop",
          status: "completed",
        },
      ],
      new Map([["EUR", [{ day: "2026-01-01", rate: 4 }]]]),
      (currency) => `acct-${currency}`,
    );
    expect(accounts.get("acct-EUR")).toHaveLength(2);
    expect(accounts.get("acct-EUR")?.[0]).toMatchObject({
      originalCurrency: "EUR",
      chargedAmount: -40,
      chargedCurrency: "ILS",
    });
    expect(accounts.get("acct-ILS")?.[0]).toMatchObject({ chargedAmount: 100 });

    const defaults = rowsToAccounts(
      [
        {
          date: "2026-01-02",
          amount: 100,
          currency: "ILS",
          description: "Dana",
          status: "completed",
        },
      ],
      new Map(),
    );
    expect(defaults.get("ILS")).toHaveLength(1);

    expect(() =>
      rowsToAccounts(
        [{ date: "2026-01-02", amount: 1, currency: "USD", description: "x", status: "completed" }],
        new Map(),
      ),
    ).toThrow(/No USD.*ILS rate/);
  });

  it("loads history and today's rate, skipping ILS and duplicate currencies", async () => {
    const { fn, calls } = mock((url) => {
      const params = new URL(url).searchParams;
      if (params.get("source") !== "EUR") return json([]);
      if (params.has("from"))
        return json([
          { rate: 4, time: "2026-01-01T00:00:00Z" },
          { rate: 0, time: "2026-01-02T00:00:00Z" },
          { rate: 3.5, time: "" },
          { rate: 5, time: "2026-01-03T00:00:00Z" },
          { rate: "4.5", time: "2026-01-04T00:00:00Z" },
        ]);
      return json([{ rate: 6, time: "2026-01-20T00:00:00Z" }]);
    });
    const book = await loadRates(
      new WiseClient("tok", fn),
      ["eur", "EUR", "ILS"],
      new Date("2026-01-01T00:00:00Z"),
      new Date("2026-01-10T00:00:00Z"),
    );
    expect([...book.keys()]).toEqual(["EUR"]);
    expect(book.get("EUR")?.map((point) => [point.day, point.rate])).toEqual([
      ["2026-01-01", 4],
      ["2026-01-03", 5],
      ["2026-01-10", 6],
    ]);
    expect(calls).toHaveLength(2);
  });

  it("names accounts by profile type", () => {
    expect(accountNamer({ id: 7, type: "PERSONAL" })("EUR")).toBe("EUR");
    expect(accountNamer({ id: 7, type: "personal" })("EUR")).toBe("EUR");
    expect(accountNamer({ id: 7, type: "BUSINESS" })("EUR")).toBe("EUR-7");
    expect(accountNamer({ id: 7 })("EUR")).toBe("EUR-7");
  });

  it("picks the statement profile from one or several profiles", async () => {
    const forProfiles = (body: unknown) => new WiseClient("tok", mock(() => json(body)).fn);

    await expect(statementProfile(forProfiles({}))).rejects.toThrow(/no profiles/);
    await expect(statementProfile(forProfiles([]))).rejects.toThrow(/no profiles/);
    await expect(statementProfile(forProfiles([{ id: 3, type: "BUSINESS" }]))).resolves.toEqual({
      id: 3,
      type: "BUSINESS",
    });
    await expect(
      statementProfile(
        forProfiles([
          { id: 1, type: "BUSINESS" },
          { id: 2, type: "PERSONAL" },
        ]),
      ),
    ).resolves.toEqual({ id: 2, type: "PERSONAL" });
    await expect(
      statementProfile(
        forProfiles([
          { id: 1, type: "BUSINESS" },
          { id: 2, type: "TRUST" },
        ]),
      ),
    ).resolves.toEqual({ id: 1, type: "BUSINESS" });
  });

  it("fails clearly when the token is missing or no profiles are returned", async () => {
    const start = new Date("2026-01-01T00:00:00Z");
    expect((await connectWise({}, start, { now: start })).errorMessage).toMatch(/token is missing/);

    for (const body of [{}, []]) {
      const { fn } = mock(() => json(body));
      const result = await connectWise({ apiToken: "tok" }, start, { fetchImpl: fn });
      expect(result).toMatchObject({ success: false, accounts: [] });
      expect(result.errorMessage).toMatch(/no profiles/);
    }
  });

  it("uses the global fetch when no implementation is supplied", async () => {
    const { fn } = mock(() => json([]));
    vi.stubGlobal("fetch", fn);
    const result = await connectWise({ apiToken: "tok" }, new Date("2026-01-01T00:00:00Z"), {
      now: new Date("2026-01-10T00:00:00Z"),
    });
    expect(result.success).toBe(false);
    expect(result.errorMessage).toMatch(/no profiles/);
  });

  it("maps balances, closed currencies, fallbacks and a business account name", async () => {
    const now = new Date("2026-01-10T00:00:00Z");
    const start = new Date("2026-01-01T00:00:00Z");
    const { fn, calls } = mock((input) => {
      const url = new URL(String(input));
      const path = url.pathname;
      if (path === "/v2/profiles") return json([{ id: 7, type: "BUSINESS" }]);
      if (path === "/v4/profiles/7/balances")
        return json([
          { id: 1, currency: "EUR", type: "STANDARD", amount: { value: 10 } },
          { id: 2, currency: "ILS", amount: { value: 100 } },
          { id: 3, currency: "USD", type: "SAVINGS", amount: { value: 5 } },
          { id: 4, currency: "GBP", type: "STANDARD", amount: {} },
        ]);
      if (path === "/v1/profiles/7/activities")
        return json({
          cursor: null,
          activities: [
            {
              id: "e1",
              type: "CARD_PAYMENT",
              status: "COMPLETED",
              title: "Cafe",
              primaryAmount: "5 EUR",
              createdOn: "2026-01-02T08:00:00Z",
            },
            {
              id: "j1",
              type: "CARD_PAYMENT",
              status: "COMPLETED",
              title: "Tokyo",
              primaryAmount: "100 JPY",
              createdOn: "2026-01-02T09:00:00Z",
            },
          ],
        });
      if (path === "/v1/rates") {
        const source = url.searchParams.get("source");
        const history = url.searchParams.has("from");
        if (source === "EUR")
          return json(
            history
              ? [{ rate: 4, time: "2026-01-01T00:00:00Z" }]
              : [{ rate: 4.2, time: "2026-01-09T00:00:00Z" }],
          );
        if (source === "JPY")
          return json(history ? [{ rate: 0.025, time: "2026-01-01T00:00:00Z" }] : []);
        return json([]);
      }
      return json({}, 404);
    });

    const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const result = await connectWise({ apiToken: "tok" }, start, { fetchImpl: fn, now });

    expect(result.success).toBe(true);
    const byNumber = new Map(result.accounts.map((account) => [account.accountNumber, account]));
    expect(byNumber.get("EUR-7")).toMatchObject({ balance: 42 });
    expect(byNumber.get("EUR-7")?.transactions[0]).toMatchObject({
      originalAmount: -5,
      chargedAmount: -20,
      chargedCurrency: "ILS",
    });
    expect(byNumber.get("ILS-7")).toMatchObject({ balance: 100, transactions: [] });
    expect(byNumber.get("GBP-7")).toMatchObject({ balance: undefined, transactions: [] });
    expect(byNumber.get("JPY-7")?.transactions[0]).toMatchObject({
      originalAmount: -100,
      chargedAmount: -2.5,
    });
    expect(byNumber.has("USD-7")).toBe(false);
    expect(warning).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalled();
    expect(
      calls.some((call) => call.url.includes("source=JPY") && call.url.includes("target=ILS")),
    ).toBe(true);
  });

  it("reports balances only for both refused feed statuses", async () => {
    const now = new Date("2026-01-10T00:00:00Z");
    const start = new Date("2026-01-01T00:00:00Z");
    for (const status of [401, 403]) {
      const { fn } = mock((input) => {
        const url = new URL(String(input));
        if (url.pathname === "/v2/profiles") return json([{ id: 7, type: "PERSONAL" }]);
        if (url.pathname === "/v4/profiles/7/balances")
          return json([{ id: 1, currency: "EUR", type: "STANDARD", amount: { value: 10 } }]);
        if (url.pathname === "/v1/profiles/7/activities") return text("", status);
        if (url.pathname === "/v1/rates") return json([{ rate: 4, time: "2026-01-01T00:00:00Z" }]);
        return json({}, 404);
      });
      vi.spyOn(console, "warn").mockImplementation(() => {});
      vi.spyOn(console, "log").mockImplementation(() => {});
      const result = await connectWise({ apiToken: "tok" }, start, { fetchImpl: fn, now });
      expect(result.success).toBe(true);
      expect(result.accounts[0]).toMatchObject({
        accountNumber: "EUR",
        balance: 40,
        balanceOnly: true,
        transactions: [],
      });
    }
  });

  it("follows activity cursors and stops when a page is empty", async () => {
    const now = new Date("2026-01-10T00:00:00Z");
    const start = new Date("2026-01-01T00:00:00Z");
    const { fn, calls } = mock((input) => {
      const url = new URL(String(input));
      if (url.pathname === "/v2/profiles") return json([{ id: 7, type: "PERSONAL" }]);
      if (url.pathname === "/v4/profiles/7/balances")
        return json([{ id: 1, currency: "ILS", type: "STANDARD", amount: { value: 50 } }]);
      if (url.pathname === "/v1/profiles/7/activities") {
        const second = url.searchParams.get("nextCursor") === "c2";
        return json({
          cursor: second ? null : "c2",
          activities: [
            {
              id: second ? "a2" : "a1",
              type: "CARD_PAYMENT",
              status: "COMPLETED",
              title: second ? "Bakery" : "Coffee",
              primaryAmount: "5 ILS",
              createdOn: "2026-01-05T08:00:00Z",
            },
          ],
        });
      }
      return json({}, 404);
    });
    vi.spyOn(console, "log").mockImplementation(() => {});
    const result = await connectWise({ apiToken: "tok" }, start, { fetchImpl: fn, now });
    expect(result.success).toBe(true);
    expect(result.accounts[0].transactions.map((row) => row.description)).toEqual([
      "Coffee",
      "Bakery",
    ]);
    expect(calls.some((call) => call.url.includes("nextCursor=c2"))).toBe(true);

    let activityCalls = 0;
    const empty = mock((input) => {
      const url = new URL(String(input));
      if (url.pathname === "/v2/profiles") return json([{ id: 7, type: "PERSONAL" }]);
      if (url.pathname === "/v4/profiles/7/balances") return json([]);
      if (url.pathname === "/v1/profiles/7/activities") {
        activityCalls += 1;
        return json({ cursor: "still-here" });
      }
      return json({});
    });
    vi.spyOn(console, "log").mockImplementation(() => {});
    const emptyResult = await connectWise({ apiToken: "tok" }, start, {
      fetchImpl: empty.fn,
      now,
    });
    expect(emptyResult.success).toBe(true);
    expect(activityCalls).toBe(1);
  });

  it("fails when the activity feed has too many pages", async () => {
    const now = new Date("2026-01-10T00:00:00Z");
    const start = new Date("2026-01-01T00:00:00Z");
    const { fn, calls } = mock((input) => {
      const url = new URL(String(input));
      if (url.pathname === "/v2/profiles") return json([{ id: 7, type: "PERSONAL" }]);
      if (url.pathname === "/v4/profiles/7/balances") return json([]);
      if (url.pathname === "/v1/profiles/7/activities")
        return json({
          cursor: "next",
          activities: [
            {
              id: "a",
              type: "CARD_PAYMENT",
              status: "COMPLETED",
              title: "Coffee",
              primaryAmount: "5 ILS",
              createdOn: "2026-01-05T08:00:00Z",
            },
          ],
        });
      return json({});
    });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await connectWise({ apiToken: "tok" }, start, { fetchImpl: fn, now });
    expect(result.success).toBe(false);
    expect(result.errorMessage).toMatch(/more than 100 pages/);
    expect(calls.filter((call) => call.url.includes("/v1/profiles/7/activities"))).toHaveLength(
      100,
    );
  });

  it("fails for a non-auth activity error and a transport error", async () => {
    const now = new Date("2026-01-10T00:00:00Z");
    const start = new Date("2026-01-01T00:00:00Z");

    const httpError = mock((input) => {
      const url = new URL(String(input));
      if (url.pathname === "/v2/profiles") return json([{ id: 7, type: "PERSONAL" }]);
      if (url.pathname === "/v4/profiles/7/balances") return json([]);
      if (url.pathname === "/v1/profiles/7/activities") return text("boom", 500);
      return json({});
    });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const serverResult = await connectWise({ apiToken: "tok" }, start, {
      fetchImpl: httpError.fn,
      now,
    });
    expect(serverResult.success).toBe(false);
    expect(serverResult.errorMessage).toMatch(/HTTP 500/);

    const transport = mock((input) => {
      const url = new URL(String(input));
      if (url.pathname === "/v2/profiles") return json([{ id: 7, type: "PERSONAL" }]);
      if (url.pathname === "/v4/profiles/7/balances") return json([]);
      if (url.pathname === "/v1/profiles/7/activities") throw new Error("offline");
      return json({});
    });
    const transportResult = await connectWise({ apiToken: "tok" }, start, {
      fetchImpl: transport.fn,
      now,
    });
    expect(transportResult.success).toBe(false);
    expect(transportResult.errorMessage).toMatch(/offline/);
  });
});
