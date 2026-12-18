import { afterEach, describe, expect, it, vi } from "vitest";
import { getCurrencies } from "@/lib/api/v3-currencies";

describe("v3 currencies API client", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("reads the v3 currency summary", async () => {
    const payload = {
      base: "ILS",
      baseRate: 1,
      baseAsOf: "2026-02-20",
      currencies: [
        {
          currency: "USD",
          transactions: 2,
          assets: 0,
          rate: 3.7,
          asOf: "2026-02-19",
          change30d: 0.01,
        },
      ],
    };
    const fetchMock = vi.fn(
      async (_url: string, _init?: RequestInit) =>
        new Response(JSON.stringify(payload), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    expect(await getCurrencies()).toEqual(payload);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/v3/currencies");
  });
});
