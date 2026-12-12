import { describe, expect, it } from "vitest";
import { buildNetWorthGroupHistory } from "@/lib/net-worth-history";
import type { Asset } from "@/lib/types";

const asset = (id: number, type: Asset["type"], extra: Partial<Asset> = {}) =>
  ({ id, type, isLiability: false, source: undefined, ...extra }) as Asset;

describe("buildNetWorthGroupHistory", () => {
  it("carries each snapshot forward and splits the mix into wealth groups", () => {
    const assets = [
      asset(1, "cash", { source: "bank" }),
      asset(2, "stock"),
      asset(3, "real_estate"),
      asset(4, "vehicle"),
      asset(5, "business"),
      asset(6, "loan", { isLiability: true }),
    ];
    const snapshots = new Map([
      [1, [{ date: "2026-01-01", valueIls: 1000 }]],
      [2, [{ date: "2026-01-01", valueIls: 500 }]],
      [3, [{ date: "2026-02-01", valueIls: 2000 }]],
      [4, [{ date: "2026-01-01", valueIls: 300 }]],
      [5, [{ date: "2026-02-01", valueIls: 400 }]],
      [6, [{ date: "2026-01-01", valueIls: 700 }]],
    ]);

    expect(buildNetWorthGroupHistory(assets, snapshots)).toEqual([
      {
        date: "2026-01-01",
        bank: 1000,
        investments: 500,
        property: 0,
        vehicles: 300,
        other: 0,
        liabilities: -700,
        netWorth: 1100,
      },
      {
        date: "2026-02-01",
        bank: 1000,
        investments: 500,
        property: 2400,
        vehicles: 300,
        other: 0,
        liabilities: -700,
        netWorth: 3500,
      },
    ]);
  });

  it("ignores snapshot rows for an asset that is no longer in the workspace", () => {
    const snapshots = new Map([[99, [{ date: "2026-01-01", valueIls: 50 }]]]);
    expect(buildNetWorthGroupHistory([], snapshots)).toEqual([]);
  });
});
