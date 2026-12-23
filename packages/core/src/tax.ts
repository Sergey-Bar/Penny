/**
 * Israeli personal-tax estimates for the 2026 tax year.
 *
 * The rules and figures come from `./il` (one dated copy shared with the app). These are
 * estimates for planning, not a tax return: losses, carry-forwards, exemptions, credit-point
 * eligibility and the surtax on non-capital income need a professional review.
 */
import { IL } from "./il";

const round2 = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;

export type MonthlyTaxBrackets = readonly (readonly [upTo: number, rate: number])[];

export type TaxYear = 2026 | 2027;

/**
 * A dated tax pack. The 2027 pack carries the 2026 figures forward until the January 2027
 * Tax Authority booklet is published, and says so (`provisional: true`) instead of inventing numbers.
 */
export interface TaxPack {
  year: TaxYear;
  checkedOn: string;
  source: string;
  basis: "published" | "carried-forward";
  provisional: boolean;
  brackets: MonthlyTaxBrackets;
  surtaxThresholdAnnual: number;
  surtaxRate: number;
  rentalFlatRate: number;
  capitalGainsRate: number;
  substantialShareholderRate: number;
}

export const SUBSTANTIAL_SHAREHOLDER_RATE = 0.3;

export const TAX_PACKS: Record<TaxYear, TaxPack> = {
  2026: {
    year: 2026,
    checkedOn: "2026-11",
    source: "Israel Tax Authority 2026 brackets and surtax; see packages/core/src/il.ts",
    basis: "published",
    provisional: false,
    brackets: IL.taxBracketsMonthly,
    surtaxThresholdAnnual: IL.surtax.thresholdAnnual,
    surtaxRate: IL.surtax.rate,
    rentalFlatRate: IL.rentalFlatRate,
    capitalGainsRate: IL.capitalGainsTax,
    substantialShareholderRate: SUBSTANTIAL_SHAREHOLDER_RATE,
  },
  2027: {
    year: 2027,
    checkedOn: "2026-12-21",
    source:
      "2026 Tax Authority figures carried forward until the January 2027 deductions booklet is published",
    basis: "carried-forward",
    provisional: true,
    brackets: IL.taxBracketsMonthly,
    surtaxThresholdAnnual: IL.surtax.thresholdAnnual,
    surtaxRate: IL.surtax.rate,
    rentalFlatRate: IL.rentalFlatRate,
    capitalGainsRate: IL.capitalGainsTax,
    substantialShareholderRate: SUBSTANTIAL_SHAREHOLDER_RATE,
  },
};

export function taxPack(year: number): TaxPack {
  return year === 2027 ? TAX_PACKS[2027] : TAX_PACKS[2026];
}

export interface TaxFormChecklistItem {
  form: "1320" | "1325" | "867" | "135";
  relevant: boolean;
  reason: string;
}

export interface SalaryInput {
  /** Gross salary before employee pension and study-fund deductions. */
  grossMonthly: number;
  /** Eligible credit points, including the base 2.25/2.75. */
  creditPoints?: number;
  /** Employee pension contribution, percent of gross. */
  pensionPct?: number;
  /** Employee study-fund contribution, percent of gross. */
  studyPct?: number;
}

export interface SalaryBreakdown {
  grossMonthly: number;
  incomeTax: number;
  nationalInsurance: number;
  pension: number;
  studyFund: number;
  credits: number;
  pensionCredit: number;
  netMonthly: number;
  effectiveTaxRate: number;
}

export interface SelfEmployedBreakdown {
  profitMonthly: number;
  incomeTax: number;
  nationalInsurance: number;
  mandatoryPension: number;
  netMonthly: number;
  effectiveTaxRate: number;
}

export interface CapitalGainsBreakdown {
  gain: number;
  baseTax: number;
  surtax: number;
  totalTax: number;
  net: number;
  effectiveRate: number;
}

export interface TaxCenterInput {
  salary?: SalaryInput & { months?: number };
  selfEmployment?: { profitMonthly: number; creditPoints?: number; months?: number };
  rental?: {
    grossMonthly: number;
    months?: number;
    expensesMonthly?: number;
    track?: "flat" | "marginal";
    marginalRate?: number;
  };
  capitalGains?: {
    proceeds: number;
    costBasis: number;
    losses?: number;
    substantialShareholder?: boolean;
  };
  dividends?: number;
  /** Substantial shareholder (25%+ holder) pays 30% on dividends and real capital gains. */
  substantialShareholder?: boolean;
  /** Other annual income used only to locate the surtax threshold. */
  otherAnnualIncome?: number;
  taxYear?: TaxYear;
}

export interface TaxCenterResult {
  grossAnnual: number;
  incomeTax: number;
  nationalInsurance: number;
  rentalTax: number;
  capitalTax: number;
  totalTax: number;
  netAnnual: number;
  effectiveRate: number;
  marginalRate: number;
  taxYear: TaxYear;
  taxPack: TaxPack;
  monthlyTaxReserve: number;
  formsChecklist: TaxFormChecklistItem[];
}

/** Marginal income tax on one month of taxable income, before credit points. */
export function monthlyIncomeTax(
  taxableMonthly: number,
  brackets: MonthlyTaxBrackets = IL.taxBracketsMonthly,
): number {
  const income = Math.max(0, taxableMonthly);
  let tax = 0;
  let from = 0;
  for (const [upTo, rate] of brackets) {
    if (income <= from) break;
    tax += (Math.min(income, upTo) - from) * rate;
    from = upTo;
  }
  return round2(tax);
}

/** Employee National Insurance + health tax on one month of salary. */
export function nationalInsuranceEmployee(monthlyIncome: number): number {
  const base = Math.min(Math.max(monthlyIncome, 0), IL.bituach.ceiling);
  const reduced = Math.min(base, IL.bituach.reducedUpTo);
  const [reducedRate, fullRate] = IL.bituach.employee;
  return round2(reduced * reducedRate + (base - reduced) * fullRate);
}

/** Self-employed National Insurance + health tax on one month of business profit. */
export function nationalInsuranceSelfEmployed(monthlyProfit: number): number {
  const base = Math.min(Math.max(monthlyProfit, 0), IL.bituach.ceiling);
  const reduced = Math.min(base, IL.bituach.reducedUpTo);
  const [reducedRate, fullRate] = IL.bituach.selfEmployed;
  return round2(reduced * reducedRate + (base - reduced) * fullRate);
}

/** §45A credit: 35% of the employee pension deposit, capped at 7% of the credited salary. */
export function pensionCredit(grossMonthly: number, pensionContribution: number): number {
  const eligibleDeposit = Math.min(
    Math.max(0, pensionContribution),
    IL.pensionCredit.ofSalary * Math.min(Math.max(0, grossMonthly), IL.pensionCredit.salaryCeiling),
  );
  return round2(eligibleDeposit * IL.pensionCredit.rate);
}

export function netSalary(input: SalaryInput): SalaryBreakdown {
  const gross = Math.max(0, input.grossMonthly);
  const pensionPct = Math.max(0, input.pensionPct ?? 6);
  const studyPct = Math.max(0, input.studyPct ?? 2.5);
  const points = Math.max(0, input.creditPoints ?? IL.creditPoints.man);
  const pension = round2(gross * (pensionPct / 100));
  const studyFund = round2(gross * (studyPct / 100));
  const credits = round2(points * IL.creditPointMonthly);
  const employeePensionCredit = pensionCredit(gross, pension);
  const incomeTax = round2(Math.max(0, monthlyIncomeTax(gross) - credits - employeePensionCredit));
  const nationalInsurance = nationalInsuranceEmployee(gross);
  const netMonthly = round2(gross - incomeTax - nationalInsurance - pension - studyFund);
  return {
    grossMonthly: round2(gross),
    incomeTax,
    nationalInsurance,
    pension,
    studyFund,
    credits,
    pensionCredit: employeePensionCredit,
    netMonthly,
    effectiveTaxRate: gross > 0 ? round2(((incomeTax + nationalInsurance) / gross) * 100) : 0,
  };
}

/** Mandatory pension for the self-employed under the 2017 pension law, one month. */
export function selfEmployedPension(monthlyProfit: number): number {
  const profit = Math.max(0, monthlyProfit);
  const halfAverage = IL.selfEmployedPension.averageWage / 2;
  const low = Math.min(profit, halfAverage) * IL.selfEmployedPension.lowRate;
  const high = Math.max(0, Math.min(profit, IL.selfEmployedPension.averageWage) - halfAverage);
  return round2(low + high * IL.selfEmployedPension.highRate);
}

export function selfEmployedBreakdown(input: {
  profitMonthly: number;
  creditPoints?: number;
}): SelfEmployedBreakdown {
  const profit = Math.max(0, input.profitMonthly);
  const points = Math.max(0, input.creditPoints ?? IL.creditPoints.man);
  const credits = points * IL.creditPointMonthly;
  const annualCapMonthly = IL.selfEmployedDeposits.pensionIncomeCap / 12;
  const pensionDeposit =
    Math.min(profit, annualCapMonthly) * IL.selfEmployedDeposits.pensionCreditPct;
  const pensionDeduction =
    Math.min(profit, annualCapMonthly) * IL.selfEmployedDeposits.pensionDeductPct;
  const taxable = Math.max(0, profit - pensionDeduction);
  const incomeTax = round2(
    Math.max(0, monthlyIncomeTax(taxable) - credits - pensionDeposit * 0.35),
  );
  const nationalInsurance = nationalInsuranceSelfEmployed(profit);
  const mandatoryPension = selfEmployedPension(profit);
  const netMonthly = round2(profit - incomeTax - nationalInsurance - mandatoryPension);
  return {
    profitMonthly: round2(profit),
    incomeTax,
    nationalInsurance,
    mandatoryPension,
    netMonthly,
    effectiveTaxRate: profit > 0 ? round2(((incomeTax + nationalInsurance) / profit) * 100) : 0,
  };
}

function surtaxOnGain(gain: number, otherAnnualIncome: number): number {
  if (gain <= 0) return 0;
  const taxableGainAboveThreshold = Math.max(
    0,
    Math.min(gain, otherAnnualIncome + gain - IL.surtax.thresholdAnnual),
  );
  return round2(taxableGainAboveThreshold * IL.surtax.rate);
}

export function capitalGains(
  gain: number,
  otherAnnualIncome = 0,
  options: { substantialShareholder?: boolean } = {},
): CapitalGainsBreakdown {
  const taxableGain = Math.max(0, gain);
  const rate = options.substantialShareholder ? SUBSTANTIAL_SHAREHOLDER_RATE : IL.capitalGainsTax;
  const baseTax = round2(taxableGain * rate);
  const surtax = surtaxOnGain(taxableGain, otherAnnualIncome);
  const totalTax = round2(baseTax + surtax);
  return {
    gain: round2(taxableGain),
    baseTax,
    surtax,
    totalTax,
    net: round2(taxableGain - totalTax),
    effectiveRate: taxableGain > 0 ? round2((totalTax / taxableGain) * 100) : 0,
  };
}

export function dividends(
  amount: number,
  otherAnnualIncome = 0,
  options: { substantialShareholder?: boolean } = {},
): CapitalGainsBreakdown {
  const taxable = Math.max(0, amount);
  const rate = options.substantialShareholder ? SUBSTANTIAL_SHAREHOLDER_RATE : 0.25;
  const baseTax = round2(taxable * rate);
  const surtax = surtaxOnGain(taxable, otherAnnualIncome);
  const totalTax = round2(baseTax + surtax);
  return {
    gain: round2(taxable),
    baseTax,
    surtax,
    totalTax,
    net: round2(taxable - totalTax),
    effectiveRate: taxable > 0 ? round2((totalTax / taxable) * 100) : 0,
  };
}

/** Rental tax: the 10% flat track on gross rent, or the marginal track on net rent. */
export function rentalTax(input: {
  grossMonthly: number;
  expensesMonthly?: number;
  track?: "flat" | "marginal";
  marginalRate?: number;
}): { monthlyTax: number; monthlyNet: number; track: "flat" | "marginal" } {
  const gross = Math.max(0, input.grossMonthly);
  const track = input.track ?? "flat";
  if (track === "flat") {
    const monthlyTax = round2(gross * IL.rentalFlatRate);
    return { monthlyTax, monthlyNet: round2(gross - monthlyTax), track };
  }
  const net = Math.max(0, gross - Math.max(0, input.expensesMonthly ?? 0));
  const monthlyTax = round2(net * Math.max(0, input.marginalRate ?? 0.35));
  return { monthlyTax, monthlyNet: round2(gross - monthlyTax), track };
}

function marginalRate(monthlyTaxable: number): number {
  for (const [upTo, rate] of IL.taxBracketsMonthly) if (monthlyTaxable <= upTo) return rate * 100;
  return 50;
}

/**
 * One annual estimate across salary, self-employment, rent, capital gains and dividends.
 * Surtax is applied once, to the capital gains and dividends above the remaining threshold.
 */
export function taxCenter(input: TaxCenterInput): TaxCenterResult {
  const salaryMonths = Math.max(0, input.salary?.months ?? 12);
  const selfMonths = Math.max(0, input.selfEmployment?.months ?? 12);
  const rentalMonths = Math.max(0, input.rental?.months ?? 12);
  const pack = taxPack(input.taxYear ?? IL.year);

  const salary = input.salary ? netSalary(input.salary) : null;
  const self = input.selfEmployment ? selfEmployedBreakdown(input.selfEmployment) : null;
  const rent = input.rental ? rentalTax(input.rental) : null;
  const salaryGross = (salary?.grossMonthly ?? 0) * salaryMonths;
  const selfGross = (input.selfEmployment?.profitMonthly ?? 0) * selfMonths;
  const rentGross = (input.rental?.grossMonthly ?? 0) * rentalMonths;
  const capital = input.capitalGains
    ? Math.max(
        0,
        input.capitalGains.proceeds -
          input.capitalGains.costBasis -
          (input.capitalGains.losses ?? 0),
      )
    : 0;
  const dividendAmount = Math.max(0, input.dividends ?? 0);
  const otherIncome = input.otherAnnualIncome ?? salaryGross + selfGross + rentGross;
  const substantial =
    input.substantialShareholder === true || input.capitalGains?.substantialShareholder === true;
  const capitalRate = substantial ? pack.substantialShareholderRate : pack.capitalGainsRate;
  const capitalIncome = capital + dividendAmount;
  const baseCapitalTax = round2(capital * capitalRate) + round2(dividendAmount * capitalRate);
  const surtaxBase = Math.max(
    0,
    Math.min(capitalIncome, otherIncome + capitalIncome - pack.surtaxThresholdAnnual),
  );
  const surtax = round2(surtaxBase * pack.surtaxRate);
  const capitalTax = round2(baseCapitalTax + surtax);

  const incomeTax = (salary?.incomeTax ?? 0) * salaryMonths + (self?.incomeTax ?? 0) * selfMonths;
  const nationalInsurance =
    (salary?.nationalInsurance ?? 0) * salaryMonths + (self?.nationalInsurance ?? 0) * selfMonths;
  const rental = (rent?.monthlyTax ?? 0) * rentalMonths;
  const totalTax = round2(incomeTax + nationalInsurance + rental + capitalTax);
  const grossAnnual = round2(salaryGross + selfGross + rentGross + capital + dividendAmount);
  const anyIncome = grossAnnual > 0;
  const formsChecklist: TaxFormChecklistItem[] = [
    {
      form: "135",
      relevant: anyIncome,
      reason: "annual refund/claim check (keep receipts and certificates)",
    },
    {
      form: "1320",
      relevant: Boolean(input.selfEmployment) || Boolean(input.rental),
      reason: "self-employed or rental income annual return",
    },
    {
      form: "1325",
      relevant: capital > 0 || dividendAmount > 0,
      reason: "capital gains and dividends report",
    },
    {
      form: "867",
      relevant: substantial,
      reason: "substantial shareholder report (30% track)",
    },
  ];
  return {
    grossAnnual,
    incomeTax: round2(incomeTax),
    nationalInsurance: round2(nationalInsurance),
    rentalTax: round2(rental),
    capitalTax,
    totalTax,
    netAnnual: round2(grossAnnual - totalTax),
    effectiveRate: grossAnnual > 0 ? round2((totalTax / grossAnnual) * 100) : 0,
    marginalRate: marginalRate(
      (salary?.grossMonthly ?? 0) + (input.selfEmployment?.profitMonthly ?? 0),
    ),
    taxYear: pack.year,
    taxPack: pack,
    monthlyTaxReserve: round2(totalTax / 12),
    formsChecklist,
  };
}
