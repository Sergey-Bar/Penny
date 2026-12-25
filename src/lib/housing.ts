/**
 * Home purchase, mortgage and property math for the Israeli market.
 *
 * The purchase-tax brackets are the 2026 Tax Authority figures (frozen for a first home until
 * 15 Jan 2028; the additional-home rate is a temporary order through 10 Feb 2027). Every figure is
 * an estimate with a source and a year. Nothing here is a mortgage offer, a valuation or advice.
 */
import { monthlyPayment, totalInterest } from "./debt";

export type PurchaseKind = "first" | "additional" | "immigrant" | "non_residential";

interface TaxBracket {
  upTo: number | null;
  rate: number;
}

export interface PurchaseTaxTable {
  year: number;
  kind: PurchaseKind;
  brackets: TaxBracket[];
  source: string;
  checkedOn: string;
  reviewed: boolean;
  note: string;
}

const SOURCE = "https://www.gov.il/he/service/real_eatate_taxsimulator";
const CHECKED = "2026-12-08";

/** The 2026 purchase-tax tables, as published by the Tax Authority simulator. */
export const PURCHASE_TAX_2026: Record<PurchaseKind, PurchaseTaxTable> = {
  first: {
    year: 2026,
    kind: "first",
    brackets: [
      { upTo: 1_978_745, rate: 0 },
      { upTo: 2_347_040, rate: 0.035 },
      { upTo: 6_055_070, rate: 0.05 },
      { upTo: 20_183_565, rate: 0.08 },
      { upTo: null, rate: 0.1 },
    ],
    source: SOURCE,
    checkedOn: CHECKED,
    reviewed: true,
    note: "First/only home brackets are frozen until 15 Jan 2028.",
  },
  additional: {
    year: 2026,
    kind: "additional",
    brackets: [
      { upTo: 6_055_070, rate: 0.08 },
      { upTo: null, rate: 0.1 },
    ],
    source: SOURCE,
    checkedOn: CHECKED,
    reviewed: true,
    note: "Additional-home rates are a temporary order for purchases through 10 Feb 2027.",
  },
  immigrant: {
    year: 2026,
    kind: "immigrant",
    brackets: [
      { upTo: 1_978_745, rate: 0 },
      { upTo: 6_055_070, rate: 0.005 },
      { upTo: 20_183_565, rate: 0.08 },
      { upTo: null, rate: 0.1 },
    ],
    source: SOURCE,
    checkedOn: CHECKED,
    reviewed: true,
    note: "Regulation 12a for a new immigrant; above ₪20,183,565 the first-home brackets apply instead.",
  },
  non_residential: {
    year: 2026,
    kind: "non_residential",
    brackets: [{ upTo: null, rate: 0.06 }],
    source: SOURCE,
    checkedOn: CHECKED,
    reviewed: true,
    note: "Commercial property, land and non-residential rights: 6% from the first shekel.",
  },
};

const round2 = (value: number) => Math.round(value * 100) / 100;
const positive = (value: number | null | undefined) =>
  Number.isFinite(value) && (value as number) > 0 ? (value as number) : 0;

/** The progressive tax on a price: each bracket applies only to the part inside it. */
export function purchaseTax(
  price: number,
  kind: PurchaseKind = "first",
  table: PurchaseTaxTable = PURCHASE_TAX_2026[kind],
): {
  tax: number;
  effectiveRate: number;
  parts: { from: number; to: number | null; rate: number; amount: number }[];
} {
  const value = positive(price);
  let previous = 0;
  let tax = 0;
  const parts: { from: number; to: number | null; rate: number; amount: number }[] = [];
  for (const bracket of table.brackets) {
    const upTo = bracket.upTo ?? Infinity;
    if (value <= previous) break;
    const part = Math.min(value, upTo) - previous;
    if (part > 0) {
      const amount = round2(part * bracket.rate);
      tax += amount;
      parts.push({ from: previous, to: bracket.upTo, rate: bracket.rate, amount });
    }
    previous = upTo;
  }
  return {
    tax: round2(tax),
    effectiveRate: value > 0 ? round2((tax / value) * 100) : 0,
    parts,
  };
}

export interface ClosingCostInput {
  price: number;
  /** Percent of price before VAT. */
  lawyerPct?: number;
  brokerPct?: number;
  vatRate?: number;
  inspection?: number;
  appraiser?: number;
  advisor?: number;
  renovation?: number;
  other?: number;
  purchaseKind?: PurchaseKind;
}

export interface ClosingCosts {
  purchaseTax: number;
  lawyer: number;
  broker: number;
  inspection: number;
  appraiser: number;
  advisor: number;
  renovation: number;
  other: number;
  total: number;
  /** Tax and costs as a percent of the price. */
  overheadRate: number;
}

/** Every cost between the signed price and moving in, with VAT on the professional fees. */
export function closingCosts(input: ClosingCostInput): ClosingCosts {
  const price = positive(input.price);
  const vat = input.vatRate ?? 0.18;
  const lawyer = round2(((price * positive(input.lawyerPct ?? 0.5)) / 100) * (1 + vat));
  const broker = round2(((price * positive(input.brokerPct ?? 2)) / 100) * (1 + vat));
  const tax = purchaseTax(price, input.purchaseKind ?? "first").tax;
  const costs = {
    purchaseTax: tax,
    lawyer,
    broker,
    inspection: round2(positive(input.inspection ?? 1_500)),
    appraiser: round2(positive(input.appraiser ?? 1_200)),
    advisor: round2(positive(input.advisor ?? 2_500)),
    renovation: round2(positive(input.renovation)),
    other: round2(positive(input.other)),
  };
  const total = round2(Object.values(costs).reduce((sum, value) => sum + value, 0));
  return {
    ...costs,
    total,
    overheadRate: price > 0 ? round2((total / price) * 100) : 0,
  };
}

export interface CashToCloseInput extends ClosingCostInput {
  downPayment: number;
}

/** Cash needed on day one: equity plus every closing cost. */
export function cashToClose(input: CashToCloseInput): ClosingCosts & {
  downPayment: number;
  cashRequired: number;
  loanNeeded: number;
} {
  const price = positive(input.price);
  const downPayment = Math.min(price, positive(input.downPayment));
  const costs = closingCosts(input);
  return {
    ...costs,
    downPayment,
    cashRequired: round2(downPayment + costs.total),
    loanNeeded: round2(Math.max(0, price - downPayment)),
  };
}

export interface MortgageInput {
  price: number;
  downPayment: number;
  annualRatePct: number;
  termYears: number;
  monthlyIncome?: number;
  stressRatePct?: number;
}

export interface MortgageMetrics {
  loan: number;
  ltv: number;
  monthly: number;
  totalInterest: number;
  pti: number | null;
  stressMonthly: number;
  stressPti: number | null;
  paymentShockPct: number;
}

/** LTV, monthly payment, payment-to-income and a +2% stress test. */
export function mortgageMetrics(input: MortgageInput): MortgageMetrics {
  const price = positive(input.price);
  const loan = Math.max(0, price - positive(input.downPayment));
  const months = Math.max(1, Math.round(positive(input.termYears) * 12));
  const monthly = monthlyPayment(loan, input.annualRatePct, months);
  const stressRate = input.stressRatePct ?? positive(input.annualRatePct) + 2;
  const stressMonthly = monthlyPayment(loan, stressRate, months);
  const income = positive(input.monthlyIncome);
  return {
    loan: round2(loan),
    ltv: price > 0 ? round2((loan / price) * 100) : 0,
    monthly,
    totalInterest: totalInterest(loan, input.annualRatePct, months),
    pti: income > 0 ? round2((monthly / income) * 100) : null,
    stressMonthly,
    stressPti: income > 0 ? round2((stressMonthly / income) * 100) : null,
    paymentShockPct: monthly > 0 ? round2(((stressMonthly - monthly) / monthly) * 100) : 0,
  };
}

/** The highest loan a monthly payment can service at the given rate and term. */
export function loanFromPayment(monthly: number, annualRatePct: number, termYears: number): number {
  const payment = positive(monthly);
  const months = Math.max(1, Math.round(positive(termYears) * 12));
  if (payment <= 0) return 0;
  const rate = positive(annualRatePct) / 100 / 12;
  if (rate === 0) return round2(payment * months);
  return round2((payment * (1 - (1 + rate) ** -months)) / rate);
}

/** A conservative affordability line from income, equity, PTI and LTV limits. */
export function affordability(input: {
  monthlyIncome: number;
  equity: number;
  annualRatePct: number;
  termYears: number;
  maxPtiPct?: number;
  maxLtvPct?: number;
}): { maxPayment: number; maxLoan: number; maxPrice: number; bindingLimit: "pti" | "ltv" } {
  const income = positive(input.monthlyIncome);
  const equity = positive(input.equity);
  const maxPti = positive(input.maxPtiPct ?? 30);
  const maxLtv = positive(input.maxLtvPct ?? 75);
  const maxPayment = round2((income * maxPti) / 100);
  const ptiLoan = loanFromPayment(maxPayment, input.annualRatePct, input.termYears);
  const ltvLoan = (equity * maxLtv) / Math.max(1, 100 - maxLtv);
  const bindingLimit = ptiLoan <= ltvLoan ? "pti" : "ltv";
  const maxLoan = Math.min(ptiLoan, ltvLoan);
  return {
    maxPayment,
    maxLoan: round2(maxLoan),
    maxPrice: round2(maxLoan + equity),
    bindingLimit,
  };
}

export interface OwnershipCosts {
  arnonaMonthly: number;
  vaadMonthly: number;
  insuranceMonthly: number;
  maintenanceMonthly: number;
  totalMonthly: number;
  totalYearly: number;
}

/** The cost of owning the home after the mortgage: arnona, vaad, insurance and maintenance. */
export function ownershipCosts(input: {
  arnonaYearly: number;
  vaadMonthly: number;
  insuranceYearly: number;
  maintenanceYearly: number;
}): OwnershipCosts {
  const arnonaYearly = positive(input.arnonaYearly);
  const vaadYearly = positive(input.vaadMonthly) * 12;
  const insuranceYearly = positive(input.insuranceYearly);
  const maintenanceYearly = positive(input.maintenanceYearly);
  const arnonaMonthly = round2(arnonaYearly / 12);
  const insuranceMonthly = round2(insuranceYearly / 12);
  const maintenanceMonthly = round2(maintenanceYearly / 12);
  const totalMonthly = round2(
    arnonaMonthly + positive(input.vaadMonthly) + insuranceMonthly + maintenanceMonthly,
  );
  return {
    arnonaMonthly,
    vaadMonthly: round2(positive(input.vaadMonthly)),
    insuranceMonthly,
    maintenanceMonthly,
    totalMonthly,
    totalYearly: round2(arnonaYearly + vaadYearly + insuranceYearly + maintenanceYearly),
  };
}

export interface RentalYield {
  grossYield: number;
  netYield: number;
  annualRent: number;
  annualCosts: number;
  netIncome: number;
}

/** Gross and net rental yield on the property value, with vacancy and expense months. */
export function rentalYield(input: {
  monthlyRent: number;
  propertyValue: number;
  vacancyMonths?: number;
  annualExpenses?: number;
}): RentalYield {
  const value = positive(input.propertyValue);
  const rent = positive(input.monthlyRent);
  const vacancy = Math.min(12, positive(input.vacancyMonths));
  const annualRent = round2(rent * (12 - vacancy));
  const annualCosts = round2(positive(input.annualExpenses));
  const netIncome = round2(annualRent - annualCosts);
  return {
    grossYield: value > 0 ? round2(((rent * 12) / value) * 100) : 0,
    netYield: value > 0 ? round2((netIncome / value) * 100) : 0,
    annualRent,
    annualCosts,
    netIncome,
  };
}

export interface SaleEstimate {
  salePrice: number;
  mortgageBalance: number;
  sellingCosts: number;
  capitalGainsTax: number;
  netProceeds: number;
  /** A reference to the official betterment-levy explanation; it is not calculated. */
  bettermentLevyNote: string;
}

/**
 * Net sale proceeds: price minus the mortgage, the agent/lawyer costs and an optional capital-gains
 * estimate. The betterment levy (היטל השבחה) depends on the local committee and is not modelled.
 */
export function saleProceeds(input: {
  salePrice: number;
  purchasePrice: number;
  mortgageBalance: number;
  sellingCostsPct?: number;
  capitalGainsTaxPct?: number;
}): SaleEstimate {
  const price = positive(input.salePrice);
  const sellingCosts = round2((price * positive(input.sellingCostsPct ?? 2)) / 100);
  const gain = Math.max(0, price - positive(input.purchasePrice) - sellingCosts);
  const capitalGainsTax = round2((gain * positive(input.capitalGainsTaxPct ?? 25)) / 100);
  return {
    salePrice: round2(price),
    mortgageBalance: round2(positive(input.mortgageBalance)),
    sellingCosts,
    capitalGainsTax,
    netProceeds: round2(price - positive(input.mortgageBalance) - sellingCosts - capitalGainsTax),
    bettermentLevyNote:
      "Betterment levy, if any, is set by the local committee; check the official calculation before a sale.",
  };
}

/**
 * Prepay the mortgage or invest the same money? The answer is a comparison, not a recommendation:
 * interest saved under the current terms against a compound investment return, with the risk noted.
 */
export function prepayVsInvest(input: {
  balance: number;
  annualRatePct: number;
  termMonths: number;
  prepay: number;
  annualReturnPct: number;
  years: number;
}): {
  interestNow: number;
  interestAfter: number;
  interestSaved: number;
  investmentGain: number;
  difference: number;
  note: string;
} {
  const balance = positive(input.balance);
  const prepay = Math.min(balance, positive(input.prepay));
  const months = Math.max(1, Math.round(positive(input.termMonths)));
  const years = Math.max(0, positive(input.years));
  const interestNow = totalInterest(balance, input.annualRatePct, months);
  const interestAfter = totalInterest(balance - prepay, input.annualRatePct, months);
  const returnPct = Number.isFinite(input.annualReturnPct)
    ? Math.max(-100, input.annualReturnPct)
    : 0;
  const rate = returnPct / 100;
  const investmentGain = round2(prepay * ((1 + rate) ** years - 1));
  const interestSaved = round2(interestNow - interestAfter);
  return {
    interestNow,
    interestAfter,
    interestSaved,
    investmentGain,
    difference: round2(investmentGain - interestSaved),
    note: "A prepayment is a guaranteed saving; an investment return is not. The comparison ignores tax, fees and liquidity.",
  };
}

/** A fixed/variable mortgage mix: the blended first payment and the weight of each track. */
export function mortgageMix(input: {
  total: number;
  fixedSharePct: number;
  fixedRatePct: number;
  fixedYears: number;
  variableRatePct: number;
  variableYears: number;
}): {
  fixedLoan: number;
  variableLoan: number;
  fixedMonthly: number;
  variableMonthly: number;
  blendedMonthly: number;
  blendedRatePct: number;
} {
  const total = positive(input.total);
  const fixedShare = Math.min(100, positive(input.fixedSharePct));
  const fixedLoan = round2((total * fixedShare) / 100);
  const variableLoan = round2(total - fixedLoan);
  const fixedMonths = Math.max(1, Math.round(positive(input.fixedYears) * 12));
  const variableMonths = Math.max(1, Math.round(positive(input.variableYears) * 12));
  const fixedMonthly = monthlyPayment(fixedLoan, input.fixedRatePct, fixedMonths);
  const variableMonthly = monthlyPayment(variableLoan, input.variableRatePct, variableMonths);
  const blendedMonthly = round2(fixedMonthly + variableMonthly);
  return {
    fixedLoan,
    variableLoan,
    fixedMonthly,
    variableMonthly,
    blendedMonthly,
    blendedRatePct:
      total > 0
        ? round2(
            (fixedLoan * positive(input.fixedRatePct) +
              variableLoan * positive(input.variableRatePct)) /
              total,
          )
        : 0,
  };
}
