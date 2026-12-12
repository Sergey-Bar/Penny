export interface Goal {
  openingSavedAmount?: number;
  id: number;
  name: string;
  targetAmount: number;
  /** YYYY-MM */
  targetDate: string;
  savedAmount: number;
  /** "vacation" goals carry a trip plan; targetAmount is its lines' total and targetDate its start month. */
  kind?: "general" | "vacation";
  trip?: import("../trip").Trip | null;
  /** Vacation spending recorded between the trip's dates (Travel category and its subcategories). */
  actual?: number;
  /** Custom ("general") goal extras, kept in details. */
  icon?: string | null;
  color?: import("../plan").GoalColor | null;
  /** Planned monthly contribution, if the user set one. */
  monthly?: number | null;
  /** false when the user set no date and targetDate was derived from the monthly contribution. */
  dated?: boolean;
  /** Accounts backing this goal and their progress; filled by /api/plan. */
  accountShares?: {
    accountId: number;
    name: string;
    sharePct: number;
    balance: number;
    asOf: string;
  }[];
  progress?: {
    savedByShares: number;
    progressPct: number;
    asOf: string | null;
  };
  /** Median monthly contribution over six complete months, or null. */
  pace?: number | null;
}

export const POLICY_KINDS = [
  "health",
  "shaban",
  "life",
  "mortgage_life",
  "disability",
  "long_term_care",
  "home",
  "car",
  "travel",
  "other",
] as const;

export const INSURANCE_DOC_KINDS = ["policy", "appendix", "renewal", "claim", "other"] as const;

export interface InsurancePolicy {
  id: number;
  name: string;
  kind: (typeof POLICY_KINDS)[number];
  provider: string | null;
  /** The monthly cost. A yearly premium is stored as premium / 12. */
  monthlyPremium: number;
  /** YYYY-MM the policy renews, if known. */
  renewalMonth?: string | null;
  /** Who the policy covers, free text (a name); empty means the whole household. */
  insured?: string | null;
  /** Who receives the cover: a name, the estate or a trust. */
  beneficiary?: string | null;
  policyNumber?: string | null;
  /** Account number the premium is charged to; empty matches any account. */
  paymentAccount?: string | null;
  /** Text that identifies this policy on the statement, e.g. "הפניקס". */
  matchPattern?: string | null;
  /** YYYY-MM-DD. */
  startDate?: string | null;
  /** YYYY-MM-DD; drives the renewal reminder when set. */
  endDate?: string | null;
  /** Sum insured. */
  coverage?: number | null;
  deductible?: number | null;
  agentName?: string | null;
  agentPhone?: string | null;
  notes?: string | null;
  archived?: boolean;
}

export interface InsuranceDocument {
  id: number;
  policyId: number;
  fileName: string;
  originalName: string;
  mime: string;
  size: number;
  kind: (typeof INSURANCE_DOC_KINDS)[number];
  claimStatus?: "open" | "submitted" | "approved" | "paid" | "rejected" | null;
  uploadedAt: string;
}

export interface InsurancePayments {
  /** Gross premium charges in the last 12 months. */
  last12: number;
  count: number;
  lastDate: string | null;
  lastAmount: number | null;
}

export interface InsurancePolicyView extends InsurancePolicy {
  archived: boolean;
  documents: InsuranceDocument[];
  payments: InsurancePayments;
  renewalSoon: boolean;
}

/** Insurance-looking charges that no policy explains yet. */
export interface InsuranceUnlinkedCharge {
  description: string;
  account: string;
  count: number;
  total: number;
  lastDate: string;
  lastAmount: number;
}

export interface InsurancePayload {
  policies: InsurancePolicyView[];
  unlinked: InsuranceUnlinkedCharge[];
  totals: {
    count: number;
    monthly: number;
    paidLast12: number;
    renewalsSoon: number;
    documents: number;
  };
  /** Account numbers that appear in transactions, for the paying-account picker. */
  accounts: string[];
}

export interface PlanPayload {
  plan: import("../plan").FinancialPlan;
  goals: Goal[];
  policies: InsurancePolicy[];
}

export type FundSource = "gemel" | "pension";

/** One fund from the Finance Ministry's Gemel-Net / Pensia-Net monthly report. Percentages, not fractions. */
export interface Fund {
  id: number;
  source: FundSource;
  name: string;
  company: string;
  classification: string;
  specialization: string | null;
  /** YYYYMM of the report. */
  period: number;
  /** Average fees actually charged across the fund's members, % a year. */
  feeBalance: number | null;
  feeDeposit: number | null;
  ytd: number | null;
  avg3y: number | null;
  avg5y: number | null;
  sharpe: number | null;
  /** ₪ millions. */
  totalAssets: number | null;
}

export interface FundComparison {
  fund: Fund;
  /** Medians across funds of the same kind (and track, for provident/study funds). */
  peers: {
    count: number;
    feeBalance: number | null;
    feeDeposit: number | null;
    avg5y: number | null;
    avg3y: number | null;
  };
  /** 1 = best 5-year return among peers. */
  rank5y: number | null;
}
