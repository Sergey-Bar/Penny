import { describe, expect, it } from "vitest";
import { fiNumber, yearsToTarget, yearsToTargetWithEvents } from "@/lib/fi";

describe("fiNumber", () => {
  it("is spending over the withdrawal rate", () => {
    expect(fiNumber(120_000, 0.04)).toBe(3_000_000);
    expect(fiNumber(102_000, 0.03)).toBeCloseTo(3_400_000);
  });
});

describe("yearsToTarget", () => {
  it("matches HaExolidit's example: save 80% of 10k at 5% and 4% withdrawal", () => {
    const years = yearsToTarget(0, 8_000, 0.05, fiNumber(24_000, 0.04))!;
    expect(years).toBeGreaterThan(5.3);
    expect(years).toBeLessThan(5.8);
  });

  it("handles already-there and never", () => {
    expect(yearsToTarget(1_000, 0, 0.05, 500)).toBe(0);
    expect(yearsToTarget(0, 0, 0, 1)).toBeNull();
  });
});

describe("yearsToTargetWithEvents", () => {
  it("raises the FI target when a life event adds ongoing spending", () => {
    const base = yearsToTargetWithEvents(0, 10_000, 0, 1_000_000, [], 2026)!;
    const withChild = yearsToTargetWithEvents(
      0,
      10_000,
      0,
      1_000_000,
      [{ year: 2026, amount: 0, monthlyChange: 1_000 }],
      2026,
    )!;
    // 1,000/mo more spending at a 4% withdrawal rate adds 300,000 to the target too.
    expect(withChild).toBeGreaterThan(base + 1);
  });

  it("accepts an explicit target change", () => {
    const base = yearsToTargetWithEvents(0, 10_000, 0, 1_000_000, [], 2026)!;
    const withHome = yearsToTargetWithEvents(
      0,
      10_000,
      0,
      1_000_000,
      [{ year: 2027, amount: -200_000, monthlyChange: 0, targetChange: 250_000 }],
      2026,
    )!;
    expect(withHome).toBeGreaterThan(base + 0.5);
  });
});
