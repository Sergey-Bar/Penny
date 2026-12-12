import { debtPayoff } from "../plan";
import { leaseVsBuy, loan, mortgage } from "../calculators";
import type { CalculatorDefinition } from "./types";
import { money, n } from "./util";

const estimateSource = {
  label: "Penny estimate using the Spitzer method, not a bank quote",
  url: "https://github.com/Sergey-Bar/Penny",
};

export const loanCalculator: CalculatorDefinition = {
  id: "loan",
  slug: "loan",
  version: 1,
  domain: "credit",
  sources: [estimateSource],
  asOf: "2026-12-12",
  assumptions: [
    {
      he: "הלוואה בריבית קבועה, תשלום חודשי קבוע, ללא הצמדה או עמלות.",
      en: "Fixed-rate loan, level monthly payment, no indexation or fees.",
    },
  ],
  fields: [
    {
      id: "amount",
      label: { he: "סכום ההלוואה", en: "Loan amount" },
      kind: "number",
      defaultValue: 50_000,
      min: 0,
      step: 1_000,
    },
    {
      id: "rate",
      label: { he: "ריבית שנתית", en: "Annual rate" },
      kind: "percent",
      defaultValue: 6,
      min: 0,
      max: 100,
      step: 0.1,
    },
    {
      id: "years",
      label: { he: "שנים", en: "Years" },
      kind: "number",
      defaultValue: 5,
      min: 0,
      max: 40,
      step: 1,
    },
  ],
  labels: {
    monthly: { he: "תשלום חודשי", en: "Monthly payment" },
    totalPaid: { he: "סך התשלומים", en: "Total paid" },
    interest: { he: "ריבית", en: "Interest" },
  },
  compute: (inputs) => {
    const result = loan({
      amount: n(inputs, "amount"),
      ratePct: n(inputs, "rate"),
      years: n(inputs, "years"),
    });
    return {
      primary: money("monthly", result.monthly),
      rows: [money("totalPaid", result.total), money("interest", result.interest)],
    };
  },
};

export const mortgageCalculator: CalculatorDefinition = {
  id: "mortgage",
  slug: "mortgage",
  version: 1,
  domain: "housing",
  sources: [estimateSource],
  asOf: "2026-12-12",
  assumptions: [
    {
      he: "כל מסלול הוא הלוואת שפיצר פשוטה. לא מחושבים הצמדה למדד, שינוי פריים או עמלות.",
      en: "Each track is a simple Spitzer loan. CPI linkage, prime changes and fees are not modelled.",
    },
  ],
  fields: [
    {
      id: "primeAmount",
      label: { he: "מסלול פריים — סכום", en: "Prime track — amount" },
      kind: "number",
      defaultValue: 500_000,
      min: 0,
      step: 10_000,
    },
    {
      id: "primeRate",
      label: { he: "מסלול פריים — ריבית", en: "Prime track — rate" },
      kind: "percent",
      defaultValue: 5.5,
      min: 0,
      max: 30,
      step: 0.1,
    },
    {
      id: "fixedAmount",
      label: { he: "מסלול קבוע — סכום", en: "Fixed track — amount" },
      kind: "number",
      defaultValue: 500_000,
      min: 0,
      step: 10_000,
    },
    {
      id: "fixedRate",
      label: { he: "מסלול קבוע — ריבית", en: "Fixed track — rate" },
      kind: "percent",
      defaultValue: 4.8,
      min: 0,
      max: 30,
      step: 0.1,
    },
    {
      id: "otherAmount",
      label: { he: "מסלול נוסף — סכום", en: "Other track — amount" },
      kind: "number",
      defaultValue: 0,
      min: 0,
      step: 10_000,
    },
    {
      id: "otherRate",
      label: { he: "מסלול נוסף — ריבית", en: "Other track — rate" },
      kind: "percent",
      defaultValue: 3,
      min: 0,
      max: 30,
      step: 0.1,
    },
    {
      id: "years",
      label: { he: "שנים", en: "Years" },
      kind: "number",
      defaultValue: 25,
      min: 1,
      max: 40,
      step: 1,
    },
  ],
  labels: {
    monthly: { he: "תשלום חודשי", en: "Monthly payment" },
    totalPaid: { he: "סך התשלומים", en: "Total paid" },
    interest: { he: "ריבית", en: "Interest" },
  },
  compute: (inputs) => {
    const years = n(inputs, "years");
    const result = mortgage(
      ["prime", "fixed", "other"].map((track) => ({
        amount: n(inputs, `${track}Amount`),
        ratePct: n(inputs, `${track}Rate`),
        years,
      })),
    );
    return {
      primary: money("monthly", result.monthly),
      rows: [money("totalPaid", result.total), money("interest", result.interest)],
    };
  },
};

export const credit: CalculatorDefinition = {
  id: "credit",
  slug: "credit",
  version: 1,
  domain: "credit",
  sources: [estimateSource],
  asOf: "2026-12-12",
  assumptions: [
    {
      he: "תשלום חודשי קבוע; הריבית מחושבת על היתרה. אם התשלום לא מכסה את הריבית, אין סוף לתשלום.",
      en: "A fixed monthly payment; interest accrues on the balance. If the payment never beats interest, the debt never ends.",
    },
  ],
  fields: [
    {
      id: "balance",
      label: { he: "יתרת החוב", en: "Debt balance" },
      kind: "number",
      defaultValue: 15_000,
      min: 0,
      step: 100,
    },
    {
      id: "rate",
      label: { he: "ריבית שנתית", en: "Annual rate" },
      kind: "percent",
      defaultValue: 12,
      min: 0,
      max: 100,
      step: 0.1,
    },
    {
      id: "payment",
      label: { he: "תשלום חודשי", en: "Monthly payment" },
      kind: "number",
      defaultValue: 1_000,
      min: 0,
      step: 50,
    },
  ],
  labels: {
    months: { he: "חודשים עד סגירה", en: "Months to pay off" },
    never: { he: "התשלום לא מכסה את הריבית", en: "The payment never covers the interest" },
    interest: { he: "סך הריבית", en: "Total interest" },
  },
  compute: (inputs) => {
    const result = debtPayoff(n(inputs, "balance"), n(inputs, "rate"), n(inputs, "payment"));
    if (!result) {
      return {
        primary: { key: "never", value: null, unit: "number" },
        rows: [],
      };
    }
    return {
      primary: { key: "months", value: result.months, unit: "months" },
      rows: [money("interest", result.interest)],
    };
  },
};

export const leaseBuy: CalculatorDefinition = {
  id: "leaseBuy",
  slug: "leaseBuy",
  version: 1,
  domain: "life-events",
  sources: [estimateSource],
  asOf: "2026-12-12",
  assumptions: [
    {
      he: "השוואת עלות כוללת בלבד. דלק, טיפולים וביטוח לא נכללים; חלק מהליסינג כולל אותם.",
      en: "Total out-of-pocket cost only. Fuel, service and insurance are excluded; some leases include them.",
    },
  ],
  fields: [
    {
      id: "price",
      label: { he: "מחיר הרכב", en: "Car price" },
      kind: "number",
      defaultValue: 150_000,
      min: 0,
      step: 1_000,
    },
    {
      id: "residual",
      label: { he: "שווי בסוף", en: "Resale value" },
      kind: "percent",
      defaultValue: 55,
      min: 0,
      max: 100,
      step: 1,
    },
    {
      id: "years",
      label: { he: "שנים", en: "Years" },
      kind: "number",
      defaultValue: 3,
      min: 1,
      max: 10,
      step: 1,
    },
    {
      id: "rate",
      label: { he: "ריבית מימון", en: "Finance rate" },
      kind: "percent",
      defaultValue: 5,
      min: 0,
      max: 30,
      step: 0.1,
    },
    {
      id: "leaseMonthly",
      label: { he: "תשלום ליסינג", en: "Lease payment" },
      kind: "number",
      defaultValue: 2_400,
      min: 0,
      step: 100,
    },
    {
      id: "leaseUpfront",
      label: { he: "מקדמה בליסינג", en: "Lease upfront" },
      kind: "number",
      defaultValue: 10_000,
      min: 0,
      step: 1_000,
    },
  ],
  labels: {
    cheaper: { he: "ההפרש בין ליסינג לקנייה", en: "Difference between lease and buy" },
    buyTotal: { he: "עלות קנייה", en: "Buy cost" },
    leaseTotal: { he: "עלות ליסינג", en: "Lease cost" },
    buyMonthly: { he: "קנייה לחודש", en: "Buy per month" },
  },
  compute: (inputs) => {
    const result = leaseVsBuy({
      price: n(inputs, "price"),
      residualPct: n(inputs, "residual"),
      years: n(inputs, "years"),
      ratePct: n(inputs, "rate"),
      leaseMonthly: n(inputs, "leaseMonthly"),
      leaseUpfront: n(inputs, "leaseUpfront"),
    });
    return {
      primary: money("cheaper", result.diff),
      rows: [
        money("buyTotal", result.buy),
        money("leaseTotal", result.lease),
        money("buyMonthly", result.buyMonthly),
      ],
    };
  },
};
