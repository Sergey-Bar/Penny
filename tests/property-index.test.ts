import { describe, expect, it } from "vitest";
import { indexRevaluation } from "@/lib/property";

describe("indexRevaluation", () => {
  it("revalues by the index change from the purchase month", () => {
    const result = indexRevaluation(1_000_000, "2025-06", [
      { month: "2025-06", value: 100 },
      { month: "2026-06", value: 110 },
    ]);
    expect(result).toMatchObject({ value: 1_100_000, indexMonth: "2026-06" });
  });

  it("rejects impossible months and non-positive index values", () => {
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
