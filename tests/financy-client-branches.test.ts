import { describe, expect, it } from "vitest";
import { FinancyClient, FinancyError } from "@/server/financy/client";

const base = "https://financy.test";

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

function withToken(handler: (url: string, init?: RequestInit) => Response) {
  return mock((url, init) =>
    url.endsWith("/oauth/token")
      ? json({ access_token: "token", expires_in: 3600 })
      : handler(url, init),
  );
}

const clientFor = (fn: typeof fetch, overrides: Partial<{ baseUrl: string }> = {}) =>
  new FinancyClient({ clientId: "id", clientSecret: "secret", baseUrl: base, ...overrides }, fn);

describe("Financy client branches", () => {
  it("validates credentials and the configured base URL", async () => {
    expect(() => new FinancyClient({ clientId: " ", clientSecret: "secret" })).toThrow(
      FinancyError,
    );
    expect(() => new FinancyClient({ clientId: "id", clientSecret: "\t" })).toThrow(FinancyError);

    for (const bad of ["not a url", "ftp://financy.test", "http://financy.example"]) {
      try {
        new FinancyClient({ clientId: "id", clientSecret: "secret", baseUrl: bad });
        throw new Error("expected constructor to throw");
      } catch (error) {
        expect(error).toBeInstanceOf(FinancyError);
        expect((error as FinancyError).code).toBe("bad_response");
      }
    }

    const { fn, calls } = withToken(() => json({ connections: [] }));
    await new FinancyClient({ clientId: "id", clientSecret: "secret" }, fn).listConnections();
    expect(calls[0].url).toBe("https://api-financy.open-finance.ai/oauth/token");
    expect(calls[1].url).toBe("https://api-financy.open-finance.ai/v2/connections");

    const loopback = withToken(() => json({ connections: [] }));
    const local = new FinancyClient(
      { clientId: "id", clientSecret: "secret", baseUrl: "http://127.0.0.1:8080/" },
      loopback.fn,
    );
    await local.listConnections();
    expect(loopback.calls[1].url).toBe("http://127.0.0.1:8080/v2/connections");
  });

  it("maps every token response failure", async () => {
    for (const [status, body, code, retryable] of [
      [401, "denied", "unauthorized", false],
      [403, "NOT_AVAILABLE_ON_PLAN", "plan", false],
      [403, "forbidden", "unauthorized", false],
      [402, "payment", "payment", false],
      [409, "connection", "connection", false],
      [423, "locked", "locked", false],
      [429, "slow down", "rate_limit", true],
      [503, "down", "unavailable", true],
      [418, "teapot", "bad_response", false],
    ] as const) {
      const client = clientFor(mock(() => text(body, status)).fn);
      try {
        await client.listConnections();
        throw new Error("expected token failure");
      } catch (error) {
        expect(error).toBeInstanceOf(FinancyError);
        expect((error as FinancyError).code).toBe(code);
        expect((error as FinancyError).retryable).toBe(retryable);
        expect((error as FinancyError).status).toBe(status);
      }
    }
  });

  it("reports malformed token bodies, missing tokens and transport failures", async () => {
    for (const body of ["not json", "null", JSON.stringify({ access_token: 42 })]) {
      const client = clientFor(mock(() => text(body)).fn);
      await expect(client.listConnections()).rejects.toMatchObject({ code: "bad_response" });
    }

    const failing = clientFor(
      mock(() => {
        throw new Error("offline");
      }).fn,
    );
    await expect(failing.listConnections()).rejects.toMatchObject({
      code: "unavailable",
      retryable: true,
      message: "offline",
    });

    const stringFailure = clientFor(
      mock(() => {
        throw "offline as string";
      }).fn,
    );
    await expect(stringFailure.listConnections()).rejects.toMatchObject({
      code: "unavailable",
      message: "offline as string",
    });
  });

  it("caches tokens, accepts string expiry and uses the default expiry", async () => {
    const numeric = withToken(() => json({ connections: [] }));
    const client = clientFor(numeric.fn);
    await client.listConnections();
    await client.listConnections();
    expect(numeric.calls.filter((call) => call.url.endsWith("/oauth/token"))).toHaveLength(1);

    const stringExpiry = mock((url) =>
      url.endsWith("/oauth/token")
        ? json({ access_token: "t", expires_in: "3600" })
        : json({ connections: [] }),
    );
    const stringClient = clientFor(stringExpiry.fn);
    await stringClient.listConnections();
    await stringClient.listConnections();
    expect(stringExpiry.calls.filter((call) => call.url.endsWith("/oauth/token"))).toHaveLength(1);

    const defaultExpiry = mock((url) =>
      url.endsWith("/oauth/token")
        ? json({ access_token: "t", expires_in: "not-a-number" })
        : json({ connections: [] }),
    );
    const defaultClient = clientFor(defaultExpiry.fn);
    await defaultClient.listConnections();
    await defaultClient.listConnections();
    expect(defaultExpiry.calls.filter((call) => call.url.endsWith("/oauth/token"))).toHaveLength(1);
  });

  it("refreshes once, then reports a second 401 without looping", async () => {
    let dataCalls = 0;
    const { fn, calls } = mock((url) => {
      if (url.endsWith("/oauth/token")) return json({ access_token: "t", expires_in: 60 });
      dataCalls += 1;
      return json({ error: "expired" }, 401);
    });
    await expect(clientFor(fn).listConnections()).rejects.toMatchObject({ code: "unauthorized" });
    expect(dataCalls).toBe(2);
    expect(calls.filter((call) => call.url.endsWith("/oauth/token"))).toHaveLength(2);
  });

  it("covers empty, malformed and failed data responses and transport errors", async () => {
    const empty = withToken(() => text(""));
    await expect(clientFor(empty.fn).listConnections()).resolves.toEqual([]);

    const malformed = withToken(() => text("not json"));
    await expect(clientFor(malformed.fn).listConnections()).rejects.toMatchObject({
      code: "bad_response",
      message: "Financy response was not JSON",
    });

    const transport = withToken(() => {
      throw new Error("connection reset");
    });
    await expect(clientFor(transport.fn).listConnections()).rejects.toMatchObject({
      code: "unavailable",
      retryable: true,
      message: "connection reset",
    });

    const stringTransport = withToken(() => {
      throw "plain string";
    });
    await expect(clientFor(stringTransport.fn).listConnections()).rejects.toMatchObject({
      code: "unavailable",
      message: "plain string",
    });

    for (const [status, body, code] of [
      [403, "NOT_AVAILABLE_ON_PLAN", "plan"],
      [403, "forbidden", "unauthorized"],
      [402, "payment", "payment"],
      [409, "conflict", "connection"],
      [423, "locked", "locked"],
      [429, "slow", "rate_limit"],
      [500, "down", "unavailable"],
      [500, "", "unavailable"],
      [404, "missing", "bad_response"],
    ] as const) {
      const client = clientFor(withToken(() => text(body, status)).fn);
      await expect(client.listConnections()).rejects.toMatchObject({ code });
    }
  });

  it("maps connection fields, status aliases and container shapes", async () => {
    const { fn } = withToken(() =>
      json({
        connections: [
          {
            id: "c1",
            institutionName: "Bank",
            status: "EXPIRED",
            expirationDate: "2026-06-01",
            lastSyncAt: "2026-05-01",
          },
          { connectionId: "c2", institution: "Broker", status: "revoked", expiresAt: "2026-07-01" },
          { id: "c3", provider: "Provider", status: "failed" },
          { id: "c4", status: "error" },
          { id: "c5", status: "something-else" },
          { id: "" },
          {},
        ],
      }),
    );
    await expect(clientFor(fn).listConnections()).resolves.toEqual([
      {
        id: "c1",
        institution: "Bank",
        status: "expired",
        expiresAt: "2026-06-01",
        lastFetchedAt: "2026-05-01",
      },
      {
        id: "c2",
        institution: "Broker",
        status: "revoked",
        expiresAt: "2026-07-01",
        lastFetchedAt: null,
      },
      { id: "c3", institution: "Provider", status: "error", expiresAt: null, lastFetchedAt: null },
      { id: "c4", institution: null, status: "error", expiresAt: null, lastFetchedAt: null },
      { id: "c5", institution: null, status: "active", expiresAt: null, lastFetchedAt: null },
    ]);

    const dataWrapper = withToken(() => json({ data: [{ id: "d1", status: "active" }] }));
    await expect(clientFor(dataWrapper.fn).listConnections()).resolves.toMatchObject([
      { id: "d1", status: "active" },
    ]);

    const directArray = withToken(() => json([{ id: "d2", status: "active" }]));
    await expect(clientFor(directArray.fn).listConnections()).resolves.toMatchObject([
      { id: "d2", status: "active" },
    ]);

    const notAList = withToken(() => json({ connections: "nope" }));
    await expect(clientFor(notAList.fn).listConnections()).resolves.toEqual([]);
  });

  it("maps account identifiers, kinds, currencies, labels and balances", async () => {
    const rows = [
      {
        id: "a1",
        connectionId: "c1",
        institutionName: "Bank",
        name: "Checking",
        currency: "usd",
        type: "CREDIT_CARD",
        maskedNumber: "1234",
        balance: { amount: 10 },
      },
      {
        accountId: "a2",
        institution: "Broker",
        label: "Broker",
        currency: "eur",
        type: "BANK",
        last4: "5678",
        balance: 25,
      },
      {
        SK: "a3",
        accountType: "savings",
        displayName: "Savings",
        currency: null,
        accountNumber: "333",
      },
      { id: "a4", type: "weird", displayName: "Wallet", currency: "gbp" },
      { id: "" },
      { id: "a5", balance: { currency: "ILS" } },
      { name: "Orphan" },
    ];
    const { fn, calls } = withToken(() => json({ accounts: rows }));
    const client = clientFor(fn);

    const withoutConnection = await client.listAccounts();
    expect(withoutConnection).toMatchObject([
      {
        externalAccountId: "a1",
        connectionId: "c1",
        institution: "Bank",
        label: "Checking",
        currency: "USD",
        kind: "card",
        maskedNumber: "1234",
        balance: 10,
      },
      {
        externalAccountId: "a2",
        connectionId: "",
        institution: "Broker",
        label: "Broker",
        currency: "EUR",
        kind: "bank",
        maskedNumber: "5678",
        balance: 25,
      },
      {
        externalAccountId: "a3",
        connectionId: "",
        label: "Savings",
        currency: "ILS",
        kind: "other",
        maskedNumber: "333",
        balance: null,
      },
      {
        externalAccountId: "a4",
        connectionId: "",
        label: "Wallet",
        currency: "GBP",
        kind: "other",
        balance: null,
      },
      { externalAccountId: "a5", balance: null },
    ]);
    expect(withoutConnection).toHaveLength(5);

    const withConnection = await client.listAccounts("c9");
    expect(withConnection.find((row) => row.externalAccountId === "a2")?.connectionId).toBe("c9");
    expect(calls.at(-1)?.url).toContain("connectionId=c9");
  });

  it("walks pagination from pagination, page and top-level nextPage fields", async () => {
    let page = 0;
    const { fn, calls } = withToken(() => {
      page += 1;
      if (page === 1)
        return json({
          transactions: [{ id: "t1", accountId: "a1", date: "2026-05-02", amount: 1 }],
          pagination: { nextPage: "p2" },
        });
      if (page === 2)
        return json({
          transactions: [{ id: "t2", accountId: "a1", date: "2026-05-03", amount: 2 }],
          page: { nextPage: "p3" },
        });
      return json({
        transactions: [{ id: "t3", accountId: "a1", date: "2026-05-04", amount: 3 }],
        nextPage: null,
      });
    });
    const rows = await clientFor(fn).listTransactions({
      from: "2026-05-01",
      to: "2026-05-31",
      accountId: "a1",
      connectionId: "c1",
    });
    expect(rows.map((row) => row.externalId)).toEqual(["t1", "t2", "t3"]);
    expect(calls.some((call) => call.url.includes("nextPage=p2"))).toBe(true);
    expect(calls.some((call) => call.url.includes("nextPage=p3"))).toBe(true);
    expect(calls[1].url).toContain("accountId=a1");
    expect(calls[1].url).toContain("connectionId=c1");
  });

  it("stops on an empty page even when a next page is advertised", async () => {
    const { fn, calls } = withToken(() =>
      json({ transactions: [], pagination: { nextPage: "p2" } }),
    );
    await expect(
      clientFor(fn).listTransactions({ from: "2026-05-01", to: "2026-05-31" }),
    ).resolves.toEqual([]);
    expect(calls).toHaveLength(2);
  });

  it("throws when the transaction history never ends", async () => {
    let page = 0;
    const { fn, calls } = withToken(() => {
      page += 1;
      return json({
        transactions: [{ id: `t${page}`, accountId: "a1", date: "2026-05-02", amount: 1 }],
        pagination: { nextPage: `p${page}` },
      });
    });
    await expect(
      clientFor(fn).listTransactions({ from: "2026-05-01", to: "2026-05-31" }),
    ).rejects.toMatchObject({
      code: "bad_response",
      message: expect.stringMatching(/more than 50/),
    });
    expect(calls.filter((call) => !call.url.endsWith("/oauth/token"))).toHaveLength(50);
  });

  it("maps transaction fallbacks and drops rows without an id, account or date", async () => {
    const { fn } = withToken(() =>
      json({
        transactions: [
          {
            id: "t1",
            accountId: "a1",
            connectionId: "c1",
            date: "2026-05-02",
            processedDate: "2026-05-03",
            description: "Shop",
            originalAmount: { amount: -100, currency: "usd" },
            chargedAmount: { amount: -370, currency: "ils" },
            markupFee: "3.5",
            category: "Food",
            merchantName: "Shop",
            notes: "note",
            installments: { number: "2", total: "6" },
            status: "in_progress",
          },
          {
            transactionId: "t2",
            account: { id: "a2" },
            valueDate: "2026-05-03",
            amount: 20,
            currency: "ils",
            status: "completed",
          },
          {
            SK: "t3",
            accountId: "a3",
            bookingDate: "2026-05-04",
            originalAmount: { amount: 5, currency: "eur" },
            chargedAmount: { amount: 19, currency: "ILS" },
            status: "pending",
          },
          {
            id: "t4",
            accountId: "a4",
            date: "2026-05-05",
            amount: 7,
            currency: "eur",
            status: "completed",
          },
          { id: "t5", accountId: "a5", date: "2026-05-06", status: "completed" },
          { id: "bad", date: "2026-05-05" },
        ],
      }),
    );
    const rows = await clientFor(fn).listTransactions({
      from: "2026-05-01",
      to: "2026-05-31",
    });
    expect(rows.map((row) => row.externalId)).toEqual(["t1", "t2", "t3", "t4", "t5"]);
    expect(rows[0]).toMatchObject({
      externalAccountId: "a1",
      connectionId: "c1",
      processedDate: "2026-05-03",
      amount: -100,
      currency: "USD",
      chargedAmount: -370,
      chargedCurrency: "ILS",
      markupFee: 3.5,
      category: "Food",
      merchant: "Shop",
      memo: "note",
      installmentNumber: 2,
      installmentTotal: 6,
      status: "pending",
    });
    expect(rows[1]).toMatchObject({
      externalAccountId: "a2",
      date: "2026-05-03",
      amount: 20,
      currency: "ILS",
      chargedAmount: 20,
      chargedCurrency: "ILS",
      description: "Financy transaction",
      status: "completed",
    });
    expect(rows[2]).toMatchObject({
      date: "2026-05-04",
      amount: 5,
      currency: "EUR",
      chargedAmount: 19,
      chargedCurrency: "ILS",
      status: "pending",
    });
    expect(rows[3]).toMatchObject({
      amount: 7,
      currency: "EUR",
      chargedAmount: null,
      chargedCurrency: null,
    });
    expect(rows[4]).toMatchObject({
      amount: 0,
      currency: "ILS",
      chargedAmount: 0,
      chargedCurrency: "ILS",
    });
  });

  it("reads string categories and leaves object categories unmapped", async () => {
    const { fn } = withToken(() =>
      json({
        transactions: [
          {
            id: "t1",
            accountId: "a1",
            date: "2026-05-02",
            amount: 1,
            category: "Travel",
          },
          {
            id: "t2",
            accountId: "a1",
            date: "2026-05-03",
            amount: 2,
            merchant: "Store",
            category: { name: "Should not be used" },
          },
        ],
      }),
    );
    const rows = await clientFor(fn).listTransactions({ from: "2026-05-01", to: "2026-05-31" });
    expect(rows[0].category).toBe("Travel");
    expect(rows[1].category).toBe("Should not be used");
  });
});
