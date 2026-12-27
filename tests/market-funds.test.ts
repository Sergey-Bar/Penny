import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  fetchExternal: vi.fn(),
  markFailed: vi.fn(),
  recentlyFailed: vi.fn(),
  db: {
    cached: undefined as { payload: string; fetchedAt: number } | undefined,
    writes: [] as unknown[][],
  },
}));

vi.mock("server-only", () => ({}));
vi.mock("@/server/lib/fetch-external", () => ({ fetchExternal: mocks.fetchExternal }));
vi.mock("@/server/lib/fetch-backoff", () => ({
  markFailed: mocks.markFailed,
  recentlyFailed: mocks.recentlyFailed,
}));
vi.mock("@/server/db/index", () => ({
  getDb: () => ({
    prepare: () => ({
      get: () => mocks.db.cached,
      run: (...args: unknown[]) => {
        mocks.db.writes.push(args);
      },
    }),
  }),
}));

import { loadFunds } from "@/server/markets/funds";
import type { SqlClient } from "@penny/db";

const client = {
  get: async () => mocks.db.cached,
  query: async (_sql: string, params: unknown[]) => {
    mocks.db.writes.push(params);
    return { rows: [], rowCount: 1 };
  },
} as unknown as SqlClient;

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
const latest = { success: true, result: { records: [{ REPORT_PERIOD: 202609 }] } };
const rows = {
  success: true,
  result: {
    records: [
      {
        FUND_ID: 7,
        FUND_NAME: "  Growth  ",
        MANAGING_CORPORATION: "Company",
        FUND_CLASSIFICATION: "Gemel",
        SPECIALIZATION: null,
        REPORT_PERIOD: 202609,
        AVG_ANNUAL_MANAGEMENT_FEE: 0.5,
        AVG_DEPOSIT_FEE: null,
        YEAR_TO_DATE_YIELD: 4.2,
        AVG_ANNUAL_YIELD_TRAILING_3YRS: "ignored",
        AVG_ANNUAL_YIELD_TRAILING_5YRS: 6,
        SHARPE_RATIO: 1.2,
        TOTAL_ASSETS: 1000,
      },
      { FUND_ID: 0, FUND_NAME: "no id" },
      { FUND_ID: 8, FUND_NAME: "  " },
    ],
  },
};

beforeEach(() => {
  mocks.fetchExternal.mockReset();
  mocks.markFailed.mockReset();
  mocks.recentlyFailed.mockReset().mockReturnValue(false);
  mocks.db.cached = undefined;
  mocks.db.writes = [];
});

describe("server fund catalog", () => {
  it("returns a cache younger than a day without asking the network", async () => {
    mocks.db.cached = { payload: JSON.stringify([{ id: 1 }]), fetchedAt: Date.now() };
    expect(await loadFunds(client, "gemel")).toEqual([{ id: 1 }]);
    expect(mocks.fetchExternal).not.toHaveBeenCalled();
  });

  it("uses the stale cache while the source is backing off", async () => {
    mocks.recentlyFailed.mockReturnValue(true);
    mocks.db.cached = { payload: JSON.stringify([{ id: 2 }]), fetchedAt: 0 };
    expect(await loadFunds(client, "pension")).toEqual([{ id: 2 }]);
    expect(mocks.fetchExternal).not.toHaveBeenCalled();
  });

  it("returns an empty list while backing off with no cache", async () => {
    mocks.recentlyFailed.mockReturnValue(true);
    expect(await loadFunds(client, "gemel")).toEqual([]);
  });

  it("fetches the latest period, maps rows, filters invalid ones and caches the result", async () => {
    mocks.fetchExternal.mockResolvedValueOnce(json(latest)).mockResolvedValueOnce(json(rows));
    const funds = await loadFunds(client, "gemel");
    expect(funds).toEqual([
      {
        id: 7,
        source: "gemel",
        name: "Growth",
        company: "Company",
        classification: "Gemel",
        specialization: null,
        period: 202609,
        feeBalance: 0.5,
        feeDeposit: null,
        ytd: 4.2,
        avg3y: null,
        avg5y: 6,
        sharpe: 1.2,
        totalAssets: 1000,
      },
    ]);
    expect(mocks.fetchExternal).toHaveBeenCalledTimes(2);
    expect(mocks.db.writes[0][0]).toBe("gemel");
    expect(JSON.parse(String(mocks.db.writes[0][1]))).toHaveLength(1);
  });

  it("pages past a full page instead of silently truncating at the limit", async () => {
    const fund = (id: number) => ({ FUND_ID: id, FUND_NAME: `Fund ${id}` });
    mocks.fetchExternal
      .mockResolvedValueOnce(json(latest))
      .mockResolvedValueOnce(json({ success: true, result: { total: 2, records: [fund(1)] } }))
      .mockResolvedValueOnce(json({ success: true, result: { total: 2, records: [fund(2)] } }));
    const funds = await loadFunds(client, "gemel");
    expect(funds.map((f) => f.id)).toEqual([1, 2]);
    expect(mocks.fetchExternal).toHaveBeenCalledTimes(3);
    expect(String(mocks.fetchExternal.mock.calls[2][0])).toContain("offset=1");
  });

  it("marks a failed HTTP response and falls back to the cache", async () => {
    mocks.db.cached = { payload: JSON.stringify([{ id: 3 }]), fetchedAt: 0 };
    mocks.fetchExternal.mockResolvedValueOnce(new Response("no", { status: 503 }));
    expect(await loadFunds(client, "gemel")).toEqual([{ id: 3 }]);
    expect(mocks.markFailed).toHaveBeenCalledWith("funds:gemel");
  });

  it("marks a rejected success flag and returns an empty list without a cache", async () => {
    mocks.fetchExternal.mockResolvedValueOnce(json({ success: false, result: { records: [] } }));
    expect(await loadFunds(client, "pension")).toEqual([]);
    expect(mocks.markFailed).toHaveBeenCalledWith("funds:pension");
  });

  it("marks a network rejection", async () => {
    mocks.fetchExternal.mockRejectedValueOnce(new Error("offline"));
    expect(await loadFunds(client, "gemel")).toEqual([]);
    expect(mocks.markFailed).toHaveBeenCalledWith("funds:gemel");
  });
});
