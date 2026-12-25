import { describe, expect, it } from "vitest";
import {
  fiftyThirtyTwenty,
  mergeTags,
  parseTagBudgets,
  tagBudgetProgress,
  tagTotals,
  type TagBudget,
  type TagRow,
} from "@/lib/tag-budgets";
import {
  overspendAlert,
  paceWarning,
  rolloverBalance,
  safeToSpend,
  sinkingFund,
} from "@/lib/budget-insights";
import {
  goalProgress,
  goalReachMonth,
  goalStatus,
  householdGoals,
  recurringWhatIf,
  splitGoal,
  visibleGoal,
  yearlyToMonthly,
  type Goal,
} from "@/lib/shared-goals";
import { calendarHeatmap, heatmapSummary, heatmapWeeks } from "@/lib/calendar-heatmap";
import { portfolioAnalytics, nonBaseExposure } from "@/lib/portfolio-analytics";
import {
  cardBillingMonth,
  cardBillingPeriod,
  cardMonthTotals,
  nextChargeDate,
  parseCardCycle,
} from "@/lib/card-month";

const row = (over: Partial<TagRow>): TagRow => ({
  amount: 100,
  kind: "expense",
  tags: ["food"],
  date: "2026-12-01",
  ...over,
});

describe("tag budgets", () => {
  it("sums spending per tag and subtracts refunds", () => {
    const totals = tagTotals([
      row({ amount: 100 }),
      row({ amount: 50, tags: ["food", "family"] }),
      row({ amount: -20 }),
      row({ amount: 999, kind: "income", tags: ["salary"] }),
    ]);
    expect(totals.find((entry) => entry.tag === "food")).toMatchObject({
      spent: 150,
      refunded: 20,
      net: 130,
      transactions: 3,
    });
    expect(totals.find((entry) => entry.tag === "family")?.net).toBe(50);
    expect(totals.some((entry) => entry.tag === "salary")).toBe(false);
  });

  it("shows the budget progress and validates the list", () => {
    const budget: TagBudget = { tag: "food", monthlyAmount: 500 };
    expect(tagBudgetProgress(budget, [row({ amount: 200 })])).toMatchObject({
      budget: 500,
      spent: 200,
      remaining: 300,
      usedPct: 40,
    });
    expect(parseTagBudgets([{ tag: "food", monthlyAmount: 500, class: "need" }])).toEqual([
      { tag: "food", monthlyAmount: 500, class: "need" },
    ]);
    expect(
      parseTagBudgets([
        { tag: "food", monthlyAmount: 1 },
        { tag: "food", monthlyAmount: 2 },
      ]),
    ).toContain("duplicate");
    expect(parseTagBudgets([{ tag: "", monthlyAmount: 1 }])).toContain("needs a tag");
    expect(parseTagBudgets([{ tag: "food", monthlyAmount: true }])).toContain("invalid amount");
    expect(parseTagBudgets([{ tag: "food", monthlyAmount: "  " }])).toContain("invalid amount");
    expect(parseTagBudgets("x")).toContain("list");
  });

  it("merges a tag and keeps the budget decision explicit", () => {
    const merged = mergeTags(
      [
        { tag: "food", monthlyAmount: 500 },
        { tag: "groceries", monthlyAmount: 300 },
      ],
      "food",
      "groceries",
    );
    expect(merged.mapping).toEqual({ food: "groceries" });
    expect(merged.budgets.map((budget) => budget.tag)).toEqual(["groceries"]);
    expect(merged.warnings[0]).toContain("removed");
  });

  it("compares needs, wants and savings with 50/30/20", () => {
    const result = fiftyThirtyTwenty(
      [
        row({ amount: 4_000, tags: ["rent"] }),
        row({ amount: 2_000, tags: ["dining"] }),
        row({ amount: 3_000, tags: ["invest"] }),
      ],
      [
        { tag: "rent", monthlyAmount: 4_000, class: "need" },
        { tag: "dining", monthlyAmount: 2_000, class: "want" },
        { tag: "invest", monthlyAmount: 3_000, class: "saving" },
      ],
      10_000,
    );
    expect(result.target).toEqual({ need: 5_000, want: 3_000, saving: 2_000 });
    expect(result.pct.need).toBe(44.44);
    expect(result.deviation).toEqual({ need: -1_000, want: -1_000, saving: 1_000 });
    expect(result.unclassified).toBe(0);

    const refunded = fiftyThirtyTwenty(
      [
        row({ amount: 4_000, tags: ["rent"] }),
        row({ amount: 2_000, tags: ["dining"] }),
        row({ amount: -500, tags: ["dining"] }),
        row({ amount: 100, tags: ["rent", "dining"] }),
        row({ amount: -50, tags: ["rent", "dining"] }),
      ],
      [
        { tag: "rent", monthlyAmount: 4_000, class: "need" },
        { tag: "dining", monthlyAmount: 2_000, class: "want" },
      ],
      10_000,
    );
    expect(refunded.need).toBe(4_000);
    expect(refunded.want).toBe(1_500);
    expect(refunded.unclassified).toBe(50);
  });
});

describe("budget insights", () => {
  it("computes safe-to-spend after committed charges", () => {
    expect(
      safeToSpend({ budget: 3_000, spent: 1_200, committed: 300, daysLeft: 10 }),
    ).toMatchObject({
      remaining: 1_500,
      daily: 150,
      weekly: 1_050,
      status: "on_track",
    });
    expect(safeToSpend({ budget: 100, spent: 150, daysLeft: 1 })).toMatchObject({
      remaining: -50,
      over: 50,
      status: "over",
    });
    expect(safeToSpend({ budget: 1_000, spent: 0, rollover: -300, daysLeft: 10 })).toMatchObject({
      remaining: 700,
      daily: 70,
      status: "on_track",
    });
    expect(safeToSpend({ budget: 100, spent: 0, rollover: -150, daysLeft: 1 })).toMatchObject({
      remaining: -50,
      over: 50,
      status: "over",
    });
  });

  it("carries the chosen rollover rule", () => {
    expect(rolloverBalance({ budget: 1_000, spent: 800, rule: "positive" })).toBe(200);
    expect(rolloverBalance({ budget: 1_000, spent: 1_200, rule: "positive" })).toBe(0);
    expect(rolloverBalance({ budget: 1_000, spent: 1_200, rule: "all" })).toBe(-200);
    expect(rolloverBalance({ budget: 1_000, spent: 800, rule: "none" })).toBe(0);
    expect(
      rolloverBalance({ budget: 1_000, spent: 1_000, previousRollover: 200, rule: "positive" }),
    ).toBe(200);
    expect(
      rolloverBalance({ budget: 1_000, spent: 500, previousRollover: -300, rule: "all" }),
    ).toBe(200);
    expect(
      rolloverBalance({ budget: 1_000, spent: 800, previousRollover: -500, rule: "positive" }),
    ).toBe(0);
  });

  it("speaks once outside quiet hours", () => {
    const base = {
      category: "Food",
      budget: 1_000,
      spent: 850,
      now: new Date("2026-12-08T12:00:00"),
      quietStart: "22:00",
      quietEnd: "07:00",
    };
    expect(overspendAlert(base)).toMatchObject({ speak: true, level: "warning" });
    expect(overspendAlert({ ...base, now: new Date("2026-12-08T23:00:00") }).speak).toBe(false);
    expect(overspendAlert({ ...base, alreadySpokeLevel: "warning" }).speak).toBe(false);
    expect(overspendAlert({ ...base, spent: 1_200 })).toMatchObject({ speak: true, level: "over" });
  });

  it("prices a sinking fund and a pace warning", () => {
    expect(sinkingFund({ target: 6_000, months: 6, saved: 1_000 })).toEqual({
      monthly: 833.33,
      progressPct: 16.67,
      target: 6_000,
      months: 6,
    });
    expect(
      paceWarning({ spent: 900, budget: 1_000, dayOfPeriod: 10, daysInPeriod: 30 }),
    ).toMatchObject({ pacePct: 270, warning: true });
  });
});

describe("shared and recurring goals", () => {
  const goal: Goal = {
    id: 1,
    name: "Family trip",
    targetAmount: 12_000,
    targetDate: "2027-06-01",
    currency: "ILS",
    visibility: "household",
    accounts: [
      { accountId: 1, name: "Joint", balance: 1_000 },
      { accountId: 2, name: "Savings", balance: 1_000 },
    ],
    monthlyContribution: 1_000,
  };

  it("sums the accounts and projects the reach month", () => {
    expect(goalProgress(goal)).toBe(16.67);
    expect(goalReachMonth(goal, "2026-12-08")).toBe("2027-10");
    expect(goalStatus(visibleGoal(goal, "dana"))).toBe("late");
    expect(yearlyToMonthly(1_200)).toBe(100);
  });

  it("hides a private goal from another member", () => {
    const privateGoal = { ...goal, visibility: "private" as const, ownerMemberId: "dana" };
    expect(householdGoals([privateGoal], "dan")).toEqual([]);
    expect(householdGoals([privateGoal], "dana")[0]?.name).toBe("Family trip");
  });

  it("shows what an extra monthly contribution saves", () => {
    expect(recurringWhatIf(goal, 1_000, "2026-12-08")).toEqual({
      now: "2027-10",
      after: "2027-05",
      monthsSaved: 5,
    });
  });

  it("splits a shared goal only when the shares sum to 100", () => {
    const split = splitGoal(goal, [
      { memberId: "dana", sharePct: 60 },
      { memberId: "dan", sharePct: 40 },
    ]);
    expect(split.valid).toBe(true);
    expect(split.rows.map((row) => row.monthly)).toEqual([600, 400]);
    expect(splitGoal(goal, [{ memberId: "dana", sharePct: 90 }])).toMatchObject({
      valid: false,
      error: "shares sum to 90%, not 100%",
    });
    const badContribution = splitGoal({ ...goal, monthlyContribution: -500 }, [
      { memberId: "dana", sharePct: 100 },
    ]);
    expect(badContribution.valid).toBe(true);
    expect(badContribution.rows[0].monthly).toBe(0);
    const nanContribution = splitGoal({ ...goal, monthlyContribution: Number.NaN }, [
      { memberId: "dana", sharePct: 50 },
      { memberId: "dan", sharePct: 50 },
    ]);
    expect(nanContribution.rows.map((row) => row.monthly)).toEqual([0, 0]);
  });
});

describe("calendar heatmap", () => {
  const events = [
    {
      id: "1",
      date: "2026-12-01",
      title: "Bill",
      kind: "bill" as const,
      source: "x",
      amount: 100,
      confidence: 1,
      asOf: "2026-12-01",
    },
    {
      id: "2",
      date: "2026-12-01",
      title: "Bill 2",
      kind: "bill" as const,
      source: "x",
      amount: 50,
      confidence: 1,
      asOf: "2026-12-01",
    },
    {
      id: "3",
      date: "2026-12-03",
      title: "Rent",
      kind: "bill" as const,
      source: "x",
      amount: 500,
      confidence: 1,
      asOf: "2026-12-01",
    },
  ];

  it("buckets events per day and finds the busiest day", () => {
    const heatmap = calendarHeatmap(events, "2026-12-01", "2026-12-03");
    expect(heatmap.cells).toHaveLength(3);
    expect(heatmap.cells[1]).toMatchObject({ date: "2026-12-02", count: 0, amount: 0, level: 0 });
    expect(heatmap.cells[2]).toMatchObject({ date: "2026-12-03", amount: 500, level: 4 });
    expect(heatmap.busiest[0].date).toBe("2026-12-03");
    expect(heatmapSummary(heatmap)).toMatchObject({
      total: 650,
      activeDays: 2,
      activePct: 66.67,
      busiestDate: "2026-12-03",
    });
  });

  it("builds Monday-first weeks and tolerates a reversed range", () => {
    const heatmap = calendarHeatmap(events, "2026-12-03", "2026-12-01");
    expect(heatmap.from).toBe("2026-12-01");
    const weeks = heatmapWeeks(heatmap.cells);
    expect(weeks.length).toBe(1);
    expect(weeks[0].filter(Boolean)).toHaveLength(3);
  });
});

describe("portfolio analytics", () => {
  const holdings = [
    {
      id: 1,
      name: "US fund",
      symbol: "VTI",
      type: "fund",
      currency: "USD",
      valueIls: 6_000,
      changeDay: 0.01,
    },
    {
      id: 2,
      name: "EU fund",
      symbol: "VGK",
      type: "fund",
      currency: "EUR",
      valueIls: 3_000,
      changeDay: -0.02,
    },
    {
      id: 3,
      name: "Cash",
      symbol: null,
      type: "cash",
      currency: "ILS",
      valueIls: 1_000,
      changeDay: null,
    },
    {
      id: 4,
      name: "Unpriced",
      symbol: "X",
      type: "stock",
      currency: "USD",
      valueIls: null,
      changeDay: null,
    },
  ];

  it("computes currency and type exposure, concentration and movements", () => {
    const analytics = portfolioAnalytics(holdings);
    expect(analytics.total).toBe(10_000);
    expect(analytics.byCurrency.map((row) => [row.key, row.share])).toEqual([
      ["USD", 60],
      ["EUR", 30],
      ["ILS", 10],
    ]);
    expect(analytics.concentration).toMatchObject({ top3Share: 100, level: "high" });
    expect(analytics.unpriced.map((row) => row.name)).toEqual(["Unpriced"]);
    expect(analytics.dayChange.movers[0].name).toBe("EU fund");
    expect(analytics.dayChange.amount).toBeCloseTo(-1.82, 1);
    expect(nonBaseExposure(analytics.byCurrency, "ILS").map((row) => row.key)).toEqual([
      "USD",
      "EUR",
    ]);
  });
});

describe("card month basis", () => {
  const cycle = { chargeDay: 15, postingDays: 3 };

  it("assigns a purchase to the cycle it is paid in", () => {
    expect(cardBillingMonth("2026-12-10", cycle)).toBe("2026-12");
    expect(cardBillingMonth("2026-12-14", cycle)).toBe("2027-01");
    expect(cardBillingPeriod(cycle, "2026-12")).toEqual({
      from: "2026-11-16",
      to: "2026-12-15",
      chargeDate: "2026-12-15",
    });
  });

  it("totals purchases by billing month and finds the next charge", () => {
    expect(
      cardMonthTotals(
        [
          { date: "2026-12-10", amount: 100 },
          { date: "2026-12-14", amount: 50 },
          { date: "2026-12-15", amount: 25 },
        ],
        cycle,
      ),
    ).toEqual([
      { month: "2026-12", total: 100, count: 1 },
      { month: "2027-01", total: 75, count: 2 },
    ]);
    expect(nextChargeDate(cycle, "2026-12-08")).toBe("2026-12-15");
    expect(nextChargeDate(cycle, "2026-12-20")).toBe("2027-01-15");
    expect(parseCardCycle(cycle)).toEqual(cycle);
    expect(parseCardCycle({ chargeDay: 31, postingDays: 0 })).toContain("1-28");
  });
});
