/**
 * Year-versioned estimate constants. Every figure carries its year and owner; catalog items read
 * these instead of repeating literals, and the website calculator core uses the same values.
 */
export const RATES_YEAR = 2026;

export interface YearRates {
  year: number;
  /** Monthly value of one income-tax credit point in ILS (2026). */
  creditPointMonthly: number;
  /** Monthly deposits and allowances used only for deterministic pre-checks, never as a promise. */
  childAllowance: { minPerChild: number; maxPerChild: number };
  childSavings: { minPerChild: number; maxPerChild: number };
  reservePay: { dailyMin: number; dailyMax: number };
  birthGrant: { min: number; max: number };
  arnonaDiscountRate: { min: number; max: number };
  rentAssistanceRate: { min: number; max: number };
  section46MinDonation: number;
  incomeSupportMonthly: { min: number; max: number };
  dischargedSoldierGrant: { min: number; max: number };
  sources: string[];
}

export const RATES_2026: YearRates = {
  year: RATES_YEAR,
  creditPointMonthly: 242,
  childAllowance: { minPerChild: 150, maxPerChild: 200 },
  childSavings: { minPerChild: 50, maxPerChild: 60 },
  reservePay: { dailyMin: 250, dailyMax: 1_200 },
  birthGrant: { min: 1_700, max: 2_100 },
  arnonaDiscountRate: { min: 0.05, max: 0.3 },
  rentAssistanceRate: { min: 0, max: 0.3 },
  section46MinDonation: 180,
  incomeSupportMonthly: { min: 0, max: 4_000 },
  dischargedSoldierGrant: { min: 0, max: 5_000 },
  sources: [
    "https://www.btl.gov.il/benefits/Pages/default.aspx",
    "https://www.gov.il/he/departments/israel_tax_authority",
    "https://www.kolzchut.org.il/",
  ],
};

export const RATES_BY_YEAR: Readonly<Record<number, YearRates>> = { 2026: RATES_2026 };

export function ratesForYear(year: number): YearRates {
  return RATES_BY_YEAR[year] ?? RATES_2026;
}
