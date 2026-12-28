interface Transaction {
  id: number;
  accountNumber: string;
  date: string;
  processedDate: string;
  originalAmount: number;
  originalCurrency: string;
  chargedAmount: number;
  chargedCurrency: string | null;
  description: string;
  memo: string | null;
  type: "normal" | "installments";
  status: "completed" | "pending";
  identifier: string | null;
  installmentNumber: number | null;
  installmentTotal: number | null;
  categoryId: number | null;
  categorySource: "ai" | "user" | null;
  /** The deterministic lane that proposed or wrote the category: user, rule, memory, dictionary, pattern, ai. */
  categoryOrigin?: string | null;
  /** How sure the engine was when it proposed the category, 0–1. */
  categoryConfidence?: number | null;
  aiConfidence: number | null;
  provider: string;
  credentialId: number | null;
  accountLabel: string | null;
  syncRunId: number;
  kind: "expense" | "income" | "transfer";
  /** How much of this row belongs to a business, 0–100. The rest is the household's own spending. */
  businessSharePct: number;
  needsReview: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TransactionCard {
  id: number;
  provider: string;
  currency: string;
  last4: string | null;
  nickname: string;
}

export interface TransactionWithCategory extends Transaction {
  card?: TransactionCard;
  flowType?: string;
  allocations?: { categoryId: number; amount: number }[];
  categoryName: string | null;
  categoryColor: string | null;
  isExcluded: boolean;
  /** Household member id or "shared"; null = not set. */
  /** External transfer recipient (tracked child wallet or untracked person/body). */
  destinationId?: number | null;
  owner?: string | null;
  tags?: string[];
}

export interface SyncRun {
  id: number;
  provider: string;
  startedAt: string;
  completedAt: string | null;
  status: "running" | "completed" | "failed";
  errorMessage: string | null;
  transactionsAdded: number;
  transactionsUpdated: number;
  scrapeFromDate: string;
  createdAt: string;
}

export interface MonthlySummary {
  month: string;
  amount: number;
}

export interface MerchantSummary {
  name: string;
  amount: number;
  count: number;
}

export interface CategoryBreakdown {
  categoryId: number;
  name: string;
  color: string;
  amount: number;
  count: number;
}

export interface ExcludedMerchant {
  id: number;
  provider: string;
  merchantKey: string;
  createdAt: string;
}

export type SyncKind = "manual" | "scheduled";

export interface ActivitySnapshot {
  sync: {
    active: boolean;
    since: string | null;
    kind: SyncKind | null;
    stale: boolean;
  };
  scheduler: {
    armed: boolean;
    nextRunAt: string | null;
  };
  ollama: {
    running: boolean;
    spawnedByPenny: boolean;
  };
}
