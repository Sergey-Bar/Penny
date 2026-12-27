import { describe, expect, it, vi } from "vitest";
import {
  BYOP_ENDPOINTS,
  BYOP_PROVIDERS,
  connectByop,
  isByopProvider,
} from "@/server/aggregators/byop";

function fakeFetch(handler: (url: URL, init?: RequestInit) => unknown) {
  const calls: { url: string; headers: Record<string, string>; body?: string }[] = [];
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
    return new Response(JSON.stringify(payload), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  });
  return { fetch: fetchImpl as unknown as typeof fetch, calls };
}

const start = new Date("2026-12-01T00:00:00Z");

describe("BYOP connectors", () => {
  it("lists every BYOP provider and dispatches through the registry", () => {
    expect(BYOP_PROVIDERS).toEqual(
      expect.arrayContaining([
        "lunchflow",
        "simplefin",
        "monobank",
        "enablebanking",
        "akahu",
        "walutomat",
        "plaid",
        "synci",
        "moneymatter",
        "payoneer",
      ]),
    );
    expect(isByopProvider("leumi")).toBe(false);
    expect(isByopProvider("plaid")).toBe(true);
    for (const provider of BYOP_PROVIDERS) {
      expect(BYOP_ENDPOINTS[provider]).toMatch(/^https:\/\//);
    }
  });

  it("maps Monobank accounts and statement rows from their minor units", async () => {
    const { fetch, calls } = fakeFetch((url) => {
      if (url.pathname === "/personal/client-info") {
        return { accounts: [{ id: "acc-1", balance: 123450, currencyCode: 980 }] };
      }
      return [
        { id: "tx-1", time: 1797206400, amount: -4550, description: "Coffee", comment: "morning" },
        { id: "tx-2", time: 1797210000, amount: 120000, description: "Salary" },
      ];
    });
    const result = await connectByop("monobank", { token: "mono-token" }, start, fetch);
    expect(result.success).toBe(true);
    expect(result.accounts).toHaveLength(1);
    expect(result.accounts[0].accountNumber).toBe("monobank:acc-1");
    expect(result.accounts[0].balance).toBe(1234.5);
    const rows = result.accounts[0].transactions;
    expect(rows[0]).toMatchObject({
      identifier: "monobank:acc-1:tx-1",
      chargedAmount: -45.5,
      originalCurrency: "ILS",
      description: "Coffee",
      memo: "morning",
    });
    expect(rows[1].chargedAmount).toBe(1200);
    expect(calls[0].headers["x-token"]).toBe("mono-token");
    expect(calls.some((call) => call.url.includes("/personal/statement/acc-1/"))).toBe(true);
    expect(JSON.stringify(result)).not.toContain("mono-token");
  });

  it("maps Plaid accounts and flips the spending sign", async () => {
    const { fetch, calls } = fakeFetch((url) => {
      if (url.pathname === "/accounts/get") {
        return {
          accounts: [
            { account_id: "p-acc", balances: { current: 900.5, iso_currency_code: "USD" } },
          ],
        };
      }
      return {
        transactions: [
          {
            transaction_id: "p-tx",
            account_id: "p-acc",
            date: "2026-12-05",
            amount: 12.34,
            name: "Shop",
            pending: false,
          },
          {
            transaction_id: "p-tx-2",
            account_id: "p-acc",
            date: "2026-12-06",
            amount: -50,
            name: "Refund",
            pending: true,
          },
        ],
      };
    });
    const result = await connectByop(
      "plaid",
      { clientId: "cid", secret: "sec", accessToken: "access" },
      start,
      fetch,
    );
    expect(result.success).toBe(true);
    const rows = result.accounts[0].transactions;
    expect(rows[0]).toMatchObject({
      chargedAmount: -12.34,
      originalCurrency: "USD",
      status: "completed",
    });
    expect(rows[1]).toMatchObject({ chargedAmount: 50, status: "pending" });
    expect(calls[0].url).toBe("https://production.plaid.com/accounts/get");
    expect(calls[0].body).toContain('"access_token":"access"');
  });

  it("decodes a SimpleFIN setup token and maps its transactions", async () => {
    const accessUrl = "https://demo:secret@bridge.example.org/simplefin";
    const setupToken = Buffer.from(accessUrl).toString("base64");
    const { fetch, calls } = fakeFetch(() => ({
      accounts: [
        {
          id: "s-acc",
          name: "Checking",
          balance: 300,
          currency: "USD",
          transactions: [{ id: "s-tx", posted: 1796601600, amount: -20, description: "Store" }],
        },
      ],
    }));
    const result = await connectByop("simplefin", { setupToken }, start, fetch);
    expect(result.success).toBe(true);
    expect(result.accounts[0]).toMatchObject({ accountNumber: "simplefin:s-acc", balance: 300 });
    expect(calls[0].url).toContain("/simplefin/accounts?");
    expect(calls[0].headers.authorization).toBe(
      `Basic ${Buffer.from("demo:secret").toString("base64")}`,
    );
    expect(result.accounts[0].transactions[0].chargedAmount).toBe(-20);
  });

  it("keeps MoneyMatter read-only and refuses write paths", async () => {
    const { fetch, calls } = fakeFetch(() => ({
      status: "ok",
      response: {
        accounts: [{ id: "mm-1", name: "Checking", balance: 100, currency: "EUR" }],
        transactions: [],
      },
    }));
    const result = await connectByop("moneymatter", { accessToken: "mm-token" }, start, fetch);
    expect(result.success).toBe(true);
    expect(result.accounts[0].accountNumber).toBe("moneymatter:mm-1");
    for (const call of calls) {
      expect(call.url.startsWith("https://api.moneymatter.app/api/v1/")).toBe(true);
      expect(call.url).not.toMatch(/\/write|\/post|\/delete/i);
    }
  });

  it("returns a clear non-retryable result for Payoneer's interactive browser flow", async () => {
    const result = await connectByop(
      "payoneer",
      { email: "a@example.com", password: "x" },
      start,
      fetch,
    );
    expect(result.success).toBe(false);
    expect(result.errorMessage).toMatch(/interactive browser/i);
    expect(result.retryable).toBe(false);
  });

  it("never includes credentials in a provider error", async () => {
    const fetchImpl = vi.fn(
      async () => new Response("boom", { status: 500 }),
    ) as unknown as typeof fetch;
    const result = await connectByop("lunchflow", { apiKey: "super-secret-key" }, start, fetchImpl);
    expect(result.success).toBe(false);
    expect(result.errorMessage).toContain("lunchflow: HTTP 500");
    expect(result.errorMessage).not.toContain("super-secret-key");
    expect(result.retryable).toBe(true);
  });
});
