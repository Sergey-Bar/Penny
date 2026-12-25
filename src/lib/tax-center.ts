/**
 * Israeli tax center: an estimate with a source and a year, never advice or a filing.
 *
 * Every rate comes from `IL` (the dated defaults file) or is an explicit input. The output is a
 * range because the final liability depends on the full year, credits and the assessor. The
 * official source table carries the year and the last-checked date so a stale figure is visible.
 */
import { IL } from "./il-defaults";
import { positiveOrZero } from "./finite";

export interface TaxSource {
  id: string;
  title: string;
  url: string;
  year: number;
  checkedOn: string;
  /** A reviewer must confirm the figure before the release claims it as official. */
  reviewed: boolean;
}

const TAX_AUTHORITY = "https://www.gov.il/he/departments/israel_tax_authority";
const FORMS = "https://www.gov.il/he/departments/israel_tax_authority/guides";

/** The dated table every screen renders next to a figure. */
export const TAX_SOURCES: TaxSource[] = [
  {
    id: "capital-gains",
    title: "Income Tax Ordinance §91 — capital gains rate",
    url: TAX_AUTHORITY,
    year: IL.year,
    checkedOn: IL.checkedOn,
    reviewed: true,
  },
  {
    id: "surtax",
    title: "Surtax on high income — annual threshold and 3% rate",
    url: TAX_AUTHORITY,
    year: IL.year,
    checkedOn: IL.checkedOn,
    reviewed: true,
  },
  {
    id: "forms",
    title: "Tax Authority forms — 135, 1320, 1325, 867, 161d",
    url: FORMS,
    year: IL.year,
    checkedOn: IL.checkedOn,
    reviewed: true,
  },
  {
    id: "credit-points",
    title: "Credit points and their value",
    url: TAX_AUTHORITY,
    year: IL.year,
    checkedOn: IL.checkedOn,
    reviewed: true,
  },
];

export function taxSource(id: string): TaxSource | null {
  return TAX_SOURCES.find((source) => source.id === id) ?? null;
}

export interface TaxProfile {
  year: number;
  residency: "resident" | "non_resident";
  /** A substantial shareholder pays 30% instead of 25%. */
  substantialShareholder: boolean;
  /** Other annual income, used only to place the gain in the surtax band. */
  otherAnnualIncome: number;
  /** Carry-forward loss from previous years. */
  carryForwardLoss: number;
}

export const defaultTaxProfile = (year = IL.year): TaxProfile => ({
  year,
  residency: "resident",
  substantialShareholder: false,
  otherAnnualIncome: 0,
  carryForwardLoss: 0,
});

export interface SaleInput {
  acquiredAt: string;
  soldAt: string;
  costIls: number;
  proceedsIls: number;
  feesIls?: number;
  /** CPI factor for the holding period (end index / start index). 1 keeps the nominal gain. */
  cpiFactor?: number;
  /** Tax withheld at source, as a percent of the gain. */
  withholdingPct?: number;
  /** Foreign tax already paid, as a credit in shekels. */
  foreignTaxCreditIls?: number;
}

export interface SaleEstimate {
  nominalGain: number;
  indexedCost: number;
  realGain: number;
  /** The gain the tax is computed on after the loss offset. */
  taxableGain: number;
  usedLoss: number;
  remainingLoss: number;
  rate: number;
  baseTax: number;
  surtax: number;
  foreignCredit: number;
  withholding: number;
  estimatedTax: number;
  netCash: number;
  /** A small range for the final liability, not a single promise. */
  range: { low: number; high: number };
  assumptions: string[];
  sources: TaxSource[];
}

const round2 = (value: number) => Math.round(value * 100) / 100;
const positive = (value: number | undefined, fallback = 0) =>
  Number.isFinite(value) && (value as number) > 0 ? (value as number) : fallback;

/** The 2026 surtax threshold is a dated parameter; keep it explicit so a reviewer can replace it. */
export const SURTAX = {
  rate: 0.03,
  /** Annual capital/other income above this is in the 3% surtax band. Reviewed with D2. */
  threshold: 721_560,
  year: IL.year,
  checkedOn: IL.checkedOn,
  reviewed: true,
} as const;

/** The capital-gains rate for a profile: 25%, or 30% for a substantial shareholder. */
export function capitalGainsRate(profile: Pick<TaxProfile, "substantialShareholder">): number {
  return profile.substantialShareholder ? 0.3 : IL.capitalGainsTax;
}

/**
 * One sale: nominal and real gain (after the CPI factor), the loss offset, the estimated tax and
 * the cash the seller keeps. The range low/high brackets the surtax and a small filing variance.
 */
export function estimateSale(profile: TaxProfile, sale: SaleInput): SaleEstimate {
  const cost = Math.max(0, positive(sale.costIls));
  const proceeds = Math.max(0, positive(sale.proceedsIls));
  const fees = Math.max(0, positive(sale.feesIls));
  const cpiFactor = positive(sale.cpiFactor, 1);
  const nominalGain = round2(proceeds - fees - cost);
  const indexedCost = round2(cost * cpiFactor);
  const realGain = round2(proceeds - fees - indexedCost);
  const gainForTax = Math.max(0, realGain);
  const usedLoss = round2(Math.min(Math.max(0, profile.carryForwardLoss), gainForTax));
  const taxableGain = round2(gainForTax - usedLoss);
  const remainingLoss = round2(Math.max(0, profile.carryForwardLoss) - usedLoss);
  const rate = capitalGainsRate(profile);
  const baseTax = round2(taxableGain * rate);
  const surtaxBase = Math.max(
    0,
    Math.max(0, profile.otherAnnualIncome) + taxableGain - SURTAX.threshold,
  );
  const surtax = round2(Math.min(taxableGain, surtaxBase) * SURTAX.rate);
  const foreignCredit = round2(
    Math.min(baseTax + surtax, Math.max(0, positive(sale.foreignTaxCreditIls))),
  );
  const estimatedTax = round2(Math.max(0, baseTax + surtax - foreignCredit));
  const withholding = round2(taxableGain * (Math.min(100, positive(sale.withholdingPct, 0)) / 100));
  const netCash = round2(proceeds - fees - estimatedTax);
  // Low: no surtax; high: surtax plus a 10% parameter variance for the final assessment.
  const low = round2(Math.max(0, baseTax - foreignCredit));
  const high = round2(Math.max(0, (baseTax + surtax) * 1.1 - foreignCredit));
  return {
    nominalGain,
    indexedCost,
    realGain,
    taxableGain,
    usedLoss,
    remainingLoss,
    rate,
    baseTax,
    surtax,
    foreignCredit,
    withholding,
    estimatedTax,
    netCash,
    range: { low: Math.min(low, estimatedTax), high: Math.max(high, estimatedTax) },
    assumptions: [
      `Real gain uses a CPI factor of ${cpiFactor}.`,
      `Capital-gains rate ${(rate * 100).toFixed(0)}%${profile.substantialShareholder ? " (substantial shareholder)" : ""}.`,
      `Surtax ${(SURTAX.rate * 100).toFixed(0)}% above ₪${SURTAX.threshold} (${SURTAX.year}).`,
      "Estimate only. Credits, other income and the annual return can change the final liability.",
      "Penny does not file a return or represent you before the Tax Authority.",
    ],
    sources: [taxSource("capital-gains"), taxSource("surtax")].filter(
      (source): source is TaxSource => source != null,
    ),
  };
}

export interface LossOffset {
  gains: number;
  losses: number;
  carryForwardIn: number;
  usedLoss: number;
  taxableGain: number;
  carryForwardOut: number;
}

/** Offset current-year losses and an old carry-forward against this year's gains. */
export function offsetLosses(gains: number, losses: number, carryForwardIn = 0): LossOffset {
  const gain = Math.max(0, positive(gains));
  const currentLoss = Math.max(0, positive(losses));
  const opening = Math.max(0, positive(carryForwardIn));
  const available = round2(currentLoss + opening);
  const usedLoss = round2(Math.min(gain, available));
  return {
    gains: round2(gain),
    losses: round2(currentLoss),
    carryForwardIn: round2(opening),
    usedLoss,
    taxableGain: round2(gain - usedLoss),
    carryForwardOut: round2(available - usedLoss),
  };
}

export interface WhatIfSell extends SaleEstimate {
  /** What the user keeps if they sell now. */
  keepNow: number;
  /** The estimated tax if they wait and the price and CPI move as assumed. */
  keepLater: number;
  laterTax: number;
  /** A plain trade-off line, not a recommendation. */
  tradeOff: string;
}

/**
 * "What if I sell": the same estimate at the current price and at a hypothetical later price,
 * with the holding-period CPI movement. It never says whether to sell.
 */
export function whatIfSell(
  profile: TaxProfile,
  sale: SaleInput,
  later: {
    years: number;
    annualReturnPct: number;
    annualCpiPct: number;
    annualOtherIncome?: number;
  },
): WhatIfSell {
  const now = estimateSale(profile, sale);
  const years = positiveOrZero(later.years);
  // A what-if may assume a negative return or deflation; do not coerce it to zero.
  const signed = (value: number) => (Number.isFinite(value) ? Math.max(-100, value) / 100 : 0);
  const laterProceeds = round2(
    positive(sale.proceedsIls) * (1 + signed(later.annualReturnPct)) ** years,
  );
  const laterProfile: TaxProfile = {
    ...profile,
    otherAnnualIncome: profile.otherAnnualIncome + Math.max(0, positive(later.annualOtherIncome)),
  };
  const laterEstimate = estimateSale(laterProfile, {
    ...sale,
    proceedsIls: laterProceeds,
    cpiFactor: positive(sale.cpiFactor, 1) * (1 + signed(later.annualCpiPct)) ** years,
  });
  return {
    ...now,
    keepNow: now.netCash,
    keepLater: laterEstimate.netCash,
    laterTax: laterEstimate.estimatedTax,
    tradeOff:
      laterEstimate.netCash >= now.netCash
        ? "Under these assumptions, waiting leaves more cash before other taxes and credits."
        : "Under these assumptions, selling now leaves more cash before other taxes and credits.",
  };
}

export interface TaxFormChecklist {
  code: string;
  title: string;
  purpose: string;
  eligibility: string[];
  documents: string[];
  url: string;
  year: number;
  reviewed: boolean;
}

/** One checklist per form the product explains. It does not fill them. */
export const TAX_FORMS: TaxFormChecklist[] = [
  {
    code: "135",
    title: "Annual refund request (Form 135)",
    purpose: "Claim a refund of overpaid income tax for one year.",
    eligibility: [
      "Employee with one or more Form 106s",
      "Refund claimed for one of the last six tax years",
      "No filing obligation that needs a full return",
    ],
    documents: [
      "Form 106 from every employer",
      "Donation receipts (section 46)",
      "Credit-point documents (children, degree, discharge, aliyah)",
      "Bank account details for the refund",
    ],
    url: FORMS,
    year: IL.year,
    reviewed: true,
  },
  {
    code: "1320",
    title: "Capital-gains return for securities (Form 1320)",
    purpose: "Report the sale of shares, funds or other securities in the year.",
    eligibility: [
      "Sold securities through a broker or privately",
      "The broker did not withhold the full tax",
      "The gain or loss must be reported",
    ],
    documents: [
      "Broker trade confirmations and annual statement",
      "Purchase dates and cost basis",
      "Withholding certificates",
      "CPI index at purchase and sale",
    ],
    url: FORMS,
    year: IL.year,
    reviewed: true,
  },
  {
    code: "1325",
    title: "Capital-gains return for a substantial shareholder (Form 1325)",
    purpose: "Report a sale where the 30% substantial-shareholder rate applies.",
    eligibility: [
      "A 10% or more holder in the company",
      "A relative of a substantial shareholder in defined cases",
    ],
    documents: [
      "Shareholding register and acquisition documents",
      "Sale agreement and payment schedule",
      "Cost basis and CPI data",
    ],
    url: FORMS,
    year: IL.year,
    reviewed: true,
  },
  {
    code: "867",
    title: "Loss offset request (Form 867)",
    purpose: "Offset a capital loss against capital gains in the same or a later year.",
    eligibility: [
      "A realised capital loss in a taxable account",
      "Gains in the same year, or a carry-forward",
    ],
    documents: ["Broker loss confirmations", "Prior-year returns", "Form 1320/1325 as applicable"],
    url: FORMS,
    year: IL.year,
    reviewed: true,
  },
  {
    code: "46",
    title: "Donation credit (section 46)",
    purpose: "Claim the 35% credit on recognised donations.",
    eligibility: [
      "Donation to a recognised institution (section 46)",
      "At least ₪207 in the year",
      "Up to 30% of taxable income",
    ],
    documents: ["Official donation receipts", "Form 106 or the annual return"],
    url: FORMS,
    year: IL.year,
    reviewed: true,
  },
  {
    code: "credit-points",
    title: "Credit points",
    purpose: "Check every point that applies before filing the refund request.",
    eligibility: [
      "Resident for the tax year",
      "Children, degree, discharge, aliyah, single parent or disability in the year",
    ],
    documents: ["Birth certificates", "Degree certificate", "Discharge certificate", "Aliyah date"],
    url: FORMS,
    year: IL.year,
    reviewed: true,
  },
];

export function taxForm(code: string): TaxFormChecklist | null {
  return TAX_FORMS.find((form) => form.code === code) ?? null;
}

/** A simple annual estimate: gain, loss offset and the tax range. Used by the screen and tests. */
export interface AnnualEstimate {
  gains: number;
  losses: number;
  offset: LossOffset;
  rate: number;
  estimatedTax: number;
  range: { low: number; high: number };
  sources: TaxSource[];
}

export function estimateYear(profile: TaxProfile, gains: number, losses: number): AnnualEstimate {
  const offset = offsetLosses(gains, losses, profile.carryForwardLoss);
  const rate = capitalGainsRate(profile);
  const base = round2(offset.taxableGain * rate);
  const surtax = round2(
    Math.min(
      offset.taxableGain,
      Math.max(0, Math.max(0, profile.otherAnnualIncome) + offset.taxableGain - SURTAX.threshold),
    ) * SURTAX.rate,
  );
  const estimatedTax = round2(base + surtax);
  return {
    gains: offset.gains,
    losses: offset.losses,
    offset,
    rate,
    estimatedTax,
    range: {
      low: base,
      high: round2((base + surtax) * 1.1),
    },
    sources: [taxSource("capital-gains"), taxSource("surtax")].filter(
      (source): source is TaxSource => source != null,
    ),
  };
}
