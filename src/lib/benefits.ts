/**
 * Benefits catalog, matching and ranking. Pure and deterministic: no AI, no network, no household
 * data leaves the device. The catalog is the single source shared with the website builder.
 */
export type {
  BenefitAsset,
  BenefitLocale,
  BenefitOffer,
  BenefitMatch,
  BenefitPolicy,
  MatchBenefitsInput,
} from "./benefits/types";
export {
  isExpired,
  isActive,
  isStale,
  activeBenefitOffers,
  forYouMatches,
  worthCheckingMatches,
} from "./benefits/eligibility";
export { offerForMatch, sortBenefitMatches } from "./benefits/display";
export { matchBenefits } from "./benefits/matching";
export { parseBenefitCatalog } from "./benefits/catalog";
