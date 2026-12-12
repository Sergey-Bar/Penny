import { growth, inflation, savingsGoal } from "../calculators";
import { feeCost, projectBalance } from "../plan";
import { lossOffset } from "../tax-benefits";
import type { CalculatorDefinition } from "./types";
import { money, n } from "./util";

const estimateSource = {
  label: "Penny estimate, not financial advice",
  url: "https://github.com/Sergey-Bar/Penny",
};

export const compound: CalculatorDefinition = {
  id: "compound",
  slug: "compound",
  version: 1,
  domain: "investments",
  sources: [estimateSource],
  asOf: "2026-12-12",
  assumptions: [
    {
      he: "התשואה שנתית נטו, הפקדות בסוף כל חודש, בלי מס.",
      en: "Annual net return, deposits at the end of each month, before tax.",
    },
  ],
  fields: [
    {
      id: "initial",
      label: { he: "סכום התחלתי", en: "Starting amount" },
      kind: "number",
      defaultValue: 50_000,
      min: 0,
      step: 1_000,
    },
    {
      id: "monthly",
      label: { he: "הפקדה חודשית", en: "Monthly deposit" },
      kind: "number",
      defaultValue: 1_000,
      min: 0,
      step: 100,
    },
    {
      id: "years",
      label: { he: "שנים", en: "Years" },
      kind: "number",
      defaultValue: 20,
      min: 0,
      max: 100,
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
  ],
  labels: {
    balance: { he: "יתרה בסוף התקופה", en: "Balance at the end" },
    deposited: { he: "סך ההפקדות", en: "Total deposited" },
    growth: { he: "צמיחה", en: "Growth" },
  },
  compute: (inputs) => {
    const result = growth(
      n(inputs, "initial"),
      n(inputs, "monthly"),
      n(inputs, "years"),
      n(inputs, "ret") / 100,
    );
    return {
      primary: money("balance", result.balance),
      rows: [money("deposited", result.deposited), money("growth", result.earned)],
    };
  },
};

export const fees: CalculatorDefinition = {
  id: "fees",
  slug: "fees",
  version: 1,
  domain: "pension",
  sources: [
    { label: "Penny benchmark fees, November 2026", url: "https://github.com/Sergey-Bar/Penny" },
  ],
  asOf: "2026-12-12",
  assumptions: [
    {
      he: "השוואה לעמלות תקנות בשוק, לא להצעת מחיר. קרן פנסיה מחייבת גם מההפקדה.",
      en: "Compared with benchmark market fees, not a quote. A pension fund also charges on deposits.",
    },
  ],
  fields: [
    {
      id: "balance",
      label: { he: "יתרה", en: "Balance" },
      kind: "number",
      defaultValue: 300_000,
      min: 0,
      step: 1_000,
    },
    {
      id: "monthly",
      label: { he: "הפקדה חודשית", en: "Monthly deposit" },
      kind: "number",
      defaultValue: 2_500,
      min: 0,
      step: 100,
    },
    {
      id: "years",
      label: { he: "שנים", en: "Years" },
      kind: "number",
      defaultValue: 25,
      min: 0,
      max: 100,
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
      id: "feeDeposit",
      label: { he: "עמלת הפקדה", en: "Deposit fee" },
      kind: "percent",
      defaultValue: 1.5,
      min: 0,
      max: 10,
      step: 0.1,
    },
    {
      id: "feeBalance",
      label: { he: "עמלת יתרה", en: "Balance fee" },
      kind: "percent",
      defaultValue: 0.3,
      min: 0,
      max: 10,
      step: 0.1,
    },
  ],
  labels: {
    saved: { he: "ההפרש מול עמלות שוק", en: "Difference from benchmark fees" },
    withFees: { he: "עם העמלות שלך", en: "With your fees" },
    noFees: { he: "בלי עמלות", en: "Without fees" },
    benchmark: { he: "פער מול עמלות שוק", en: "Gap from benchmark" },
  },
  compute: (inputs) => {
    const balance = n(inputs, "balance");
    const monthly = n(inputs, "monthly");
    const years = n(inputs, "years");
    const gross = n(inputs, "ret") / 100;
    const feeDeposit = n(inputs, "feeDeposit");
    const feeBalance = n(inputs, "feeBalance");
    const noFees = projectBalance(balance, monthly, years, gross, 0, 0);
    const withFees = projectBalance(balance, monthly, years, gross, feeDeposit, feeBalance);
    const benchmark = feeCost(
      feeDeposit > 0 ? "pension" : "study_fund",
      balance,
      monthly,
      years,
      feeDeposit,
      feeBalance,
      gross,
    );
    return {
      primary: money("saved", noFees - withFees),
      rows: [
        money("withFees", withFees),
        money("noFees", noFees),
        money("benchmark", benchmark?.cost ?? 0),
      ],
    };
  },
};

export const inflationCalculator: CalculatorDefinition = {
  id: "inflation",
  slug: "inflation",
  version: 1,
  domain: "cash-flow",
  sources: [{ label: "Israel CPI, user-entered assumption" }],
  asOf: "2026-12-12",
  assumptions: [
    {
      he: "אינפלציה קבועה לאורך התקופה; בפועל היא משתנה.",
      en: "A constant inflation rate over the period; in practice it changes.",
    },
  ],
  fields: [
    {
      id: "amount",
      label: { he: "סכום היום", en: "Amount today" },
      kind: "number",
      defaultValue: 100_000,
      min: 0,
      step: 1_000,
    },
    {
      id: "infl",
      label: { he: "אינפלציה שנתית", en: "Annual inflation" },
      kind: "percent",
      defaultValue: 2.5,
      min: -100,
      max: 100,
      step: 0.1,
    },
    {
      id: "years",
      label: { he: "שנים", en: "Years" },
      kind: "number",
      defaultValue: 10,
      min: 0,
      max: 100,
      step: 1,
    },
  ],
  labels: {
    needed: { he: "צריך אז כדי לקנות אותו דבר", en: "Needed then for the same buying power" },
    realValue: { he: "שווי היום של הסכום אז", en: "Today's value of that future amount" },
  },
  compute: (inputs) => {
    const result = inflation(n(inputs, "amount"), n(inputs, "infl"), n(inputs, "years"));
    return {
      primary: money("needed", result.needed),
      rows: [money("realValue", result.realValue)],
    };
  },
};

export const goal: CalculatorDefinition = {
  id: "goal",
  slug: "goal",
  version: 1,
  domain: "cash-flow",
  sources: [estimateSource],
  asOf: "2026-12-12",
  assumptions: [
    {
      he: "תשואה חודשית נגזרת מהתשואה השנתית; הפקדה בסוף החודש.",
      en: "A monthly rate derived from the annual return; deposits at month end.",
    },
  ],
  fields: [
    {
      id: "target",
      label: { he: "יעד", en: "Target" },
      kind: "number",
      defaultValue: 100_000,
      min: 0,
      step: 1_000,
    },
    {
      id: "saved",
      label: { he: "נחסך עד היום", en: "Saved so far" },
      kind: "number",
      defaultValue: 10_000,
      min: 0,
      step: 1_000,
    },
    {
      id: "months",
      label: { he: "חודשים", en: "Months" },
      kind: "number",
      defaultValue: 36,
      min: 1,
      max: 1_200,
      step: 1,
    },
    {
      id: "ret",
      label: { he: "תשואה שנתית", en: "Annual return" },
      kind: "percent",
      defaultValue: 3,
      min: -100,
      max: 100,
      step: 0.1,
    },
  ],
  labels: {
    monthly: { he: "הפקדה חודשית נדרשת", en: "Required monthly deposit" },
    deposited: { he: "סך ההפקדות", en: "Total deposited" },
  },
  compute: (inputs) => {
    const monthly = savingsGoal(
      n(inputs, "target"),
      n(inputs, "saved"),
      n(inputs, "months"),
      n(inputs, "ret"),
    );
    return {
      primary: money("monthly", monthly),
      rows: [money("deposited", monthly * Math.max(1, Math.round(n(inputs, "months"))))],
    };
  },
};

export const capitalLossOffset: CalculatorDefinition = {
  id: "lossOffset",
  slug: "lossOffset",
  version: 1,
  domain: "tax",
  sources: [
    {
      label: "Israeli capital gains tax, dated defaults",
      url: "https://github.com/Sergey-Bar/Penny",
    },
  ],
  asOf: "2026-12-12",
  assumptions: [
    {
      he: "הפסדים בקיזוז רווחים הון; מס רווחי הון בשיעור הקבוע ב-2026. לא כולל מיסוי אחר.",
      en: "Capital losses offset capital gains at the 2026 fixed rate; other taxes are excluded.",
    },
  ],
  fields: [
    {
      id: "gains",
      label: { he: "רווחי הון", en: "Capital gains" },
      kind: "number",
      defaultValue: 40_000,
      min: 0,
      step: 1_000,
    },
    {
      id: "losses",
      label: { he: "הפסדי הון", en: "Capital losses" },
      kind: "number",
      defaultValue: 10_000,
      min: 0,
      step: 1_000,
    },
  ],
  labels: {
    saved: { he: "מס שנחסך", en: "Tax saved" },
    taxBefore: { he: "מס לפני קיזוז", en: "Tax before offset" },
    taxAfter: { he: "מס אחרי קיזוז", en: "Tax after offset" },
    carryForward: { he: "הפסד להעברה", en: "Loss carried forward" },
  },
  compute: (inputs) => {
    const result = lossOffset(n(inputs, "gains"), n(inputs, "losses"));
    return {
      primary: money("saved", result.saved),
      rows: [
        money("taxBefore", result.taxBefore),
        money("taxAfter", result.taxAfter),
        money("carryForward", result.carryForward),
      ],
    };
  },
};
