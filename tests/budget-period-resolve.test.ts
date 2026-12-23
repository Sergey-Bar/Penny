import { describe, expect, it } from "vitest";
import { activeBudgetPeriodOf, resolvePeriod } from "@/lib/finance-period";

const now = new Date("2026-11-15T10:00:00Z");

describe("resolvePeriod", () => {
  it("fills the missing side of a calendar range", () => {
    expect(resolvePeriod({ now, from: "2026-10-05" })).toMatchObject({
      from: "2026-10-05",
      to: "2026-10-31",
    });
    expect(resolvePeriod({ now, to: "2026-10-05" })).toMatchObject({
      from: "2026-10-01",
      to: "2026-10-05",
    });
    expect(resolvePeriod({ now, from: "bad" })).toMatchObject({ from: "2026-11-01" });
  });

  it("sorts a reversed range and labels both months", () => {
    const period = resolvePeriod({ now, from: "2026-11-05", to: "2026-10-05" });
    expect(period).toMatchObject({ from: "2026-10-05", to: "2026-11-05", key: "2026-10" });
    expect(period.label).toContain(" - ");
  });

  it("uses the workspace schedule on a budget screen", () => {
    expect(resolvePeriod({ now, basis: "budget" }).from).toBe("2026-11-01");
    expect(resolvePeriod({ now, basis: "budget", monthStartDay: 10 }).from).toBe("2026-11-10");
    const weekly = { kind: "weekly", anchorDay: 1, weekStart: 0 } as const;
    const week = resolvePeriod({ now, basis: "budget", schedule: weekly as never });
    expect(week.from).toBe("2026-11-15");
    expect(week.label).toBe(week.key);
    expect(
      resolvePeriod({ now, basis: "budget", schedule: weekly as never, from: "2026-11-03" }).from,
    ).toBe("2026-11-01");
    expect(activeBudgetPeriodOf({ budgetSchedule: weekly }, "2026-11-15").label).toBe(week.key);
    expect(activeBudgetPeriodOf(null, now, -1).period.from).toBe("2026-10-01");
  });
});
