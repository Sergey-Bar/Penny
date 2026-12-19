import { describe, expect, it } from "vitest";
import {
  computeStatus,
  dayWithinMonth,
  daysInMonth,
  daysUntil,
  nextPayday,
  pacePhrase,
} from "@/server/lib/pace";

describe("daysInMonth", () => {
  it("handles common, leap and 30-day months", () => {
    expect(daysInMonth(2026, 0)).toBe(31);
    expect(daysInMonth(2026, 3)).toBe(30);
    expect(daysInMonth(2024, 1)).toBe(29);
    expect(daysInMonth(2023, 1)).toBe(28);
  });
});

describe("dayWithinMonth", () => {
  it("returns today's day inside the month", () => {
    expect(dayWithinMonth(new Date(2026, 2, 15), 2026, 2)).toBe(15);
  });

  it("returns 0 before the month starts", () => {
    expect(dayWithinMonth(new Date(2026, 1, 10), 2026, 2)).toBe(0);
    expect(dayWithinMonth(new Date(2025, 11, 31), 2026, 0)).toBe(0);
    expect(dayWithinMonth(new Date(2024, 5, 1), 2026, 0)).toBe(0);
  });

  it("returns the month length after the month ends", () => {
    expect(dayWithinMonth(new Date(2026, 3, 10), 2026, 2)).toBe(31);
    expect(dayWithinMonth(new Date(2026, 0, 1), 2025, 11)).toBe(31);
    expect(dayWithinMonth(new Date(2027, 0, 1), 2026, 1)).toBe(28);
  });
});

describe("nextPayday", () => {
  it("uses today when the configured day is still ahead", () => {
    expect(nextPayday(new Date(2026, 0, 10), 15)).toEqual(new Date(2026, 0, 15));
    expect(nextPayday(new Date(2026, 0, 1), 1)).toEqual(new Date(2026, 0, 1));
  });

  it("rolls to next month when the day already passed", () => {
    expect(nextPayday(new Date(2026, 0, 20), 5)).toEqual(new Date(2026, 1, 5));
  });

  it("keeps today as payday when today carries a time of day", () => {
    expect(nextPayday(new Date(2026, 0, 15, 12), 15)).toEqual(new Date(2026, 0, 15));
  });

  it("clamps the day to 1..28", () => {
    expect(nextPayday(new Date(2026, 0, 10), 0)).toEqual(new Date(2026, 1, 1));
    expect(nextPayday(new Date(2026, 0, 10), 31)).toEqual(new Date(2026, 0, 28));
  });
});

describe("daysUntil", () => {
  it("counts calendar days", () => {
    expect(daysUntil(new Date(2026, 2, 1), new Date(2026, 1, 1))).toBe(28);
    expect(daysUntil(new Date(2026, 1, 1), new Date(2026, 1, 1))).toBe(0);
    expect(daysUntil(new Date(2026, 1, 1), new Date(2026, 2, 1))).toBe(-28);
  });
});

describe("computeStatus", () => {
  it("treats a zero or negative budget as on-track", () => {
    expect(computeStatus(100, 0, 0)).toBe("on-track");
    expect(computeStatus(100, -1, 100)).toBe("on-track");
  });

  it("flags spending over the budget", () => {
    expect(computeStatus(100.01, 100, 99)).toBe("over");
  });

  it("uses the elapsed-time delta boundaries", () => {
    expect(computeStatus(80, 100, 50)).toBe("heads-up");
    expect(computeStatus(70, 100, 100)).toBe("plenty-left");
    expect(computeStatus(79, 100, 60)).toBe("on-track");
    expect(computeStatus(100, 100, 90)).toBe("on-track");
  });
});

describe("pacePhrase", () => {
  it("reports only the spend when there is no budget", () => {
    expect(pacePhrase(1234, 50, 0, 0, "month")).toBe("You've spent ₪1,234 this month.");
  });

  it("covers over, ahead, behind and on-schedule phrasing", () => {
    expect(pacePhrase(150, 150, 100, 50, "month")).toContain("over budget");
    expect(pacePhrase(90, 90, 100, 50, "month")).toContain("touch over schedule");
    expect(pacePhrase(40, 40, 100, 70, "month")).toContain("well under schedule");
    expect(pacePhrase(55, 55, 100, 70, "month")).toContain("ahead of schedule");
    expect(pacePhrase(60, 60, 100, 55, "month")).toContain("on schedule");
  });
});
