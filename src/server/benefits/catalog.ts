import "server-only";

import catalog from "../../../data/benefits.json";
import { parseBenefitCatalog, type BenefitOffer } from "@/lib/benefits";

let cached: BenefitOffer[] | null = null;

/** The shared catalog, validated once. Imported as JSON so the standalone build ships it. */
export function getBenefitCatalog(): BenefitOffer[] {
  if (!cached) cached = parseBenefitCatalog(catalog);
  return cached;
}
