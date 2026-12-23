import { describe, it, expect } from "vitest";
import {
  budgetMonthByKey,
  budgetMonthRange,
  budgetPeriodRange,
  budgetSchedulePeriod,
  calendarMonthRange,
  normalizeBudgetSchedule,
  carryAmount,
  daysLeft,
  effectiveBudget,
  elapsedPercent,
  isISODate,
  isRolloverRule,
  resolvePeriod,
  shiftBudgetMonthKey,
} from "@/lib/finance-period";

describe("budgetMonthRange", () => {
  it("uses the previous period before the start day and the current one on it", () => {
    expect(budgetMonthRange(10, "2026-11-05")).toEqual({
      key: "2026-10",
      from: "2026-10-10",
      to: "2026-11-09",
    });
    expect(budgetMonthRange(10, "2026-11-10")).toEqual({
      key: "2026-11",
      from: "2026-11-10",
      to: "2026-12-09",
    });
  });

  it("walks across years in both directions", () => {
    expect(budgetMonthRange(10, "2026-12-15")).toEqual({
      key: "2026-12",
      from: "2026-12-10",
      to: "2027-01-09",
    });
    expect(budgetMonthRange(10, "2026-11-15", -1).key).toBe("2026-10");
    // January 5 still belongs to the December period, so one step back is November.
    expect(budgetMonthRange(10, "2026-01-05").key).toBe("2025-12");
    expect(budgetMonthRange(10, "2026-01-05", -1).key).toBe("2025-11");
  });

  it("ignores a start day that no month has", () => {
    expect(budgetMonthRange(0, "2026-11-01").from).toBe("2026-11-01");
    expect(budgetMonthByKey(31, "2026-02").from).toBe("2026-02-28");
    expect(budgetMonthByKey(31, "2026-02").to).toBe("2026-03-27");
  });
});

describe("budgetMonthByKey", () => {
  it("returns the period that starts in that calendar month", () => {
    expect(budgetMonthByKey(10, "2026-02")).toEqual({
      key: "2026-02",
      from: "2026-02-10",
      to: "2026-03-09",
    });
    expect(budgetMonthByKey(10, "2026-12").to).toBe("2027-01-09");
  });
});

describe("shiftBudgetMonthKey", () => {
  it("shifts month keys without drifting", () => {
    expect(shiftBudgetMonthKey("2026-01", -1)).toBe("2025-12");
    expect(shiftBudgetMonthKey("2026-12", 1)).toBe("2027-01");
    expect(shiftBudgetMonthKey("2026-11", -26)).toBe("2024-09");
  });
});

describe("elapsedPercent and daysLeft", () => {
  it("counts the period by its own dates", () => {
    expect(elapsedPercent("2026-10-09", "2026-10-10", "2026-11-09")).toBe(0);
    expect(elapsedPercent("2026-11-09", "2026-10-10", "2026-11-09")).toBe(100);
    expect(elapsedPercent("2026-10-19", "2026-10-10", "2026-11-09")).toBeCloseTo(
      (10 / 31) * 100,
      5,
    );
    expect(daysLeft("2026-11-05", "2026-11-09")).toBe(5);
    expect(daysLeft("2026-11-12", "2026-11-09")).toBe(0);
  });
});

describe("carryAmount", () => {
  it("follows the rule and never carries more than one period's budget", () => {
    expect(carryAmount("none", 600, 1000)).toBe(0);
    expect(carryAmount("positive", 600, 1000)).toBe(600);
    expect(carryAmount("positive", -300, 1000)).toBe(0);
    expect(carryAmount("negative", -300, 1000)).toBe(-300);
    expect(carryAmount("negative", 300, 1000)).toBe(0);
    expect(carryAmount("both", -300, 1000)).toBe(-300);
    expect(carryAmount("both", 5000, 1000)).toBe(1000);
    expect(carryAmount("both", -5000, 1000)).toBe(-1000);
    expect(carryAmount("both", 300, 0)).toBe(0);
  });

  it("rejects unknown rules", () => {
    expect(isRolloverRule("both")).toBe(true);
    expect(isRolloverRule("sometimes")).toBe(false);
    expect(isRolloverRule(null)).toBe(false);
  });
});

describe("effectiveBudget", () => {
  it("adds base, carry-in and moves and never goes below zero", () => {
    expect(effectiveBudget(1000, 600)).toBe(1600);
    expect(effectiveBudget(1000, 0, -200)).toBe(800);
    expect(effectiveBudget(100, 0, -200)).toBe(0);
    expect(effectiveBudget(99.99, 0.01)).toBe(100);
  });
});

describe("calendarMonthRange", () => {
  it("returns the calendar month containing the day", () => {
    expect(calendarMonthRange("2026-12-03")).toEqual({
      key: "2026-12",
      from: "2026-12-01",
      to: "2026-12-31",
    });
    expect(calendarMonthRange("2024-02-10")).toEqual({
      key: "2024-02",
      from: "2024-02-01",
      to: "2024-02-29",
    });
  });
});

describe("budgetPeriodRange", () => {
  it("accepts a day or a month key and follows the workspace start day", () => {
    expect(budgetPeriodRange(10, "2026-12-03")).toEqual({
      key: "2026-11",
      from: "2026-11-10",
      to: "2026-12-09",
    });
    expect(budgetPeriodRange(10, "2026-12-10")).toEqual({
      key: "2026-12",
      from: "2026-12-10",
      to: "2027-01-09",
    });
    expect(budgetPeriodRange(10, "2026-12")).toEqual({
      key: "2026-12",
      from: "2026-12-10",
      to: "2027-01-09",
    });
  });
});

describe("resolvePeriod", () => {
  it("honours explicit calendar dates and sorts a reversed range", () => {
    expect(resolvePeriod({ from: "2026-12-01", to: "2026-12-31" })).toMatchObject({
      from: "2026-12-01",
      to: "2026-12-31",
      basis: "calendar",
      key: "2026-12",
      label: "December",
    });
    expect(resolvePeriod({ from: "2026-12-31", to: "2026-12-01" }).from).toBe("2026-12-01");
  });

  it("fills the missing side of a one-ended range from the calendar month", () => {
    expect(resolvePeriod({ from: "2026-12-03" })).toMatchObject({
      from: "2026-12-03",
      to: "2026-12-31",
    });
    expect(resolvePeriod({ to: "2026-12-03" })).toMatchObject({
      from: "2026-12-01",
      to: "2026-12-03",
    });
  });

  it("falls back to the calendar month for missing or invalid dates", () => {
    expect(resolvePeriod({ now: "2026-12-06" })).toMatchObject({
      from: "2026-12-01",
      to: "2026-12-31",
      basis: "calendar",
    });
    expect(resolvePeriod({ from: "zzz", to: "2026-02-30", now: "2026-12-06" })).toMatchObject({
      from: "2026-12-01",
      to: "2026-12-31",
    });
  });

  it("labels a cross-month range and only uses the budget period when asked", () => {
    expect(resolvePeriod({ from: "2026-12-15", to: "2027-01-10" }).label).toBe(
      "December - January",
    );
    expect(
      resolvePeriod({
        from: "2026-12-03",
        basis: "budget",
        monthStartDay: 10,
      }),
    ).toMatchObject({
      from: "2026-11-10",
      to: "2026-12-09",
      basis: "budget",
      key: "2026-11",
      label: "November",
    });
    expect(
      resolvePeriod({
        to: "2026-11-05",
        basis: "budget",
        monthStartDay: 10,
        now: "2026-12-06",
      }),
    ).toMatchObject({
      from: "2026-10-10",
      to: "2026-11-09",
      basis: "budget",
      key: "2026-10",
    });
  });

  it("validates real dates only", () => {
    expect(isISODate("2026-02-28")).toBe(true);
    expect(isISODate("2026-02-29")).toBe(false);
    expect(isISODate("2024-02-29")).toBe(true);
    expect(isISODate("2026-2-1")).toBe(false);
  });
});

describe("budgetSchedulePeriod semi-monthly", () => {
  const schedule = (anchorDay: number) =>
    normalizeBudgetSchedule({ kind: "semimonthly", anchorDay }, 1);

  it("aligns both halves to an anchor in the middle of the month", () => {
    const s = schedule(15);
    expect(budgetSchedulePeriod(s, "2026-05-10")).toEqual({
      key: "S:2026-04-B",
      from: "2026-04-29",
      to: "2026-05-14",
    });
    expect(budgetSchedulePeriod(s, "2026-05-15")).toEqual({
      key: "S:2026-05-A",
      from: "2026-05-15",
      to: "2026-05-28",
    });
    expect(budgetSchedulePeriod(s, "2026-05-29")).toEqual({
      key: "S:2026-05-B",
      from: "2026-05-29",
      to: "2026-06-14",
    });
  });

  it("covers short months and lets the first half spill into the next month", () => {
    const s15 = schedule(15);
    expect(budgetSchedulePeriod(s15, "2026-02-28")).toEqual({
      key: "S:2026-02-A",
      from: "2026-02-15",
      to: "2026-02-28",
    });
    expect(budgetSchedulePeriod(s15, "2026-03-01")).toEqual({
      key: "S:2026-02-B",
      from: "2026-03-01",
      to: "2026-03-14",
    });
    const s20 = schedule(20);
    expect(budgetSchedulePeriod(s20, "2026-06-01")).toEqual({
      key: "S:2026-05-A",
      from: "2026-05-20",
      to: "2026-06-02",
    });
    expect(budgetSchedulePeriod(s20, "2026-06-03")).toEqual({
      key: "S:2026-05-B",
      from: "2026-06-03",
      to: "2026-06-19",
    });
    expect(budgetSchedulePeriod(s20, "2026-06-20")).toEqual({
      key: "S:2026-06-A",
      from: "2026-06-20",
      to: "2026-07-03",
    });
  });

  it("shifts by whole periods in both directions", () => {
    const s = schedule(15);
    expect(budgetSchedulePeriod(s, "2026-05-20", 1).key).toBe("S:2026-05-B");
    expect(budgetSchedulePeriod(s, "2026-05-20", -1).key).toBe("S:2026-04-B");
    expect(budgetSchedulePeriod(s, "2026-01-05").key).toBe("S:2025-12-B");
    expect(budgetSchedulePeriod(s, "2026-01-05", -1).key).toBe("S:2025-12-A");
  });
});
