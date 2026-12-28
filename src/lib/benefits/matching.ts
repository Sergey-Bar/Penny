import type { SuggestionTxn } from "../suggestions";
import { addMonths } from "../dates";
import { insuranceOverlaps } from "../insurance";
import { fundFeeGap } from "../money-on-table";
import { shekels } from "../money";
import type {
  BenefitAsset,
  BenefitConfidence,
  BenefitEligibility,
  BenefitLocale,
  BenefitMatch,
  BenefitOffer,
  BenefitOpportunityType,
  BenefitPolicy,
  MatchBenefitsInput,
} from "./types";
import { MIN_SAVING } from "./types";
import { bestOffer, eligibilityFor, isActive, isStale } from "./eligibility";
import { COPY, confidenceFor, fill, shortDate, sortBenefitMatches } from "./display";

const ACCOUNT_FEE = /דמי ניהול חשבון|עמלת חשבון|account fee|monthly account fee/i;
const CARD_FEE = /דמי כרטיס|card fee/i;
const COMMISSION = /עמלת קנייה|עמלת מכירה|עמלת מסחר|commission/i;
const GROCERY_CATEGORIES = new Set([
  "groceries",
  "supermarket",
  "supermarkets",
  "food",
  "grocery",
  "סופרמרקט",
  "מזון",
  "קניות מזון",
]);

const month = (date: string) => date.slice(0, 7);
const clean = (value: string) =>
  value
    .replace(/\s+/g, " ")
    .replace(/[0-9]{4,}/g, "")
    .trim();

function partnerMatch(args: {
  offer: BenefitOffer;
  opportunity: BenefitOpportunityType;
  locale: BenefitLocale;
  estimated: number;
  reason: string;
  basis: string;
  evidence: string[];
  eligibility: BenefitEligibility;
  confidence: BenefitConfidence;
  stale: boolean;
}): BenefitMatch {
  return {
    id: `benefit-match:${args.offer.id}:${args.opportunity}`,
    benefitId: args.offer.id,
    opportunityType: args.opportunity,
    title: args.offer.translations[args.locale].title,
    reason: args.reason,
    evidence: args.evidence,
    estimatedAnnualSaving: Math.round(args.estimated),
    savingBasis: args.basis,
    confidence: args.confidence,
    eligibility: args.eligibility,
    kind: "partnerOffer",
    actionHref: args.offer.ctaUrl,
    dismissKey: `benefit:${args.offer.id}`,
    stale: args.stale,
  };
}

function reviewMatch(args: {
  benefitId: string;
  opportunity: BenefitOpportunityType;
  title: string;
  reason: string;
  evidence: string[];
  estimated: number;
  basis: string;
  confidence: BenefitConfidence;
  actionHref: string;
}): BenefitMatch {
  return {
    id: `benefit-match:${args.benefitId}`,
    benefitId: args.benefitId,
    opportunityType: args.opportunity,
    title: args.title,
    reason: args.reason,
    evidence: args.evidence,
    estimatedAnnualSaving: Math.round(args.estimated),
    savingBasis: args.basis,
    confidence: args.confidence,
    eligibility: "checkTerms",
    kind: "reviewOnly",
    actionHref: args.actionHref,
    dismissKey: `benefit:${args.benefitId}`,
    stale: false,
  };
}

function sumMatching(txns: SuggestionTxn[], regex: RegExp, today: string, exclude?: RegExp) {
  const todayDay = today.slice(0, 10);
  const since = addMonths(todayDay, -12);
  let total = 0;
  let count = 0;
  for (const txn of txns) {
    const day = txn.date.slice(0, 10);
    if (txn.amount === 0 || day <= since || day > todayDay) continue;
    if (!regex.test(txn.description)) continue;
    if (exclude?.test(txn.description)) continue;
    total -= txn.amount;
    if (txn.amount < 0) count++;
  }
  return { total: Math.max(0, total), count };
}

function fundNames(assets: BenefitAsset[]): { names: string[]; gap: number } {
  const names: string[] = [];
  let gap = 0;
  for (const asset of assets) {
    const value = fundFeeGap(asset);
    if (value >= MIN_SAVING) {
      names.push(asset.name);
      gap += value;
    }
  }
  return { names, gap };
}

function insuranceGap(policies: BenefitPolicy[]): { names: string[]; yearly: number } {
  const active = policies.filter((policy) => !policy.archived);
  const overlaps = insuranceOverlaps(active);
  const names: string[] = [];
  let yearly = 0;
  for (const overlap of overlaps) {
    const kind = overlap.kind === "shaban" ? "shaban" : overlap.policyKind;
    const premiums = active
      .filter(
        (policy) =>
          overlap.names.includes(policy.name) &&
          (policy.insured ?? "").trim().replace(/\s+/g, " ").toLowerCase() ===
            overlap.who.toLowerCase() &&
          (policy.kind === kind || (kind === "life" && policy.kind === "mortgage_life")),
      )
      .map((policy) => policy.monthlyPremium)
      .sort((a, b) => a - b);
    const saving = overlap.kind === "life" || premiums.length === 0 ? 0 : premiums[0] * 12;
    if (saving >= MIN_SAVING) {
      names.push(overlap.names.join(", "));
      yearly += saving;
    }
  }
  return { names, yearly };
}

function dataMonths(txns: SuggestionTxn[]): number {
  return new Set(txns.map((txn) => month(txn.date))).size;
}

function monthlyIncome(txns: SuggestionTxn[]): number | undefined {
  const months = new Set<string>();
  let total = 0;
  for (const txn of txns) {
    if (txn.kind === "income" && txn.amount > 0) {
      months.add(month(txn.date));
      total += txn.amount;
    }
  }
  return months.size ? total / months.size : undefined;
}

function computedLiquid(assets: BenefitAsset[]): number | undefined {
  const liquidTypes = new Set(["cash", "deposit"]);
  const rows = assets.filter(
    (asset): asset is BenefitAsset & { valueIls: number } =>
      liquidTypes.has(asset.type) && asset.valueIls != null,
  );
  return rows.length ? rows.reduce((sum, asset) => sum + asset.valueIls, 0) : undefined;
}

function computedChecking(assets: BenefitAsset[]): number | undefined {
  const rows = assets.filter(
    (asset): asset is BenefitAsset & { valueIls: number } =>
      (asset.type === "cash" || asset.type === "bank") && asset.valueIls != null,
  );
  return rows.length ? rows.reduce((sum, asset) => sum + asset.valueIls, 0) : undefined;
}

function computedKnownBalance(assets: BenefitAsset[]): number | undefined {
  const types = new Set(["cash", "deposit", "bank"]);
  const moneyMarket = /כספית|money.?market/i;
  const rows = assets.filter(
    (asset) =>
      asset.valueIls != null &&
      (types.has(asset.type) || (asset.type === "fund" && moneyMarket.test(asset.name))),
  );
  return rows.length
    ? rows.reduce((sum, asset) => {
        const liability = (asset as BenefitAsset & { isLiability?: boolean }).isLiability === true;
        return sum + (liability ? -1 : 1) * (asset.valueIls ?? 0);
      }, 0)
    : undefined;
}

/**
 * Matches the existing suggestion/asset/policy signals to catalog offers. Returns at most one
 * partner offer per opportunity and review-only findings for the rest. Never sums overlapping
 * offers and never uses compensation metadata in ordering.
 */
export function matchBenefits(input: MatchBenefitsInput): BenefitMatch[] {
  if (input.enabled === false) return [];
  const locale = input.locale ?? "he";
  const copy = COPY[locale];
  const offers = input.catalog.filter((offer) => isActive(offer, input.today));
  const months = dataMonths(input.transactions);
  const thin = months < 3;
  const income = monthlyIncome(input.transactions);
  const liquid = input.liquid ?? computedLiquid(input.assets ?? []);
  const checking = input.checking ?? computedChecking(input.assets ?? []);
  // Checking and liquid assets are separate pools (bank accounts vs cash/deposits); summing every
  // known liquid type once avoids undercounting a household that holds both. With no liquid
  // account at all the balance is unknown — not zero.
  const fromAssets = computedKnownBalance(input.assets ?? []);
  const hasExplicit = (checking != null && checking > 0) || (liquid != null && liquid > 0);
  const knownBalance =
    fromAssets != null
      ? fromAssets
      : hasExplicit
        ? Math.max(checking ?? 0, liquid ?? 0) + Math.min(checking ?? 0, liquid ?? 0)
        : undefined;
  const eligibilityInput = { knownBalance, monthlyIncome: income, months };
  const dismissed = new Set(input.dismissed ?? []);
  const out: BenefitMatch[] = [];
  let priceYearly = 0;
  const priceNames: string[] = [];

  const offerEligibility = (offer: BenefitOffer) => eligibilityFor(offer, eligibilityInput);
  const stale = (offer: BenefitOffer) => isStale(offer, input.today);
  const evidence = (offer: BenefitOffer, count: number) => {
    const rows = [
      fill(copy.evidenceCharges, { count, months: Math.max(months, 1) }),
      fill(copy.evidenceOffer, { date: shortDate(offer.lastVerified, locale) }),
    ];
    if (thin) rows.push(copy.evidenceThin);
    return rows;
  };

  for (const suggestion of input.suggestions) {
    if (suggestion.type === "fees") {
      const offer = bestOffer(offers, suggestion.yearly, "fees", eligibilityInput);
      if (offer) {
        const estimated = Math.min(suggestion.yearly, offer.match.maxSaving);
        if (estimated >= MIN_SAVING) {
          const breakdown = {
            account: sumMatching(input.transactions, ACCOUNT_FEE, input.today, COMMISSION).total,
            card: sumMatching(input.transactions, CARD_FEE, input.today).total,
          };
          const split =
            breakdown.account > 0 && breakdown.card > 0
              ? fill(copy.feeSplit, {
                  account: shekels(breakdown.account, locale),
                  card: shekels(breakdown.card, locale),
                })
              : breakdown.account > 0
                ? fill(copy.feeSplitAccount, {
                    amount: shekels(breakdown.account, locale),
                  })
                : breakdown.card > 0
                  ? fill(copy.feeSplitCard, {
                      amount: shekels(breakdown.card, locale),
                    })
                  : null;
          out.push(
            partnerMatch({
              offer,
              locale,
              opportunity: "fees",
              estimated,
              reason: fill(copy.feesReason, { amount: shekels(suggestion.yearly, locale) }),
              basis: fill(copy.feesBasis, { cap: shekels(offer.match.maxSaving, locale) }),
              evidence: [...evidence(offer, suggestion.count), ...(split ? [split] : [])],
              eligibility: offerEligibility(offer),
              confidence: confidenceFor(estimated, months),
              stale: stale(offer),
            }),
          );
        }
      } else if (suggestion.yearly >= MIN_SAVING) {
        out.push(
          reviewMatch({
            benefitId: "review:fees",
            opportunity: "fees",
            title: copy.feesTitle,
            reason: fill(copy.feesReason, { amount: shekels(suggestion.yearly, locale) }),
            evidence: [
              fill(copy.evidenceCharges, { count: suggestion.count, months: Math.max(months, 1) }),
            ],
            estimated: suggestion.yearly,
            basis: copy.feesReviewBasis,
            confidence: confidenceFor(suggestion.yearly, months),
            actionHref: "/transactions",
          }),
        );
      }
    }

    if (suggestion.type === "fx") {
      const offer = bestOffer(offers, suggestion.yearly, "fx", eligibilityInput);
      if (offer) {
        const estimated = Math.min(suggestion.yearly, offer.match.maxSaving);
        if (estimated >= MIN_SAVING) {
          out.push(
            partnerMatch({
              offer,
              locale,
              opportunity: "fx",
              estimated,
              reason: fill(copy.fxReason, { amount: shekels(suggestion.yearly, locale) }),
              basis: fill(copy.fxBasis, { cap: shekels(offer.match.maxSaving, locale) }),
              evidence: evidence(offer, 1),
              eligibility: offerEligibility(offer),
              confidence: confidenceFor(estimated, months),
              stale: stale(offer),
            }),
          );
        }
      } else if (suggestion.yearly >= MIN_SAVING) {
        out.push(
          reviewMatch({
            benefitId: "review:fx",
            opportunity: "fx",
            title: copy.fxTitle,
            reason: fill(copy.fxReason, { amount: shekels(suggestion.yearly, locale) }),
            evidence: [fill(copy.evidenceMonths, { months: Math.max(months, 1) })],
            estimated: suggestion.yearly,
            basis: copy.fxReviewBasis,
            confidence: confidenceFor(suggestion.yearly, months),
            actionHref: "/transactions",
          }),
        );
      }
    }

    if (suggestion.type === "fxMarkup") {
      const offer = bestOffer(offers, suggestion.total, "fxMarkup", eligibilityInput);
      if (offer) {
        const estimated = Math.min(suggestion.total, offer.match.maxSaving);
        if (estimated >= MIN_SAVING) {
          out.push(
            partnerMatch({
              offer,
              locale,
              opportunity: "fxMarkup",
              estimated,
              reason: fill(copy.fxMarkupReason, { amount: shekels(suggestion.total, locale) }),
              basis: fill(copy.fxMarkupBasis, { cap: shekels(offer.match.maxSaving, locale) }),
              evidence: evidence(offer, suggestion.count),
              eligibility: offerEligibility(offer),
              confidence: confidenceFor(estimated, months),
              stale: stale(offer),
            }),
          );
        }
      } else if (suggestion.total >= MIN_SAVING) {
        out.push(
          reviewMatch({
            benefitId: "review:fx-markup",
            opportunity: "fxMarkup",
            title: copy.fxMarkupTitle,
            reason: fill(copy.fxMarkupReason, { amount: shekels(suggestion.total, locale) }),
            evidence: [
              fill(copy.evidenceCharges, { count: suggestion.count, months: Math.max(months, 1) }),
            ],
            estimated: suggestion.total,
            basis: copy.fxMarkupReviewBasis,
            confidence: confidenceFor(suggestion.total, months),
            actionHref: "/transactions",
          }),
        );
      }
    }

    if (suggestion.type === "commissions") {
      const offer = bestOffer(offers, suggestion.yearly, "commissions", eligibilityInput);
      if (offer) {
        const estimated = Math.min(suggestion.yearly, offer.match.maxSaving);
        if (estimated >= MIN_SAVING) {
          out.push(
            partnerMatch({
              offer,
              locale,
              opportunity: "commissions",
              estimated,
              reason: fill(copy.commissionsReason, { amount: shekels(suggestion.yearly, locale) }),
              basis: fill(copy.commissionsBasis, { cap: shekels(offer.match.maxSaving, locale) }),
              evidence: evidence(offer, suggestion.count),
              eligibility: offerEligibility(offer),
              confidence: confidenceFor(estimated, months),
              stale: stale(offer),
            }),
          );
        }
      } else if (suggestion.yearly >= MIN_SAVING) {
        out.push(
          reviewMatch({
            benefitId: "review:commissions",
            opportunity: "commissions",
            title: copy.commissionsTitle,
            reason: fill(copy.commissionsReason, { amount: shekels(suggestion.yearly, locale) }),
            evidence: [
              fill(copy.evidenceCharges, { count: suggestion.count, months: Math.max(months, 1) }),
            ],
            estimated: suggestion.yearly,
            basis: copy.commissionsReviewBasis,
            confidence: confidenceFor(suggestion.yearly, months),
            actionHref: "/investments",
          }),
        );
      }
    }

    if (suggestion.type === "interest" && suggestion.yearly >= MIN_SAVING) {
      out.push(
        reviewMatch({
          benefitId: "review:overdraft",
          opportunity: "interest",
          title: copy.interestTitle,
          reason: fill(copy.interestReason, { amount: shekels(suggestion.yearly, locale) }),
          evidence: [fill(copy.evidenceMonths, { months: Math.max(months, 1) })],
          estimated: suggestion.yearly,
          basis: copy.interestBasis,
          confidence: confidenceFor(suggestion.yearly, months),
          actionHref: "/loans",
        }),
      );
    }

    if (suggestion.type === "price") {
      const yearly = (suggestion.to - suggestion.from) * 12;
      if (yearly > 0) {
        priceYearly += yearly;
        priceNames.push(suggestion.name);
      }
    }

    if (suggestion.type === "leak") {
      const annual = suggestion.monthly * 12;
      const category = input.transactions
        .filter((txn) => clean(txn.description) === suggestion.name)
        .map((txn) => txn.categoryName ?? "")
        .find((name) => GROCERY_CATEGORIES.has(name.toLowerCase()));
      const offer = category ? bestOffer(offers, annual, "leak", eligibilityInput) : undefined;
      if (offer) {
        const estimated = Math.min(Math.round(annual * 0.07), offer.match.maxSaving);
        if (estimated >= MIN_SAVING) {
          out.push(
            partnerMatch({
              offer,
              locale,
              opportunity: "leak",
              estimated,
              reason: fill(copy.groceryReason, {
                name: suggestion.name,
                amount: shekels(annual, locale),
              }),
              basis: fill(copy.groceryBasis, { cap: shekels(offer.match.maxSaving, locale) }),
              evidence: [
                fill(copy.evidenceCharges, {
                  count: suggestion.count,
                  months: Math.max(months, 1),
                }),
                fill(copy.evidenceOffer, { date: shortDate(offer.lastVerified, locale) }),
              ],
              eligibility: offerEligibility(offer),
              confidence: confidenceFor(estimated, months),
              stale: stale(offer),
            }),
          );
        }
      } else if (annual >= MIN_SAVING) {
        out.push(
          reviewMatch({
            benefitId: `review:leak:${suggestion.name}`,
            opportunity: "leak",
            title: copy.leakTitle,
            reason: fill(copy.leakReason, {
              count: suggestion.count,
              name: suggestion.name,
              amount: shekels(annual, locale),
            }),
            evidence: [fill(copy.evidenceItems, { names: suggestion.name })],
            estimated: annual,
            basis: copy.leakBasis,
            confidence: confidenceFor(annual, months),
            actionHref: "/recurring",
          }),
        );
      }
    }

    if (suggestion.type === "idle") {
      const yearly = suggestion.amount * 0.04;
      if (yearly >= MIN_SAVING) {
        out.push(
          reviewMatch({
            benefitId: "review:idle",
            opportunity: "idle",
            title: copy.idleTitle,
            reason: fill(copy.idleReason, { amount: shekels(suggestion.amount, locale) }),
            evidence: [fill(copy.evidenceMonths, { months: Math.max(months, 1) })],
            estimated: yearly,
            basis: copy.idleBasis,
            confidence: confidenceFor(yearly, months),
            actionHref: "/investments",
          }),
        );
      }
    }
  }

  if (priceYearly >= MIN_SAVING) {
    out.push(
      reviewMatch({
        benefitId: "review:price",
        opportunity: "price",
        title: copy.priceTitle,
        reason: fill(copy.priceReason, { amount: shekels(priceYearly, locale) }),
        evidence: [fill(copy.evidenceItems, { names: priceNames.join(", ") })],
        estimated: priceYearly,
        basis: copy.priceBasis,
        confidence: confidenceFor(priceYearly, months),
        actionHref: "/recurring",
      }),
    );
  }

  const funds = fundNames(input.assets ?? []);
  if (funds.gap >= MIN_SAVING) {
    out.push(
      reviewMatch({
        benefitId: "review:fund-fees",
        opportunity: "fundFees",
        title: copy.fundFeesTitle,
        reason: fill(copy.fundFeesReason, { amount: shekels(funds.gap, locale) }),
        evidence: [fill(copy.evidenceFunds, { names: funds.names.join(", ") })],
        estimated: funds.gap,
        basis: copy.fundFeesBasis,
        confidence: confidenceFor(funds.gap, months),
        actionHref: "/investments",
      }),
    );
  }

  const insurance = insuranceGap(input.policies ?? []);
  if (insurance.yearly >= MIN_SAVING) {
    out.push(
      reviewMatch({
        benefitId: "review:insurance",
        opportunity: "insurance",
        title: copy.insuranceTitle,
        reason: fill(copy.insuranceReason, { amount: shekels(insurance.yearly, locale) }),
        evidence: [fill(copy.evidencePolicies, { names: insurance.names.join(" · ") })],
        estimated: insurance.yearly,
        basis: copy.insuranceBasis,
        confidence: confidenceFor(insurance.yearly, months),
        actionHref: "/insurance",
      }),
    );
  }

  const unique = new Map<string, BenefitMatch>();
  for (const match of out) {
    if (dismissed.has(match.dismissKey)) continue;
    if (!unique.has(match.id)) unique.set(match.id, match);
  }
  return sortBenefitMatches([...unique.values()], input.catalog);
}
