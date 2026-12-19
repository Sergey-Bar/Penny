import { afterEach, describe, expect, it, vi } from "vitest";
import { getNetWorthDrivers, getOverdraft, getPivot } from "@/lib/api/v3-reports";

const answer = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

describe("v3 reports API client", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("uses the v3 report paths", async () => {
    const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => answer({}));
    fetchMock
      .mockResolvedValueOnce(answer({ months: [], rows: [] }))
      .mockResolvedValueOnce(answer({ history: [], drivers: [] }))
      .mockResolvedValueOnce(answer({ yearlyInterest: 0, monthsInOverdraft: 0, balance: null }));
    vi.stubGlobal("fetch", fetchMock);

    expect(await getPivot(6)).toEqual({ months: [], rows: [] });
    expect(await getNetWorthDrivers(12)).toEqual({ history: [], drivers: [] });
    expect(await getOverdraft()).toEqual({
      yearlyInterest: 0,
      monthsInOverdraft: 0,
      balance: null,
    });
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      "/api/v3/pivot?months=6",
      "/api/v3/reports/net-worth-drivers?months=12",
      "/api/v3/overdraft",
    ]);
  });
});
