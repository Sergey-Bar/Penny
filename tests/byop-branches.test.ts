import crypto from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { connectByop } from "@/server/aggregators/byop";

type Handler = (url: URL, init?: RequestInit) => unknown;

function makeFetch(handler: Handler) {
  const calls: {
    url: string;
    headers: Record<string, string>;
    body?: string;
  }[] = [];
  const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const headers: Record<string, string> = {};
    new Headers(init?.headers).forEach((value, key) => {
      headers[key] = value;
    });
    calls.push({
      url: url.toString(),
      headers,
      body: typeof init?.body === "string" ? init.body : undefined,
    });
    const payload = handler(url, init);
    if (payload instanceof Response) return payload;
    return new Response(JSON.stringify(payload), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  });
  return { fetchImpl: fetchImpl as unknown as typeof fetch, calls };
}

const start = new Date(Date.now() - 2 * 86_400_000);

describe("BYOP adapter branch coverage", () => {
  it("handles malformed and partial Monobank data", async () => {
    const { fetchImpl, calls } = makeFetch((url) => {
      if (url.pathname === "/personal/client-info") {
        return {
          accounts: [
            { balance: 100 },
            { id: "acc-1", balance: "bad", currencyCode: 999 },
            { id: "acc-2", balance: 500, currencyCode: " usd " },
            { id: "acc-3", balance: 0 },
          ],
        };
      }
      return [
        { time: "2026-12-20T10:00:00Z", amount: "bad" },
        { time: 1797206400, amount: -1200, description: "Coffee", comment: "note" },
        { time: "not-a-date", amount: -100 },
        { time: undefined, amount: -100 },
      ];
    });
    const result = await connectByop(
      "monobank",
      { baseUrl: "https://mono.test" },
      start,
      fetchImpl,
    );
    expect(result.success).toBe(true);
    expect(calls[0].url).toBe("https://mono.test/personal/client-info");
    expect(calls[0].headers["x-token"]).toBe("");
    expect(result.accounts.map((account) => account.accountNumber)).toEqual([
      "monobank:acc-1",
      "monobank:acc-2",
      "monobank:acc-3",
    ]);
    const first = result.accounts[0];
    expect(first.balance).toBe(0);
    expect(first.transactions).toHaveLength(2);
    expect(first.transactions[0]).toMatchObject({
      date: "2026-12-20",
      chargedAmount: 0,
      description: "",
      originalCurrency: "999",
    });
    expect(first.transactions[0].identifier).toContain("monobank:acc-1:");
    expect(first.transactions[0].memo).toBeUndefined();
    expect(first.transactions[1]).toMatchObject({ description: "Coffee", memo: "note" });
    expect(result.accounts[1]).toMatchObject({ balance: 5 });
    expect(result.accounts[1].transactions[0].originalCurrency).toBe("USD");
    expect(result.accounts[2].transactions[0].originalCurrency).toBe("ILS");
  });

  it("treats non-object and non-array provider payloads as empty", async () => {
    const { fetchImpl } = makeFetch(() => []);
    const result = await connectByop("monobank", { token: "t" }, start, fetchImpl);
    expect(result).toEqual({ success: true, accounts: [] });
  });

  it("maps Lunchflow data-key responses and skips incomplete rows", async () => {
    const { fetchImpl, calls } = makeFetch((url) => {
      if (url.pathname === "/accounts") {
        return {
          data: [
            null,
            { id: "lf-1", currency: "usd", balance: "bad" },
            { id: "lf-2", currency: 840, balance: 42.5 },
            { currency: "EUR" },
          ],
        };
      }
      return [
        {
          id: "t1",
          date: "2026-12-03T12:00:00Z",
          amount: 12.5,
          description: "Coffee",
          pending: true,
        },
        { date: "2026-12-04", amount: 5, merchant: "Shop" },
        { date: "2026-12-05", amount: 7 },
        { date: "2026-12-06" },
        { amount: 8 },
        { date: 123, amount: 9 },
      ];
    });
    const result = await connectByop("lunchflow", { baseUrl: "https://lf.test" }, start, fetchImpl);
    expect(result.success).toBe(true);
    expect(calls[0].url).toBe("https://lf.test/accounts");
    expect(calls[0].headers["x-api-key"]).toBe("");
    expect(result.accounts).toHaveLength(2);
    const first = result.accounts[0];
    expect(first.accountNumber).toBe("lunchflow:lf-1");
    expect(first.balance).toBeUndefined();
    expect(first.transactions).toHaveLength(3);
    expect(first.transactions[0]).toMatchObject({
      identifier: "lunchflow:lf-1:t1",
      date: "2026-12-03",
      chargedAmount: 12.5,
      description: "Coffee",
      originalCurrency: "USD",
      status: "pending",
    });
    expect(first.transactions[1]).toMatchObject({
      identifier: "lunchflow:lf-1:2026-12-04:5:",
      description: "Shop",
      status: "completed",
    });
    expect(first.transactions[2]).toMatchObject({
      identifier: "lunchflow:lf-1:2026-12-05:7:",
      description: "",
    });
    expect(result.accounts[1]).toMatchObject({
      accountNumber: "lunchflow:lf-2",
      balance: 42.5,
    });
    expect(result.accounts[1].transactions[0].originalCurrency).toBe("USD");
  });

  it("accepts direct SimpleFIN access URLs and skips incomplete rows", async () => {
    const { fetchImpl, calls } = makeFetch(() => ({
      accounts: [
        {
          id: "s-1",
          balance: "bad",
          currency: 826,
          transactions: [
            {
              id: "s-tx",
              posted: 1796601600,
              amount: -20,
              description: "Store",
              memo: "note",
              pending: true,
            },
            { posted: 1796601600, amount: -15, description: "NoId" },
            { posted: 1796601600, amount: -5 },
            { posted: "bad", amount: -5, description: "BadDate" },
            { posted: 1796601600, amount: "bad", description: "BadAmount" },
          ],
        },
        { id: "s-2", balance: 100.5, currency: "usd", transactions: [] },
        { currency: "EUR", transactions: [] },
      ],
    }));
    const result = await connectByop(
      "simplefin",
      { setupToken: "https://demo:secret@bridge.example.org/simplefin/" },
      start,
      fetchImpl,
    );
    expect(result.success).toBe(true);
    expect(calls[0].url).toContain("https://bridge.example.org/simplefin/accounts?");
    expect(calls[0].url).not.toContain("//accounts");
    expect(calls[0].headers.authorization).toBe(
      `Basic ${Buffer.from("demo:secret").toString("base64")}`,
    );
    expect(result.accounts).toHaveLength(2);
    const first = result.accounts[0];
    expect(first).toMatchObject({ accountNumber: "simplefin:s-1", balance: undefined });
    expect(first.transactions).toHaveLength(3);
    expect(first.transactions[0]).toMatchObject({
      identifier: "simplefin:s-tx",
      chargedAmount: -20,
      description: "Store",
      memo: "note",
      originalCurrency: "GBP",
      status: "pending",
    });
    expect(first.transactions[1]).toMatchObject({
      chargedAmount: -15,
      description: "NoId",
      status: "completed",
    });
    expect(first.transactions[1].identifier).toMatch(/^simplefin:/);
    expect(first.transactions[1].memo).toBeUndefined();
    expect(first.transactions[2].description).toBe("");
    expect(result.accounts[1]).toMatchObject({
      accountNumber: "simplefin:s-2",
      balance: 100.5,
    });
    expect(result.accounts[1].transactions).toEqual([]);
  });

  it("rejects SimpleFIN tokens that are missing or decode to a non-URL", async () => {
    const fetchImpl = vi.fn() as unknown as typeof fetch;
    const missing = await connectByop("simplefin", {}, start, fetchImpl);
    expect(missing).toMatchObject({ success: false, retryable: false });
    expect(missing.errorMessage).toContain("not a setup token");
    const notUrl = Buffer.from("ftp://example.org/x").toString("base64");
    const invalid = await connectByop("simplefin", { setupToken: notUrl }, start, fetchImpl);
    expect(invalid.success).toBe(false);
    expect(invalid.errorMessage).toContain("not a setup token");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("maps Akahu accounts and transactions across field variants", async () => {
    const { fetchImpl, calls } = makeFetch((url) => {
      if (url.pathname === "/accounts") {
        return {
          items: [
            { _id: "ak-1", currency: "nzd", balance: 12 },
            { id: "ak-2", currency: 756 },
            { currency: "USD" },
          ],
        };
      }
      if (url.pathname.includes("/ak-1/")) {
        return {
          items: [
            {
              _id: "t1",
              date: "2026-12-04T00:00:00Z",
              amount: -10,
              description: "Shop",
              status: "PENDING",
            },
            {
              id: "t2",
              date: "2026-12-05",
              amount: -20,
              merchant: { value: "Merchant" },
              status: "COMPLETED",
            },
            { date: "2026-12-06", amount: -30 },
            { date: 123, amount: -40 },
            { date: "2026-12-07", amount: "bad" },
          ],
        };
      }
      return { transactions: [] };
    });
    const result = await connectByop(
      "akahu",
      {
        appToken: "app",
        userToken: "user",
        baseUrl: "https://akahu.test",
      },
      start,
      fetchImpl,
    );
    expect(result.success).toBe(true);
    expect(calls[0].url).toBe("https://akahu.test/accounts");
    expect(calls[0].headers.authorization).toBe("Bearer app");
    expect(calls[0].headers["x-akahu-id"]).toBe("user");
    expect(result.accounts).toHaveLength(2);
    const first = result.accounts[0];
    expect(first).toMatchObject({ accountNumber: "akahu:ak-1", balance: 12 });
    expect(first.transactions).toHaveLength(3);
    expect(first.transactions[0]).toMatchObject({
      identifier: "akahu:t1",
      date: "2026-12-04",
      chargedAmount: -10,
      description: "Shop",
      originalCurrency: "NZD",
      status: "pending",
    });
    expect(first.transactions[1]).toMatchObject({
      identifier: "akahu:t2",
      description: "Merchant",
      status: "completed",
    });
    expect(first.transactions[2]).toMatchObject({
      identifier: "akahu:2026-12-06:-30",
      description: "",
    });
    expect(result.accounts[1]).toMatchObject({
      accountNumber: "akahu:ak-2",
      balance: undefined,
    });
    expect(result.accounts[1].transactions).toEqual([]);

    const second = await connectByop("akahu", { userToken: "user" }, start, fetchImpl);
    expect(second.success).toBe(true);
    const accountCalls = calls.filter((call) => new URL(call.url).pathname.endsWith("/accounts"));
    expect(accountCalls[1].url).toBe("https://api.akahu.io/v1/accounts");
    expect(accountCalls[1].headers.authorization).toBe("Bearer user");

    const third = await connectByop("akahu", { appToken: "app" }, start, fetchImpl);
    expect(third.success).toBe(true);
    const thirdAccounts = calls.filter((call) => new URL(call.url).pathname.endsWith("/accounts"));
    expect(thirdAccounts[2].headers["x-akahu-id"]).toBe("");
  });

  it("maps Walutomat accounts and history across field variants", async () => {
    let accountCalls = 0;
    let historyCalls = 0;
    const { fetchImpl, calls } = makeFetch((url) => {
      if (url.pathname === "/api/v2.1.0/accounts") {
        accountCalls += 1;
        if (accountCalls === 1) {
          return {
            accounts: [
              { id: "w-1", currency: "pln", balance: 10 },
              { accountId: "w-2", currency: 985 },
              { currency: "EUR" },
            ],
          };
        }
        return { result: [{ id: "w-3", currency: "usd", balance: 5 }] };
      }
      historyCalls += 1;
      if (historyCalls === 1) {
        return {
          items: [
            {
              id: "t1",
              date: "2026-12-04T00:00:00Z",
              amount: 15,
              title: "Title",
              description: "Desc",
            },
            { operationId: "op2", date: "2026-12-05", amount: -5, description: "Desc" },
            { date: "2026-12-06", amount: 7 },
            { date: 123, amount: 1 },
            { date: "2026-12-07" },
          ],
        };
      }
      if (historyCalls === 2) return { history: [] };
      return { result: [{ date: "2026-12-06", amount: 7, description: "Last" }] };
    });
    const first = await connectByop(
      "walutomat",
      { apiKey: "wk", baseUrl: "https://wal.test" },
      start,
      fetchImpl,
    );
    expect(first.success).toBe(true);
    expect(calls[0].url).toBe("https://wal.test/api/v2.1.0/accounts");
    expect(calls[0].headers["x-api-key"]).toBe("wk");
    expect(first.accounts).toHaveLength(2);
    const account = first.accounts[0];
    expect(account).toMatchObject({ accountNumber: "walutomat:w-1", balance: 10 });
    expect(account.transactions).toHaveLength(3);
    expect(account.transactions[0]).toMatchObject({
      identifier: "walutomat:t1",
      date: "2026-12-04",
      chargedAmount: 15,
      description: "Title",
      originalCurrency: "PLN",
    });
    expect(account.transactions[1]).toMatchObject({
      identifier: "walutomat:op2",
      description: "Desc",
    });
    expect(account.transactions[2]).toMatchObject({
      identifier: "walutomat:2026-12-06:7",
      description: "",
    });
    expect(first.accounts[1]).toMatchObject({
      accountNumber: "walutomat:w-2",
      balance: undefined,
    });
    expect(first.accounts[1].transactions).toEqual([]);

    const second = await connectByop("walutomat", {}, start, fetchImpl);
    expect(second.success).toBe(true);
    expect(calls[3].url).toBe("https://api.walutomat.pl/api/v2.1.0/accounts");
    expect(calls[3].headers["x-api-key"]).toBe("");
    expect(second.accounts[0]).toMatchObject({
      accountNumber: "walutomat:w-3",
      balance: 5,
    });
    expect(second.accounts[0].transactions[0]).toMatchObject({
      identifier: "walutomat:2026-12-06:7",
      description: "Last",
      originalCurrency: "USD",
    });
  });

  it("signs Enable Banking requests and maps transaction variants", async () => {
    const { privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
    const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    const escaped = pem.replace(/\n/g, "\\n");
    const { fetchImpl, calls } = makeFetch((url) => {
      if (url.pathname === "/accounts") {
        return {
          accounts: [
            { uid: "eb-1", currency: "EUR", balance: { amount: 100.5 } },
            { id: "eb-2", currency: "USD", balance: { amount: "bad" } },
            { currency: "GBP", balance: { amount: 50 } },
          ],
        };
      }
      if (url.pathname.includes("/eb-1/")) {
        return {
          transactions: [
            {
              transaction_id: "t1",
              booking_date: "2026-12-04T00:00:00Z",
              amount: -120,
              credit_debit_indicator: "CRDT",
              remittance_information: ["A", "B"],
              currency: "USD",
              entry_reference: "ref1",
            },
            {
              entry_reference: "ref2",
              booking_date: "2026-12-05",
              transaction_amount: { amount: 50 },
              credit_debit_indicator: "DBIT",
              remittance_information: "Text",
              currency: "ILS",
            },
            {
              booking_date: "2026-12-06",
              transaction_amount: { amount: 70 },
              credit_debit_indicator: undefined,
              remittance_information: undefined,
              entry_reference: undefined,
            },
            { booking_date: 123, amount: 5 },
            { booking_date: "2026-12-07" },
            {
              booking_date: "2026-12-08",
              transaction_amount: { amount: 20 },
              entry_reference: "refX",
            },
          ],
        };
      }
      return {
        booked: [{ booking_date: "2026-12-09", amount: 10, entry_reference: "b1" }],
      };
    });
    const result = await connectByop(
      "enablebanking",
      { appId: "app", privateKey: escaped, baseUrl: "https://eb.test" },
      start,
      fetchImpl,
    );
    expect(result.success).toBe(true);
    expect(calls[0].url).toBe("https://eb.test/accounts");
    expect(calls[0].headers.authorization).toMatch(/^Bearer [^.]+\.[^.]+\.[^.]+$/);
    expect(result.accounts).toHaveLength(2);
    const first = result.accounts[0];
    expect(first).toMatchObject({ accountNumber: "enablebanking:eb-1", balance: 100.5 });
    expect(first.transactions).toHaveLength(4);
    expect(first.transactions[0]).toMatchObject({
      identifier: "enablebanking:t1",
      date: "2026-12-04",
      chargedAmount: 120,
      description: "A B",
      originalCurrency: "USD",
    });
    expect(first.transactions[1]).toMatchObject({
      identifier: "enablebanking:ref2",
      chargedAmount: -50,
      description: "Text",
      originalCurrency: "ILS",
    });
    expect(first.transactions[2]).toMatchObject({
      identifier: "enablebanking:2026-12-06:70",
      chargedAmount: -70,
      description: "",
      originalCurrency: "EUR",
    });
    expect(first.transactions[3]).toMatchObject({
      identifier: "enablebanking:refX",
      chargedAmount: -20,
      description: "refX",
      originalCurrency: "EUR",
    });
    expect(result.accounts[1]).toMatchObject({
      accountNumber: "enablebanking:eb-2",
      balance: undefined,
    });
    expect(result.accounts[1].transactions[0]).toMatchObject({
      identifier: "enablebanking:b1",
      chargedAmount: -10,
      description: "b1",
      originalCurrency: "USD",
    });

    const failingFetch = vi.fn() as unknown as typeof fetch;
    const missing = await connectByop("enablebanking", {}, start, failingFetch);
    expect(missing.success).toBe(false);
    expect(missing.errorMessage).toContain("enablebanking:");
    expect(failingFetch).not.toHaveBeenCalled();
  });

  it("maps Plaid fallbacks and skips incomplete accounts and rows", async () => {
    const { fetchImpl, calls } = makeFetch((url) => {
      if (url.pathname === "/accounts/get") {
        return {
          accounts: [
            { account_id: "p-1", balances: { current: 10.5, unofficial_currency_code: "CAD" } },
            { account_id: "p-2", balances: { current: "bad" } },
            { balances: { current: 5 } },
            { account_id: "p-3", balances: {} },
          ],
        };
      }
      return {
        transactions: [
          { account_id: "p-2", date: "2026-12-05", amount: 5, name: "Name" },
          { account_id: "p-2", date: "2026-12-06", amount: 5, merchant_name: "MerchantOnly" },
          { account_id: "p-2", date: "2026-12-07", amount: 5 },
          { account_id: "p-2", date: 123, amount: 1 },
          { account_id: "p-2", date: "2026-12-08", amount: "bad" },
          { account_id: "p-2", amount: 5 },
          { account_id: "p-2", date: "2026-12-10" },
          { date: "2026-12-09", amount: 9, name: "Unlinked" },
        ],
      };
    });
    const result = await connectByop("plaid", { baseUrl: "https://plaid.test" }, start, fetchImpl);
    expect(result.success).toBe(true);
    expect(calls[0].url).toBe("https://plaid.test/accounts/get");
    expect(calls[0].body).toContain('"client_id":""');
    expect(result.accounts).toHaveLength(3);
    expect(result.accounts[0]).toMatchObject({
      accountNumber: "plaid:p-1",
      balance: 10.5,
    });
    expect(result.accounts[0].transactions).toEqual([]);
    expect(result.accounts[1]).toMatchObject({
      accountNumber: "plaid:p-2",
      balance: undefined,
    });
    expect(result.accounts[1].transactions).toHaveLength(3);
    expect(result.accounts[1].transactions[0]).toMatchObject({
      identifier: "plaid:2026-12-05:5",
      chargedAmount: -5,
      description: "Name",
      originalCurrency: "ILS",
      status: "completed",
    });
    expect(result.accounts[1].transactions[1].description).toBe("MerchantOnly");
    expect(result.accounts[1].transactions[2].description).toBe("");
    expect(result.accounts[2]).toMatchObject({
      accountNumber: "plaid:p-3",
      balance: undefined,
    });
    expect(result.accounts[2].transactions).toEqual([]);
  });

  it("maps Synci data and skips incomplete rows", async () => {
    const { fetchImpl, calls } = makeFetch((url) => {
      if (url.pathname === "/api/accounts") {
        if (url.hostname === "synci.test") {
          return {
            data: [{ id: "sy-1", currency: "eur", balance: 10 }, { currency: "USD" }],
          };
        }
        return { accounts: [{ id: "sy-2", currency: "USD", balance: "bad" }] };
      }
      return {
        transactions: [
          {
            id: "t1",
            date: "2026-12-04T00:00:00Z",
            amount: -10,
            description: "Desc",
            pending: true,
          },
          { date: "2026-12-05", amount: -20, name: "Name" },
          { date: "2026-12-06", amount: -30 },
          { date: 123, amount: -1 },
          { date: "2026-12-07" },
        ],
      };
    });
    const first = await connectByop(
      "synci",
      { token: "tok", baseUrl: "https://synci.test" },
      start,
      fetchImpl,
    );
    expect(first.success).toBe(true);
    expect(calls[0].url).toBe("https://synci.test/api/accounts");
    expect(calls[0].headers.authorization).toBe("Bearer tok");
    expect(first.accounts).toHaveLength(1);
    expect(first.accounts[0]).toMatchObject({
      accountNumber: "synci:sy-1",
      balance: 10,
    });
    expect(first.accounts[0].transactions).toHaveLength(3);
    expect(first.accounts[0].transactions[0]).toMatchObject({
      identifier: "synci:t1",
      date: "2026-12-04",
      chargedAmount: -10,
      description: "Desc",
      originalCurrency: "EUR",
      status: "pending",
    });
    expect(first.accounts[0].transactions[1]).toMatchObject({
      identifier: "synci:2026-12-05:-20",
      description: "Name",
      status: "completed",
    });
    expect(first.accounts[0].transactions[2]).toMatchObject({
      identifier: "synci:2026-12-06:-30",
      description: "",
    });

    const second = await connectByop("synci", {}, start, fetchImpl);
    expect(second.success).toBe(true);
    expect(calls[2].url).toBe("https://api.synci.app/api/accounts");
    expect(calls[2].headers.authorization).toBe("Bearer");
    expect(second.accounts[0]).toMatchObject({ accountNumber: "synci:sy-2", balance: undefined });
  });

  it("maps unwrapped MoneyMatter replies and skips incomplete rows", async () => {
    const { fetchImpl, calls } = makeFetch((url) => {
      if (url.pathname === "/accounts") {
        return {
          items: [
            { id: "mm-2", currency: 978, balance: 5 },
            { id: "mm-3", currency: "USD", balance: "bad" },
            { currency: "USD" },
          ],
        };
      }
      return {
        items: [
          {
            id: "t1",
            date: "2026-12-04T00:00:00Z",
            amount: -10,
            description: "Desc",
            pending: true,
          },
          { date: "2026-12-05", amount: -20, name: "Name" },
          { date: "2026-12-06", amount: -30 },
          { date: 123, amount: -1 },
          { date: "2026-12-07" },
        ],
      };
    });
    const result = await connectByop(
      "moneymatter",
      { baseUrl: "https://mm.test" },
      start,
      fetchImpl,
    );
    expect(result.success).toBe(true);
    expect(calls[0].url).toBe("https://mm.test/accounts");
    expect(calls[0].headers.authorization).toBe("Bearer");
    expect(result.accounts).toHaveLength(2);
    expect(result.accounts[0]).toMatchObject({
      accountNumber: "moneymatter:mm-2",
      balance: 5,
    });
    expect(result.accounts[0].transactions).toHaveLength(3);
    expect(result.accounts[0].transactions[0]).toMatchObject({
      identifier: "moneymatter:t1",
      date: "2026-12-04",
      chargedAmount: -10,
      description: "Desc",
      originalCurrency: "EUR",
      status: "pending",
    });
    expect(result.accounts[0].transactions[1]).toMatchObject({
      identifier: "moneymatter:2026-12-05:-20",
      description: "Name",
    });
    expect(result.accounts[0].transactions[2].description).toBe("");
    expect(result.accounts[1]).toMatchObject({
      accountNumber: "moneymatter:mm-3",
      balance: undefined,
    });
  });

  it("returns a generic message for non-Error failures and marks 429 retryable", async () => {
    const throwing = (async () => {
      throw "nope";
    }) as unknown as typeof fetch;
    const nonError = await connectByop("monobank", {}, start, throwing);
    expect(nonError).toEqual({
      success: false,
      accounts: [],
      errorMessage: "monobank: BYOP provider request failed",
      retryable: false,
    });
    const rateLimited = (async () =>
      new Response("slow down", { status: 429 })) as unknown as typeof fetch;
    const limited = await connectByop("lunchflow", { apiKey: "key" }, start, rateLimited);
    expect(limited).toMatchObject({ success: false, retryable: true });
    expect(limited.errorMessage).toContain("HTTP 429");
  });

  it("reports invalid JSON responses without leaking credentials", async () => {
    const fetchImpl = (async () =>
      new Response("{not-json", { status: 200 })) as unknown as typeof fetch;
    const result = await connectByop("monobank", { token: "secret-token" }, start, fetchImpl);
    expect(result).toMatchObject({ success: false, retryable: false });
    expect(result.errorMessage).toContain("monobank: Invalid JSON from api.monobank.ua");
    expect(result.errorMessage).not.toContain("secret-token");
  });
});
