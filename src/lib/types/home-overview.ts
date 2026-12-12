import type { CostType, NeedType } from "./categories-budgets";

export type HomeSection =
  | "thisMonth"
  | "cashFlow"
  | "categorySnapshot"
  | "historicalTrend"
  | "recentTransactions"
  | "topMerchants"
  | "needsAttention"
  | "bankHealth"
  | "categories";

export interface HomeThisMonth {
  spent: number;
  budget: number;
  deltaVsLastMonth: number | null;
  pacePhrase: string;
  daysUntilPayday: number;
  timeElapsedPercent: number;
  monthLabel: string;
}

export interface HomeCashFlow {
  income: number;
  expenses: number;
  net: number;
}

export interface HomeCategorySnapshotItem {
  categoryId: number;
  name: string;
  color: string;
  spent: number;
  budget: number;
  percentSpent: number;
}

export interface HomeCategoryBlock extends HomeCategorySnapshotItem {
  /** Lucide icon name (kebab-case), if the category has one. */
  icon: string | null;
  /** Monthly spend, oldest first; the last value is this month. */
  trend: number[];
  topMerchants: { merchant: string; amount: number }[];
}

export interface HomeHistoricalTrendPoint {
  month: string;
  label: string;
  total: number;
  isCurrent: boolean;
}

export interface HomeRecentTransaction {
  id: number;
  date: string;
  description: string;
  chargedAmount: number;
  chargedCurrency: string | null;
  kind: "expense" | "income" | "transfer";
  categoryName: string | null;
  categoryColor: string | null;
  /** The category's icon name (see ICON_MAP); absent on payloads from older servers. */
  categoryIcon?: string | null;
  /** For expenses: need, want or saving, from the category. */
  needType?: NeedType | null;
}

export interface HomeTopMerchant {
  name: string;
  total: number;
  count: number;
}

export interface HomeNeedsAttention {
  uncategorized: number;
  lowConfidence: number;
  flagged: number;
}

export interface HomeBankHealthItem {
  /** The connection (bank credential) id: a household can connect the same bank twice. */
  id: number;
  provider: string;
  /** The connection's own name, set only when the same bank is connected more than once. */
  label: string | null;
  providerName: string;
  lastSyncAt: string | null;
  status: "ok" | "stale" | "error" | "never";
  errorMessage: string | null;
  /** The largest gap between the synced balance change and the transactions, when it's over the tolerance. */
  drift?: number | null;
}

export interface HomeSectionError {
  section: HomeSection;
  message: string;
}

export interface HomePayload {
  thisMonth: HomeThisMonth | null;
  cashFlow: HomeCashFlow | null;
  categorySnapshot: HomeCategorySnapshotItem[] | null;
  historicalTrend: HomeHistoricalTrendPoint[] | null;
  recentTransactions: HomeRecentTransaction[] | null;
  topMerchants: HomeTopMerchant[] | null;
  needsAttention: HomeNeedsAttention | null;
  bankHealth: HomeBankHealthItem[] | null;
  categories: HomeCategoryBlock[] | null;
  nextScheduledSync: string | null;
  errors: HomeSectionError[];
}

export interface OverviewTotals {
  income: number;
  expenses: number;
  net: number;
  /** net / income, or null with no income. */
  savingsRate: number | null;
}

export interface OverviewCategoryRow {
  categoryId: number;
  name: string;
  color: string;
  icon: string | null;
  /** Spend per 50/30/20 bucket; sub-categories can sit in different buckets than their parent. */
  byNeed: Partial<Record<NeedType, number>>;
  spent: number;
  /** YYYY-MM -> spent, for every month in the period. */
  monthly: Record<string, number>;
  previous: number;
  lastYear: number;
}

export interface OverviewPayload {
  period: {
    kind: "month" | "quarter" | "half" | "year";
    year: number;
    startMonth: number;
    from: string;
    to: string;
    months: string[];
  };
  totals: OverviewTotals;
  previous: OverviewTotals;
  lastYear: OverviewTotals;
  monthly: { month: string; income: number; expenses: number }[];
  byNeed: Record<NeedType, number>;
  byCost: Record<CostType, number>;
  uncategorized: number;
  categories: OverviewCategoryRow[];
}
