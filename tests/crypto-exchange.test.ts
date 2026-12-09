import { describe, expect, it } from "vitest";
import { CryptoClient, CryptoError } from "@/server/crypto/client";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function mock(handler: (url: string, init?: RequestInit) => Response) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fn = async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), init });
    return handler(String(input), init);
  };
  return { fn: fn as typeof fetch, calls };
}

describe("crypto read-only adapter", () => {
  it("reads Binance balances and rejects a key that can withdraw", async () => {
    const { fn, calls } = mock(() =>
      json({
        canWithdraw: false,
        balances: [
          { asset: "BTC", free: "0.5", locked: "0.1" },
          { asset: "ILS", free: "100", locked: "0" },
        ],
      }),
    );
    const client = new CryptoClient(
      { exchange: "binance", apiKey: "key", apiSecret: "secret", baseUrl: "https://binance.test" },
      fn,
    );
    await expect(client.balances()).resolves.toEqual([
      { asset: "BTC", amount: 0.6 },
      { asset: "ILS", amount: 100 },
    ]);
    expect(calls[0].url).toContain("signature=");
    expect(calls[0].init?.headers).toMatchObject({ "X-MBX-APIKEY": "key" });

    const unsafe = new CryptoClient(
      { exchange: "binance", apiKey: "key", apiSecret: "secret", baseUrl: "https://binance.test" },
      mock(() => json({ canWithdraw: true, balances: [] })).fn,
    );
    await expect(unsafe.balances()).rejects.toMatchObject({ code: "withdrawal_enabled" });
  });

  it("reads Coinbase brokerage balances with signed headers", async () => {
    const { fn, calls } = mock(() =>
      json({
        accounts: [
          {
            currency: "BTC",
            available_balance: { currency: "BTC", value: "0.25" },
          },
        ],
      }),
    );
    const client = new CryptoClient(
      {
        exchange: "coinbase",
        apiKey: "key",
        apiSecret: "secret",
        passphrase: "pass",
        baseUrl: "https://coinbase.test",
      },
      fn,
    );
    await expect(client.balances()).resolves.toEqual([{ asset: "BTC", amount: 0.25 }]);
    expect(calls[0].init?.headers).toMatchObject({
      "CB-ACCESS-KEY": "key",
      "CB-ACCESS-PASSPHRASE": "pass",
    });
  });

  it("reads Kraken balances and surfaces its error list", async () => {
    const ok = new CryptoClient(
      { exchange: "kraken", apiKey: "key", apiSecret: Buffer.from("secret").toString("base64") },
      mock(() => json({ error: [], result: { XXBT: "0.4", ZUSD: "10" } })).fn,
    );
    await expect(ok.balances()).resolves.toEqual([
      { asset: "BTC", amount: 0.4 },
      { asset: "USD", amount: 10 },
    ]);
    const bad = new CryptoClient(
      { exchange: "kraken", apiKey: "key", apiSecret: "secret" },
      mock(() => json({ error: ["EAPI:Invalid key"] })).fn,
    );
    await expect(bad.balances()).rejects.toMatchObject({ code: "unauthorized" });
  });

  it("reports Kraken's NANO balance as XNO, the ticker Binance uses", async () => {
    const client = new CryptoClient(
      { exchange: "kraken", apiKey: "key", apiSecret: Buffer.from("secret").toString("base64") },
      mock(() => json({ error: [], result: { NANO: "12.5", XXDG: "100" } })).fn,
    );
    await expect(client.balances()).resolves.toEqual([
      { asset: "XNO", amount: 12.5 },
      { asset: "DOGE", amount: 100 },
    ]);
  });

  it("adds Kraken's staked, earning and held balances to the coin they hold", async () => {
    const client = new CryptoClient(
      { exchange: "kraken", apiKey: "key", apiSecret: Buffer.from("secret").toString("base64") },
      mock(() =>
        json({
          error: [],
          result: {
            XXBT: "0.4",
            "XBT.F": "0.1",
            "DOT.S": "2",
            "DOT28.S": "5",
            ETH2: "1",
            "ETH2.S": "0.5",
            ZUSD: "10",
            "USD.HOLD": "3",
            "ADA.S": "0",
          },
        }),
      ).fn,
    );
    await expect(client.balances()).resolves.toEqual([
      { asset: "BTC", amount: 0.5 },
      { asset: "DOT", amount: 7 },
      { asset: "ETH", amount: 1.5 },
      { asset: "USD", amount: 13 },
    ]);
  });

  it("accepts only the three exchanges", () => {
    expect(() => new CryptoClient({ exchange: "ftx", apiKey: "k", apiSecret: "s" })).toThrow(
      CryptoError,
    );
  });
});
