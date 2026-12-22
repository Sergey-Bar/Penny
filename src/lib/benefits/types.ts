import type { Suggestion, SuggestionTxn } from "../suggestions";
import type { InsurancePolicy } from "../types";

export const BENEFIT_CATEGORIES = ["bank", "trading", "everyday", "cashflow"] as const;
export type BenefitCategory = (typeof BENEFIT_CATEGORIES)[number];

export const BENEFIT_LOCALES = ["he", "en", "ru", "fr"] as const;
export type BenefitLocale = (typeof BENEFIT_LOCALES)[number];

export const BENEFIT_OPPORTUNITY_TYPES = [
  "fees",
  "interest",
  "fx",
  "fxMarkup",
  "commissions",
  "fundFees",
  "insurance",
  "price",
  "leak",
  "idle",
  "referral",
] as const;
export type BenefitOpportunityType = (typeof BENEFIT_OPPORTUNITY_TYPES)[number];

export type BenefitConfidence = "high" | "medium" | "low";
export type BenefitEligibility = "likely" | "checkTerms" | "unlikely";
export type BenefitMatchKind = "partnerOffer" | "reviewOnly";

export interface BenefitEligibilityRules {
  newCustomerOnly: boolean;
  minDeposit: number | null;
  minMonthlyTransfer: number | null;
  minActivityDays: number | null;
  requiresCode: string | null;
  earlyClosurePenalty: boolean;
}

export interface BenefitTranslation {
  title: string;
  summary: string;
  valueLabel: string;
  steps: string[];
  terms: string;
  eligibilityNote: string;
}

export interface BenefitMatchRules {
  opportunityTypes: BenefitOpportunityType[];
  categories: string[];
  /** The most this offer can save a household a year, used to cap estimates. */
  maxSaving: number;
  /** A conservative typical annual value, used only to pick between alternatives. */
  estimatedValue: number;
}

export interface BenefitOffer {
  id: string;
  category: BenefitCategory;
  partner: string;
  eligibility: BenefitEligibilityRules;
  ctaUrl: string;
  termsUrl: string;
  sourceUrl: string;
  validFrom: string;
  /** null means no published end date. */
  validUntil: string | null;
  lastVerified: string;
  affiliate: boolean;
  /** Surfaced as the featured "new offer" above the filters and tabs. */
  featured?: boolean;
  /** Shows the full referral URL with a copy button. */
  referralLink?: boolean;
  /** Display-only. Never used for inclusion, filtering or order. */
  compensation?: string | null;
  disclosure: Record<BenefitLocale, string>;
  translations: Record<BenefitLocale, BenefitTranslation>;
  match: BenefitMatchRules;
  sortValue: number;
}

export interface BenefitMatch {
  id: string;
  benefitId: string;
  opportunityType: BenefitOpportunityType;
  title: string;
  reason: string;
  evidence: string[];
  estimatedAnnualSaving: number;
  savingBasis: string;
  confidence: BenefitConfidence;
  eligibility: BenefitEligibility;
  kind: BenefitMatchKind;
  actionHref: string;
  dismissKey: string;
  /** True when the offer has not been verified for more than 90 days. */
  stale: boolean;
}

export interface BenefitAsset {
  id: number;
  name: string;
  type: string;
  valueIls: number | null;
  monthlyDeposit: number | null;
  feeDeposit: number | null;
  feeBalance: number | null;
}

export type BenefitPolicy = Pick<
  InsurancePolicy,
  "name" | "kind" | "insured" | "monthlyPremium"
> & {
  archived?: boolean;
};

export interface MatchBenefitsInput {
  suggestions: Suggestion[];
  transactions: SuggestionTxn[];
  assets?: BenefitAsset[];
  policies?: BenefitPolicy[];
  today: string;
  catalog: BenefitOffer[];
  locale?: BenefitLocale;
  /** Personalized matching is on by default and can be turned off in Settings. */
  enabled?: boolean;
  /** Checking balance known from synced accounts, when available. */
  checking?: number;
  /** Liquid cash and deposits known from assets, when available. */
  liquid?: number;
  dismissed?: Iterable<string>;
}

export const CATEGORY_ORDER: BenefitCategory[] = ["bank", "trading", "everyday", "cashflow"];
export const CONFIDENCE_ORDER: Record<BenefitConfidence, number> = { high: 0, medium: 1, low: 2 };
export const MIN_SAVING = 100;
export const STALE_DAYS = 90;
