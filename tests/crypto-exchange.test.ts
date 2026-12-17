import { describe, expect, it } from "vitest";
import { binanceAsset, CryptoClient, CryptoError, quoteSymbol } from "@/server/crypto/client";
import { connectCrypto } from "@/server/crypto/sync";
import { saveBankSecurities } from "@/server/db/queries/assets";
import { getDb } from "@/server/db";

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

  it("adds Binance's Simple Earn Flexible balances to the coin they hold", async () => {
    const client = new CryptoClient(
      { exchange: "binance", apiKey: "key", apiSecret: "secret", baseUrl: "https://binance.test" },
      mock(() =>
        json({
          canWithdraw: false,
          balances: [
            { asset: "BTC", free: "0.4", locked: "0" },
            { asset: "LDBTC", free: "0.1", locked: "0" },
            { asset: "LDXNO", free: "12.5", locked: "0" },
            { asset: "LDO", free: "3", locked: "0" },
            { asset: "LDLDO", free: "2", locked: "0" },
            { asset: "LDUSDT", free: "0", locked: "0" },
          ],
        }),
      ).fn,
    );
    await expect(client.balances()).resolves.toEqual([
      { asset: "BTC", amount: 0.5 },
      { asset: "XNO", amount: 12.5 },
      { asset: "LDO", amount: 5 },
    ]);
    expect(quoteSymbol(binanceAsset("LDXNO"))).toBe("XNO-USD");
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

  it("reads every page of Coinbase accounts, not only the first 49", async () => {
    const page = (currency: string, value: string) => ({
      currency,
      available_balance: { currency, value },
    });
    const { fn, calls } = mock((url) => {
      const cursor = new URL(url).searchParams.get("cursor");
      if (!cursor) return json({ accounts: [page("BTC", "0.25")], has_next: true, cursor: "c1" });
      if (cursor === "c1")
        return json({ accounts: [page("ETH", "0")], has_next: true, cursor: "c2" });
      return json({ accounts: [page("SOL", "3")], has_next: false, cursor: "" });
    });
    const client = new CryptoClient(
      {
        exchange: "coinbase",
        apiKey: "key",
        apiSecret: "secret",
        baseUrl: "https://coinbase.test",
      },
      fn,
    );
    await expect(client.balances()).resolves.toEqual([
      { asset: "BTC", amount: 0.25 },
      { asset: "SOL", amount: 3 },
    ]);
    expect(calls.map((call) => new URL(call.url).search)).toEqual([
      "?limit=250",
      "?limit=250&cursor=c1",
      "?limit=250&cursor=c2",
    ]);

    // A cursor that comes back unchanged would loop forever; stop instead.
    const stuck = mock(() =>
      json({ accounts: [page("BTC", "1")], has_next: true, cursor: "same" }),
    );
    const looping = new CryptoClient(
      {
        exchange: "coinbase",
        apiKey: "key",
        apiSecret: "secret",
        baseUrl: "https://coinbase.test",
      },
      stuck.fn,
    );
    await expect(looping.balances()).rejects.toMatchObject({ code: "bad_response" });
    expect(stuck.calls.length).toBe(2);
  });

  it("counts Coinbase funds on hold in open orders with the available balance", async () => {
    const client = new CryptoClient(
      {
        exchange: "coinbase",
        apiKey: "key",
        apiSecret: "secret",
        baseUrl: "https://coinbase.test",
      },
      mock(() =>
        json({
          accounts: [
            {
              currency: "BTC",
              available_balance: { currency: "BTC", value: "0.25" },
              hold: { currency: "BTC", value: "0.15" },
            },
            {
              currency: "ETH",
              available_balance: { currency: "ETH", value: "0" },
              hold: { currency: "ETH", value: "2" },
            },
            {
              currency: "SOL",
              available_balance: { currency: "SOL", value: "0" },
              hold: { currency: "SOL", value: "0" },
            },
          ],
        }),
      ).fn,
    );
    await expect(client.balances()).resolves.toEqual([
      { asset: "BTC", amount: 0.4 },
      { asset: "ETH", amount: 2 },
    ]);
  });

  it("rejects a Coinbase page that says has_next but gives no cursor", async () => {
    const { fn, calls } = mock(() =>
      json({
        accounts: [{ currency: "BTC", available_balance: { currency: "BTC", value: "1" } }],
        has_next: true,
        cursor: "",
      }),
    );
    const client = new CryptoClient(
      {
        exchange: "coinbase",
        apiKey: "key",
        apiSecret: "secret",
        baseUrl: "https://coinbase.test",
      },
      fn,
    );
    await expect(client.balances()).rejects.toMatchObject({ code: "bad_response" });
    expect(calls.length).toBe(1);
  });

  it("retries an exchange that answers HTTP 429 for too many requests", async () => {
    const tooMany = mock(() => json({ code: -1003, msg: "Too many requests" }, 429)).fn;
    const credentials = [
      { exchange: "binance", apiKey: "key", apiSecret: "secret" },
      { exchange: "coinbase", apiKey: "key", apiSecret: "secret", passphrase: "pass" },
      { exchange: "kraken", apiKey: "key", apiSecret: Buffer.from("secret").toString("base64") },
    ];
    for (const config of credentials) {
      await expect(new CryptoClient(config, tooMany).balances()).rejects.toMatchObject({
        code: "unavailable",
        retryable: true,
      });
    }
    // A malformed request is still not retried.
    const badRequest = mock(() => json({ code: -1102, msg: "Bad request" }, 400)).fn;
    await expect(new CryptoClient(credentials[0], badRequest).balances()).rejects.toMatchObject({
      code: "unavailable",
      retryable: false,
    });

    // The sync job retries a retryable failure later.
    const binance: Record<string, string> = {
      exchange: "binance",
      apiKey: "key",
      apiSecret: "secret",
    };
    const result = await connectCrypto(1, binance, new Date(), tooMany);
    expect(result).toMatchObject({ success: false, retryable: true });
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

  it("reports a Kraken outage or rate limit as retryable, not as a refused key", async () => {
    const kraken = (error: string[]) => mock(() => json({ error })).fn;
    const credentials = {
      exchange: "kraken",
      apiKey: "key",
      apiSecret: Buffer.from("secret").toString("base64"),
    };
    for (const error of [
      "EService:Unavailable",
      "EService:Busy",
      "EAPI:Rate limit exceeded",
      "EGeneral:Temporary lockout",
    ]) {
      const client = new CryptoClient(credentials, kraken([error]));
      await expect(client.balances()).rejects.toMatchObject({
        code: "unavailable",
        retryable: true,
      });
    }
    await expect(
      new CryptoClient(credentials, kraken(["EGeneral:Permission denied"])).balances(),
    ).rejects.toMatchObject({ code: "unauthorized", retryable: false });

    // The sync job retries a retryable failure; a refused key is not retried.
    const outage = kraken(["EService:Unavailable"]);
    const result = await connectCrypto(1, credentials, new Date(), outage);
    expect(result).toMatchObject({ success: false, retryable: true });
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

  it("keeps Kraken codes that only start with X or Z, and strips the legacy prefix", async () => {
    const client = new CryptoClient(
      { exchange: "kraken", apiKey: "key", apiSecret: Buffer.from("secret").toString("base64") },
      mock(() =>
        json({
          error: [],
          result: { ZEUS: "40", ZETA: "7", XTZ: "3", XLTC: "2", XZEC: "1", ZCAD: "5" },
        }),
      ).fn,
    );
    await expect(client.balances()).resolves.toEqual([
      { asset: "ZEUS", amount: 40 },
      { asset: "ZETA", amount: 7 },
      { asset: "XTZ", amount: 3 },
      { asset: "LTC", amount: 2 },
      { asset: "ZEC", amount: 1 },
      { asset: "CAD", amount: 5 },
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

  it("clears the quantity of a holding synced under a Kraken code that now counts as its coin", async () => {
    const workspaceId = 1;
    const db = getDb();
    const cleanUp = () => {
      db.prepare(
        `DELETE FROM asset_snapshots WHERE asset_id IN
           (SELECT id FROM assets WHERE workspace_id = ? AND note LIKE 'bank-securities:crypto:%')`,
      ).run(workspaceId);
      db.prepare(
        "DELETE FROM assets WHERE workspace_id = ? AND note LIKE 'bank-securities:crypto:%'",
      ).run(workspaceId);
    };
    cleanUp();
    const result = await connectCrypto(
      workspaceId,
      { exchange: "kraken", apiKey: "key", apiSecret: Buffer.from("secret").toString("base64") },
      new Date(),
      mock(() => json({ error: [], result: { XETH: "1", "ETH2.S": "0.5" } })).fn,
    );
    expect(result.success).toBe(true);
    const accountNumber = result.accounts[0].accountNumber;
    const scope = { credentialId: 41, accountNumbers: result.securitiesAccounts };
    const holding = (code: string, quantity: number, value: number) => ({
      accountNumber,
      equityNumber: code,
      name: `${code} (kraken)`,
      type: "stock" as const,
      currency: "ILS",
      symbol: code,
      quantity,
      value,
      valueIls: value,
      costBasis: null,
      details: { exchange: "kraken", quantity },
    });
    const row = (code: string) =>
      db
        .prepare(
          `SELECT id, quantity, manual_value as manualValue FROM assets
           WHERE workspace_id = ? AND note = ?`,
        )
        .get(workspaceId, `bank-securities:crypto:41:${accountNumber}:${code}`) as
        { id: number; quantity: number | null; manualValue: number | null } | undefined;

    // Before Kraken's suffixed codes were merged, the staked balance synced as its own ETH2 holding.
    saveBankSecurities(
      workspaceId,
      "crypto",
      [holding("ETH", 1, 100), holding("ETH2", 0.5, 50)],
      scope,
    );
    const retired = row("ETH2");
    expect(retired?.quantity).toBe(0.5);

    // Both now count under ETH. Synced twice, ETH2 holds nothing and keeps its history.
    for (let sync = 0; sync < 2; sync++) {
      saveBankSecurities(workspaceId, "crypto", result.securities ?? [], scope);
      expect(row("ETH")?.quantity).toBe(1.5);
      expect(row("ETH2")).toMatchObject({ id: retired!.id, quantity: 0, manualValue: 0 });
    }
    const history = db
      .prepare("SELECT COUNT(*) AS n FROM asset_snapshots WHERE asset_id = ?")
      .get(retired!.id) as { n: number };
    expect(history.n).toBeGreaterThan(0);
    cleanUp();
  });

  it("prices a coin by its USD pair, not by the stock ticker of the same letters", () => {
    // On Yahoo, BTC and ETH are Grayscale's mini trust ETFs; Bitcoin itself is BTC-USD.
    expect(quoteSymbol("BTC")).toBe("BTC-USD");
    expect(quoteSymbol("ETH")).toBe("ETH-USD");
    expect(quoteSymbol("XNO")).toBe("XNO-USD");
    expect(quoteSymbol("usdt")).toBe("USDT-USD");
    // Fiat cash has no quote; it is worth its amount in its own currency.
    expect(quoteSymbol("USD")).toBeNull();
    expect(quoteSymbol("ILS")).toBeNull();
  });

  it("syncs each coin under the symbol that quotes it and fiat cash at its amount", async () => {
    const result = await connectCrypto(
      1,
      { exchange: "kraken", apiKey: "key", apiSecret: Buffer.from("secret").toString("base64") },
      new Date(),
      mock(() => json({ error: [], result: { XXBT: "0.5", NANO: "12.5", ZUSD: "10" } })).fn,
    );
    expect(result.success).toBe(true);
    const by = (code: string) => result.securities?.find((s) => s.equityNumber === code);
    expect(by("BTC")).toMatchObject({ symbol: "BTC-USD", quantity: 0.5 });
    expect(by("XNO")).toMatchObject({ symbol: "XNO-USD", quantity: 12.5 });
    expect(by("USD")).toMatchObject({ symbol: null, currency: "USD", value: 10 });
  });

  it("accepts only the three exchanges", () => {
    expect(() => new CryptoClient({ exchange: "ftx", apiKey: "k", apiSecret: "s" })).toThrow(
      CryptoError,
    );
  });
});
