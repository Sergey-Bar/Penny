import { emergencyFund } from "../calculators";
import { fiNumber, yearsToTarget } from "../fi";
import { IL } from "../il-defaults";
import { annuityVsLump, severanceChoice } from "../retirement";
import type { CalculatorDefinition } from "./types";
import { money, n } from "./util";

const estimateSource = {
  label: "Penny estimate using dated Israeli defaults, not financial advice",
  url: "https://github.com/Sergey-Bar/Penny",
};

export const emergency: CalculatorDefinition = {
  id: "emergency",
  slug: "emergency",
  version: 1,
  domain: "cash-flow",
  sources: [estimateSource],
  asOf: "2026-12-12",
  assumptions: [
    {
      he: "כרית ביטחון לפי הוצאות חודשיות קבועות. אינה כוללת הכנסות או הוצאות חד-פעמיות.",
      en: "An emergency fund based on recurring monthly expenses. One-off income or expenses are excluded.",
    },
  ],
  fields: [
    {
      id: "expenses",
      label: { he: "הוצאות חודשיות", en: "Monthly expenses" },
      kind: "number",
      defaultValue: 12_000,
      min: 0,
      step: 100,
    },
    {
      id: "months",
      label: { he: "חודשי כיסוי", en: "Months of cover" },
      kind: "number",
      defaultValue: 6,
      min: 0,
      max: 36,
      step: 1,
    },
    {
      id: "saved",
      label: { he: "נחסך", en: "Saved" },
      kind: "number",
      defaultValue: 20_000,
      min: 0,
      step: 1_000,
    },
  ],
  labels: {
    target: { he: "יעד כרית הביטחון", en: "Emergency fund target" },
    gap: { he: "חסר", en: "Still missing" },
    covered: { he: "חודשי כיסוי", en: "Months covered" },
  },
  compute: (inputs) => {
    const result = emergencyFund(n(inputs, "expenses"), n(inputs, "months"), n(inputs, "saved"));
    return {
      primary: money("target", result.target),
      rows: [money("gap", result.gap), { key: "covered", value: result.covered, unit: "months" }],
    };
  },
};

export const fire: CalculatorDefinition = {
  id: "fire",
  slug: "fire",
  version: 1,
  domain: "investments",
  sources: [estimateSource],
  asOf: "2026-12-12",
  assumptions: [
    {
      he: "יעד עצמאות פיננסית לפי משיכה בטוחה; התשואה נטו ולא מובטחת.",
      en: "A financial-independence target based on a safe withdrawal rate; returns are net and not guaranteed.",
    },
  ],
  fields: [
    {
      id: "spend",
      label: { he: "הוצאות חודשיות", en: "Monthly spending" },
      kind: "number",
      defaultValue: 12_000,
      min: 0,
      step: 100,
    },
    {
      id: "saved",
      label: { he: "נחסך", en: "Saved" },
      kind: "number",
      defaultValue: 200_000,
      min: 0,
      step: 10_000,
    },
    {
      id: "monthly",
      label: { he: "הפקדה חודשית", en: "Monthly deposit" },
      kind: "number",
      defaultValue: 4_000,
      min: 0,
      step: 100,
    },
    {
      id: "ret",
      label: { he: "תשואה שנתית", en: "Annual return" },
      kind: "percent",
      defaultValue: 5,
      min: -100,
      max: 100,
      step: 0.1,
    },
    {
      id: "withdraw",
      label: { he: "שיעור משיכה", en: "Withdrawal rate" },
      kind: "percent",
      defaultValue: 4,
      min: 0.1,
      max: 20,
      step: 0.1,
    },
  ],
  labels: {
    target: { he: "יעד העצמאות", en: "FIRE target" },
    years: { he: "שנים ליעד", en: "Years to target" },
  },
  compute: (inputs) => {
    const target = fiNumber(n(inputs, "spend") * 12, n(inputs, "withdraw") / 100);
    const years = yearsToTarget(
      n(inputs, "saved"),
      n(inputs, "monthly"),
      n(inputs, "ret") / 100,
      target,
    );
    return {
      primary: money("target", target),
      rows: [{ key: "years", value: years == null ? null : Math.ceil(years), unit: "years" }],
    };
  },
};

export const annuity: CalculatorDefinition = {
  id: "annuity",
  slug: "annuity",
  version: 1,
  domain: "pension",
  sources: [estimateSource],
  asOf: "2026-12-12",
  assumptions: [
    {
      he: "קצבה לפי מקדם המרה; היוון לפי תשואה ומס חד-פעמי. לא כולל הבטחות פנסיוניות או מס יסף.",
      en: "Annuity by conversion factor; capitalisation by return and a lump-sum tax. Pension guarantees and surtax are excluded.",
    },
  ],
  fields: [
    {
      id: "balance",
      label: { he: "יתרת החיסכון", en: "Savings balance" },
      kind: "number",
      defaultValue: 1_200_000,
      min: 0,
      step: 10_000,
    },
    {
      id: "factor",
      label: { he: "מקדם המרה", en: "Conversion factor" },
      kind: "number",
      defaultValue: 200,
      min: 1,
      max: 400,
      step: 1,
    },
    {
      id: "age",
      label: { he: "גיל בפרישה", en: "Retirement age" },
      kind: "number",
      defaultValue: 67,
      min: 40,
      max: 100,
      step: 1,
    },
    {
      id: "untilAge",
      label: { he: "עד גיל", en: "Until age" },
      kind: "number",
      defaultValue: 87,
      min: 41,
      max: 120,
      step: 1,
    },
    {
      id: "ret",
      label: { he: "תשואה שנתית", en: "Annual return" },
      kind: "percent",
      defaultValue: 4,
      min: -100,
      max: 100,
      step: 0.1,
    },
    {
      id: "lumpTax",
      label: { he: "מס על היוון", en: "Lump-sum tax" },
      kind: "percent",
      defaultValue: 0,
      min: 0,
      max: 100,
      step: 1,
    },
  ],
  labels: {
    annuity: { he: "קצבה חודשית", en: "Monthly annuity" },
    lumpMonthly: { he: "היוון לחודש", en: "Monthly from capitalisation" },
    lumpNet: { he: "סכום נטו להיוון", en: "Net lump sum" },
    breakEven: { he: "גיל איזון", en: "Break-even age" },
  },
  compute: (inputs) => {
    const result = annuityVsLump({
      balance: n(inputs, "balance"),
      factor: n(inputs, "factor"),
      age: n(inputs, "age"),
      untilAge: n(inputs, "untilAge"),
      returnPct: n(inputs, "ret"),
      lumpTaxPct: n(inputs, "lumpTax"),
    });
    return {
      primary: money("annuity", result.annuity),
      rows: [
        money("lumpMonthly", result.lumpMonthly),
        money("lumpNet", result.lumpNet),
        {
          key: "breakEven",
          value: result.breakEvenAge == null ? null : result.breakEvenAge,
          unit: "years",
        },
      ],
    };
  },
};

export const severance: CalculatorDefinition = {
  id: "severance",
  slug: "severance",
  version: 1,
  domain: "tax",
  sources: [
    {
      label: "Israeli severance exemption and capital-gains defaults, 2026",
      url: "https://github.com/Sergey-Bar/Penny",
    },
    estimateSource,
  ],
  asOf: "2026-12-12",
  assumptions: [
    {
      he: "השוואה בין משיכה מיידית לבין השארה בקופה עד פרישה. לא כולל רצף זכויות או הטבות מעסיק.",
      en: "Compares immediate withdrawal with keeping the money invested until retirement. Continuity and employer benefits are excluded.",
    },
  ],
  fields: [
    {
      id: "amount",
      label: { he: "סכום הפיצויים", en: "Severance amount" },
      kind: "number",
      defaultValue: 120_000,
      min: 0,
      step: 1_000,
    },
    {
      id: "serviceYears",
      label: { he: "שנות ותק", en: "Years of service" },
      kind: "number",
      defaultValue: 6,
      min: 0,
      max: 50,
      step: 1,
    },
    {
      id: "salary",
      label: { he: "שכר", en: "Salary" },
      kind: "number",
      defaultValue: 18_000,
      min: 0,
      step: 100,
    },
    {
      id: "yearsToRetire",
      label: { he: "שנים לפרישה", en: "Years to retirement" },
      kind: "number",
      defaultValue: 25,
      min: 0,
      max: 60,
      step: 1,
    },
    {
      id: "ret",
      label: { he: "תשואה שנתית", en: "Annual return" },
      kind: "percent",
      defaultValue: 5,
      min: -100,
      max: 100,
      step: 0.1,
    },
    {
      id: "tax",
      label: { he: "מס במשיכה", en: "Withdrawal tax" },
      kind: "percent",
      defaultValue: 31,
      min: 0,
      max: 100,
      step: 1,
    },
  ],
  labels: {
    lost: { he: "ההפרש בין המסלולים", en: "Difference between the paths" },
    exempt: { he: "פטור", en: "Exempt amount" },
    taxNow: { he: "מס במשיכה", en: "Tax on withdrawal" },
    keepValue: { he: "שווי בהשארה בקופה", en: "Value if kept invested" },
    withdrawValue: { he: "שווי במשיכה והשקעה", en: "Value if withdrawn and invested" },
  },
  compute: (inputs) => {
    const result = severanceChoice({
      amount: n(inputs, "amount"),
      serviceYears: n(inputs, "serviceYears"),
      salary: n(inputs, "salary"),
      yearsToRetire: n(inputs, "yearsToRetire"),
      returnPct: n(inputs, "ret"),
      taxPct: n(inputs, "tax"),
      exemptPerYear: IL.severanceExemptPerYear,
    });
    return {
      primary: money("lost", result.lost),
      rows: [
        money("exempt", result.exempt),
        money("taxNow", result.taxNow),
        money("keepValue", result.keep),
        money("withdrawValue", result.withdrawInvested),
      ],
    };
  },
};
