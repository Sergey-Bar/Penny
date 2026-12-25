import { beforeEach, describe, expect, it, vi } from "vitest";
import { companionSnapshotSchema } from "@penny/contracts";

const getTodaySummary = vi.fn();
const countTransactionsNeedingReview = vi.fn();

vi.mock("../packages/db/src/repositories/core", () => ({
  getTodaySummary,
  countTransactionsNeedingReview,
}));

const { companionRevision, getCompanionSnapshot } =
  await import("../packages/db/src/companion/snapshot");

function fakeClient(rows: Record<string, unknown>) {
  const tx = {
    get: vi.fn(async (sql: string) => {
      if (sql.includes("sync_runs")) return rows.sync;
      if (sql.includes("price_alerts")) return rows.price;
      return undefined;
    }),
    query: vi.fn(async () => ({ rows: [], rowCount: 0 })),
    transaction: vi.fn(async (fn: (client: typeof tx) => Promise<unknown>) => fn(tx)),
  };
  return tx as never;
}

describe("companion snapshot service", () => {
  beforeEach(() => {
    getTodaySummary.mockReset();
    countTransactionsNeedingReview.mockReset();
    getTodaySummary.mockResolvedValue({
      asOf: "2026-12-22",
      accounts: [
        { id: 1, label: "Leumi", kind: "bank", currency: "ILS", balance: "1", asOf: null },
      ],
      month: {
        from: "2026-12-01",
        to: "2026-12-22",
        income: "18000.00",
        expense: "9200.25",
        net: "8799.75",
      },
      netWorth: "125000.50",
      netWorthByCurrency: { USD: "3200.00", ILS: "125000.50" },
      budgetsTotal: "11000.00",
      goals: { target: "60000.00", saved: "22000.00", count: 3 },
    });
    countTransactionsNeedingReview.mockResolvedValue(2);
  });

  it("returns only aggregate fields and the closed schema passes", async () => {
    const snapshot = await getCompanionSnapshot(
      fakeClient({
        sync: {
          last_success: "2026-12-22T08:55:00.000Z",
          running: "0",
          latest_status: "completed",
        },
        price: { n: "1" },
      }),
      "1",
      { from: "2026-12-01", to: "2026-12-22", now: new Date("2026-12-22T09:00:00.000Z") },
    );
    expect(companionSnapshotSchema.safeParse(snapshot).success).toBe(true);
    expect(snapshot.sync).toEqual({
      state: "ok",
      lastSuccessAt: "2026-12-22T08:55:00.000Z",
    });
    expect(snapshot.currencyView).toEqual({
      baseCurrency: "ILS",
      netWorth: { amount: "125000.50", currency: "ILS" },
      byCurrency: [
        { amount: "125000.50", currency: "ILS" },
        { amount: "3200.00", currency: "USD" },
      ],
    });
    expect(snapshot.month.budget).toEqual({ total: "11000.00", remaining: "1799.75" });
    expect(snapshot.goals).toEqual({ count: 3, saved: "22000.00", target: "60000.00" });
    expect(snapshot.alerts.byKind.price).toBe(1);
    expect(snapshot.alerts.byKind.other).toBe(2);
    expect(snapshot.alerts.bySeverity.warning).toBe(3);
    const json = JSON.stringify(snapshot);
    expect(json).not.toContain("Leumi");
    expect(json).not.toMatch(/label|accountNumber|merchant|description/);
  });

  it("omits the budget when the household has no budget lines", async () => {
    getTodaySummary.mockResolvedValue({
      asOf: "2026-12-22",
      accounts: [],
      month: { from: "2026-12-01", to: "2026-12-22", income: "0", expense: "0", net: "0" },
      netWorth: "0",
      netWorthByCurrency: { ILS: "0" },
      budgetsTotal: "0",
      goals: { target: "0", saved: "0", count: 0 },
    });
    const snapshot = await getCompanionSnapshot(
      fakeClient({
        sync: { last_success: null, running: "1", latest_status: "running" },
        price: { n: "0" },
      }),
      "1",
      { from: "2026-12-01", to: "2026-12-22" },
    );
    expect(snapshot.month.budget).toBeNull();
    expect(snapshot.sync).toEqual({ state: "syncing", lastSuccessAt: null });
  });

  it("maps never/error sync states and keeps revision stable across generatedAt", async () => {
    const never = await getCompanionSnapshot(
      fakeClient({
        sync: { last_success: null, running: "0", latest_status: null },
        price: { n: "0" },
      }),
      "1",
      { from: "2026-12-01", to: "2026-12-22", now: new Date("2026-12-22T09:00:00.000Z") },
    );
    expect(never.sync.state).toBe("never");
    const failed = await getCompanionSnapshot(
      fakeClient({
        sync: { last_success: "2026-12-21T08:00:00.000Z", running: "0", latest_status: "failed" },
        price: { n: "0" },
      }),
      "1",
      { from: "2026-12-01", to: "2026-12-22", now: new Date("2026-12-22T10:00:00.000Z") },
    );
    expect(failed.sync.state).toBe("error");
    const later = { ...failed, generatedAt: "2026-12-22T11:00:00.000Z" };
    expect(companionRevision(later)).toBe(failed.revision);
  });

  it("rejects an invalid date range", async () => {
    await expect(
      getCompanionSnapshot(fakeClient({}), "1", { from: "2026-12-22", to: "2026-12-01" }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      getCompanionSnapshot(fakeClient({}), "1", { from: "2026-02-30", to: "2026-03-01" }),
    ).rejects.toMatchObject({ status: 400 });
  });
});
