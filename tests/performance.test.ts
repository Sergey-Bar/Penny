import { describe, expect, it } from "vitest";
import {
  benchmarkReturn,
  benchmarkSeries,
  costAttribution,
  drawdownStats,
  mwr,
  totalReturn,
  twr,
  twrSeries,
  xirr,
} from "@penny/core/performance";

describe("performance engine", () => {
  it("chains time-weighted returns without letting a deposit look like performance", () => {
    const series = twrSeries([
      { date: "2026-01-01", value: 1000 },
      { date: "2026-01-02", value: 1100 },
      { date: "2026-01-03", value: 1710, netFlow: 500 },
    ]);
    expect(series).toHaveLength(3);
    expect(series[1].periodReturn).toBeCloseTo(0.1, 10);
    // (1710 - 500) / 1100 - 1 = 10%; deposits are not returns.
    expect(series[2].periodReturn).toBeCloseTo(0.1, 10);
    expect(series[2].returnPct).toBeCloseTo(21, 10);
  });

  it("returns null for TWR when a flow has no valuation on that date", () => {
    expect(
      twr(
        [
          { date: "2026-01-01", value: 100 },
          { date: "2026-01-31", value: 110 },
        ],
        [{ date: "2026-01-15", amount: 50 }],
      ),
    ).toBeNull();
    const ok = twr(
      [
        { date: "2026-01-01", value: 100 },
        { date: "2026-01-31", value: 210 },
      ],
      [{ date: "2026-01-31", amount: 100 }],
    );
    expect(ok?.returnPct).toBeCloseTo(0.1, 10);
  });

  it("solves XIRR for a one-year 10% cash flow and supports asOf date typing", () => {
    const flows = [
      { date: "2025-01-01", amount: -1000 },
      { date: "2026-01-01", amount: 1100 },
    ];
    expect(xirr(flows)).toBeCloseTo(0.1, 6);
    expect(mwr(flows, "2026-06-01")).toBeCloseTo(0.1, 6);
    expect(xirr([{ date: "2026-01-01", amount: -1000 }])).toBeNull();
    expect(
      xirr([
        { date: "2026-01-01", amount: 1000 },
        { date: "2026-01-02", amount: 1000 },
      ]),
    ).toBeNull();
  });

  it("solves XIRR across multiple contributions", () => {
    const rate = xirr([
      { date: "2024-01-01", amount: -1000 },
      { date: "2024-07-01", amount: -1000 },
      { date: "2025-01-01", amount: 2150 },
    ]);
    expect(rate).not.toBeNull();
    expect(rate!).toBeGreaterThan(0.05);
    expect(rate!).toBeLessThan(0.2);
  });

  it("aligns a benchmark series and computes price return", () => {
    const aligned = benchmarkSeries(
      [
        { date: "2026-01-02", value: 100 },
        { date: "2026-01-03", value: 120 },
        { date: "2026-01-04", value: 110 },
      ],
      [
        { date: "2026-01-01", value: 50 },
        { date: "2026-01-03", value: 60 },
      ],
    );
    expect(aligned[0].benchmark).toBeCloseTo(100, 10);
    expect(aligned[1].benchmark).toBeCloseTo(120, 10);
    expect(aligned[2].benchmark).toBeCloseTo(120, 10);
    expect(aligned[2].portfolio).toBeCloseTo(110, 10);
    expect(
      benchmarkReturn(
        [
          { date: "2026-01-01", value: 100 },
          { date: "2026-03-01", value: 110 },
        ],
        "2026-01-01",
        "2026-03-01",
      ),
    ).toBeCloseTo(0.1, 10);
    expect(benchmarkReturn([], "2026-01-01", "2026-03-01")).toBeNull();
  });

  it("measures drawdown from the running peak", () => {
    const stats = drawdownStats([
      { date: "2026-01-01", value: 100 },
      { date: "2026-01-02", value: 120 },
      { date: "2026-01-03", value: 90 },
      { date: "2026-01-04", value: 105 },
    ]);
    expect(stats.maxDrawdown).toBeCloseTo(0.25, 10);
    expect(stats.peakDate).toBe("2026-01-02");
    expect(stats.troughDate).toBe("2026-01-03");
    expect(stats.currentDrawdown).toBeCloseTo(0.125, 10);
  });

  it("computes total return and cost attribution without counting fees twice", () => {
    expect(totalReturn({ startValue: 1000, endValue: 1200, dividends: 50, fees: 10 })).toBeCloseTo(
      0.24,
      10,
    );
    expect(totalReturn(1000, 1100)).toBeCloseTo(0.1, 10);
    const cost = costAttribution({ grossReturn: 0.08, feePct: 1, taxPct: 0.5, inflationPct: 2 });
    expect(cost.fees).toBeCloseTo(0.01, 10);
    expect(cost.netNominal).toBeCloseTo(0.065, 10);
    expect(cost.netReal).toBeCloseTo(1.065 / 1.02 - 1, 10);
    expect(cost.totalDrag).toBeCloseTo(0.08 - cost.netReal, 10);
  });
});
