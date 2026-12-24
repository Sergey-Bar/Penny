import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { dailyRatesMock } = vi.hoisted(() => ({
  dailyRatesMock: vi.fn(async () => ({})),
}));

vi.mock("@/server/insights/fx-rates", () => ({ dailyRates: dailyRatesMock }));

import { baseUrlOf, connectOpenBanking, nextPageUrl } from "@/server/open-banking/client";

const BASE = "https://bank.example";
const START = new Date("2026-01-01T00:00:00Z");

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function text(body: string, status = 200) {
  return new Response(body, { status });
}

function mockFetch(handler: (url: string, init?: RequestInit) => Response | Promise<Response>) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fn = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    return handler(url, init);
  };
  vi.stubGlobal("fetch", fn as typeof fetch);
  return calls;
}

beforeEach(() => {
  dailyRatesMock.mockReset();
  dailyRatesMock.mockResolvedValue({});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("open banking base URL and links", () => {
  it("requires an https URL without credentials, allowing loopback http", () => {
    expect(() => baseUrlOf({})).toThrow(/base URL is missing/);
    expect(() => baseUrlOf({ baseUrl: "   " })).toThrow(/base URL is missing/);
    expect(() => baseUrlOf({ baseUrl: "not a url" })).toThrow(/must start with https/);
    expect(() => baseUrlOf({ baseUrl: "http://elsewhere.example" })).toThrow(
      /must start with https/,
    );
    expect(() => baseUrlOf({ baseUrl: "https://user:pass@bank.example" })).toThrow(
      /must not hold a user name or password/,
    );
    expect(baseUrlOf({ baseUrl: "http://localhost:8080///" })).toBe("http://localhost:8080");
    expect(baseUrlOf({ baseUrl: "http://127.0.0.1:8080/" })).toBe("http://127.0.0.1:8080");
    expect(baseUrlOf({ baseUrl: "http://[::1]:8080/" })).toBe("http://[::1]:8080");
    expect(baseUrlOf({ baseUrl: "https://bank.example///" })).toBe("https://bank.example");
  });

  it("resolves next-page links beside the list or at the top level", () => {
    const current = `${BASE}/v1/accounts/a/transactions`;
    expect(nextPageUrl({}, current)).toBeNull();
    expect(nextPageUrl({ transactions: { _links: { next: { href: "/next" } } } }, current)).toBe(
      `${BASE}/next`,
    );
    expect(nextPageUrl({ transactions: { _links: { next: "/next-2" } } }, current)).toBe(
      `${BASE}/next-2`,
    );
    expect(nextPageUrl({ _links: { next: "/top" } }, current)).toBe(`${BASE}/top`);
    expect(nextPageUrl({ transactions: { _links: { next: {} } } }, current)).toBeNull();
    expect(() => nextPageUrl({ _links: { next: "https://other.example/x" } }, current)).toThrow(
      /different server/,
    );
  });
});

describe("open banking connect branches", () => {
  it("validates credentials and sends the consent header only when configured", async () => {
    expect((await connectOpenBanking({ baseUrl: BASE }, START)).errorMessage).toMatch(
      /token is missing/,
    );
    expect((await connectOpenBanking({ token: "tok" }, START)).errorMessage).toMatch(
      /base URL is missing/,
    );
    expect(
      (await connectOpenBanking({ baseUrl: "http://elsewhere.example", token: "tok" }, START))
        .errorMessage,
    ).toMatch(/https/);

    const calls = mockFetch(() => json({ accounts: [] }));
    const noConsent = await connectOpenBanking({ baseUrl: BASE, token: "tok" }, START);
    expect(noConsent).toMatchObject({ success: false, accounts: [] });
    expect(noConsent.errorMessage).toMatch(/no accounts/);
    expect((calls[0].init?.headers as Record<string, string>)["Consent-ID"]).toBeUndefined();
    expect((calls[0].init?.headers as Record<string, string>).Authorization).toBe("Bearer tok");
    expect((calls[0].init?.headers as Record<string, string>)["X-Request-ID"]).toBeTruthy();

    const consentCalls = mockFetch(() => json({ data: [] }));
    await connectOpenBanking({ baseUrl: BASE, token: "tok", consentId: " consent-1 " }, START);
    expect((consentCalls[0].init?.headers as Record<string, string>)["Consent-ID"]).toBe(
      "consent-1",
    );
  });

  it("maps accounts, balances, booked and pending transactions, and pages", async () => {
    const calls = mockFetch((input) => {
      const url = new URL(String(input));
      if (url.pathname === "/v1/accounts")
        return json({
          data: [
            {
              resourceId: "acc1",
              iban: "IL1",
              balances: [
                { balanceType: "CLBD", balanceAmount: { amount: "100.5", currency: "ILS" } },
                { balanceType: "XPCD", balanceAmount: { amount: "1" } },
              ],
            },
          ],
        });
      const page = url.searchParams.get("page");
      if (url.pathname === "/v1/accounts/acc1/transactions" && (page === null || page === "1"))
        return json({
          transactions: {
            booked: [
              {
                transactionId: "t1",
                bookingDate: "2026-01-02",
                transactionAmount: { amount: "-10", currency: "usd" },
                creditDebitIndicator: "DBIT",
                remittanceInformationUnstructured: "Cafe",
                creditorName: "Cafe",
                additionalInformation: "Cafe",
                bankTransactionCode: "CODE",
              },
              {
                transactionId: "t2",
                valueDate: "2026-01-03",
                transactionAmount: { amount: "5", currency: "ils" },
                remittanceInformationUnstructuredArray: ["A", "B"],
                debtorName: "A",
              },
            ],
            pending: [{ transactionId: "p1", transactionAmount: { amount: "7" } }],
            _links: { next: { href: "/v1/accounts/acc1/transactions?page=2" } },
          },
        });
      if (url.searchParams.get("page") === "2")
        return json({
          _links: { next: "/v1/accounts/acc1/transactions?page=3" },
          transactions: {
            booked: [
              {
                transactionId: "t3",
                bookingDate: "2026-01-04",
                transactionAmount: { amount: "0", currency: "" },
                creditDebitIndicator: "DBIT",
              },
            ],
          },
        });
      return json({ transactions: { booked: [] } });
    });

    const result = await connectOpenBanking(
      { baseUrl: BASE, token: "tok", consentId: "c1" },
      START,
      { rates: { USD: [{ date: "2026-01-01", close: 4 }] }, today: "2026-01-10" },
    );

    expect(result.success).toBe(true);
    expect(result.accounts).toHaveLength(1);
    expect(result.accounts[0]).toMatchObject({ accountNumber: "IL1", balance: 100.5 });
    const rows = result.accounts[0].transactions;
    expect(rows).toHaveLength(4);
    expect(rows[0]).toMatchObject({
      identifier: "t1",
      date: "2026-01-02",
      originalAmount: -10,
      originalCurrency: "USD",
      chargedAmount: -40,
      chargedCurrency: "ILS",
      description: "Cafe",
      memo: "CODE",
      status: "completed",
    });
    expect(rows[1]).toMatchObject({
      identifier: "t2",
      date: "2026-01-03",
      originalAmount: 5,
      description: "A B · A",
      status: "completed",
    });
    expect(rows[2]).toMatchObject({
      identifier: "p1",
      date: "2026-01-10",
      originalAmount: 7,
      originalCurrency: "ILS",
      description: "Open banking transaction",
      status: "pending",
    });
    expect(rows[3]).toMatchObject({
      identifier: "t3",
      originalAmount: -0,
      originalCurrency: "ILS",
      description: "Open banking transaction",
      status: "completed",
    });
    expect(calls.filter((call) => call.url.includes("page=2"))).toHaveLength(1);
    expect(calls.some((call) => call.url.includes("page=3"))).toBe(true);
    expect(calls[1].url).toContain("dateTo=2026-01-10");
  });

  it("falls back across account ids, balances, dates and descriptions", async () => {
    mockFetch((input) => {
      const url = new URL(String(input));
      if (url.pathname === "/v1/accounts")
        return json({
          accounts: [
            {
              id: "id-only",
              balances: [{ balanceType: "XPCD", balanceAmount: { amount: "5" } }],
            },
            {
              iban: "IL-IBAN",
              balances: [{ balanceType: "CLOSINGBOOKED", balanceAmount: { amount: "bad" } }],
            },
            {
              bbAN: "BB",
              balances: [{ balanceType: "ITBD", balanceAmount: { amount: "2.5" } }],
            },
            { id: "no-balance" },
            { id: "no-type", balances: [{}] },
            { name: "no id" },
          ],
        });
      if (url.pathname.includes("id-only")) return json({});
      if (url.pathname.includes("IL-IBAN"))
        return json({
          transactions: {
            booked: [
              {
                transactionId: "b1",
                transactionAmount: { amount: "0" },
                creditDebitIndicator: "CRDT",
              },
            ],
          },
        });
      if (url.pathname.includes("BB"))
        return json({
          transactions: {
            booked: [
              {
                transactionId: "c1",
                bookingDate: "not-a-date",
                valueDate: "2026-02-02",
                transactionAmount: { amount: "3", currency: "ILS" },
                remittanceInformationUnstructured: "",
                creditorName: "Cred",
                additionalInformation: " ",
              },
            ],
            pending: [{}],
          },
        });
      return json({});
    });

    const result = await connectOpenBanking({ baseUrl: BASE, token: "tok" }, START);

    expect(result.success).toBe(true);
    const byNumber = new Map(result.accounts.map((account) => [account.accountNumber, account]));
    expect(byNumber.get("id-only")).toMatchObject({ balance: 5, transactions: [] });
    expect(byNumber.get("IL-IBAN")).toMatchObject({ balance: undefined });
    expect(byNumber.get("BB")).toMatchObject({ balance: 2.5 });
    expect(byNumber.get("no-balance")).toMatchObject({ balance: undefined, transactions: [] });
    expect(byNumber.get("no-type")).toMatchObject({ balance: undefined });
    expect(byNumber.has("no id")).toBe(false);
    expect(byNumber.get("IL-IBAN")?.transactions[0]).toMatchObject({
      identifier: "b1",
      originalAmount: 0,
      originalCurrency: "ILS",
    });
    expect(byNumber.get("BB")?.transactions).toHaveLength(2);
    expect(byNumber.get("BB")?.transactions[0]).toMatchObject({
      identifier: "c1",
      description: "Cred",
      status: "completed",
    });
    expect(byNumber.get("BB")?.transactions[1]).toMatchObject({
      status: "pending",
      originalCurrency: "ILS",
    });
    expect(dailyRatesMock).toHaveBeenCalled();
  });

  it("treats empty responses as no accounts and maps every failure status", async () => {
    mockFetch(() => text(""));
    expect((await connectOpenBanking({ baseUrl: BASE, token: "tok" }, START)).errorMessage).toMatch(
      /no accounts/,
    );

    const cases = [
      { status: 401, body: "", expected: /consent has expired or was revoked/, retryable: false },
      {
        status: 403,
        body: "detail",
        expected: /consent has expired or was revoked/,
        retryable: false,
      },
      {
        status: 400,
        body: "CONSENT_INVALID",
        expected: /consent has expired or was revoked/,
        retryable: false,
      },
      { status: 429, body: "slow", expected: /rate limit reached/, retryable: true },
      { status: 404, body: "gone", expected: /endpoint not found.*gone/, retryable: false },
      { status: 500, body: "down", expected: /request failed.*down/, retryable: true },
      { status: 418, body: "", expected: /request failed\. \(HTTP 418\)$/, retryable: false },
      { status: 418, body: "teapot", expected: /request failed.*teapot/, retryable: false },
    ] as const;

    for (const item of cases) {
      mockFetch(() => text(item.body, item.status));
      const result = await connectOpenBanking({ baseUrl: BASE, token: "tok" }, START);
      expect(result.success).toBe(false);
      expect(result.errorMessage).toMatch(item.expected);
      expect(result.retryable).toBe(item.retryable);
    }

    mockFetch(() => text("{"));
    expect((await connectOpenBanking({ baseUrl: BASE, token: "tok" }, START)).errorMessage).toMatch(
      /not JSON/,
    );

    mockFetch(() => {
      throw new Error("offline");
    });
    expect((await connectOpenBanking({ baseUrl: BASE, token: "tok" }, START)).errorMessage).toMatch(
      /unreachable.*offline/,
    );

    mockFetch(() => {
      throw "down";
    });
    expect((await connectOpenBanking({ baseUrl: BASE, token: "tok" }, START)).errorMessage).toMatch(
      /unreachable.*down/,
    );
  });

  it("reports a missing FX rate and a non-Error thrown by rate loading", async () => {
    const usd = (input: string) => {
      const url = new URL(input);
      if (url.pathname === "/v1/accounts") return json({ accounts: [{ id: "a", balances: [] }] });
      return json({
        transactions: {
          booked: [
            {
              transactionId: "fx",
              bookingDate: "2026-01-02",
              transactionAmount: { amount: "1", currency: "USD" },
            },
          ],
        },
      });
    };

    mockFetch(usd);
    const missing = await connectOpenBanking({ baseUrl: BASE, token: "tok" }, START);
    expect(missing.success).toBe(true);
    expect(missing.accounts[0].transactions[0]).toMatchObject({
      chargedAmount: 1,
      chargedCurrency: "USD",
    });
    expect(missing.warning).toMatch(/No USD.*ILS rate/);

    mockFetch((input) => {
      const url = new URL(input);
      if (url.pathname === "/v1/accounts") return json({ accounts: [{ id: "a", balances: [] }] });
      return json({
        transactions: {
          booked: [
            {
              transactionId: "ils",
              bookingDate: "2026-01-02",
              transactionAmount: { amount: "1", currency: "ILS" },
            },
          ],
        },
      });
    });
    dailyRatesMock.mockRejectedValueOnce("rates exploded");
    const stringFailure = await connectOpenBanking({ baseUrl: BASE, token: "tok" }, START);
    expect(stringFailure.success).toBe(false);
    expect(stringFailure.errorMessage).toMatch(/rates exploded/);
  });
});
