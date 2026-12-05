import { afterEach, describe, expect, it, vi } from "vitest";

import { PayPalClient, PayPalError } from "@/server/paypal/client";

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

async function failure(client: PayPalClient): Promise<PayPalError> {
  try {
    await client.balances();
    throw new Error("expected a PayPal failure");
  } catch (error) {
    expect(error).toBeInstanceOf(PayPalError);
    return error as PayPalError;
  }
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("PayPal client branches", () => {
  it("validates credentials, uses custom and default bases, and caches tokens", async () => {
    expect(() => new PayPalClient({ clientId: "", clientSecret: "secret" })).toThrow(/required/);
    expect(() => new PayPalClient({ clientId: "id", clientSecret: " " })).toThrow(/required/);

    let tokenCalls = 0;
    const custom = mock((input) => {
      const url = new URL(String(input));
      if (url.pathname === "/v1/oauth2/token") {
        tokenCalls += 1;
        return json({ access_token: "tok", expires_in: 3600 });
      }
      return json({ balances: [] });
    });
    const client = new PayPalClient(
      { clientId: "id", clientSecret: "secret", baseUrl: "https://sandbox.example///" },
      custom.fn,
    );
    await client.balances();
    await client.balances();
    expect(tokenCalls).toBe(1);
    expect(custom.calls[0].url).toBe("https://sandbox.example/v1/oauth2/token");
    expect(custom.calls[1].url).toBe(
      "https://sandbox.example/v1/reporting/balances?currency_code=ALL",
    );

    const defaults = mock((input) => {
      const url = new URL(String(input));
      if (url.pathname === "/v1/oauth2/token") return json({ access_token: "tok" });
      return json({ balances: [] });
    });
    const defaultClient = new PayPalClient(
      { clientId: "id", clientSecret: "secret", baseUrl: "  " },
      defaults.fn,
    );
    await defaultClient.balances();
    expect(defaults.calls[0].url).toBe("https://api-m.paypal.com/v1/oauth2/token");

    let expiringTokens = 0;
    const expiring = new PayPalClient(
      { clientId: "id", clientSecret: "secret" },
      mock((input) => {
        const url = new URL(String(input));
        if (url.pathname === "/v1/oauth2/token") {
          expiringTokens += 1;
          return json({ access_token: "tok", expires_in: 0 });
        }
        return json({ balances: [] });
      }).fn,
    );
    await expiring.balances();
    await expiring.balances();
    expect(expiringTokens).toBe(2);
  });

  it("maps token failures, retry hints, empty details and transport errors", async () => {
    const cases: {
      status: number;
      body: string;
      headers?: Record<string, string>;
      expected: RegExp;
    }[] = [
      { status: 401, body: "", expected: /rejected the credentials/ },
      { status: 403, body: "detail", expected: /rejected the credentials.*detail/ },
      { status: 429, body: "", expected: /rate limit reached/ },
      { status: 429, body: "", headers: { "retry-after": "2" }, expected: /rate limit reached/ },
      { status: 429, body: "", headers: { "retry-after": "abc" }, expected: /rate limit reached/ },
      { status: 429, body: "", headers: { "retry-after": "-1" }, expected: /rate limit reached/ },
      { status: 500, body: "down", expected: /is unavailable.*down/ },
      { status: 418, body: "", expected: /request failed \(HTTP 418\)$/ },
      { status: 418, body: "teapot", expected: /request failed.*teapot/ },
    ] as const;

    for (const item of cases) {
      const client = new PayPalClient(
        { clientId: "id", clientSecret: "secret" },
        mock(() => text(item.body, item.status, "headers" in item ? item.headers : {})).fn,
      );
      const error = await failure(client);
      expect(error.message).toMatch(item.expected);
      expect(error.code).toBe("unavailable");
      expect(error.retryable).toBe(true);
    }

    const missingToken = new PayPalClient(
      { clientId: "id", clientSecret: "secret" },
      mock(() => json({ expires_in: 3600 })).fn,
    );
    const missing = await failure(missingToken);
    expect(missing.message).toMatch(/no access_token/);
    expect(missing.code).toBe("unavailable");

    for (const thrown of [new Error("offline"), "down"]) {
      const client = new PayPalClient({ clientId: "id", clientSecret: "secret" }, (async () => {
        throw thrown;
      }) as typeof fetch);
      const error = await failure(client);
      expect(error).toMatchObject({ code: "unavailable", retryable: true });
      expect(error.message).toMatch(thrown instanceof Error ? /offline/ : /down/);
    }
  });

  it("maps balances with currency, total and numeric fallbacks", async () => {
    const { fn, calls } = mock((input) => {
      const url = new URL(String(input));
      if (url.pathname === "/v1/oauth2/token")
        return json({ access_token: "tok", expires_in: 3600 });
      return json({
        balances: [
          {
            available_balance: { currency_code: "usd", value: "10.5" },
            total_balance: { currency_code: "EUR", value: 20 },
          },
          { total_balance: { currency_code: "gbp", value: "bad" } },
          { available_balance: { value: 5 } },
          { available_balance: {}, total_balance: {} },
        ],
      });
    });
    const client = new PayPalClient({ clientId: "id", clientSecret: "secret" }, fn);
    await expect(client.balances()).resolves.toEqual([
      { currency: "USD", available: 10.5, total: 20 },
      { currency: "GBP", available: 0, total: 0 },
      { currency: "ILS", available: 5, total: 0 },
      { currency: "ILS", available: 0, total: 0 },
    ]);
    expect((calls[0].init?.headers as Record<string, string>).Authorization).toMatch(/^Basic /);

    const nonArray = new PayPalClient(
      { clientId: "id", clientSecret: "secret" },
      mock((input) =>
        new URL(String(input)).pathname === "/v1/oauth2/token"
          ? json({ access_token: "tok", expires_in: 3600 })
          : json({ balances: "no" }),
      ).fn,
    );
    await expect(nonArray.balances()).resolves.toEqual([]);

    const empty = new PayPalClient(
      { clientId: "id", clientSecret: "secret" },
      mock((input) =>
        new URL(String(input)).pathname === "/v1/oauth2/token"
          ? json({ access_token: "tok", expires_in: 3600 })
          : text(""),
      ).fn,
    );
    await expect(empty.balances()).resolves.toEqual([]);

    const malformed = new PayPalClient(
      { clientId: "id", clientSecret: "secret" },
      mock((input) =>
        new URL(String(input)).pathname === "/v1/oauth2/token"
          ? json({ access_token: "tok", expires_in: 3600 })
          : text("{"),
      ).fn,
    );
    await expect(malformed.balances()).rejects.toThrow(/not JSON/);
  });

  it("maps reporting failures and post-token transport errors", async () => {
    const cases = [
      { status: 401, body: "", expected: /rejected the credentials/, retryable: false },
      {
        status: 403,
        body: "detail",
        expected: /rejected the credentials.*detail/,
        retryable: false,
      },
      { status: 429, body: "", expected: /rate limit reached/, retryable: true },
      { status: 500, body: "down", expected: /unavailable.*down/, retryable: true },
      { status: 418, body: "", expected: /request failed \(HTTP 418\)$/, retryable: false },
    ] as const;

    for (const item of cases) {
      const client = new PayPalClient(
        { clientId: "id", clientSecret: "secret" },
        mock((input) =>
          new URL(String(input)).pathname === "/v1/oauth2/token"
            ? json({ access_token: "tok", expires_in: 3600 })
            : text(item.body, item.status),
        ).fn,
      );
      const error = await failure(client);
      expect(error.message).toMatch(item.expected);
      expect(error.retryable).toBe(item.retryable);
    }

    const retry = new PayPalClient(
      { clientId: "id", clientSecret: "secret" },
      mock((input) =>
        new URL(String(input)).pathname === "/v1/oauth2/token"
          ? json({ access_token: "tok", expires_in: 3600 })
          : text("", 429, { "retry-after": "2" }),
      ).fn,
    );
    expect(await failure(retry)).toMatchObject({
      code: "rate_limit",
      retryable: true,
      retryAfterMs: 2000,
    });

    for (const thrown of [new Error("offline"), "down"]) {
      const client = new PayPalClient({ clientId: "id", clientSecret: "secret" }, (async (
        input: RequestInfo | URL,
      ) => {
        if (String(input).endsWith("/v1/oauth2/token"))
          return json({ access_token: "tok", expires_in: 3600 });
        throw thrown;
      }) as typeof fetch);
      const error = await failure(client);
      expect(error).toMatchObject({ code: "unavailable", retryable: true });
      expect(error.message).toMatch(thrown instanceof Error ? /offline/ : /down/);
    }
  });

  it("validates ranges, splits windows, pages and maps every transaction fallback", async () => {
    const invalid = new PayPalClient(
      { clientId: "id", clientSecret: "secret" },
      mock(() => json({ access_token: "tok" })).fn,
    );
    await expect(invalid.transactions("bad", "2026-01-02")).rejects.toThrow(/range is invalid/);

    const { fn, calls } = mock((input) => {
      const url = new URL(String(input));
      if (url.pathname === "/v1/oauth2/token")
        return json({ access_token: "tok", expires_in: 3600 });
      const start = url.searchParams.get("start_date") ?? "";
      const page = url.searchParams.get("page");
      if (start.startsWith("2026-01-01") && page === "1")
        return json({
          transaction_details: [
            {
              transaction_info: {
                transaction_id: "t1",
                transaction_initiation_date: "2026-01-05T10:00:00Z",
                transaction_subject: "Shop",
                transaction_amount: { value: "12.5", currency_code: "usd" },
                fee_amount: { value: "-0.5" },
                transaction_status: "PENDING",
                transaction_event_code: "T0001",
              },
            },
            { transaction_info: { transaction_id: 7 } },
          ],
          total_pages: "2",
        });
      if (start.startsWith("2026-01-01") && page === "2")
        return json({
          transaction_details: [{ transaction_info: { transaction_id: "t2" } }],
          total_pages: "2",
        });
      return json({
        transaction_details: [
          {
            transaction_info: {
              transaction_id: "t3",
              transaction_note: "Note",
              transaction_amount: { value: "5" },
              transaction_status: "PARTIALLY_REFUNDED",
            },
          },
        ],
      });
    });

    const rows = await new PayPalClient(
      { clientId: "id", clientSecret: "secret" },
      fn,
    ).transactions("2026-01-01", "2026-02-15");

    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatchObject({
      id: "t1",
      date: "2026-01-05",
      description: "Shop",
      amount: 12.5,
      currency: "USD",
      fee: -0.5,
      status: "pending",
      type: "T0001",
    });
    expect(rows[1]).toMatchObject({
      id: "t2",
      date: "",
      description: "PayPal transaction",
      amount: 0,
      currency: "ILS",
      fee: 0,
      status: "completed",
      type: "T0000",
    });
    expect(rows[2]).toMatchObject({
      id: "t3",
      description: "Note",
      amount: 5,
      currency: "ILS",
      status: "pending",
    });
    expect(calls.filter((call) => call.url.includes("page=1"))).toHaveLength(2);
    expect(calls.filter((call) => call.url.includes("page=2"))).toHaveLength(1);

    const noDetails = new PayPalClient(
      { clientId: "id", clientSecret: "secret" },
      mock((input) =>
        new URL(String(input)).pathname === "/v1/oauth2/token"
          ? json({ access_token: "tok", expires_in: 3600 })
          : json({}),
      ).fn,
    );
    await expect(noDetails.transactions("2026-01-01", "2026-01-02")).resolves.toEqual([]);
  });
});
