import { describe, expect, it } from "vitest";
import { weightedRealReturn } from "@/lib/fi";

describe("weightedRealReturn", () => {
  it("weights each asset's fee once and ignores cash and property", () => {
    const r = weightedRealReturn(
      [
        { type: "fund", valueIls: 60_000, feeBalance: 1 },
        { type: "pension", valueIls: 40_000, feeBalance: 0.5 },
        { type: "cash", valueIls: 20_000, feeBalance: 0 },
        { type: "real_estate", valueIls: 2_000_000, feeBalance: 0 },
      ],
      0.05,
    );
    expect(r.weighted).toBe(100_000);
    expect(r.weightedFee).toBeCloseTo(0.008, 10);
    // 60% * (5% - 1%) + 40% * (5% - 0.5%) = 4.2%
    expect(r.realReturn).toBeCloseTo(0.042, 10);
  });
});
