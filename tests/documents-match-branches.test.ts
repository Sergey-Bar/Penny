import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  state: {
    rows: [] as { id: number; date: string; description: string; amount: number }[],
    params: [] as unknown[],
    sql: "",
  },
}));

vi.mock("server-only", () => ({}));
vi.mock("@/server/db", () => ({
  getDb: () => ({
    prepare: (sql: string) => ({
      all: (...params: unknown[]) => {
        mocks.state.sql = sql;
        mocks.state.params = params;
        return mocks.state.rows;
      },
    }),
  }),
}));

import { matchReceipt } from "@/server/documents/match";

const receipt = { merchant: "Cafe", date: "2026-11-04", amount: 100 };

beforeEach(() => {
  mocks.state.rows = [];
  mocks.state.params = [];
  mocks.state.sql = "";
});

describe("matchReceipt guards", () => {
  it("rejects an unparseable receipt date without querying", () => {
    expect(matchReceipt(1, { ...receipt, date: "not-a-date" })).toBeNull();
    expect(matchReceipt(1, { ...receipt, date: "2026-02-30" })).toBeNull();
  });

  it("rejects a zero and a negative amount", () => {
    expect(matchReceipt(1, { ...receipt, amount: 0 })).toBeNull();
    expect(matchReceipt(1, { ...receipt, amount: -5 })).toBeNull();
    expect(matchReceipt(1, { ...receipt, amount: true as unknown as number })).toBeNull();
    expect(matchReceipt(1, { ...receipt, merchant: undefined as unknown as string })).toBeNull();
  });

  it("returns null when no candidate rows exist", () => {
    expect(matchReceipt(1, receipt)).toBeNull();
  });

  it("queries the exact amount tolerance and three-day window", () => {
    matchReceipt(7, receipt);
    expect(mocks.state.sql).toContain("workspace_id = ?");
    expect(mocks.state.params).toEqual([7, 98, 102, "2026-11-01", "2026-11-07"]);
  });
});

describe("merchant scoring edge cases", () => {
  it("scores zero when the receipt has no usable tokens", () => {
    mocks.state.rows = [{ id: 1, date: "2026-11-04", description: "Cafe", amount: 100 }];
    expect(matchReceipt(1, { ...receipt, merchant: "A" })).toBeNull();
  });

  it("scores zero when the transaction has no usable tokens", () => {
    mocks.state.rows = [{ id: 1, date: "2026-11-04", description: "!!", amount: 100 }];
    expect(matchReceipt(1, receipt)).toBeNull();
  });

  it("skips a perfect amount and date when the merchant is unrelated", () => {
    mocks.state.rows = [{ id: 1, date: "2026-11-04", description: "Supermarket", amount: 100 }];
    expect(matchReceipt(1, receipt)).toBeNull();
  });

  it("matches shared words regardless of case and punctuation", () => {
    mocks.state.rows = [
      {
        id: 1,
        date: "2026-11-04T00:00:00Z",
        description: "CAFE-TEL AVIV",
        amount: 100,
      },
    ];
    const candidate = matchReceipt(1, { ...receipt, merchant: "cafe tel aviv" });
    expect(candidate).toMatchObject({ transactionId: 1, amount: 100, date: "2026-11-04" });
    expect(candidate?.score).toBe(1);
  });
});

describe("candidate ranking", () => {
  it("skips low scores and keeps the best of several candidates", () => {
    mocks.state.rows = [
      { id: 1, date: "2020-01-01", description: "Other", amount: 10_000 },
      { id: 2, date: "2026-11-04", description: "Cafe", amount: 90 },
      { id: 3, date: "2026-11-04", description: "Cafe", amount: 100 },
      { id: 4, date: "2026-11-04", description: "Cafe", amount: 80 },
    ];
    const candidate = matchReceipt(1, receipt);
    expect(candidate).toMatchObject({ transactionId: 3, amount: 100, score: 1 });
  });

  it("keeps the first candidate when a later one scores lower", () => {
    mocks.state.rows = [
      { id: 1, date: "2026-11-04", description: "Cafe", amount: 99 },
      { id: 2, date: "2026-11-04", description: "Cafe", amount: 97 },
    ];
    expect(matchReceipt(1, receipt)).toMatchObject({ transactionId: 1 });
  });

  it("prefers the truly best candidate when both round to a perfect score", () => {
    mocks.state.rows = [
      { id: 1, date: "2026-11-04", description: "Cafe", amount: 99.65 },
      { id: 2, date: "2026-11-04", description: "Cafe", amount: 100 },
    ];
    expect(matchReceipt(1, receipt)).toMatchObject({ transactionId: 2, score: 1 });
  });

  it("clamps amount and date penalties at one", () => {
    mocks.state.rows = [
      { id: 1, date: "2020-01-01", description: "Cafe", amount: 100_000 },
      { id: 2, date: "2026-11-04", description: "Cafe", amount: 100 },
    ];
    expect(matchReceipt(1, receipt)).toMatchObject({ transactionId: 2 });
  });
});
