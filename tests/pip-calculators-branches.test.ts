import { describe, expect, it } from "vitest";
import {
  calculatorInputSchema,
  runCalculator,
  type CalculatorInput,
} from "@/server/pip/calculators";
import { debtPayoff } from "@/lib/plan";
import { expectTranslated } from "./locale-text";

const run = (input: CalculatorInput, locale: "he" | "en" = "en") => runCalculator(input, locale);

describe("calculator locale branches", () => {
  it("explains gross-to-net in Hebrew and English", () => {
    const hebrew = run(
      {
        name: "gross_net",
        gross: 15_000,
        sex: "woman",
        extraPoints: 2,
        pensionRate: 0.07,
        studyFundRate: 0.025,
      },
      "he",
    );
    expect(hebrew.assumptions).toEqual([
      "תושב ישראל, שכיר, חודשי",
      "ללא הטבות שווי, נקודות מיוחדות או מס יסף",
    ]);
    expect(hebrew.notes).toEqual(["הערכה בלבד, לא ייעוץ מס"]);
    expect(hebrew.inputs).toMatchObject({ sex: "woman", extraPoints: 2 });

    const english = run(
      {
        name: "gross_net",
        gross: 15_000,
        sex: "woman",
        extraPoints: 2,
        pensionRate: 0.07,
        studyFundRate: 0.025,
      },
      "en",
    );
    expect(english.assumptions).toEqual([
      "Israeli resident, salaried, monthly",
      "No benefits in kind, special credits or surtax",
    ]);
    expect(english.notes).toEqual(["Estimate only, not tax advice"]);
  });

  it("explains compound growth in Hebrew and English", () => {
    const hebrew = run(
      { name: "compound", initial: 0, monthly: 500, years: 5, annualReturnPct: 6 },
      "he",
    );
    expect(hebrew.assumptions).toEqual([
      "תשואה שנתית קבועה, ריבית דריבית חודשית",
      "ללא מס, דמי ניהול או עמלות",
    ]);

    const english = run(
      { name: "compound", initial: 0, monthly: 500, years: 5, annualReturnPct: 6 },
      "en",
    );
    expect(english.assumptions).toEqual([
      "Constant annual return, monthly compounding",
      "No tax, management fees or commissions",
    ]);
  });

  it("explains a loan payoff and its extra-payment note in both locales", () => {
    const hebrew = run(
      { name: "loan_payoff", amount: 80_000, annualRatePct: 5, years: 4, extraMonthly: 300 },
      "he",
    );
    expect(hebrew.assumptions).toEqual(["הלוואה בריבית קבועה, תשלום חודשי קבוע"]);
    expect(hebrew.notes).toEqual(["התשלום החודשי כולל את התוספת"]);

    const english = run(
      { name: "loan_payoff", amount: 80_000, annualRatePct: 5, years: 4, extraMonthly: 300 },
      "en",
    );
    expect(english.assumptions).toEqual(["Fixed-rate loan with a fixed monthly payment"]);
    expect(english.notes).toEqual(["Monthly payment includes the extra amount"]);
  });

  it("omits the extra-payment note when there is no extra payment", () => {
    const result = run(
      { name: "loan_payoff", amount: 80_000, annualRatePct: 5, years: 4, extraMonthly: 0 },
      "en",
    );
    expect(result.notes).toEqual([]);
    expect(result.outputs.extraMonthly.value).toBe(0);
    expect(result.outputs.monthsToPayoff.value).toBeGreaterThan(0);
  });

  it("explains a mortgage in both locales", () => {
    const english = run(
      { name: "mortgage_payment", amount: 900_000, annualRatePct: 4, years: 20 },
      "en",
    );
    expect(english.assumptions).toEqual(["Single track, fixed rate, no indexation"]);
    expect(english.notes).toEqual(["Estimate only, not an offer or advice"]);

    const hebrew = run(
      { name: "mortgage_payment", amount: 900_000, annualRatePct: 4, years: 20 },
      "he",
    );
    expect(hebrew.assumptions).toEqual(["מסלול בודד, ריבית קבועה, ללא הצמדה"]);
    expect(hebrew.notes).toEqual(["הערכה בלבד, לא הצעה או ייעוץ"]);
  });

  it("explains the retirement gap in Hebrew", () => {
    const result = run(
      {
        name: "retirement_gap",
        monthlySpend: 10_000,
        currentSavings: 250_000,
        monthlySaving: 2_000,
        annualReturnPct: 4,
        withdrawalRatePct: 4,
      },
      "he",
    );
    expect(result.assumptions).toEqual(["כלל המשיכה הבטוחה כפי שהוזן", "תשואה ריאלית קבועה"]);
    expect(result.notes).toEqual(["הערכה בלבד, לא ייעוץ פנסיוני"]);
    expect(result.outputs.yearsToTarget.value).not.toBe(-1);
  });

  it("explains a savings goal in both locales", () => {
    const english = run(
      { name: "savings_goal", target: 50_000, saved: 5_000, months: 36, annualReturnPct: 3 },
      "en",
    );
    expect(english.assumptions).toEqual(["Fixed monthly deposit", "Constant annual return"]);
    expect(english.notes).toEqual([]);

    const hebrew = run(
      { name: "savings_goal", target: 50_000, saved: 5_000, months: 36, annualReturnPct: 3 },
      "he",
    );
    expect(hebrew.assumptions).toEqual(["הפקדה חודשית קבועה", "תשואה שנתית קבועה"]);
  });

  it("explains an emergency fund in English", () => {
    const result = run(
      { name: "emergency_fund", monthlyExpenses: 9_000, months: 6, currentSaved: 0 },
      "en",
    );
    expect(result.assumptions).toEqual(["Emergency fund measured in months of expenses"]);
    expect(result.outputs.fundedRatio.value).toBe(0);
    expect(result.outputs.gap.value).toBe(54_000);
  });
});

describe("calculator data branches", () => {
  it("caps the emergency-fund funded ratio at 100%", () => {
    const result = run(
      { name: "emergency_fund", monthlyExpenses: 5_000, months: 6, currentSaved: 80_000 },
      "en",
    );
    expect(result.outputs.target.value).toBe(30_000);
    expect(result.outputs.fundedRatio.value).toBe(100);
  });

  it("does not ask for a gap when the emergency fund is already saved", () => {
    const result = run(
      { name: "emergency_fund", monthlyExpenses: 5_000, months: 6, currentSaved: 30_000 },
      "he",
    );
    expect(result.outputs.gap.value).toBe(0);
    expect(result.outputs.fundedRatio.value).toBe(100);
  });

  it("reports a retirement gap with no reachable target in both locales", () => {
    const input: CalculatorInput = {
      name: "retirement_gap",
      monthlySpend: 10_000,
      currentSavings: 0,
      monthlySaving: 0,
      annualReturnPct: 0,
      withdrawalRatePct: 4,
    };
    const english = run(input, "en");
    expect(english.outputs.yearsToTarget).toEqual({ value: -1, formatted: "Not within 100 years" });

    const hebrew = run(input, "he");
    expect(hebrew.outputs.yearsToTarget).toEqual({
      value: -1,
      formatted: "לא בטווח 100 שנה",
    });
  });

  it("reports no gap when retirement savings already exceed the target", () => {
    const result = run(
      {
        name: "retirement_gap",
        monthlySpend: 8_000,
        currentSavings: 20_000_000,
        monthlySaving: 0,
        annualReturnPct: 3,
        withdrawalRatePct: 4,
      },
      "en",
    );
    expect(result.outputs.gap.value).toBe(0);
    expect(result.outputs.yearsToTarget.value).toBe(0);
  });

  it("keeps the shared payoff math for a loan with no extra payment", () => {
    const result = run(
      { name: "loan_payoff", amount: 50_000, annualRatePct: 8, years: 3, extraMonthly: 0 },
      "en",
    );
    expect(result.outputs.monthsToPayoff.value).toBe(
      debtPayoff(50_000, 8, result.outputs.monthly.value)?.months,
    );
  });
});

describe("calculator schema defaults and bounds", () => {
  it("fills every documented default", () => {
    expect(calculatorInputSchema.parse({ name: "gross_net", gross: 10_000 })).toMatchObject({
      sex: "man",
      extraPoints: 0,
      pensionRate: 0.06,
      studyFundRate: 0.025,
    });
    expect(
      calculatorInputSchema.parse({ name: "emergency_fund", monthlyExpenses: 5_000 }),
    ).toMatchObject({
      months: 6,
      currentSaved: 0,
    });
    expect(calculatorInputSchema.parse({ name: "compound", years: 10 })).toMatchObject({
      initial: 0,
      monthly: 0,
      annualReturnPct: 6,
    });
    expect(
      calculatorInputSchema.parse({
        name: "loan_payoff",
        amount: 10_000,
        annualRatePct: 5,
        years: 2,
      }),
    ).toMatchObject({ extraMonthly: 0 });
    expect(
      calculatorInputSchema.parse({
        name: "retirement_gap",
        monthlySpend: 5_000,
      }),
    ).toMatchObject({
      currentSavings: 0,
      monthlySaving: 0,
      annualReturnPct: 5,
      withdrawalRatePct: 4,
    });
    expect(
      calculatorInputSchema.parse({
        name: "savings_goal",
        target: 10_000,
        months: 12,
      }),
    ).toMatchObject({ saved: 0, annualReturnPct: 4 });
  });

  it("rejects out-of-range values in every calculator", () => {
    const cases: unknown[] = [
      { name: "gross_net", gross: 10_000, extraPoints: 21 },
      { name: "gross_net", gross: 10_000, pensionRate: 0.3 },
      { name: "emergency_fund", monthlyExpenses: 1, months: 37 },
      { name: "compound", years: 61 },
      { name: "compound", years: 1, annualReturnPct: -21 },
      { name: "loan_payoff", amount: 1, annualRatePct: 51, years: 1 },
      { name: "loan_payoff", amount: 1, annualRatePct: 1, years: 0.2 },
      { name: "mortgage_payment", amount: 1, annualRatePct: 31, years: 1 },
      { name: "mortgage_payment", amount: 1, annualRatePct: 1, years: 0.9 },
      { name: "retirement_gap", monthlySpend: 1, withdrawalRatePct: 0.9 },
      { name: "savings_goal", target: 1, months: 0 },
    ];
    for (const input of cases) expect(calculatorInputSchema.safeParse(input).success).toBe(false);
  });
});

describe("calculator notes in French and Russian", () => {
  const inputs: CalculatorInput[] = [
    {
      name: "gross_net",
      gross: 15_000,
      sex: "woman",
      extraPoints: 2,
      pensionRate: 0.07,
      studyFundRate: 0.025,
    },
    { name: "emergency_fund", monthlyExpenses: 12_000, months: 6, currentSaved: 20_000 },
    { name: "compound", initial: 0, monthly: 500, years: 5, annualReturnPct: 6 },
    { name: "loan_payoff", amount: 120_000, annualRatePct: 6, years: 5, extraMonthly: 500 },
    { name: "mortgage_payment", amount: 1_200_000, annualRatePct: 4.5, years: 25 },
    {
      name: "retirement_gap",
      monthlySpend: 12_000,
      currentSavings: 500_000,
      monthlySaving: 3_000,
      annualReturnPct: 5,
      withdrawalRatePct: 4,
    },
    { name: "savings_goal", target: 100_000, saved: 10_000, months: 60, annualReturnPct: 4 },
  ];
  it.each(inputs.flatMap((i) => [[i.name, "fr", i] as const, [i.name, "ru", i] as const]))(
    "%s is explained in %s with the same numbers",
    (_name, locale, input) => {
      const english = runCalculator(input, "en");
      const translated = runCalculator(input, locale);
      const words = (r: typeof english) => [...r.assumptions, ...r.notes];
      expect(words(translated)).toHaveLength(words(english).length);
      words(translated).forEach((text, i) => expectTranslated(text, words(english)[i], locale));
      for (const key of Object.keys(english.outputs))
        expect(translated.outputs[key].value).toBe(english.outputs[key].value);
    },
  );
});
