import { afterEach, describe, expect, it, vi } from "vitest";

import { MoneytorClient, MoneytorError, type MoneytorConfig } from "@/server/moneytor/client";

const API = "https://app.moneytor.co.il";

function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

function text(body: string, status = 200, headers: Record<string, string> = {}) {
  return new Response(body, { status, headers });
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

async function failure(client: MoneytorClient): Promise<MoneytorError> {
  try {
    await client.assetWorth();
    throw new Error("expected a Moneytor failure");
  } catch (error) {
    expect(error).toBeInstanceOf(MoneytorError);
    return error as MoneytorError;
  }
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Moneytor client branches", () => {
  it("validates the token and base URL, and strips trailing slashes", async () => {
    expect(() => new MoneytorClient({ token: "   " })).toThrow(/token is missing/);
    expect(() => new MoneytorClient({ token: "tok", baseUrl: "http://elsewhere.example" })).toThrow(
      /https/,
    );

    const { fn, calls } = mock(() => json({ ok: true }));
    const client = new MoneytorClient({ token: " tok ", baseUrl: "https://custom.example///" }, fn);
    await expect(client.assetWorth()).resolves.toEqual({ ok: true });
    expect(calls[0].url).toBe("https://custom.example/api/v1/assetWorth");
    expect((calls[0].init?.headers as Record<string, string>).Authorization).toBe("Bearer  tok ");

    let reads = 0;
    const config: MoneytorConfig = {
      token: "tok",
      get baseUrl(): string {
        reads += 1;
        if (reads === 1) return "https://custom.example";
        throw "boom";
      },
    };
    expect(() => new MoneytorClient(config, fn)).toThrow("boom");
  });

  it("uses the default URL and returns an empty object for an empty body", async () => {
    const { fn, calls } = mock(() => text(""));
    const client = new MoneytorClient({ token: "tok" }, fn);
    await expect(client.assetWorth()).resolves.toEqual({});
    expect(calls[0].url).toBe(`${API}/api/v1/assetWorth`);
  });

  it("maps asset fallbacks, data wrappers and non-array payloads", async () => {
    const payload = {
      data: [
        {
          assetId: "a1",
          type: "BANK",
          label: "Checking",
          value: "10",
          openfinanceAssetId: "of1",
          connectionId: "c1",
        },
        {
          openfinance_asset_id: "a2",
          balance: "20",
          openfinance_connection_id: "c2",
        },
        { id: "a3", amount: "5", currency: "usd" },
        { id: "a4", balance: "7", kind: "Cash" },
        { id: "a5", value: "not a number" },
        { kind: "other" },
      ],
    };
    const { fn, calls } = mock(() => json(payload));
    const client = new MoneytorClient({ token: "tok" }, fn);
    const assets = await client.assets();

    expect(calls[0].url).toBe(`${API}/api/v1/assets`);
    expect(assets).toHaveLength(5);
    expect(assets[0]).toMatchObject({
      id: "a1",
      kind: "bank",
      name: "Checking",
      currency: "ILS",
      value: 10,
      openfinanceAssetId: "of1",
      connectionId: "c1",
    });
    expect(assets[1]).toMatchObject({
      id: "a2",
      kind: "other",
      name: "Moneytor asset",
      currency: "ILS",
      value: 20,
      openfinanceAssetId: "a2",
      connectionId: "c2",
    });
    expect(assets[2]).toMatchObject({ id: "a3", currency: "USD", value: 5 });
    expect(assets[3]).toMatchObject({ id: "a4", kind: "cash", value: 7 });
    expect(assets[4]).toMatchObject({ id: "a5", value: 0 });

    const arrayClient = new MoneytorClient({ token: "tok" }, mock(() => json([{ id: "arr" }])).fn);
    await expect(arrayClient.assets()).resolves.toEqual([
      {
        id: "arr",
        kind: "other",
        name: "Moneytor asset",
        currency: "ILS",
        value: 0,
        openfinanceAssetId: null,
        connectionId: null,
      },
    ]);

    const nonArray = new MoneytorClient({ token: "tok" }, mock(() => json({ assets: "no" })).fn);
    await expect(nonArray.assets()).resolves.toEqual([]);
  });

  it("maps transaction fallbacks, both wrappers and pagination", async () => {
    const payload = {
      transactions: [
        {
          transactionId: "t1",
          asset_id: "a1",
          bookingDate: "2026-01-02",
          merchant: "Shop",
          originalAmount: { amount: "12.5", currency: "eur" },
          chargedAmount: { amount: "50", currency: "ils" },
          status: "in_progress",
          notes: "note",
        },
        {
          id: "t2",
          openfinance_asset_id: "a2",
          date: "2026-01-03",
          name: "Salary",
          amount: "100",
          currency: "ils",
          chargedAmount: "100",
          status: "COMPLETED",
        },
        { id: "t3", assetId: "a3", status: "pending" },
        { assetId: "a4", amount: "1" },
        { id: "missing-asset" },
      ],
    };
    const { fn, calls } = mock(() => json(payload));
    const client = new MoneytorClient({ token: "tok" }, fn);
    const rows = await client.transactions({ from: "2026-01-01", to: "2026-01-31" });

    expect(calls[0].url).toContain("from=2026-01-01");
    expect(calls[0].url).toContain("to=2026-01-31");
    expect(calls[0].url).toContain("limit=500");
    expect(calls[0].url).toContain("offset=0");
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({
      id: "t1",
      assetId: "a1",
      date: "2026-01-02",
      description: "Shop",
      amount: 12.5,
      currency: "EUR",
      chargedAmount: 50,
      chargedCurrency: "ILS",
      status: "pending",
      memo: "note",
    });
    expect(rows[1]).toMatchObject({
      id: "t2",
      assetId: "a2",
      description: "Salary",
      chargedAmount: 100,
      chargedCurrency: null,
      status: "completed",
      memo: null,
    });
    expect(rows[2]).toMatchObject({
      id: "t3",
      assetId: "a3",
      date: "2026-01-01",
      description: "Moneytor transaction",
      amount: 0,
      currency: "ILS",
      chargedAmount: null,
      status: "pending",
    });

    const dataClient = new MoneytorClient(
      { token: "tok" },
      mock(() =>
        json({
          data: [
            {
              id: "x",
              assetId: "a",
              amount: "1",
              chargedAmount: { currency: "usd" },
            },
          ],
        }),
      ).fn,
    );
    const dataRows = await dataClient.transactions({
      from: "2026-01-01",
      to: "2026-01-02",
      limit: 2,
      offset: 4,
    });
    expect(dataRows[0]).toMatchObject({ id: "x", chargedAmount: null, chargedCurrency: "USD" });

    const arrayClient = new MoneytorClient(
      { token: "tok" },
      mock(() => json([{ id: "arr", assetId: "a" }])).fn,
    );
    await expect(
      arrayClient.transactions({ from: "2026-01-01", to: "2026-01-02" }),
    ).resolves.toHaveLength(1);
  });

  it("pages with a custom size and reports truncation at the hard stop", async () => {
    let calls = 0;
    const custom = new MoneytorClient(
      { token: "tok" },
      mock(() => {
        calls += 1;
        if (calls === 1)
          return json({
            transactions: [
              { id: "a", assetId: "x" },
              { id: "b", assetId: "x" },
            ],
          });
        return json({ transactions: [{ id: "c", assetId: "x" }] });
      }).fn,
    );
    const page = await custom.allTransactions({
      from: "2026-01-01",
      to: "2026-01-31",
      pageSize: 2,
    });
    expect(page.transactions.map((row) => row.id)).toEqual(["a", "b", "c"]);
    expect(page.truncated).toBe(false);

    const { fn, calls: hardStop } = mock(() => json({ transactions: [{ id: "x", assetId: "a" }] }));
    const endless = new MoneytorClient({ token: "tok" }, fn);
    const truncated = await endless.allTransactions({
      from: "2026-01-01",
      to: "2026-01-31",
      pageSize: 1,
    });
    expect(truncated.transactions).toHaveLength(100);
    expect(truncated.truncated).toBe(true);
    expect(hardStop).toHaveLength(100);

    const defaultSize = new MoneytorClient(
      { token: "tok" },
      mock(() => json({ transactions: [] })).fn,
    );
    await expect(
      defaultSize.allTransactions({ from: "2026-01-01", to: "2026-01-31" }),
    ).resolves.toEqual({ transactions: [], truncated: false });
  });

  it("reads insurance from the named list or the bare payload", async () => {
    const named = new MoneytorClient(
      { token: "tok" },
      mock(() => json({ insurance: [{ id: "i1" }] })).fn,
    );
    await expect(named.insurance()).resolves.toEqual([{ id: "i1" }]);

    const bare = new MoneytorClient({ token: "tok" }, mock(() => json([{ id: "i2" }])).fn);
    await expect(bare.insurance()).resolves.toEqual([{ id: "i2" }]);

    const empty = new MoneytorClient({ token: "tok" }, mock(() => json({})).fn);
    await expect(empty.insurance()).resolves.toEqual([]);
  });

  it("maps HTTP failures, retry hints, empty details and malformed JSON", async () => {
    const cases = [
      { status: 401, body: "", expected: /token expired/, code: "token_expired" },
      {
        status: 403,
        body: "premium only",
        expected: /Premium is required.*premium only/,
        code: "premium",
      },
      { status: 400, body: "", expected: /request failed \(HTTP 400\)$/, code: "bad_response" },
      {
        status: 418,
        body: "teapot",
        expected: /request failed \(HTTP 418\).*teapot/,
        code: "bad_response",
      },
      {
        status: 500,
        body: "down",
        expected: /unavailable \(HTTP 500\).*down/,
        code: "unavailable",
      },
      { status: 503, body: "", expected: /unavailable \(HTTP 503\)$/, code: "unavailable" },
    ] as const;

    for (const item of cases) {
      const client = new MoneytorClient(
        { token: "tok" },
        mock(() => text(item.body, item.status)).fn,
      );
      const error = await failure(client);
      expect(error.message).toMatch(item.expected);
      expect(error.code).toBe(item.code);
      expect(error.status).toBe(item.status);
    }

    const retryAfter = new MoneytorClient(
      { token: "tok" },
      mock(() => text("", 429, { "retry-after": "2" })).fn,
    );
    const retryError = await failure(retryAfter);
    expect(retryError).toMatchObject({ code: "rate_limit", retryable: true, retryAfterMs: 2000 });

    const reset = new MoneytorClient(
      { token: "tok" },
      mock(() => text("", 429, { "x-ratelimit-reset": "3" })).fn,
    );
    expect(await failure(reset)).toMatchObject({ retryAfterMs: 3000 });

    const invalidHeaders: Record<string, string>[] = [
      {},
      { "retry-after": "abc" },
      { "retry-after": "-1" },
    ];
    for (const headers of invalidHeaders) {
      const invalid = new MoneytorClient({ token: "tok" }, mock(() => text("", 429, headers)).fn);
      const error = await failure(invalid);
      expect(error.retryAfterMs).toBeUndefined();
    }

    const malformed = new MoneytorClient({ token: "tok" }, mock(() => text("{")).fn);
    expect((await failure(malformed)).message).toMatch(/not JSON/);
  });

  it("wraps transport failures from Error and string rejections", async () => {
    const errorClient = new MoneytorClient({ token: "tok" }, (async () => {
      throw new Error("offline");
    }) as typeof fetch);
    const error = await failure(errorClient);
    expect(error).toMatchObject({ code: "unavailable", retryable: true });
    expect(error.message).toMatch(/offline/);

    const stringClient = new MoneytorClient({ token: "tok" }, (async () => {
      throw "down";
    }) as typeof fetch);
    const stringError = await failure(stringClient);
    expect(stringError.code).toBe("unavailable");
    expect(stringError.message).toMatch(/down/);
  });
});
