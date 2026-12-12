import { split503020 } from "../calculators";
import { IL } from "../il-defaults";
import { netSalary } from "../net-salary";
import type { CalculatorDefinition } from "./types";
import { money, n } from "./util";

const estimateSource = {
  label: "Penny estimate using dated Israeli defaults, not tax advice",
  url: "https://github.com/Sergey-Bar/Penny",
};

export const net: CalculatorDefinition = {
  id: "net",
  slug: "net",
  version: 1,
  domain: "tax",
  sources: [
    {
      label: "Israeli income tax and National Insurance defaults, 2026",
      url: "https://github.com/Sergey-Bar/Penny",
    },
    estimateSource,
  ],
  asOf: "2026-12-12",
  assumptions: [
    {
      he: "עובד שכיר, תושב ישראל, זכויות מס בסיסיות. לא כולל הטבות בעין, מס יסף או נקודות מיוחדות.",
      en: "A salaried Israeli resident with the standard credits. Benefits in kind, surtax and special credits are excluded.",
    },
  ],
  fields: [
    {
      id: "gross",
      label: { he: "שכר ברוטו", en: "Gross salary" },
      kind: "number",
      defaultValue: 15_000,
      min: 0,
      step: 100,
    },
    {
      id: "points",
      label: { he: "נקודות זיכוי", en: "Credit points" },
      kind: "number",
      defaultValue: 2.25,
      min: 0,
      max: 20,
      step: 0.25,
    },
    {
      id: "pension",
      label: { he: "הפרשת פנסיה", en: "Pension contribution" },
      kind: "percent",
      defaultValue: 6,
      min: 0,
      max: 20,
      step: 0.1,
    },
    {
      id: "studyFund",
      label: { he: "הפרשת קרן השתלמות", en: "Study fund contribution" },
      kind: "percent",
      defaultValue: 2.5,
      min: 0,
      max: 20,
      step: 0.1,
    },
  ],
  labels: {
    net: { he: "שכר נטו", en: "Net salary" },
    incomeTax: { he: "מס הכנסה", en: "Income tax" },
    bituach: { he: "ביטוח לאומי", en: "National insurance" },
    pension: { he: "הפרשת פנסיה", en: "Pension" },
    studyFund: { he: "קרן השתלמות", en: "Study fund" },
  },
  compute: (inputs) => {
    const result = netSalary({
      gross: n(inputs, "gross"),
      sex: "man",
      extraPoints: n(inputs, "points") - IL.creditPoints.man,
      pensionRate: n(inputs, "pension") / 100,
      studyFundRate: n(inputs, "studyFund") / 100,
    });
    return {
      primary: money("net", result.net),
      rows: [
        money("incomeTax", result.incomeTax),
        money("bituach", result.bituach),
        money("pension", result.pension),
        money("studyFund", result.studyFund),
      ],
    };
  },
};

export const budget: CalculatorDefinition = {
  id: "budget",
  slug: "budget",
  version: 1,
  domain: "cash-flow",
  sources: [{ label: "The 50/30/20 rule" }],
  asOf: "2026-12-12",
  assumptions: [
    {
      he: "פיצול של ההכנסה נטו: 50% צרכים, 30% רצונות, 20% חיסכון. נקודת פתיחה, לא כלל קשיח.",
      en: "A split of net income: 50% needs, 30% wants, 20% saving. A starting point, not a hard rule.",
    },
  ],
  fields: [
    {
      id: "net",
      label: { he: "הכנסה נטו", en: "Net income" },
      kind: "number",
      defaultValue: 15_000,
      min: 0,
      step: 100,
    },
  ],
  labels: {
    savings: { he: "חיסכון", en: "Saving" },
    needs: { he: "צרכים", en: "Needs" },
    wants: { he: "רצונות", en: "Wants" },
  },
  compute: (inputs) => {
    const result = split503020(n(inputs, "net"));
    return {
      primary: money("savings", result.savings),
      rows: [money("needs", result.needs), money("wants", result.wants)],
    };
  },
};
