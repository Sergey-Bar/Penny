import { describe, expect, it } from "vitest";
import { compute } from "../../website/assets/calc-core.js";

type CalcResult = { primary: string | null; rows: Record<string, number | string> };

function run(id: string, inputs: Record<string, number>): CalcResult {
  return compute(id, inputs, "en") as CalcResult;
}

describe("finance360 site calculator formulas", () => {
  it("rights pre-check returns a sourced right, estimate, missing facts and next step", () => {
    const { primary, rows } = run("rights", {
      income: 9000,
      children: 1,
      reserve: 10,
      rent: 3000,
      age: 34,
      arnona: 450,
      donations: 0,
      taxPoints: 2.25,
    });
    expect(primary).toBe("right");
    expect(rows.right).toBe("Child allowance");
    expect(String(rows.estimate)).toContain("150–200");
    expect(String(rows.action)).toMatch(/pre-check only, not a determination/);
    expect(String(rows.missing)).toContain("No missing facts");
  });

  it("rights pre-check marks missing facts instead of a determination", () => {
    const { rows } = run("rights", {
      income: 0,
      children: 0,
      reserve: 0,
      rent: 0,
      age: 0,
      arnona: 0,
      donations: 0,
      taxPoints: 0,
    });
    expect(rows.right).toBe("No obvious right");
    expect(String(rows.missing)).toMatch(/age/);
    expect(String(rows.action)).toMatch(/not a determination/);
  });

  it("insurance counts state cover first and lists gaps after it", () => {
    const { rows } = run("insurance", {
      policies: 2,
      duplicates: 1,
      premium: 350,
      income: 12000,
      dependants: 1,
      hmoSupplemental: 1,
      employerDisability: 0,
      pensionLife: 0,
      home: 0,
      car: 0,
    });
    expect(rows.saving).toBe(4200);
    expect(String(rows.stateCovered)).toContain("Statutory health basket counted first");
    expect(String(rows.stateCovered)).toContain("HMO supplemental cover");
    expect(String(rows.gaps)).toContain("Term life");
    expect(String(rows.gaps)).toContain("Disability income");
  });

  it("reserve reconciliation computes entitlement, lost wages, gap and missing top-up", () => {
    const { rows } = run("reserve", {
      days: 10,
      daily: 500,
      salary: 15000,
      workDays: 22,
      employerPaid: 0,
    });
    expect(rows.gross).toBe(5000);
    expect(Number(rows.lostWages)).toBeCloseTo(6818.18, 1);
    expect(Number(rows.gap)).toBeCloseTo(1818.18, 1);
    expect(Number(rows.missing)).toBeCloseTo(1818.18, 1);
  });

  it("pension fee impact compounds the fee difference over the period", () => {
    const { primary, rows } = run("pensionFees", {
      balance: 100000,
      monthly: 1000,
      years: 10,
      ret: 5,
      feeNow: 0.8,
      feeNew: 0.4,
    });
    expect(primary).toBe("gap");
    expect(Number(rows.gap)).toBeGreaterThan(0);
    expect(Number(rows.feeDifference)).toBeGreaterThan(0);
    expect(rows.years).toBe(10);
  });

  it("two-household budget splits shared and child costs by income and shows each cushion", () => {
    const { rows } = run("twoHouseholds", {
      incomeA: 12000,
      incomeB: 9000,
      shared: 3000,
      costsA: 5000,
      costsB: 4000,
      childCosts: 2500,
      cushionA: 20000,
      cushionB: 10000,
    });
    expect(Number(rows.homeA)).toBeCloseTo(3857.14, 1);
    expect(Number(rows.homeB)).toBeCloseTo(2642.86, 1);
    expect(Number(rows.monthsCushionA)).toBeCloseTo(2.46, 1);
    expect(Number(rows.monthsCushionB)).toBeGreaterThan(0);
  });

  it("care cost nets the allowance and shows savings cover months", () => {
    const { rows } = run("careCost", {
      hours: 15,
      rate: 65,
      allowance: 1800,
      extra: 600,
      savings: 30000,
    });
    expect(Number(rows.cost)).toBeCloseTo(4825, 5);
    expect(Number(rows.net)).toBeCloseTo(3025, 5);
    expect(Number(rows.covered)).toBeCloseTo(9.917, 2);
  });

  it("pensioner income calendar totals monthly and annual income and what remains after expenses", () => {
    const { rows } = run("pensionerCalendar", {
      pension: 6000,
      allowance: 1500,
      rent: 0,
      other: 0,
      expenses: 7000,
      once: 0,
    });
    expect(rows.monthly).toBe(7500);
    expect(rows.annual).toBe(90000);
    expect(rows.monthlyAfterExpenses).toBe(500);
    expect(rows.annualNet).toBe(6000);
  });
});
