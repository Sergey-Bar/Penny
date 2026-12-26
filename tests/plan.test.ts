import { describe, expect, it } from "vitest";
import {
  debtPayoff,
  defaultHomeStyle,
  feeCost,
  goalMonthly,
  keepHomeStyle,
  parsePlan,
  projectBalance,
} from "@/lib/plan";

describe("fees", () => {
  it("grows a balance without fees at the gross return", () => {
    expect(projectBalance(100_000, 0, 10, 0.05, 0, 0)).toBeCloseTo(100_000 * 1.05 ** 10, -1);
  });

  it("keeps non-finite and extreme negative inputs finite", () => {
    expect(projectBalance(100_000, 0, 1, -1.5, 0, 0)).toBe(0);
    expect(
      projectBalance(Number.NaN, Number.NaN, Number.NaN, Number.NaN, Number.NaN, Number.NaN),
    ).toBe(0);
  });

  it("costs money when fees are above the benchmark, nothing when below", () => {
    const high = feeCost("pension", 300_000, 3_000, 30, 3, 0.5)!;
    expect(high.cost).toBeGreaterThan(100_000);
    expect(feeCost("pension", 300_000, 3_000, 30, 0.5, 0.1)!.cost).toBe(0);
    expect(feeCost("stock", 1, 1, 1, 1, 1)).toBeNull();
    expect(feeCost("pension", 300_000, 3_000, Number.POSITIVE_INFINITY, 3, 0.5)).toBeNull();
  });
});

describe("debtPayoff", () => {
  it("pays a 0% loan in balance / payment months", () => {
    expect(debtPayoff(12_000, 0, 1_000)).toEqual({ months: 12, interest: 0 });
  });

  it("charges interest and flags payments that never clear it", () => {
    const r = debtPayoff(100_000, 6, 2_000)!;
    expect(r.months).toBeGreaterThan(55);
    expect(r.interest).toBeGreaterThan(10_000);
    expect(debtPayoff(100_000, 12, 1_000)).toBeNull();
    expect(debtPayoff(100_000, Number.NaN, 1_000)).toBeNull();
    expect(debtPayoff(100_000, 6, Number.NaN)).toBeNull();
  });
});

describe("goalMonthly", () => {
  it("spreads the gap over the months left", () => {
    expect(goalMonthly(120_000, 0, "2027-11", new Date(2026, 10, 5))).toBe(10_000);
    expect(goalMonthly(100, 200, "2027-01", new Date(2026, 10, 5))).toBe(0);
  });
});

describe("parsePlan", () => {
  it("keeps good values and drops bad ones", () => {
    const p = parsePlan({
      monthStartDay: 10,
      birthYear: "1988",
      emergencyMonths: 99,
      allocation: { equity: 80 },
      taxDone: { study_fund: 2026, "<bad>": 1 },
    });
    expect(p).toMatchObject({
      monthStartDay: 10,
      birthYear: 1988,
      emergencyMonths: 6,
      taxDone: { study_fund: 2026 },
    });
    expect(p.allocation).toEqual({ equity: 80, bonds: 20, cash: 10 });
  });

  it("does not coerce booleans or whitespace into plan numbers", () => {
    const p = parsePlan({
      monthStartDay: true,
      emergencyMonths: true,
      allocation: { equity: true, bonds: " ", cash: "50" },
      events: [{ name: "x", year: true, amount: true, monthlyChange: " " }],
      checkin: { streak: true },
    });
    expect(p.monthStartDay).toBe(1);
    expect(p.emergencyMonths).toBe(6);
    expect(p.allocation).toEqual({ equity: 70, bonds: 20, cash: 50 });
    expect(p.events[0]).toMatchObject({ amount: 0, monthlyChange: 0 });
    expect(p.events[0].year).toBeGreaterThan(2000);
    expect(p.checkin.streak).toBe(0);
  });

  it("does not coerce hex or exponent strings into plan numbers", () => {
    const p = parsePlan({
      monthStartDay: "0x10",
      emergencyMonths: "1e1",
      allocation: { equity: "0x10", bonds: "1e2", cash: "50" },
      events: [{ name: "x", year: "0x7e8", amount: "1e3", monthlyChange: "1_000" }],
      budgetSchedule: { kind: "monthly", anchorDay: "0x10" },
    });
    expect(p.monthStartDay).toBe(1);
    expect(p.emergencyMonths).toBe(6);
    expect(p.allocation).toEqual({ equity: 70, bonds: 20, cash: 50 });
    expect(p.events[0]).toMatchObject({ amount: 0, monthlyChange: 0 });
    expect(p.events[0].year).toBe(new Date().getFullYear());
    expect(p.budgetSchedule.anchorDay).toBe(1);
  });
});

describe("plan view defaults", () => {
  it("defaults wheel paging and simple mode off", () => {
    expect(parsePlan({})).toMatchObject({
      simpleMode: false,
      wheelPaging: false,
      checkin: { lastWeek: null, streak: 0 },
    });
    expect(parsePlan({ checkin: { lastWeek: "2026-W01" } }).checkin.lastWeek).toBe("2026-W01");
    expect(parsePlan({ checkin: { lastWeek: "2026-W53" } }).checkin.lastWeek).toBe("2026-W53");
    expect(parsePlan({ checkin: { lastWeek: "2026-W00" } }).checkin.lastWeek).toBeNull();
    expect(parsePlan({ checkin: { lastWeek: "2026-W99" } }).checkin.lastWeek).toBeNull();
  });
});

describe("homeStyle", () => {
  it("parses a valid style and falls back to companion", () => {
    expect(parsePlan({ homeStyle: "classic" }).homeStyle).toBe("classic");
    expect(parsePlan({ homeStyle: "x" }).homeStyle).toBe("companion");
  });
  it("defaults existing users to classic, new ones to companion", () => {
    expect(defaultHomeStyle(true, false)).toBe("classic");
    expect(defaultHomeStyle(false, true)).toBe("classic");
    expect(defaultHomeStyle(false, false)).toBe("companion");
  });
});

describe("keepHomeStyle", () => {
  it("keeps the stored style unless the client sends a valid one", () => {
    expect(keepHomeStyle({}, "classic")).toBe("classic");
    expect(keepHomeStyle({ homeStyle: "x" }, "classic")).toBe("classic");
    expect(keepHomeStyle(null, "classic")).toBe("classic");
    expect(keepHomeStyle({ homeStyle: "companion" }, "classic")).toBe("companion");
  });
});
