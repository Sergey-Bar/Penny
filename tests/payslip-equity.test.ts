import { describe, expect, it } from "vitest";
import {
  annualRefundChecklist,
  comparePayslips,
  depositTotals,
  explainLine,
  parsePayslip,
  taxCoordinationChecklist,
  type Payslip,
  type PayslipLine,
} from "@/lib/payslip";
import {
  addMonths,
  concentration,
  esppValue,
  grantPosition,
  parseEquityGrant,
  vestingSchedule,
  type EquityGrant,
} from "@/lib/equity";

const line = (code: string, kind: PayslipLine["kind"], amount: number): PayslipLine => ({
  code,
  kind,
  amount,
  label: code,
});

const payslip = (month: string, over: Partial<Payslip> = {}): Payslip => ({
  month,
  employer: "Acme",
  lines: [
    line("gross", "gross", 20_000),
    line("tax", "tax", -3_000),
    line("ni", "national_insurance", -800),
    line("health", "health", -500),
    line("pension", "pension", -1_200),
    line("study", "study_fund", -500),
    line("net", "net", 14_000),
  ],
  gross: 20_000,
  net: 14_000,
  reconciled: true,
  mismatch: 0,
  year: Number(month.slice(0, 4)),
  ...over,
});

describe("payslip decoder", () => {
  it("parses a payslip and checks that the lines reconcile to the net", () => {
    const parsed = parsePayslip({
      month: "2026-11",
      employer: "Acme",
      lines: payslip("2026-11").lines,
    });
    expect(typeof parsed).not.toBe("string");
    if (typeof parsed === "string") return;
    expect(parsed.gross).toBe(20_000);
    expect(parsed.net).toBe(14_000);
    expect(parsed.reconciled).toBe(true);
    expect(parsed.mismatch).toBe(0);
  });

  it("rejects a malformed payslip", () => {
    expect(parsePayslip({ month: "11/2026", lines: [line("g", "gross", 1)] })).toContain("month");
    expect(parsePayslip({ month: "2026-11", lines: [] })).toContain("at least one line");
    expect(
      parsePayslip({
        month: "2026-11",
        lines: [{ code: "x", label: "x", amount: 1, kind: "bad" as PayslipLine["kind"] }],
      }),
    ).toContain("kind");
  });

  it("explains every line with a dated source", () => {
    const explained = explainLine(line("tax", "tax", -3_000));
    expect(explained.explanation).toContain("Income tax");
    expect(explained.source).toMatch(/^https:\/\//);
    expect(explained.year).toBe(2026);
    expect(explainLine(line("tax", "tax", -3_000)).explanationHe).toContain("מס הכנסה");
  });

  it("flags a significant month-to-month change", () => {
    const current = payslip("2026-12", {
      lines: [
        line("gross", "gross", 22_000),
        line("tax", "tax", -3_000),
        line("net", "net", 15_000),
      ],
      gross: 22_000,
      net: 15_000,
    });
    const comparison = comparePayslips(payslip("2026-11"), current);
    expect(comparison.changes.find((change) => change.code === "gross")).toMatchObject({
      previous: 20_000,
      current: 22_000,
      change: 2_000,
      changePct: 10,
    });
    expect(comparison.significant.map((change) => change.code)).toEqual(["gross"]);
  });

  it("sums deposits and offers the refund and coordination checklists", () => {
    const totals = depositTotals(payslip("2026-11"));
    expect(totals).toMatchObject({
      pension: 1_200,
      studyFund: 500,
      tax: 3_000,
      nationalInsurance: 800,
      health: 500,
    });
    expect(taxCoordinationChecklist().items).toHaveLength(4);
    expect(annualRefundChecklist().link).toMatch(/^https:\/\//);
    expect(annualRefundChecklist().year).toBe(2026);
  });
});

describe("equity grants", () => {
  const grant: EquityGrant = {
    id: "g1",
    kind: "rsu",
    company: "Acme",
    symbol: "ACME",
    currency: "USD",
    grantDate: "2025-01-15",
    totalUnits: 480,
    vestingMonths: 48,
    cliffMonths: 12,
    price: 50,
  };

  it("vests monthly after a 12-month cliff", () => {
    const schedule = vestingSchedule(grant);
    expect(schedule).toHaveLength(37);
    expect(schedule[0]).toMatchObject({ date: "2026-01-15", units: 120, cumulative: 120 });
    expect(schedule.at(-1)).toMatchObject({ date: "2029-01-15", cumulative: 480 });
    expect(grantPosition(grant, "2025-12-31").vestedUnits).toBe(0);
    expect(grantPosition(grant, "2026-01-15").vestedUnits).toBe(120);
    expect(grantPosition(grant, "2026-06-15").vestedUnits).toBe(170);
  });

  it("values an RSU and an option at the market price", () => {
    const position = grantPosition(grant, "2026-06-15");
    expect(position.value).toBe(8_500);
    expect(position.totalValue).toBe(8_500);
    const option: EquityGrant = {
      ...grant,
      kind: "option",
      strike: 40,
    };
    const optionPosition = grantPosition(option, "2026-06-15");
    expect(optionPosition.exerciseCost).toBe(6_800);
    expect(optionPosition.intrinsicValue).toBe(1_700);
  });

  it("applies the FX rate to both sides of an option and an ESPP purchase", () => {
    const option: EquityGrant = {
      ...grant,
      kind: "option",
      strike: 40,
    };
    const optionPosition = grantPosition(option, "2026-06-15", 3.5);
    expect(optionPosition.value).toBe(29_750);
    expect(optionPosition.exerciseCost).toBe(23_800);
    expect(optionPosition.intrinsicValue).toBe(5_950);
    expect(optionPosition.totalValue).toBe(5_950);
    expect(esppValue({ units: 100, marketPrice: 50, discountPct: 15, fxRate: 3.5 })).toEqual({
      purchasePrice: 42.5,
      cost: 14_875,
      value: 17_500,
      discountValue: 2_625,
    });
  });

  it("prices an ESPP purchase with its discount", () => {
    expect(esppValue({ units: 100, marketPrice: 50, discountPct: 15 })).toEqual({
      purchasePrice: 42.5,
      cost: 4_250,
      value: 5_000,
      discountValue: 750,
    });
    expect(
      esppValue({
        units: -10,
        marketPrice: Number.NaN,
        discountPct: Number.NaN,
      }),
    ).toEqual({ purchasePrice: 0, cost: 0, value: 0, discountValue: 0 });
  });

  it("measures employer-stock concentration", () => {
    expect(concentration(40_000, 100_000)).toEqual({ share: 40, level: "high" });
    expect(concentration(20_000, 100_000)).toEqual({ share: 20, level: "moderate" });
    expect(concentration(5_000, 100_000)).toEqual({ share: 5, level: "low" });
    expect(concentration(Number.NaN, 100_000)).toEqual({ share: 0, level: "low" });
    expect(concentration(5_000, Number.NaN)).toEqual({ share: 0, level: "low" });
  });

  it("adds months without drifting and validates a grant", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(
      parseEquityGrant({
        kind: "rsu",
        company: " Acme ",
        grantDate: "2026-01-01",
        totalUnits: "100",
        vestingMonths: "12",
      }),
    ).toMatchObject({ company: "Acme", totalUnits: 100, currency: "USD" });
    expect(parseEquityGrant({ kind: "gift" })).toContain("kind");
    expect(
      parseEquityGrant({
        kind: "option",
        company: "Acme",
        grantDate: "2026-01-01",
        totalUnits: 1,
        vestingMonths: 1,
        strike: -1,
      }),
    ).toContain("strike");
  });
});
