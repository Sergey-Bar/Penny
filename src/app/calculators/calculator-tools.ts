/**
 * Calculator routes that keep a dedicated view and therefore must be dispatched by
 * `/calculators/[slug]` instead of the generic `CalculatorView`.
 *
 * The old per-calculator route folders are thin shims onto `[slug]` so every historical URL keeps
 * working while the implementation lives in one place.
 */
export const CALCULATOR_TOOL_SLUGS = [
  "bank-fees",
  "clearing-house",
  "credit-points",
  "debt",
  "deposits",
  "growth",
  "lost-money",
  "mortgage",
  "renovation",
  "rights",
  "track",
] as const;

export type CalculatorToolSlug = (typeof CALCULATOR_TOOL_SLUGS)[number];

const TOOL_SLUGS: ReadonlySet<string> = new Set(CALCULATOR_TOOL_SLUGS);

export function isCalculatorToolSlug(slug: string): slug is CalculatorToolSlug {
  return TOOL_SLUGS.has(slug);
}
