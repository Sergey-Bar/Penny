/**
 * Form 161d (fixation of rights): estimate the exemption basket before the first annuity.
 *
 * The 2026 official guide states a ₪9,430 monthly "qualifying pension" ceiling, a 57.5% exemption
 * rate and a ₪976,005 exempt capital basket (9,430 × 57.5% × 180). Past exempt severance reduces
 * the basket through the 1.35 combination formula for up to 32 years; a past exempt lump-sum
 * conversion reduces it one for one. Every figure is an estimate with a range, and the output says
 * to check with the Tax Authority. Penny never files Form 161d or advises on the choice.
 */
import { IL } from "./il-defaults";

export interface Form161dParameters {
  year: number;
  qualifyingPensionCeiling: number;
  exemptionRate: number;
  capitalMultiplier: number;
  /** Maximum monthly exemption: ceiling × rate. */
  maxMonthlyExemption: number;
  /** Minimum pension that must remain after a lump-sum conversion. */
  minimumAnnuityAfterConversion: number;
  source: string;
  checkedOn: string;
  reviewed: boolean;
}

export const FORM_161D_2026: Form161dParameters = {
  year: 2026,
  qualifyingPensionCeiling: 9_430,
  exemptionRate: 0.575,
  capitalMultiplier: 180,
  maxMonthlyExemption: Math.round(9_430 * 0.575 * 100) / 100,
  minimumAnnuityAfterConversion: 5_306,
  source: "https://www.gov.il/he/pages/2026-filling-out-form-161d",
  checkedOn: "2026-12-08",
  reviewed: true,
};

export interface Form161dInput {
  /** The monthly qualifying pension before exemption. */
  monthlyPension: number;
  /** Years of service used for the 32-year severance calculation. */
  serviceYears: number;
  /** Exempt severance withdrawn in the past, in shekels. */
  pastExemptSeverance: number;
  /** Exempt lump-sum conversion already used, in shekels. */
  pastExemptConversion: number;
  /** Whether the person plans a further exempt conversion; the remaining basket funds it. */
  plannedConversion?: number;
  parameters?: Form161dParameters;
}

export interface Form161dEstimate {
  parameters: Form161dParameters;
  /** The full basket before reductions. */
  basket: number;
  /** The severance amount that enters the combination formula (years up to 32, ×1.35). */
  severanceReduction: number;
  conversionReduction: number;
  remainingBasket: number;
  /** Monthly exemption from the remaining basket, capped by the ceiling × rate. */
  monthlyExemption: number;
  /** The part of the monthly pension that stays taxable. */
  monthlyTaxable: number;
  /** The exemption rate that applies to the actual pension. */
  effectiveRate: number;
  /** A ±5% range for the personal calculation. */
  range: { low: number; high: number };
  /** What is left for a future conversion, if any. */
  conversionCapacity: number;
  warnings: string[];
  checklist: Form161dChecklist;
}

export interface Form161dChecklist {
  timing: string;
  documents: string[];
  steps: string[];
  source: string;
  year: number;
}

export function form161dChecklist(parameters = FORM_161D_2026): Form161dChecklist {
  return {
    timing:
      "Before the first annuity payment. The fixation is done once; changing it later is limited.",
    documents: [
      "Form 106 and the last payslip from every employer",
      "Form 161 from every employer (severance and pension components)",
      "The pension fund's annuity quote and the expected first payment",
      "Records of past exempt severance or lump-sum conversions",
      "The Tax Authority's current Form 161d guide and form",
    ],
    steps: [
      "Collect every past severance and conversion record before choosing.",
      "Ask the pension payer for the expected qualifying annuity and its start date.",
      "Compare the exemption that remains for the monthly annuity with a conversion.",
      "File Form 161d with the assessing officer and keep the approval.",
      "Tell every pension payer the approved exemption before the first payment.",
    ],
    source: parameters.source,
    year: parameters.year,
  };
}

const round2 = (value: number) => Math.round(value * 100) / 100;
const nonNegative = (value: number) => (Number.isFinite(value) && value > 0 ? value : 0);

/**
 * Estimate the basket and the monthly exemption with and without past severance. The result is a
 * range; the low end assumes the assessor accepts every past record, the high end a 5% variance.
 */
export function estimate161d(input: Form161dInput): Form161dEstimate {
  const parameters = input.parameters ?? FORM_161D_2026;
  const basket = round2(
    parameters.qualifyingPensionCeiling * parameters.exemptionRate * parameters.capitalMultiplier,
  );
  const serviceYears = Math.max(0, nonNegative(input.serviceYears));
  const countedYears = Math.min(32, serviceYears);
  const severance = nonNegative(input.pastExemptSeverance);
  // Official example: exempt severance × 32/40 × 1.35 enters the basket reduction.
  const severanceReduction = round2(
    serviceYears > 0 ? severance * (countedYears / serviceYears) * 1.35 : 0,
  );
  const conversionReduction = round2(nonNegative(input.pastExemptConversion));
  const remainingBasket = round2(Math.max(0, basket - severanceReduction - conversionReduction));
  const monthlyFromBasket = round2(remainingBasket / parameters.capitalMultiplier);
  const monthlyPension = nonNegative(input.monthlyPension);
  const qualifyingMonthly = Math.min(monthlyPension, parameters.qualifyingPensionCeiling);
  const monthlyExemption = round2(
    Math.min(
      parameters.maxMonthlyExemption,
      monthlyFromBasket,
      qualifyingMonthly * parameters.exemptionRate,
    ),
  );
  const monthlyTaxable = round2(Math.max(0, monthlyPension - monthlyExemption));
  const effectiveRate =
    qualifyingMonthly > 0
      ? Math.min(parameters.exemptionRate, monthlyExemption / qualifyingMonthly)
      : 0;
  const plannedConversion = round2(nonNegative(input.plannedConversion ?? 0));
  const conversionCapacity = round2(Math.max(0, remainingBasket - plannedConversion));
  const variance = 0.05;
  const warnings = [
    "Estimate only. The assessing officer calculates the final basket from your records.",
    "Check the current Tax Authority guide and Form 161d before the first annuity.",
  ];
  if (severance > 0) {
    warnings.push(
      "Past exempt severance reduces the monthly exemption through the 1.35 combination formula.",
    );
  }
  if (plannedConversion > remainingBasket) {
    warnings.push("The planned conversion is larger than the remaining basket.");
  }
  if (
    plannedConversion > 0 &&
    monthlyPension - plannedConversion / parameters.capitalMultiplier <
      parameters.minimumAnnuityAfterConversion
  ) {
    warnings.push(
      `A conversion must leave at least ₪${parameters.minimumAnnuityAfterConversion} a month of annuity.`,
    );
  }
  return {
    parameters,
    basket,
    severanceReduction,
    conversionReduction,
    remainingBasket,
    monthlyExemption,
    monthlyTaxable,
    effectiveRate,
    range: {
      low: round2(monthlyExemption * (1 - variance)),
      high: round2(Math.min(parameters.maxMonthlyExemption, monthlyExemption * (1 + variance))),
    },
    conversionCapacity,
    warnings,
    checklist: form161dChecklist(parameters),
  };
}

/** The annual value of the monthly exemption, for comparing with a one-off conversion. */
export function annualExemption(estimate: Form161dEstimate): number {
  return round2(estimate.monthlyExemption * 12);
}

/** A stable "as of" line for the screen and the export. */
export function form161dSourceLine(parameters = FORM_161D_2026): string {
  return `Form 161d · ${parameters.year} · ${parameters.source} · checked ${parameters.checkedOn}${parameters.reviewed ? "" : " · reviewer pending"}`;
}

/** The tax year the figures belong to; the default is the current dated pack. */
export function current161dYear(): number {
  return IL.year;
}
