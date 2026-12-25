import { describe, expect, it } from "vitest";
import { goalSuccessProbability, goalsFit, monthsBetween } from "@/lib/goal-feasibility";

const today = new Date(2026, 0, 15); // Jan 2026

describe("monthsBetween", () => {
  it("counts across a year boundary", () => {
    expect(monthsBetween("2025-12", "2026-02")).toBe(2);
    expect(monthsBetween("2026-03", "2026-01")).toBe(-2);
  });
});

describe("goalsFit", () => {
  const car = { id: 1, targetAmount: 12000, savedAmount: 0, targetDate: "2027-01" }; // needs 1000/mo
  const trip = { id: 2, targetAmount: 6000, savedAmount: 0, targetDate: "2026-07" }; // needs 1000/mo

  it("everything fits: no slip", () => {
    const r = goalsFit([car, trip], 2000, today);
    expect(r.map((g) => [g.id, g.slipMonths])).toEqual([
      [2, 0],
      [1, 0],
    ]);
  });

  it("earliest date is funded first, and its freed share accelerates the later one", () => {
    const [first, second] = goalsFit([car, trip], 1500, today);
    expect(first).toMatchObject({ id: 2, allocated: 1000, slipMonths: 0 });
    // 6 months at 500, then the trip finishes and the car gets the full 1000/mo: Apr 2027.
    expect(second).toMatchObject({ id: 1, allocated: 1000, reach: "2027-04", slipMonths: 3 });
  });

  it("nothing left at first still reaches once the earlier goal completes", () => {
    const [, second] = goalsFit([car, trip], 1000, today);
    expect(second).toMatchObject({ reach: "2027-07", slipMonths: 6 });
  });

  it("negative saving counts as zero", () => {
    expect(goalsFit([trip], -500, today)[0].slipMonths).toBeNull();
  });

  it("zero monthly saving returns an explicit null reach, not NaN", () => {
    const [fit] = goalsFit([car], 0, today);
    expect(fit).toMatchObject({ allocated: 0, reach: null, slipMonths: null });
    expect(Number.isFinite(fit.need)).toBe(true);
    expect(Number.isFinite(fit.allocated)).toBe(true);
  });

  it("a target at or below the current amount is already reached and skipped", () => {
    const reached = { ...car, savedAmount: car.targetAmount };
    expect(goalsFit([reached], 1000, today)).toEqual([]);
  });

  it("a negative monthly amount is treated as zero and stays finite", () => {
    const [fit] = goalsFit([car], -1000, today);
    expect(fit.allocated).toBe(0);
    expect(fit.reach).toBeNull();
    expect(fit.slipMonths).toBeNull();
    expect(Number.isNaN(fit.need)).toBe(false);
    const [nanFit] = goalsFit([car], Number.NaN, today);
    expect(nanFit).toMatchObject({ allocated: 0, reach: null, slipMonths: null });
  });

  it("skips reached and undated goals", () => {
    const done = { id: 3, targetAmount: 100, savedAmount: 100, targetDate: "2026-05" };
    const undated = { ...car, id: 4, dated: false };
    expect(goalsFit([done, undated], 5000, today)).toEqual([]);
  });

  it("a passed date paid in full lands after one month of saving (same rule as goalReachMonth)", () => {
    const late = { id: 5, targetAmount: 1000, savedAmount: 0, targetDate: "2025-10" };
    expect(goalsFit([late], 1000, today)[0]).toMatchObject({ reach: "2026-02", slipMonths: 4 });
  });

  it("two goals on the same date are funded in creation order, then the freed share flows on", () => {
    const a = { id: 7, targetAmount: 6000, savedAmount: 0, targetDate: "2026-07" };
    const b = { ...a, id: 3 };
    const [first, second] = goalsFit([a, b], 1500, today);
    expect([first.id, first.allocated, first.slipMonths]).toEqual([3, 1000, 0]);
    expect([second.id, second.allocated, second.reach]).toEqual([7, 1000, "2026-10"]);
  });
});

describe("goalSuccessProbability", () => {
  it("returns certainty for an already-funded goal", () => {
    expect(
      goalSuccessProbability({ gap: 0, monthlySaving: 0, monthlyVolatility: 0, months: 0 })
        .probability,
    ).toBe(1);
  });

  it("returns zero when there is no time or no saving", () => {
    expect(
      goalSuccessProbability({ gap: 1000, monthlySaving: 500, monthlyVolatility: 100, months: 0 })
        .probability,
    ).toBe(0);
    expect(
      goalSuccessProbability({ gap: 1000, monthlySaving: 0, monthlyVolatility: 100, months: 12 })
        .probability,
    ).toBe(0);
  });

  it("is certain with no volatility when the projection covers the gap", () => {
    expect(
      goalSuccessProbability({ gap: 6000, monthlySaving: 500, monthlyVolatility: 0, months: 12 }),
    ).toMatchObject({ probability: 1, projected: 6000 });
    expect(
      goalSuccessProbability({
        gap: 6000,
        monthlySaving: 500,
        monthlyVolatility: Number.NaN,
        months: 12,
      }).probability,
    ).toBe(1);
    expect(
      goalSuccessProbability({ gap: 9000, monthlySaving: 500, monthlyVolatility: 0, months: 12 })
        .probability,
    ).toBe(0);
  });

  it("moves with the monthly amount", () => {
    const low = goalSuccessProbability({
      gap: 12000,
      monthlySaving: 500,
      monthlyVolatility: 200,
      months: 12,
    }).probability;
    const high = goalSuccessProbability({
      gap: 12000,
      monthlySaving: 1000,
      monthlyVolatility: 200,
      months: 12,
    }).probability;
    expect(high).toBeGreaterThan(low);
    expect(high).toBeLessThanOrEqual(1);
    expect(low).toBeGreaterThanOrEqual(0);
  });
});
