import { CALCULATOR_SLUGS, CALCULATORS, computeCalculator, getCalculator } from "./registry";
import type { CalculatorDefinition } from "./types";
export interface PublicCalculator {
  id: string;
  slug: string;
  version: number;
  domain: CalculatorDefinition["domain"];
  sources: CalculatorDefinition["sources"];
  asOf: string;
  assumptions: CalculatorDefinition["assumptions"];
  fields: CalculatorDefinition["fields"];
  labels: CalculatorDefinition["labels"];
}

/** JSON-safe metadata for the static site; the compute function stays in the compiled core. */
export function listCalculators(): PublicCalculator[] {
  return CALCULATORS.map((calculator) => ({
    id: calculator.id,
    slug: calculator.slug,
    version: calculator.version,
    domain: calculator.domain,
    sources: calculator.sources,
    asOf: calculator.asOf,
    assumptions: calculator.assumptions,
    fields: calculator.fields,
    labels: calculator.labels,
  }));
}

export { CALCULATOR_SLUGS, computeCalculator, getCalculator };
