import type { ReactNode } from "react";
import type { buildCashflow, Item, Week } from "@/lib/simple-cashflow";
import { RING, type LineView } from "./simple-home-parts";

export type Cashflow = ReturnType<typeof buildCashflow>;
export type TrackedLine = Cashflow["tracked"][number];
export type ChartFilter = "all" | "over" | "active";
export type ChartSort = "amount" | "name";

export type LineLabels = {
  variable: string;
  spent: string;
  expected: string;
  recommended: string;
  byWeek: string;
  details: string;
  savingsDeposits: string;
  deposited: string;
  fixed: string;
  income: string;
  received: string;
  expectedIn: string;
  incomeFixed: string;
  incomeVariable: string;
  wealthGrowth: string;
  offCashflow: string;
  offIncome: string;
  offExpenses: string;
};

export function overLine(line: LineView) {
  return !!line.showLeft && line.expected > 0 && line.spent > line.expected;
}

export function filterLines(lines: LineView[], filter: ChartFilter) {
  return lines.filter((line) =>
    filter === "all" ? true : filter === "over" ? overLine(line) : line.spent > 0,
  );
}

export function visibleLines(
  lines: LineView[],
  order: { filter: ChartFilter; sort: ChartSort; desc: boolean; locale: string },
) {
  return filterLines(lines, order.filter).sort((a, b) =>
    order.sort === "name"
      ? a.title.localeCompare(b.title, order.locale)
      : order.desc
        ? b.spent - a.spent
        : a.spent - b.spent,
  );
}

export function buildCategoryLines(
  tracked: TrackedLine[],
  labels: Pick<LineLabels, "spent" | "expected" | "byWeek" | "details">,
  render: {
    title: (name: string) => string;
    menu: (line: TrackedLine) => ReactNode;
    weeks: (weeks: Week[]) => ReactNode;
    items: (items: Item[]) => ReactNode;
  },
): LineView[] {
  return tracked.map((c) => ({
    key: `cat-${c.id}`,
    title: render.title(c.name),
    tone: c.color,
    spent: c.spent,
    expected: c.expected,
    spentLabel: labels.spent,
    expectedLabel: labels.expected,
    showLeft: true,
    menu: render.menu(c),
    sections: [
      { label: labels.byWeek, content: render.weeks(c.weeks) },
      ...(c.items.length ? [{ label: labels.details, content: render.items(c.items) }] : []),
    ],
  }));
}

export function buildFlowLines(
  cf: Cashflow,
  labels: LineLabels,
  render: {
    weeks: (weeks: Week[]) => ReactNode;
    items: (items: Item[]) => ReactNode;
    growth: { total: number; content: ReactNode } | null;
  },
): LineView[] {
  const variableLine: LineView = {
    key: "variable",
    title: labels.variable,
    tone: "var(--chart-1)",
    spent: cf.variable.spent,
    expected: cf.variable.expected,
    spentLabel: labels.spent,
    expectedLabel: labels.recommended,
    sections: [{ label: labels.byWeek, content: render.weeks(cf.weeks) }],
  };
  const savingsLine: LineView = {
    key: "savings",
    title: labels.savingsDeposits,
    tone: RING.savings,
    spent: cf.savings.spent,
    expected: cf.savings.expected,
    spentLabel: labels.deposited,
    expectedLabel: labels.expected,
    sections: cf.savings.items.length
      ? [{ label: labels.details, content: render.items(cf.savings.items) }]
      : [],
  };
  const fixedLine: LineView = {
    key: "fixed",
    title: labels.fixed,
    tone: "var(--chart-5)",
    spent: cf.fixed.spent,
    expected: cf.fixed.expected,
    spentLabel: labels.spent,
    expectedLabel: labels.expected,
    sections: cf.fixed.items.length
      ? [{ label: labels.details, content: render.items(cf.fixed.items) }]
      : [],
  };
  const incomeLine: LineView = {
    key: "income",
    title: labels.income,
    tone: RING.income,
    spent: cf.income.received,
    expected: cf.income.expected,
    spentLabel: labels.received,
    expectedLabel: labels.expectedIn,
    sections: [
      { label: labels.incomeFixed, content: render.items(cf.income.fixed) },
      { label: labels.incomeVariable, content: render.items(cf.income.variable) },
      ...(render.growth
        ? [
            {
              label: labels.wealthGrowth,
              total: render.growth.total,
              content: render.growth.content,
            },
          ]
        : []),
    ],
  };
  const offLine: LineView = {
    key: "off",
    title: labels.offCashflow,
    tone: "var(--chart-2)",
    spent: cf.off.expenseTotal,
    expected: 0,
    spentLabel: labels.spent,
    expectedLabel: labels.expected,
    noMeter: true,
    sections: [
      {
        label: labels.offIncome,
        total: cf.off.incomeTotal,
        content: render.items(cf.off.income),
      },
      {
        label: labels.offExpenses,
        total: cf.off.expenseTotal,
        content: render.items(cf.off.expenses),
      },
    ],
  };
  return [variableLine, savingsLine, fixedLine, incomeLine, offLine];
}
