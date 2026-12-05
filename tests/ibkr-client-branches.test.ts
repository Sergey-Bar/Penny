import { afterEach, describe, expect, it, vi } from "vitest";

import { IbkrClient, IbkrError, parseFlexStatement } from "@/server/ibkr/client";

const DEFAULT_BASE = "https://ndcdyn.interactivebrokers.com/AccountManagement/FlexWebService";

function text(body: string, status = 200) {
  return new Response(body, { status });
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

async function failure(client: IbkrClient, attempts?: number): Promise<IbkrError> {
  try {
    await client.statement(attempts);
    throw new Error("expected an IBKR failure");
  } catch (error) {
    expect(error).toBeInstanceOf(IbkrError);
    return error as IbkrError;
  }
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("IBKR Flex parsing branches", () => {
  it("reads trades, positions, cash and NAV with every fallback", () => {
    const xml = `<FlexQueryResponse>
      <Trades>
        <Trade>
          <symbol>AAPL</symbol>
          <tradeDate>20260102;120000</tradeDate>
          <quantity>1,000</quantity>
          <tradePrice>12.5</tradePrice>
          <netCash>-100</netCash>
          <currency>USD</currency>
          <buySell>BUY</buySell>
          <description>Buy shares</description>
          <assetCategory>STK</assetCategory>
        </Trade>
        <Trade>
          <symbol>MSFT</symbol>
          <tradeDate>2026-01-03</tradeDate>
          <quantity>bad</quantity>
          <tradePrice>bad</tradePrice>
          <proceeds>50</proceeds>
          <levelOfDetail>EXECUTION</levelOfDetail>
        </Trade>
        <Trade></Trade>
      </Trades>
      <Positions>
        <Position>
          <symbol>AAPL</symbol>
          <position>10</position>
          <markPrice>150</markPrice>
          <positionValue>1500</positionValue>
          <currency>USD</currency>
          <assetCategory>STK</assetCategory>
          <description>Apple</description>
        </Position>
        <Position>
          <symbol>MSFT</symbol>
          <quantity>2</quantity>
          <closePrice>10</closePrice>
          <value>20</value>
        </Position>
        <Position></Position>
      </Positions>
      <CashTransactions>
        <CashTransaction>
          <dateTime>20260105;120000</dateTime>
          <amount>10.5</amount>
          <currency>USD</currency>
          <type>DIV</type>
        </CashTransaction>
        <CashTransaction>
          <reportDate>20260106</reportDate>
          <amount>20</amount>
          <description>Interest</description>
        </CashTransaction>
        <CashTransaction></CashTransaction>
      </CashTransactions>
      <EquitySummaryByReportDateInBase><total>1,234.5</total></EquitySummaryByReportDateInBase>
    </FlexQueryResponse>`;

    const statement = parseFlexStatement(xml);
    expect(statement.trades).toEqual([
      {
        symbol: "AAPL",
        date: "2026-01-02",
        quantity: 1000,
        price: 12.5,
        amount: -100,
        currency: "USD",
        side: "BUY",
        description: "Buy shares",
        assetClass: "STK",
      },
      {
        symbol: "MSFT",
        date: "2026-01-03",
        quantity: 0,
        price: 0,
        amount: 50,
        currency: "USD",
        side: "EXECUTION",
        description: "",
        assetClass: "",
      },
      {
        symbol: "",
        date: "",
        quantity: 0,
        price: 0,
        amount: 0,
        currency: "USD",
        side: "",
        description: "",
        assetClass: "",
      },
    ]);
    expect(statement.positions).toEqual([
      {
        symbol: "AAPL",
        quantity: 10,
        price: 150,
        value: 1500,
        currency: "USD",
        assetClass: "STK",
        description: "Apple",
      },
      {
        symbol: "MSFT",
        quantity: 2,
        price: 10,
        value: 20,
        currency: "USD",
        assetClass: "",
        description: "",
      },
      {
        symbol: "",
        quantity: 0,
        price: 0,
        value: 0,
        currency: "USD",
        assetClass: "",
        description: "",
      },
    ]);
    expect(statement.cash).toEqual([
      {
        date: "2026-01-05",
        amount: 10.5,
        currency: "USD",
        description: "DIV",
      },
      {
        date: "2026-01-06",
        amount: 20,
        currency: "USD",
        description: "Interest",
      },
      { date: "", amount: 0, currency: "USD", description: "" },
    ]);
    expect(statement.nav).toBe(1234.5);
  });

  it("returns empty lists and a null NAV for an empty statement", () => {
    expect(parseFlexStatement("")).toEqual({
      trades: [],
      positions: [],
      cash: [],
      nav: null,
    });
  });
});

describe("IBKR client branches", () => {
  it("validates credentials, trims a custom base and decodes the two-step response", async () => {
    expect(() => new IbkrClient({ flexToken: "", queryId: "q" })).toThrow(/required/);
    expect(() => new IbkrClient({ flexToken: "t", queryId: " " })).toThrow(/required/);

    const xml = "<FlexQueryResponse><Trades></Trades></FlexQueryResponse>";
    const custom = mock((input) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/SendRequest"))
        return text("<FlexQueryResponse><ReferenceCode>ref-1</ReferenceCode></FlexQueryResponse>");
      return text(xml);
    });
    const client = new IbkrClient(
      { flexToken: "tok en", queryId: "q&1", baseUrl: "https://flex.example///" },
      custom.fn,
    );
    await expect(client.statement()).resolves.toBe(xml);
    expect(custom.calls[0].url).toBe("https://flex.example/SendRequest?t=tok%20en&q=q%261&v=3");
    expect(custom.calls[1].url).toBe("https://flex.example/GetStatement?t=tok%20en&q=ref-1&v=3");

    const defaults = mock((input) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/SendRequest")) return text("<ReferenceCode>ref</ReferenceCode>");
      return text(xml);
    });
    const defaultClient = new IbkrClient({ flexToken: "tok", queryId: "q" }, defaults.fn);
    await defaultClient.fetchStatement();
    expect(defaults.calls[0].url).toBe(`${DEFAULT_BASE}/SendRequest?t=tok&q=q&v=3`);
  });

  it("maps SendRequest failures, refusals and missing references", async () => {
    for (const thrown of [new Error("offline"), "down"]) {
      const client = new IbkrClient({ flexToken: "tok", queryId: "q" }, (async () => {
        throw thrown;
      }) as typeof fetch);
      const error = await failure(client);
      expect(error).toMatchObject({ code: "unavailable", retryable: true });
      expect(error.message).toMatch(thrown instanceof Error ? /offline/ : /down/);
    }

    const status = new IbkrClient({ flexToken: "tok", queryId: "q" }, mock(() => text("", 500)).fn);
    expect(await failure(status)).toMatchObject({
      code: "unavailable",
      retryable: true,
    });

    const refused = new IbkrClient(
      { flexToken: "tok", queryId: "q" },
      mock(() => text("<ErrorMessage>bad token</ErrorMessage>")).fn,
    );
    const refusedError = await failure(refused);
    expect(refusedError.code).toBe("unauthorized");
    expect(refusedError.message).toMatch(/bad token/);

    const noReference = new IbkrClient(
      { flexToken: "tok", queryId: "q" },
      mock(() => text("<Other />")).fn,
    );
    expect((await failure(noReference)).message).toMatch(/no ReferenceCode/);
  });

  it("maps statement readiness, transport status and missing reports", async () => {
    const ready = new IbkrClient(
      { flexToken: "tok", queryId: "q" },
      mock(() => text("<ReferenceCode>ref</ReferenceCode>")).fn,
    );
    expect(await failure(ready, 0)).toMatchObject({ code: "not_ready", retryable: true });

    const boom = new IbkrClient(
      { flexToken: "tok", queryId: "q" },
      mock((input) =>
        new URL(String(input)).pathname.endsWith("/SendRequest")
          ? text("<ReferenceCode>ref</ReferenceCode>")
          : text("<ErrorMessage>boom</ErrorMessage>", 500),
      ).fn,
    );
    const boomError = await failure(boom);
    expect(boomError.code).toBe("bad_response");
    expect(boomError.message).toMatch(/boom/);

    const unauthorized = new IbkrClient(
      { flexToken: "tok", queryId: "q" },
      mock((input) =>
        new URL(String(input)).pathname.endsWith("/SendRequest")
          ? text("<ReferenceCode>ref</ReferenceCode>")
          : text("", 401),
      ).fn,
    );
    expect(await failure(unauthorized)).toMatchObject({
      code: "unauthorized",
      message: expect.stringMatching(/HTTP 401/),
    });

    const unavailable = new IbkrClient(
      { flexToken: "tok", queryId: "q" },
      mock((input) =>
        new URL(String(input)).pathname.endsWith("/SendRequest")
          ? text("<ReferenceCode>ref</ReferenceCode>")
          : text("", 500),
      ).fn,
    );
    const unavailableError = await failure(unavailable);
    expect(unavailableError.code).toBe("bad_response");
    expect(unavailableError.message).toMatch(/HTTP 500/);

    const notReport = new IbkrClient(
      { flexToken: "tok", queryId: "q" },
      mock((input) =>
        new URL(String(input)).pathname.endsWith("/SendRequest")
          ? text("<ReferenceCode>ref</ReferenceCode>")
          : text("<Other />", 200),
      ).fn,
    );
    const notReportError = await failure(notReport);
    expect(notReportError.code).toBe("bad_response");
    expect(notReportError.message).toMatch(/HTTP 200/);
  });
});
