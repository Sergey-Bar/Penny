/**
 * Household 360 pure engine contracts. No database, network or React imports are allowed in this
 * folder: the server layer loads facts and catalogs, calls these functions and persists results.
 */

export type Locale = "he" | "en";
export interface Localized {
  he: string;
  en: string;
}

export type FactValue = string | number | boolean | null | string[] | Record<string, unknown>;

export interface MemberFact {
  key: string;
  value: FactValue;
  source?: string;
  confidence?: number;
  sensitive?: boolean;
  updatedAt?: string;
}

export type Visibility = "private" | "shared" | "summary" | "caregiver";

export interface FactGrant {
  granteeRole: "partner" | "caregiver" | "advisor" | "editor" | "viewer";
  factKey?: string | null;
  access: "full" | "summary";
}

export interface MemberProfile {
  id: string;
  name?: string;
  relationship?: string;
  birthDate?: string | null;
  visibility?: Visibility;
  facts?: Record<string, FactValue>;
  factList?: MemberFact[];
  grants?: FactGrant[];
  existingProducts?: string[];
}

export interface HouseholdProfile {
  householdId?: string;
  members: MemberProfile[];
  events?: HouseholdEvent[];
  sharedFacts?: Record<string, FactValue>;
}

export interface HouseholdEvent {
  id?: string;
  memberId?: string | null;
  type: HouseholdEventType;
  date?: string | null;
  confidence?: number;
  source?: string;
}

export const HOUSEHOLD_DIMENSIONS = [
  "household",
  "transition",
  "stage",
  "income",
  "status",
  "service",
  "health",
  "housing",
  "dependants",
] as const;

export type DimensionKey = (typeof HOUSEHOLD_DIMENSIONS)[number];

export type HouseholdKind =
  | "single"
  | "couple"
  | "married"
  | "common_law"
  | "single_parent"
  | "blended"
  | "multigenerational"
  | "roommates";
export type TransitionKind = "together" | "separated" | "divorced" | "widowed" | "new_relationship";
export type StageKind =
  | "child"
  | "teen"
  | "soldier"
  | "student"
  | "first_job"
  | "career"
  | "pre_retirement"
  | "pensioner"
  | "late_life";
export type IncomeKind =
  | "salaried"
  | "self_employed"
  | "mixed"
  | "pension"
  | "allowance"
  | "irregular"
  | "none"
  | "multiple_employers";
export type StatusKind =
  | "resident"
  | "new_immigrant"
  | "returning_resident"
  | "foreign_worker"
  | "student_visa"
  | "temporary_resident";
export type ServiceKind =
  "regular" | "career" | "reservist" | "discharged" | "disabled_veteran" | "bereaved_family";
export type HealthKind =
  "none_known" | "disability" | "chronic_illness" | "caregiver" | "long_term_care_need";
export type HousingKind =
  "renter" | "owner" | "mortgage" | "landlord" | "living_with_parents" | "sheltered_housing";
export type DependantsKind =
  "none" | "children" | "shared_custody" | "supporting_parents" | "other_dependants";
export type HouseholdEventType =
  | "birth"
  | "new_parent"
  | "first_job"
  | "job_loss"
  | "reservist_call_up"
  | "divorce"
  | "separation"
  | "pension_division"
  | "bereavement"
  | "aliyah"
  | "returning_resident"
  | "disability"
  | "caregiving"
  | "retirement"
  | "home_purchase"
  | "army_release";

export interface MemberDimensions {
  household: HouseholdKind;
  transition: TransitionKind;
  stage: StageKind;
  income: IncomeKind;
  status: StatusKind;
  service: ServiceKind;
  health: HealthKind;
  housing: HousingKind;
  dependants: DependantsKind;
}

export interface Evidence {
  kind: "fact" | "document" | "rule" | "source" | "policy" | "computation";
  label: string;
  value?: string | number | boolean | null;
  factKey?: string;
  source?: string;
  asOf?: string;
  ref?: string;
}

export type RuleOperator =
  "eq" | "neq" | "in" | "gte" | "lte" | "gt" | "lt" | "exists" | "not_exists" | "contains";

export interface RuleCondition {
  fact: string;
  op: RuleOperator;
  value?: FactValue;
}

export interface RuleGroup {
  all?: RuleCondition[];
  any?: RuleCondition[];
  none?: RuleCondition[];
}

export type CatalogStatus = "supported" | "informational" | "out_of_scope";

export type EntitlementStatus =
  | "looks_eligible"
  | "likely"
  | "needs_facts"
  | "check_with_authority"
  | "not_applicable"
  | "already_receiving";

export type EstimatePolicy =
  | { kind: "cannot_estimate"; reason: string }
  | { kind: "fixed"; min: number; max: number; period?: EstimateRange["period"]; note?: string }
  | {
      kind: "per_child";
      minPerChild: number;
      maxPerChild: number;
      period?: EstimateRange["period"];
      note?: string;
    }
  | {
      kind: "percent_of_income";
      minRate: number;
      maxRate: number;
      incomeFact: string;
      capMonthly?: number;
      period?: EstimateRange["period"];
      note?: string;
    }
  | { kind: "credit_points"; pointsFact?: string; rateFact?: string; note?: string }
  | { kind: "reserve_pay"; daysFact?: string; dailyMin: number; dailyMax: number; note?: string };

export interface EstimateRange {
  min: number | null;
  max: number | null;
  note: string;
  period: "month" | "year" | "once" | "unknown";
}

export interface CatalogItem {
  id: string;
  domain: string;
  title: Localized;
  /** What the item is and who it is for, in both languages. */
  summary: Localized;
  status: CatalogStatus;
  /** Present for informational/out_of_scope rows; required by the validator. */
  reason?: Localized;
  /** Rules that make the item look relevant. Empty for informational rows. */
  rule?: RuleGroup;
  /** Entitlement status when the rule matches; defaults to looks_eligible. */
  matchStatus?: EntitlementStatus;
  /** Default confidence when the rule matches; defaults to 0.7. */
  confidence?: number;
  /** Facts needed before an answer is possible. */
  requiredFacts?: string[];
  estimate?: EstimatePolicy;
  documents?: Localized[];
  officialLink?: string;
  source: string;
  checkedDate: string;
  year: number;
  /** Reference to the test that pins the behavior; the coverage gate checks it is non-empty. */
  testRef: string;
  tags?: string[];
}

export interface EvaluatedEntitlement {
  catalogId: string;
  domain: string;
  title: Localized;
  status: EntitlementStatus;
  confidence: number;
  why: Localized;
  factsUsed: Evidence[];
  missingFacts: string[];
  estimate: EstimateRange;
  deadline?: string | null;
  documents: Localized[];
  officialLink?: string;
  source: string;
  checkedDate: string;
  year: number;
}

export interface ApplicationRecord {
  status:
    "not_started" | "documents_ready" | "submitted" | "waiting" | "approved" | "denied" | "paid";
  documents?: string[];
  reference?: string | null;
  deadline?: string | null;
  submittedAt?: string | null;
  followUpAt?: string | null;
  notes?: string | null;
}

export type RecommendationKind =
  | "deadline"
  | "safety"
  | "document"
  | "missing_fact"
  | "rights"
  | "protection"
  | "pension"
  | "connection"
  | "sync";

export type RecommendationStatus = "open" | "done" | "snoozed" | "dismissed";

export interface Recommendation {
  kind: RecommendationKind;
  title: string;
  why: string;
  evidence: Evidence[];
  missingFacts: string[];
  estimate: { min: number | null; max: number | null; note?: string } | null;
  confidence: number;
  nextAction: string;
  deepLink: string;
  source: string;
  asOf: string;
  expiresAt: string | null;
  status: RecommendationStatus;
  priority: number;
  dueDate?: string | null;
  memberId?: string | null;
  dedupeKey?: string;
}

export type CoverageStatus =
  "no_gap" | "likely_gap" | "overlap" | "unclear" | "self_insure_candidate";

export interface PolicyInput {
  id: string;
  /** A taxonomy type, or a legacy policy kind mapped by the taxonomy. */
  type?: string;
  kind?: string;
  name?: string;
  insuredMemberId?: string | null;
  premiumMonthly?: number | null;
  sumInsured?: number | null;
  deductible?: number | null;
  exclusions?: string[];
  waitingPeriod?: string | null;
  indexation?: string | null;
  taxRecognition?: string | null;
  linkedObligation?: string | null;
  beneficiary?: string | null;
  renewalDate?: string | null;
  archived?: boolean;
}

export interface StateCover {
  medicalBasket?: boolean;
  hmoSupplemental?: boolean;
  employerDisabilityPct?: number | null;
  pensionLifeCover?: boolean;
  compulsoryCar?: boolean;
  workInjury?: boolean;
  longTermCareState?: boolean;
  parentSupport?: boolean;
  employerLiability?: boolean;
  unemploymentInsurance?: boolean;
}

export interface CoverageAssessment {
  memberId: string;
  type: string;
  category: string;
  status: CoverageStatus;
  title: Localized;
  assumptions: Localized[];
  stateCoverApplied: Localized[];
  matchingPolicies: string[];
  nextStep: Localized;
  informational?: boolean;
  reason?: Localized;
}

export interface ProtectionInput {
  members: MemberProfile[];
  policies: PolicyInput[];
  stateCovers?: Record<string, StateCover> | StateCover;
  householdIncomeMonthly?: number | null;
  liquidSavings?: number | null;
  dependants?: number;
}

export interface ProtectionReport {
  members: Record<string, CoverageAssessment[]>;
  overlaps: OverlapFinding[];
  informational: { type: string; reason: Localized }[];
  missingFacts: string[];
  affordability?: { premiumMonthly: number; incomeRatio: number | null; note: Localized } | null;
}

export interface OverlapFinding {
  memberId: string;
  kind: string;
  policyIds: string[];
  title: Localized;
  why: Localized;
  suggestion: Localized;
}

export interface FundInput {
  id: string;
  manager?: string | null;
  wrapper: string;
  track: string;
  trackFamily?: string | null;
  returns?: Partial<Record<"1" | "12" | "36" | "60", number | null>>;
  feeStructure?: {
    managementPct?: number | null;
    depositPct?: number | null;
    otherPct?: number | null;
  } | null;
  sharpe?: number | null;
  aum?: number | null;
  risk?: string | null;
  liquidity?: string | null;
  taxEvent?: string | null;
  insuranceComponent?: boolean | null;
  kosher?: boolean | null;
  sharia?: boolean | null;
  source?: string | null;
  period?: string | null;
  attribution?: string | null;
  asOf?: string | null;
  licence?: string | null;
}

export interface PensionFitAnswers {
  age?: number | null;
  horizonYears?: number | null;
  liquidityNeed?: "low" | "medium" | "high" | null;
  riskCapacity?: "low" | "medium" | "high" | null;
  wrapper?: string | null;
  employerArrangement?: string | null;
  insuranceComponent?: boolean | null;
  kosher?: boolean | null;
  sharia?: boolean | null;
  currentFeePct?: number | null;
  objective?: PensionObjective | null;
}

export type PensionObjective =
  "fees" | "return_1m" | "return_12m" | "return_36m" | "return_60m" | "sharpe" | "aum";

export interface PensionComparisonRow {
  id: string;
  manager: string | null;
  wrapper: string;
  track: string;
  trackFamily: string | null;
  returns: Record<"1" | "12" | "36" | "60", number | null>;
  feeManagementPct: number | null;
  feeDepositPct: number | null;
  totalFeePct: number | null;
  sharpe: number | null;
  aum: number | null;
  risk: string | null;
  liquidity: string | null;
  taxEvent: string | null;
  dataSource: string | null;
  aggregationPeriod: string | null;
  attribution: string | null;
  asOf: string | null;
  linkOnly: boolean;
  mygemelUrl: string;
}

export interface FeeImpactInput {
  currentBalance: number;
  monthlyDeposit?: number;
  years: number;
  currentFeePct: number;
  candidateFeePct: number;
  annualReturnPct?: number;
}

export interface FeeImpactResult {
  feeDifferencePct: number;
  firstYearFeeDifference: number;
  totalFeeDifference: number;
  projectedBalanceCurrent: number;
  projectedBalanceCandidate: number;
  projectedGap: number;
  assumptions: Localized[];
  periodYears: number;
}

export interface PlaybookChecklistItem {
  id: string;
  text: Localized;
  deepLink?: string;
  officialLink?: string;
}

export interface Playbook {
  id: string;
  title: Localized;
  summary: Localized;
  reasons: string[];
  checklist: PlaybookChecklistItem[];
  rightsIds: string[];
  protectionChecks: string[];
  pensionActions: string[];
  documents: Localized[];
  calculators: string[];
  gentle: boolean;
}

export interface PersonaCoverage {
  id: string;
  title: Localized;
  dimensions: Partial<MemberDimensions>;
  facts?: Record<string, FactValue>;
  events?: HouseholdEventType[];
}
