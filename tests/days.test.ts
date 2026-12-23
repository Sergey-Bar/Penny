import { describe, expect, it } from "vitest";
import { groupByDay, localToday, nearDay } from "@/lib/days";

describe("groupByDay", () => {
  it("groups consecutive rows of one day, in list order, whatever their time", () => {
    const groups = groupByDay([
      { date: "2026-12-01T21:00:00.000Z" },
      { date: "2026-12-01" },
      { date: "2026-11-29" },
    ]);
    expect(groups.map((g) => [g.date, g.items.length])).toEqual([
      ["2026-12-01", 2],
      ["2026-11-29", 1],
    ]);
  });
  it("returns no groups for no items", () => expect(groupByDay([])).toEqual([]));
});

describe("nearDay", () => {
  it("names today and yesterday only, across months, years and DST", () => {
    expect(nearDay("2026-11-14", "2026-11-14")).toBe(0);
    expect(nearDay("2026-12-31", "2027-01-01")).toBe(-1);
    expect(nearDay("2026-10-24", "2026-10-25")).toBe(-1);
    expect(nearDay("2026-11-12", "2026-11-14")).toBeNull();
    expect(nearDay("2026-11-15", "2026-11-14")).toBeNull();
  });
  it("localToday formats the device date", () =>
    expect(localToday(new Date(2026, 0, 5))).toBe("2026-01-05"));
});
