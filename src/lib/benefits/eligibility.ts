import type {
  BenefitCategory,
  BenefitEligibility,
  BenefitMatch,
  BenefitOffer,
  BenefitOpportunityType,
} from "./types";
import { CATEGORY_ORDER, CONFIDENCE_ORDER, MIN_SAVING, STALE_DAYS } from "./types";
import { sortBenefitMatches } from "./display";

export function isExpired(offer: Pick<BenefitOffer, "validUntil">, today: string): boolean {
  return offer.validUntil != null && offer.validUntil < today;
}

export function isActive(
  offer: Pick<BenefitOffer, "validFrom" | "validUntil">,
  today: string,
): boolean {
  return offer.validFrom <= today && !isExpired(offer, today);
}

export function isStale(
  offer: Pick<BenefitOffer, "lastVerified">,
  today: string,
  maxDays = STALE_DAYS,
): boolean {
  const ageDays =
    (Date.parse(`${today.slice(0, 10)}T12:00:00Z`) -
      Date.parse(`${offer.lastVerified.slice(0, 10)}T12:00:00Z`)) /
    86_400_000;
  return !Number.isFinite(ageDays) || ageDays < 0 || ageDays > maxDays;
}

function categoryRank(category: BenefitCategory): number {
  return CATEGORY_ORDER.indexOf(category);
}

export function activeBenefitOffers(offers: BenefitOffer[], today: string): BenefitOffer[] {
  return offers
    .filter((offer) => isActive(offer, today))
    .sort(
      (a, b) => categoryRank(a.category) - categoryRank(b.category) || a.sortValue - b.sortValue,
    );
}

function eligibilityFor(
  offer: BenefitOffer,
  input: { knownBalance?: number; monthlyIncome?: number; months: number },
): BenefitEligibility {
  if (
    offer.eligibility.minDeposit != null &&
    input.knownBalance != null &&
    input.knownBalance < offer.eligibility.minDeposit
  ) {
    return "unlikely";
  }
  if (offer.eligibility.minMonthlyTransfer != null) {
    if (input.monthlyIncome == null) return "checkTerms";
    if (input.monthlyIncome > 0 && input.monthlyIncome < offer.eligibility.minMonthlyTransfer)
      return "unlikely";
  }
  // Never infer "new customer"; thin data or a minimum activity history asks for a terms check.
  const minDays = offer.eligibility.minActivityDays ?? 90;
  if (offer.eligibility.newCustomerOnly || input.months * 30 < minDays) return "checkTerms";
  return "likely";
}

function bestOffer(
  offers: BenefitOffer[],
  amount: number,
  opportunity: BenefitOpportunityType,
  eligibility: { knownBalance?: number; monthlyIncome?: number; months: number },
): BenefitOffer | undefined {
  const candidates = offers.filter((offer) => offer.match.opportunityTypes.includes(opportunity));
  const eligible = candidates.filter((offer) => eligibilityFor(offer, eligibility) !== "unlikely");
  return (eligible.length ? eligible : candidates).sort(
    (a, b) =>
      Math.min(amount, b.match.maxSaving) - Math.min(amount, a.match.maxSaving) ||
      b.match.estimatedValue - a.match.estimatedValue ||
      a.translations.he.steps.length - b.translations.he.steps.length ||
      a.sortValue - b.sortValue,
  )[0];
}

/** Partner matches safe to surface under "For you": data-backed, eligible, fresh, one per offer. */
export function forYouMatches(
  matches: BenefitMatch[],
  offers: BenefitOffer[],
  today: string,
): BenefitMatch[] {
  const byId = new Map(offers.map((offer) => [offer.id, offer]));
  const seen = new Set<string>();
  return sortBenefitMatches(
    matches.filter((match) => {
      const offer = byId.get(match.benefitId);
      if (!offer || !isActive(offer, today)) return false;
      if (match.kind !== "partnerOffer" || match.stale) return false;
      if (match.eligibility === "unlikely") return false;
      if (seen.has(match.benefitId)) return false;
      seen.add(match.benefitId);
      return true;
    }),
    offers,
  );
}

/** Review-only findings for "Worth checking": no affiliate CTA and no partner recommendation. */
export function worthCheckingMatches(matches: BenefitMatch[]): BenefitMatch[] {
  return matches
    .filter((match) => match.kind === "reviewOnly" && match.estimatedAnnualSaving >= MIN_SAVING)
    .sort(
      (a, b) =>
        b.estimatedAnnualSaving - a.estimatedAnnualSaving ||
        CONFIDENCE_ORDER[a.confidence] - CONFIDENCE_ORDER[b.confidence],
    );
}

export { bestOffer, eligibilityFor };
