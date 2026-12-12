import type { CalculatorDefinition, CalculatorOutput } from "./types";
import { capitalLossOffset, compound, fees, goal, inflationCalculator } from "./savings";
import { credit, leaseBuy, loanCalculator, mortgageCalculator } from "./loans";
import { budget, net } from "./income";
import { annuity, emergency, fire, severance } from "./planning";

export const CALCULATORS: readonly CalculatorDefinition[] = [
  compound,
  fees,
  inflationCalculator,
  goal,
  mortgageCalculator,
  loanCalculator,
  credit,
  leaseBuy,
  net,
  budget,
  emergency,
  fire,
  annuity,
  severance,
  capitalLossOffset,
];

export const CALCULATOR_SLUGS = CALCULATORS.map((calculator) => calculator.slug);

const BY_SLUG = new Map(CALCULATORS.map((calculator) => [calculator.slug, calculator]));

export function getCalculator(slug: string): CalculatorDefinition | null {
  return BY_SLUG.get(slug) ?? null;
}

export function computeCalculator(
  slug: string,
  inputs: Record<string, number>,
): CalculatorOutput | null {
  return getCalculator(slug)?.compute(inputs) ?? null;
}

export function defaultInputs(calculator: CalculatorDefinition): Record<string, number> {
  return Object.fromEntries(calculator.fields.map((field) => [field.id, field.defaultValue]));
}
