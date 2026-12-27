import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  state: {
    demo: false,
    cached: undefined as { payload: string; fetchedAt: number } | undefined,
    failed: false,
    response: undefined as
      { ok: boolean; status: number; json: () => Promise<unknown> } | undefined,
    inserts: [] as unknown[][],
    markFailed: [] as string[],
  },
}));

vi.mock("server-only", () => ({}));
vi.mock("@/server/demo/mode", () => ({ isDemoMode: () => mocks.state.demo }));
vi.mock("@/server/lib/fetch-external", () => ({
  fetchExternal: async () => {
    if (!mocks.state.response) throw new Error("network");
    return mocks.state.response;
  },
}));
vi.mock("@/server/lib/fetch-backoff", () => ({
  recentlyFailed: () => mocks.state.failed,
  markFailed: (key: string) => {
    mocks.state.markFailed.push(key);
  },
}));
vi.mock("@/server/db/index", () => ({
  getDb: () => ({
    prepare: (_sql: string) => ({
      get: () => mocks.state.cached,
      run: (...params: unknown[]) => {
        mocks.state.inserts.push(params);
        return { changes: 1 };
      },
    }),
  }),
}));

import { loadDwellingIndex } from "@/server/markets/property";
import type { SqlClient } from "@penny/db";

const client = {
  get: async () => mocks.state.cached,
  query: async (_sql: string, params: unknown[]) => {
    mocks.state.inserts.push(params);
    return { rows: [], rowCount: 1 };
  },
} as unknown as SqlClient;

const points = [
  { month: "2026-01", value: 110 },
  { month: "2026-02", value: 111 },
];

beforeEach(() => {
  mocks.state.demo = false;
  mocks.state.cached = undefined;
  mocks.state.failed = false;
  mocks.state.response = undefined;
  mocks.state.inserts = [];
  mocks.state.markFailed = [];
});

describe("loadDwellingIndex", () => {
  it("returns an empty series in demo mode without touching the cache", async () => {
    mocks.state.demo = true;
    expect(await loadDwellingIndex(client)).toEqual([]);
  });

  it("returns a fresh cached series without a request", async () => {
    mocks.state.cached = { payload: JSON.stringify(points), fetchedAt: Date.now() };
    expect(await loadDwellingIndex(client)).toEqual(points);
  });

  it("falls back to a stale cache while the source is backed off", async () => {
    mocks.state.cached = { payload: JSON.stringify(points), fetchedAt: 0 };
    mocks.state.failed = true;
    expect(await loadDwellingIndex(client)).toEqual(points);
  });

  it("returns empty when backed off and nothing is cached", async () => {
    mocks.state.failed = true;
    expect(await loadDwellingIndex(client)).toEqual([]);
  });

  it("parses a successful response, drops zero values and caches the series", async () => {
    mocks.state.response = {
      ok: true,
      status: 200,
      json: async () => ({
        month: [
          {
            date: [
              { year: 2026, month: 1, currBase: { value: 110 } },
              { year: 2026, month: 2, currBase: { value: 0 } },
              { year: 2026, month: 3, currBase: { value: 112 } },
            ],
          },
        ],
      }),
    };
    expect(await loadDwellingIndex(client)).toEqual([
      { month: "2026-01", value: 110 },
      { month: "2026-03", value: 112 },
    ]);
    expect(mocks.state.inserts).toHaveLength(1);
  });

  it("marks a non-OK response failed and returns a stale cache", async () => {
    mocks.state.cached = { payload: JSON.stringify(points), fetchedAt: 0 };
    mocks.state.response = { ok: false, status: 503, json: async () => ({}) };
    expect(await loadDwellingIndex(client)).toEqual(points);
    expect(mocks.state.markFailed).toEqual(["cbs-dwelling"]);
  });

  it("marks an empty series failed and returns empty without a cache", async () => {
    mocks.state.response = { ok: true, status: 200, json: async () => ({ month: [] }) };
    expect(await loadDwellingIndex(client)).toEqual([]);
    expect(mocks.state.markFailed).toEqual(["cbs-dwelling"]);
  });

  it("marks a malformed body failed and returns a stale cache", async () => {
    mocks.state.cached = { payload: JSON.stringify(points), fetchedAt: 0 };
    mocks.state.response = {
      ok: true,
      status: 200,
      json: async () => {
        throw new Error("bad json");
      },
    };
    expect(await loadDwellingIndex(client)).toEqual(points);
    expect(mocks.state.markFailed).toEqual(["cbs-dwelling"]);
  });
});

describe("indexRevaluation", () => {
  it("revalues by the index change from the purchase month", async () => {
    const { indexRevaluation } = await import("@/lib/property");
    const result = indexRevaluation(1_000_000, "2025-06", [
      { month: "2025-06", value: 100 },
      { month: "2026-06", value: 110 },
    ]);
    expect(result).toMatchObject({ value: 1_100_000, indexMonth: "2026-06" });
  });

  it("rejects impossible months and non-positive index values", async () => {
    const { indexRevaluation } = await import("@/lib/property");
    const series = [
      { month: "2025-06", value: 100 },
      { month: "2026-06", value: 110 },
    ];
    expect(indexRevaluation(1_000_000, "2026-13", series)).toBeNull();
    expect(
      indexRevaluation(1_000_000, "2025-06", [
        { month: "2025-06", value: 0 },
        { month: "2026-06", value: 110 },
      ]),
    ).toBeNull();
    expect(
      indexRevaluation(1_000_000, "2025-06", [
        { month: "2026-13", value: 110 },
        { month: "2025-06", value: 100 },
        { month: "2026-06", value: 0 },
      ]),
    ).toBeNull();
  });
});
