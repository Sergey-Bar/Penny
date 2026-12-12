import type { CategoryBreakdown, MerchantSummary, MonthlySummary } from "./transactions";

export type CategoryKind = "expense" | "income";

export type BudgetMode = "budgeted" | "tracking";

export interface Category {
  id: number;
  parentId: number | null;
  name: string;
  /** Stable built-in key; survives a rename. Null for a household-created category. */
  key: string | null;
  color: string;
  icon: string | null;
  kind: CategoryKind;
  budgetMode: BudgetMode;
  description: string | null;
  needType: NeedType;
  costType: CostType;
  /** Input VAT on this expense category is claimable in the business report. */
  vatDeductible?: boolean;
}

/** 50/30/20 bucket and how predictable the cost is (only expense leaves use them). */
export type NeedType = "need" | "want" | "saving";
export type CostType = "fixed" | "variable" | "unplanned";

export type CategoryViewMode = "collapsed" | "expanded" | "table";

export type BudgetSource = "own" | "rollup" | "leaf";

export type BudgetStatus = "plenty-left" | "on-track" | "heads-up" | "over";

export interface CategoryWithData {
  categoryId: number;
  parentId: number | null;
  parentName: string | null;
  isParent: boolean;
  budgetSource: BudgetSource;
  childCount?: number;
  categoryName: string;
  categoryColor: string;
  categoryIcon: string | null;
  budgetMode: BudgetMode;
  spent: number;
  transactionCount: number;
  topMerchant: string | null;
  budget: number;
  /** The part of `budget` carried in from last month by the line's rollover rule (+ leftover, − overspend). */
  carryIn?: number;
  isAutoBudget: boolean;
  vsLastMonth: number | null;
  remaining: number;
  perDayRemaining: number | null;
  percentSpent: number;
  status: BudgetStatus;
  needsReviewCount: number;
  vsTypical: { typical: number; percentDiff: number } | null;
}

export interface Budget {
  categoryId: number;
  monthlyAmount: number;
  isAuto: boolean;
}

export interface DashboardSummary {
  /** The resolved period that produced the totals. Older servers may omit it. */
  range?: {
    from: string;
    to: string;
    key: string;
    basis: "calendar" | "budget";
    label: string;
  };
  /** The workspace budget period used for category budgets. */
  budgetRange?: { from: string; to: string; key: string };
  periodTotal: number;
  transactionCount: number;
  monthlySpend: MonthlySummary[];
  topMerchants: MerchantSummary[];
  categoryBreakdown: CategoryBreakdown[];
  categoriesWithData: CategoryWithData[];
  /** Expenses in the range that still have no category. */
  uncategorized: { spent: number; count: number };
  totalBudget: number;
  budgetedSpent: number;
  /** Income in the period, for envelope budgeting. */
  income?: number;
  overallPercentSpent: number;
  timeElapsedPercent: number;
  daysUntilPayday: number;
  paydayDay: number;
  todayLabel: string;
  monthLabel: string;
  pacePhrase: string;
  typicalMonthly: number | null;
}
