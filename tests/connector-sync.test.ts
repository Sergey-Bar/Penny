import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/lib/external-identity", () => ({
  linkExternalAccount: vi.fn((input: { source: string }) => ({
    account: { id: 1, number: `${input.source}-1`, provider: input.source },
    link: { id: 1 },
  })),
}));
vi.mock("@/server/insights/fx-rates", () => ({
  dailyRates: vi.fn(async () => ({ USD: [{ date: "2026-05-01", close: 4 }] })),
}));
vi.mock("@/server/lib/date-utils", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/lib/date-utils")>()),
  israelToday: () => "2026-05-31",
}));

import { connectCrypto } from "@/server/crypto/sync";
import { connectFinancy } from "@/server/financy/sync";
import { connectIbkr } from "@/server/ibkr/sync";
import { connectMoneytor } from "@/server/moneytor/sync";
import { connectPayPal } from "@/server/paypal/sync";
import { connectShavve } from "@/server/shavve/sync";
import { ShavveClient } from "@/server/shavve/client";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const text = (body: string, status = 200) =>
  new Response(body, { status, headers: { "content-type": "text/plain" } });

let handler: (url: string, init?: RequestInit) => Response;
const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) =>
  handler(String(input), init)) as typeof fetch;
const usdRates = { USD: [{ date: "2026-05-01", close: 4 }] };

beforeEach(() => {
  handler = () => json({}, 404);
});

describe("connector sync adapters", () => {
  it("syncs Financy accounts and transactions", async () => {
    handler = (url) => {
      if (url.endsWith("/oauth/token")) return json({ access_token: "t", expires_in: 60 });
      if (url.endsWith("/v2/connections"))
        return json({ connections: [{ id: "c1", status: "active" }] });
      if (url.includes("/v2/data/accounts"))
        return json({
          accounts: [
            { id: "a1", connectionId: "c1", name: "Checking", currency: "ILS", type: "bank" },
          ],
        });
      return json({
        transactions: [
          {
            id: "t1",
            accountId: "a1",
            date: "2026-05-02",
            description: "Shop",
            amount: -10,
            currency: "ILS",
            status: "completed",
          },
        ],
      });
    };
    const result = await connectFinancy(
      1,
      { clientId: "id", clientSecret: "secret" },
      new Date("2026-05-01"),
      fetchImpl,
    );
    expect(result.success).toBe(true);
    expect(result.accounts[0].transactions).toHaveLength(1);
  });

  it("returns a clear message when Financy has no connections", async () => {
    handler = (url) =>
      url.endsWith("/oauth/token")
        ? json({ access_token: "t", expires_in: 60 })
        : json({ connections: [] });
    const result = await connectFinancy(
      1,
      { clientId: "id", clientSecret: "secret" },
      new Date("2026-05-01"),
      fetchImpl,
    );
    expect(result).toMatchObject({ success: false });
  });

  it("keeps a Moneytor EUR amount and warns when the FX rate is missing", async () => {
    handler = (url) => {
      if (url.includes("/api/v1/assets"))
        return json({
          assets: [{ id: "m1", kind: "bank", name: "Checking", currency: "ILS", value: 100 }],
        });
      if (url.includes("/api/v1/transactions"))
        return json({
          transactions: [
            {
              id: "mt-eur",
              assetId: "m1",
              date: "2026-05-02",
              description: "Shop EUR",
              amount: -10,
              currency: "EUR",
            },
          ],
        });
      return json({});
    };
    const result = await connectMoneytor(1, { apiToken: "t" }, new Date("2026-05-01"), fetchImpl, {
      rates: usdRates,
    });
    expect(result.success).toBe(true);
    expect(result.accounts[0].transactions[0]).toMatchObject({
      originalAmount: -10,
      originalCurrency: "EUR",
      chargedAmount: -10,
      chargedCurrency: "EUR",
    });
    expect(result.warning).toMatch(/No EUR.*ILS rate/);
  });

  it("syncs Moneytor assets and transactions", async () => {
    handler = (url) => {
      if (url.includes("/api/v1/assets"))
        return json({
          assets: [
            { id: "m1", kind: "bank", name: "Checking", currency: "ILS", value: 100 },
            { id: "m2", kind: "card", name: "Card", currency: "ILS", value: -50 },
            { id: "m3", kind: "other", name: "Other", currency: "ILS", value: 10 },
          ],
        });
      if (url.includes("/api/v1/transactions"))
        return json({
          transactions: [
            {
              id: "mt1",
              assetId: "m1",
              date: "2026-05-02",
              description: "Shop",
              amount: -10,
              currency: "ILS",
            },
          ],
        });
      return json({});
    };
    const result = await connectMoneytor(1, { apiToken: "t" }, new Date("2026-05-01"), fetchImpl);
    expect(result.success).toBe(true);
    expect(result.accounts[0].transactions).toHaveLength(1);
  });

  it("converts a Moneytor USD transaction to ILS at save time", async () => {
    handler = (url) => {
      if (url.includes("/api/v1/assets"))
        return json({
          assets: [{ id: "m1", kind: "bank", name: "Checking", currency: "ILS", value: 100 }],
        });
      if (url.includes("/api/v1/transactions"))
        return json({
          transactions: [
            {
              id: "mt-usd",
              assetId: "m1",
              date: "2026-05-02",
              description: "Shop USD",
              amount: -10,
              currency: "USD",
            },
          ],
        });
      return json({});
    };
    const result = await connectMoneytor(1, { apiToken: "t" }, new Date("2026-05-01"), fetchImpl, {
      rates: usdRates,
    });
    expect(result.success).toBe(true);
    expect(result.accounts[0].transactions[0]).toMatchObject({
      originalAmount: -10,
      originalCurrency: "USD",
      chargedAmount: -40,
      chargedCurrency: "ILS",
    });
  });

  it("converts a Financy USD balance and transaction to ILS and keeps the original", async () => {
    handler = (url) => {
      if (url.endsWith("/oauth/token")) return json({ access_token: "t", expires_in: 60 });
      if (url.endsWith("/v2/connections"))
        return json({ connections: [{ id: "c1", status: "active" }] });
      if (url.includes("/v2/data/accounts"))
        return json({
          accounts: [
            {
              id: "a-usd",
              connectionId: "c1",
              name: "USD account",
              currency: "USD",
              type: "bank",
              balance: 100,
            },
          ],
        });
      return json({
        transactions: [
          {
            id: "t-usd",
            accountId: "a-usd",
            date: "2026-05-02",
            description: "Shop USD",
            amount: -10,
            currency: "USD",
            status: "completed",
          },
        ],
      });
    };
    const result = await connectFinancy(
      1,
      { clientId: "id", clientSecret: "secret" },
      new Date("2026-05-01"),
      fetchImpl,
    );
    expect(result.success).toBe(true);
    expect(result.accounts[0].balance).toBe(400);
    expect(result.accounts[0].transactions[0]).toMatchObject({
      originalAmount: -10,
      originalCurrency: "USD",
      chargedAmount: -40,
      chargedCurrency: "ILS",
    });
  });

  it("keeps a non-bank Moneytor asset out of cash and flags it for review", async () => {
    handler = (url) => {
      if (url.includes("/api/v1/assets"))
        return json({
          assets: [
            { id: "m1", kind: "bank", name: "Checking", currency: "USD", value: 100 },
            { id: "m3", kind: "pension", name: "Pension", currency: "ILS", value: 5000 },
          ],
        });
      return json({ transactions: [] });
    };
    const result = await connectMoneytor(1, { apiToken: "t" }, new Date("2026-05-01"), fetchImpl, {
      rates: usdRates,
    });
    expect(result.success).toBe(true);
    expect(result.accounts[0].balance).toBe(400);
    expect(result.accounts[1].balance).toBeUndefined();
    expect(result.warning).toMatch(/non-bank Moneytor asset/);
  });

  it("converts a PayPal USD balance to ILS", async () => {
    handler = (url) => {
      if (url.endsWith("/v1/oauth2/token")) return json({ access_token: "t", expires_in: 3600 });
      if (url.includes("/v1/reporting/balances"))
        return json({
          balances: [
            {
              available_balance: { currency_code: "USD", value: "100" },
              total_balance: { currency_code: "USD", value: "100" },
            },
          ],
        });
      return json({ total_pages: 1, transaction_details: [] });
    };
    const result = await connectPayPal(
      1,
      { clientId: "id", clientSecret: "secret" },
      new Date("2026-05-01"),
      fetchImpl,
    );
    expect(result.success).toBe(true);
    expect(result.accounts[0].balance).toBe(400);
  });

  it("syncs PayPal balances and transactions", async () => {
    handler = (url) => {
      if (url.endsWith("/v1/oauth2/token")) return json({ access_token: "t", expires_in: 3600 });
      if (url.includes("/v1/reporting/balances"))
        return json({
          balances: [
            {
              available_balance: { currency_code: "ILS", value: "100" },
              total_balance: { currency_code: "ILS", value: "100" },
            },
          ],
        });
      return json({
        total_pages: 1,
        transaction_details: [
          {
            transaction_info: {
              transaction_id: "p1",
              transaction_initiation_date: "2026-05-02T00:00:00Z",
              transaction_amount: { currency_code: "ILS", value: "-10" },
              transaction_status: "S",
              transaction_subject: "Shop",
            },
          },
          {
            transaction_info: {
              transaction_id: "p2",
              transaction_initiation_date: "2026-05-03T00:00:00Z",
              transaction_amount: { currency_code: "USD", value: "-5" },
              transaction_status: "S",
              transaction_subject: "Shop USD",
            },
          },
        ],
      });
    };
    const result = await connectPayPal(
      1,
      { clientId: "id", clientSecret: "secret" },
      new Date("2026-05-01"),
      fetchImpl,
      { rates: usdRates },
    );
    expect(result.success).toBe(true);
    const usd = result.accounts
      .flatMap((account) => account.transactions)
      .find((txn) => txn.identifier === "p2");
    expect(usd).toMatchObject({
      originalAmount: -5,
      originalCurrency: "USD",
      chargedAmount: -20,
      chargedCurrency: "ILS",
    });
  });

  it("fetches the rates itself when a connector is not given a rate map", async () => {
    handler = (url) => {
      if (url.endsWith("/v1/oauth2/token")) return json({ access_token: "t", expires_in: 3600 });
      if (url.includes("/v1/reporting/balances"))
        return json({
          balances: [
            {
              available_balance: { currency_code: "ILS", value: "100" },
              total_balance: { currency_code: "ILS", value: "100" },
            },
          ],
        });
      return json({
        total_pages: 1,
        transaction_details: [
          {
            transaction_info: {
              transaction_id: "p-usd",
              transaction_initiation_date: "2026-05-02T00:00:00Z",
              transaction_amount: { currency_code: "USD", value: "-5" },
              transaction_status: "S",
              transaction_subject: "Shop USD",
            },
          },
        ],
      });
    };
    const paypal = await connectPayPal(
      1,
      { clientId: "id", clientSecret: "secret" },
      new Date("2026-05-01"),
      fetchImpl,
    );
    expect(paypal.success).toBe(true);
    expect(
      paypal.accounts.flatMap((a) => a.transactions).find((t) => t.identifier === "p-usd"),
    ).toMatchObject({ chargedAmount: -20, chargedCurrency: "ILS" });

    const xml = `<FlexQueryResponse><FlexStatements><FlexStatement><Trades></Trades><Positions></Positions><CashTransactions><CashTransaction><dateTime>20260502</dateTime><amount>50</amount><currency>USD</currency><type>Dividend</type></CashTransaction></CashTransactions></FlexStatement></FlexStatements></FlexQueryResponse>`;
    handler = (url) =>
      url.includes("/SendRequest")
        ? text("<FlexQueryResponse><ReferenceCode>r1</ReferenceCode></FlexQueryResponse>")
        : text(xml);
    const ibkr = await connectIbkr(
      1,
      { flexToken: "t", queryId: "q" },
      new Date("2026-05-01"),
      fetchImpl,
    );
    expect(ibkr.success).toBe(true);
    expect(ibkr.accounts[0].transactions[0]).toMatchObject({
      chargedAmount: 200,
      chargedCurrency: "ILS",
    });
  });

  it("syncs IBKR cash and positions", async () => {
    const xml = `<FlexQueryResponse><FlexStatements><FlexStatement>
<Trades></Trades><Positions><Position><symbol>AAPL</symbol><position>1</position><markPrice>100</markPrice><positionValue>100</positionValue><currency>USD</currency></Position></Positions>
<CashTransactions><CashTransaction><dateTime>20260502</dateTime><amount>50</amount><currency>usd</currency><type>Dividend</type></CashTransaction></CashTransactions>
</FlexStatement></FlexStatements></FlexQueryResponse>`;
    handler = (url) =>
      url.includes("/SendRequest")
        ? text("<FlexQueryResponse><ReferenceCode>r1</ReferenceCode></FlexQueryResponse>")
        : text(xml);
    const result = await connectIbkr(
      1,
      { flexToken: "t", queryId: "q" },
      new Date("2026-05-01"),
      fetchImpl,
      { rates: usdRates },
    );
    expect(result.success).toBe(true);
    expect(result.securities).toHaveLength(1);
    expect(result.securities?.[0]).toMatchObject({
      currency: "USD",
      value: 100,
      valueIls: 400,
    });
    expect(result.accounts[0].transactions[0]).toMatchObject({
      originalAmount: 50,
      originalCurrency: "USD",
      chargedAmount: 200,
      chargedCurrency: "ILS",
    });
  });

  it("syncs crypto balances as securities", async () => {
    handler = () =>
      json({ canWithdraw: false, balances: [{ asset: "BTC", free: "1", locked: "0" }] });
    const result = await connectCrypto(
      1,
      { exchange: "binance", apiKey: "k", apiSecret: "s" },
      new Date("2026-05-01"),
      fetchImpl,
    );
    expect(result.success).toBe(true);
    expect(result.securities?.[0].symbol).toBe("BTC-USD");
  });

  it("returns a failed result on provider errors", async () => {
    handler = () => json({ error: "no" }, 401);
    expect(
      (await connectFinancy(1, { clientId: "id", clientSecret: "secret" }, new Date(), fetchImpl))
        .success,
    ).toBe(false);
    expect((await connectMoneytor(1, { apiToken: "t" }, new Date(), fetchImpl)).success).toBe(
      false,
    );
    expect(
      (await connectPayPal(1, { clientId: "id", clientSecret: "secret" }, new Date(), fetchImpl))
        .success,
    ).toBe(false);
    expect(
      (await connectIbkr(1, { flexToken: "t", queryId: "q" }, new Date(), fetchImpl)).success,
    ).toBe(false);
    const cryptoFetch = (async () => {
      throw new Error("offline");
    }) as typeof fetch;
    expect(
      (
        await connectCrypto(
          1,
          { exchange: "binance", apiKey: "k", apiSecret: "s" },
          new Date(),
          cryptoFetch,
        )
      ).success,
    ).toBe(false);
    const offlineFetch = (async () => {
      throw new Error("offline");
    }) as typeof fetch;
    expect((await connectMoneytor(1, { apiToken: "t" }, new Date(), offlineFetch)).success).toBe(
      false,
    );
    expect(
      (await connectPayPal(1, { clientId: "i", clientSecret: "s" }, new Date(), offlineFetch))
        .success,
    ).toBe(false);
    const shavveFetch = offlineFetch;
    expect(
      (
        await connectShavve(
          1,
          { endpoint: "https://mcp.test", apiToken: "k" },
          new Date(),
          shavveFetch,
        )
      ).success,
    ).toBe(false);
  });

  it("returns a failed result for empty provider payloads", async () => {
    handler = (url) =>
      url.endsWith("/v1/oauth2/token") || url.endsWith("/oauth/token")
        ? json({ access_token: "t", expires_in: 60 })
        : json({ assets: [], balances: [], transaction_details: [], connections: [] });
    expect((await connectMoneytor(1, { apiToken: "t" }, new Date(), fetchImpl)).success).toBe(
      false,
    );
    expect(
      (await connectPayPal(1, { clientId: "i", clientSecret: "s" }, new Date(), fetchImpl)).success,
    ).toBe(false);
    const denied = (async () => json({ error: "no" }, 401)) as typeof fetch;
    expect(
      (await connectShavve(1, { endpoint: "https://mcp.test", apiToken: "k" }, new Date(), denied))
        .success,
    ).toBe(false);
  });

  it("returns a failed crypto result for empty balances and exchange errors", async () => {
    handler = () => json({ canWithdraw: false, balances: [] });
    expect(
      (
        await connectCrypto(
          1,
          { exchange: "binance", apiKey: "k", apiSecret: "s" },
          new Date(),
          fetchImpl,
        )
      ).success,
    ).toBe(false);
    handler = () => json({ error: "no" }, 401);
    expect(
      (
        await connectCrypto(
          1,
          { exchange: "binance", apiKey: "k", apiSecret: "s" },
          new Date(),
          fetchImpl,
        )
      ).success,
    ).toBe(false);
  });

  it("handles an unexpected Shavve error", async () => {
    const spy = vi
      .spyOn(ShavveClient.prototype, "netWorth")
      .mockRejectedValueOnce(new Error("boom"));
    const result = await connectShavve(
      1,
      { endpoint: "https://mcp.test", apiToken: "k" },
      new Date(),
      fetchImpl,
    );
    expect(result).toMatchObject({ success: false });
    spy.mockRestore();
  });

  it("explains Shavve's summary-only MCP", async () => {
    handler = () =>
      json({
        jsonrpc: "2.0",
        id: 1,
        result: { content: [{ type: "text", text: JSON.stringify({ netWorth: 1 }) }] },
      });
    const result = await connectShavve(
      1,
      { endpoint: "https://mcp.test", apiToken: "k" },
      new Date(),
      fetchImpl,
    );
    expect(result).toMatchObject({ success: false });
  });
});
