/**
 * Pension, study-fund and severance estimates. Contributions compound monthly; fees are charged
 * on the balance. The tax parameters are explicit inputs because eligibility and trackers change.
 */
import { IL } from "./il";

const round2 = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;
const monthlyRate = (annualPct: number): number => Math.pow(1 + annualPct / 100, 1 / 12) - 1;

export interface PensionProjectionInput {
  currentBalance: number;
  /** Employee's own monthly deposit. */
  employeeMonthly: number;
  /** Employer's monthly deposit, including severance where relevant. */
  employerMonthly: number;
  annualReturnPct: number;
  /** Annual management fee on the balance, percent. */
  annualFeePct?: number;
  years: number;
}

export interface PensionProjection {
  balance: number;
  contributions: number;
  employeeContributions: number;
  employerContributions: number;
  fees: number;
  growth: number;
}

export function projectPension(input: PensionProjectionInput): PensionProjection {
  const months = Math.max(0, Math.round(input.years * 12));
  const monthlyReturn = monthlyRate(input.annualReturnPct);
  const monthlyFee = Math.max(0, input.annualFeePct ?? 0) / 100 / 12;
  const employeeMonthly = Math.max(0, input.employeeMonthly);
  const employerMonthly = Math.max(0, input.employerMonthly);
  let balance = Math.max(0, input.currentBalance);
  let fees = 0;
  for (let month = 0; month < months; month += 1) {
    const fee = balance * monthlyFee;
    fees += fee;
    balance = balance * (1 + monthlyReturn - monthlyFee) + employeeMonthly + employerMonthly;
  }
  const employeeContributions = round2(employeeMonthly * months);
  const employerContributions = round2(employerMonthly * months);
  const contributions = round2(employeeContributions + employerContributions);
  return {
    balance: round2(balance),
    contributions,
    employeeContributions,
    employerContributions,
    fees: round2(fees),
    growth: round2(balance - input.currentBalance - contributions),
  };
}

/** Present value of ₪1 paid monthly for `years`, at an annual return. */
export function annuityFactor(years: number, annualReturnPct: number): number {
  const months = Math.max(0, Math.round(years * 12));
  if (months === 0) return 0;
  const rate = monthlyRate(annualReturnPct);
  if (Math.abs(rate) < 1e-12) return months;
  return (1 - Math.pow(1 + rate, -months)) / rate;
}

/** Monthly gross annuity a balance can buy for `years`, before tax. */
export function monthlyAnnuity(balance: number, years: number, annualReturnPct: number): number {
  const factor = annuityFactor(years, annualReturnPct);
  return factor > 0 ? round2(Math.max(0, balance) / factor) : 0;
}

export interface SeveranceEstimate {
  amount: number;
  exempt: number;
  taxable: number;
  tax: number;
  net: number;
  /** The cap used, useful for explaining why a larger amount is taxable. */
  cap: number;
}

/**
 * §9(7a): exemption is the smaller of the amount, ₪13,750 × years of service, and
 * 1.5 × last monthly salary × years. The tax rate is an input (the marginal rate or a
 * trustee's withholding rate).
 */
export function severanceEstimate(input: {
  amount: number;
  lastMonthlySalary: number;
  years: number;
  taxRatePct: number;
}): SeveranceEstimate {
  const amount = Math.max(0, input.amount);
  const years = Math.max(0, input.years);
  const cap = Math.min(
    IL.severanceExemptPerYear * years,
    1.5 * Math.max(0, input.lastMonthlySalary) * years,
  );
  const exempt = Math.min(amount, cap);
  const taxable = Math.max(0, amount - exempt);
  const tax = round2(taxable * (Math.max(0, input.taxRatePct) / 100));
  return {
    amount: round2(amount),
    exempt: round2(exempt),
    taxable: round2(taxable),
    tax,
    net: round2(amount - tax),
    cap: round2(cap),
  };
}

export interface StudyFundProjection extends PensionProjection {
  /** Years until the fund is liquid under the six-year rule. */
  liquidInYears: number;
}

export function projectStudyFund(input: {
  currentBalance: number;
  monthlyDeposit: number;
  annualReturnPct: number;
  annualFeePct?: number;
  years: number;
}): StudyFundProjection {
  const projection = projectPension({
    currentBalance: input.currentBalance,
    employeeMonthly: input.monthlyDeposit,
    employerMonthly: 0,
    annualReturnPct: input.annualReturnPct,
    annualFeePct: input.annualFeePct,
    years: input.years,
  });
  return { ...projection, liquidInYears: IL.studyFundLiquidYears };
}

export interface RetirementIncomeInput {
  pensionBalance: number;
  /** Years the annuity is expected to pay. */
  annuityYears: number;
  annualReturnPct: number;
  providentBalance?: number;
  studyFundBalance?: number;
  rentalMonthly?: number;
  otherMonthly?: number;
  desiredMonthly: number;
}

export interface RetirementIncomeResult {
  pensionMonthly: number;
  providentMonthly: number;
  studyFundMonthly: number;
  totalMonthly: number;
  gapMonthly: number;
  fundedPct: number;
}

/** A simple income bridge. It does not model pension tax exemptions or annuity guarantees. */
export function retirementIncome(input: RetirementIncomeInput): RetirementIncomeResult {
  const pensionMonthly = monthlyAnnuity(
    input.pensionBalance,
    input.annuityYears,
    input.annualReturnPct,
  );
  const providentMonthly = monthlyAnnuity(
    input.providentBalance ?? 0,
    input.annuityYears,
    input.annualReturnPct,
  );
  const studyFundMonthly =
    input.annuityYears > 0
      ? round2(Math.max(0, input.studyFundBalance ?? 0) / Math.max(1, input.annuityYears * 12))
      : 0;
  const totalMonthly = round2(
    pensionMonthly +
      providentMonthly +
      studyFundMonthly +
      Math.max(0, input.rentalMonthly ?? 0) +
      Math.max(0, input.otherMonthly ?? 0),
  );
  const desired = Math.max(0, input.desiredMonthly);
  return {
    pensionMonthly,
    providentMonthly,
    studyFundMonthly,
    totalMonthly,
    gapMonthly: round2(Math.max(0, desired - totalMonthly)),
    fundedPct: desired > 0 ? round2((totalMonthly / desired) * 100) : 100,
  };
}
