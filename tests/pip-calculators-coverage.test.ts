import { describe, expect, it } from "vitest";
import {
  calculatorInputSchema,
  runCalculator,
  type CalculatorInput,
} from "@/server/pip/calculators";

const locales = ["en", "he", "fr", "ru"] as const;

const inputs: CalculatorInput[] = [
  {
    name: "gross_net",
    gross: 15_000,
    sex: "woman",
    extraPoints: 2,
    pensionRate: 0.07,
    studyFundRate: 0.025,
  },
  { name: "emergency_fund", monthlyExpenses: 10_000, months: 6, currentSaved: 20_000 },
  { name: "compound", initial: 1000, monthly: 500, years: 5, annualReturnPct: 6 },
  { name: "loan_payoff", amount: 80_000, annualRatePct: 5, years: 4, extraMonthly: 300 },
  { name: "loan_payoff", amount: 80_000, annualRatePct: 5, years: 4, extraMonthly: 0 },
  { name: "mortgage_payment", amount: 900_000, annualRatePct: 4, years: 20 },
  {
    name: "retirement_gap",
    monthlySpend: 10_000,
    currentSavings: 250_000,
    monthlySaving: 2_000,
    annualReturnPct: 4,
    withdrawalRatePct: 4,
  },
  {
    name: "savings_goal",
    target: 50_000,
    saved: 5_000,
    months: 24,
    annualReturnPct: 4,
  },
];

describe("runCalculator locale coverage", () => {
  it("returns localized text for every calculator in every locale", () => {
    for (const locale of locales) {
      for (const input of inputs) {
        const output = runCalculator(input, locale);
        expect(output.name).toBe(input.name);
        expect(output.assumptions.length).toBeGreaterThan(0);
        for (const text of output.assumptions) {
          expect(typeof text).toBe("string");
          expect(text.length).toBeGreaterThan(0);
        }
        for (const text of output.notes) {
          expect(typeof text).toBe("string");
          expect(text.length).toBeGreaterThan(0);
        }
      }
    }
  });

  it("handles emergency fund saved and empty branches", () => {
    const empty = runCalculator(
      { name: "emergency_fund", monthlyExpenses: 5_000, months: 3, currentSaved: 0 },
      "fr",
    );
    expect(empty.outputs.fundedRatio.value).toBe(0);
    const funded = runCalculator(
      { name: "emergency_fund", monthlyExpenses: 5_000, months: 3, currentSaved: 10_000 },
      "ru",
    );
    expect(funded.outputs.fundedRatio.value).toBeGreaterThan(0);
  });

  it("handles a retirement gap that is not reached within 100 years in every locale", () => {
    for (const locale of locales) {
      const output = runCalculator(
        {
          name: "retirement_gap",
          monthlySpend: 20_000,
          currentSavings: 1_000,
          monthlySaving: 0,
          annualReturnPct: 4,
          withdrawalRatePct: 4,
        },
        locale,
      );
      expect(output.outputs.yearsToTarget.value).toBe(-1);
      expect(output.outputs.yearsToTarget.formatted.length).toBeGreaterThan(0);
    }
  });

  it("parses schema defaults for each calculator name", () => {
    expect(calculatorInputSchema.parse({ name: "gross_net", gross: 1000 }).name).toBe("gross_net");
    expect(
      (
        calculatorInputSchema.parse({ name: "emergency_fund", monthlyExpenses: 1000 }) as {
          months: number;
        }
      ).months,
    ).toBe(6);
    expect(
      (
        calculatorInputSchema.parse({ name: "compound", years: 1, monthly: 100 }) as {
          annualReturnPct: number;
        }
      ).annualReturnPct,
    ).toBe(6);
    expect(
      (
        calculatorInputSchema.parse({
          name: "loan_payoff",
          amount: 1000,
          annualRatePct: 3,
          years: 1,
        }) as { extraMonthly: number }
      ).extraMonthly,
    ).toBe(0);
    expect(
      (
        calculatorInputSchema.parse({
          name: "retirement_gap",
          monthlySpend: 1000,
        }) as { withdrawalRatePct: number }
      ).withdrawalRatePct,
    ).toBe(4);
    expect(
      (
        calculatorInputSchema.parse({ name: "savings_goal", target: 1000, months: 12 }) as {
          saved: number;
        }
      ).saved,
    ).toBe(0);
  });
});
