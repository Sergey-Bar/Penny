import { afterEach, describe, expect, it, vi } from "vitest";
import { eventsInRange, type CalendarEvent } from "@/lib/calendar";
import { addDays, daysBetween, israelToday, monthDate } from "@/lib/dates";

const event = (id: string, date: string, title = id): CalendarEvent => ({
  id,
  date,
  title,
  kind: "custom",
  source: "test",
  confidence: 1,
  asOf: "2026-11-30",
});

describe("eventsInRange", () => {
  it("keeps both ends and sorts by date then title", () => {
    const events = [event("c", "2026-12-02"), event("b", "2026-12-01"), event("a", "2026-11-30")];
    const out = eventsInRange(events, { from: "2026-11-30", to: "2026-12-02" });
    expect(out.map((e) => e.id)).toEqual(["a", "b", "c"]);
  });

  it("drops events outside the range", () => {
    expect(
      eventsInRange([event("old", "2026-11-29"), event("future", "2027-01-01")], {
        from: "2026-11-30",
        to: "2026-12-31",
      }),
    ).toEqual([]);
  });

  it("includes multi-day events that overlap the range start or end", () => {
    const trip = { ...event("trip", "2026-11-29"), endDate: "2026-12-02" };
    const ended = { ...event("ended", "2026-11-28"), endDate: "2026-11-29" };
    const active = { ...event("active", "2026-12-31"), endDate: "2027-01-03" };
    const out = eventsInRange([ended, trip, active], {
      from: "2026-11-30",
      to: "2026-12-31",
    });
    expect(out.map((e) => e.id)).toEqual(["trip", "active"]);
  });

  it("falls back to the start date when endDate is before it", () => {
    const broken = { ...event("broken", "2026-12-02"), endDate: "2026-11-01" };
    expect(
      eventsInRange([broken], { from: "2026-11-30", to: "2026-12-31" }).map((e) => e.id),
    ).toEqual(["broken"]);
  });
});

describe("Israel calendar days across DST and month boundaries", () => {
  afterEach(() => vi.useRealTimers());

  it("keeps the day count when the clock changes in Asia/Jerusalem", () => {
    vi.useFakeTimers();
    // 2026-03-27 02:00 IST is the spring-forward boundary.
    vi.setSystemTime(new Date("2026-03-27T00:30:00+02:00"));
    expect(israelToday()).toBe("2026-03-27");
    expect(addDays(israelToday(), 1)).toBe("2026-03-28");
    expect(daysBetween("2026-03-26", "2026-03-29")).toBe(3);
  });

  it("moves across the last day of a month without dropping a day", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-03-31T12:00:00+03:00"));
    expect(israelToday()).toBe("2026-03-31");
    expect(addDays("2026-03-31", 1)).toBe("2026-04-01");
    expect(daysBetween("2026-03-01", "2026-03-31")).toBe(30);
    expect(monthDate(2026, 2, 31)).toBe("2026-02-28");
    expect(monthDate(2026, 2, 0)).toBe("2026-02-01");
    expect(monthDate(2026, 2, -5)).toBe("2026-02-01");
    expect(monthDate(2026, 2, 1.9)).toBe("2026-02-01");
    expect(monthDate(2026, 2, Number.NaN)).toBe("2026-02-01");
    expect(monthDate(2026, 13, 10)).toBe("2027-01-10");
    expect(monthDate(2026, 0, 10)).toBe("2025-12-10");
  });
});
