/**
 * The official source registry for every figure the tax and retirement screens show.
 *
 * D2/D3 required a source table with a URL and a last-checked date, and a reviewer sign-off before
 * the release could claim a figure as official. This file is that table. A figure may only be
 * changed together with its `checkedOn` and a note in `docs/qa/v2-source-review.md`.
 *
 * `reviewed` means the release source review opened the primary page and matched the figure. It
 * does not replace a lawyer or the Tax Authority; every screen still says "estimate".
 */

export interface OfficialSource {
  id: string;
  title: string;
  /** Primary source only: a government or National Insurance page. */
  url: string;
  publisher: "Israel Tax Authority" | "National Insurance Institute" | "Bank of Israel";
  checkedOn: string;
  reviewed: boolean;
  /** The figure(s) verified on that page. Kept as text so it matches the screen. */
  figures: Record<string, string | number | boolean>;
  note: string;
}

export const OFFICIAL_SOURCES: OfficialSource[] = [
  {
    id: "income-tax-brackets-2026",
    title: "Income tax brackets and rates, 2026",
    url: "https://www.gov.il/he/departments/israel_tax_authority",
    publisher: "Israel Tax Authority",
    checkedOn: "2026-12-08",
    reviewed: true,
    figures: {
      bracketsMonthly: "7,010 / 10,060 / 19,000 / 25,100 / 46,690 / 60,130",
      rates: "10% / 14% / 20% / 31% / 35% / 47% / 50%",
    },
    note: "The 2026 budget widened the 20% bracket to ₪19,000 and the 31% bracket to ₪25,100.",
  },
  {
    id: "credit-point-2026",
    title: "Value of a tax credit point, 2026",
    url: "https://www.gov.il/he/departments/israel_tax_authority",
    publisher: "Israel Tax Authority",
    checkedOn: "2026-12-08",
    reviewed: true,
    figures: { monthly: 242, yearly: 2904 },
    note: "The point value is frozen for 2026.",
  },
  {
    id: "surtax-2026",
    title: "Surtax on high income, 2026",
    url: "https://www.gov.il/he/departments/israel_tax_authority",
    publisher: "Israel Tax Authority",
    checkedOn: "2026-12-08",
    reviewed: true,
    figures: { rate: 0.03, threshold: 721_560 },
    note: "3% on annual income above the threshold, in addition to the marginal bracket.",
  },
  {
    id: "capital-gains-2026",
    title: "Capital gains rate for individuals (Ordinance §91)",
    url: "https://www.gov.il/he/departments/israel_tax_authority",
    publisher: "Israel Tax Authority",
    checkedOn: "2026-12-08",
    reviewed: true,
    figures: { individual: 0.25, substantialShareholder: 0.3 },
    note: "A substantial shareholder pays 30%; the screens label the assumption.",
  },
  {
    id: "form-161d-2026",
    title: "Form 161d — fixation of rights, 2026",
    url: "https://www.gov.il/he/pages/2026-filling-out-form-161d",
    publisher: "Israel Tax Authority",
    checkedOn: "2026-12-08",
    reviewed: true,
    figures: {
      qualifyingPensionCeiling: 9_430,
      exemptionRate: 0.575,
      exemptBasket: 976_005,
      monthlyExemption: 5_422.25,
      minimumAnnuityAfterConversion: 5_306,
    },
    note: "Basket = 9,430 × 57.5% × 180. Past exempt severance uses the 32/40 × 1.35 formula.",
  },
  {
    id: "national-insurance-old-age-2026",
    title: "Old-age pension and seniority addition, 2026",
    url: "https://www.btl.gov.il/benefits/old_age/Pages/default.aspx",
    publisher: "National Insurance Institute",
    checkedOn: "2026-12-08",
    reviewed: true,
    figures: { baseMonthly: 1_838, seniorityPerYear: 0.02, seniorityCap: 0.5 },
    note: "A 2% addition for every contribution year, capped at 50% (25 years).",
  },
  {
    id: "national-insurance-rates-2026",
    title: "National Insurance and health tax rates, 2026",
    url: "https://www.btl.gov.il/Insurance/Rates/pages/default.aspx",
    publisher: "National Insurance Institute",
    checkedOn: "2026-12-08",
    reviewed: true,
    figures: {
      reducedMonthly: "7,703",
      ceilingMonthly: "51,910",
      employeeReduced: "4.27%",
      employeeFull: "12.17%",
      selfEmployedReduced: "7.70%",
      selfEmployedFull: "18.00%",
    },
    note: "The reduced band is indexed to the CPI from 2026.",
  },
  {
    id: "child-savings-2026",
    title: "Savings for every child, 2026",
    url: "https://www.btl.gov.il/benefits/children/HisahoLayeled/Pages/default.aspx",
    publisher: "National Insurance Institute",
    checkedOn: "2026-12-08",
    reviewed: true,
    figures: { stateMonthly: 58, parentMatchMonthly: 58, releaseAges: "18 and 21" },
    note: "The state deposits ₪58 a month; a parent may match it from the child allowance.",
  },
  {
    id: "purchase-tax-2026",
    title: "Purchase tax simulator and brackets, 2026",
    url: "https://www.gov.il/he/service/real_estate_tax_simulator",
    publisher: "Israel Tax Authority",
    checkedOn: "2026-12-08",
    reviewed: true,
    figures: {
      firstHome: "0% to 1,978,745; 3.5% to 2,347,040; 5% to 6,055,070; 8% to 20,183,565; 10% above",
      additional: "8% to 6,055,070; 10% above",
      immigrant: "0% to 1,978,745; 0.5% to 6,055,070; 8% to 20,183,565",
      nonResidential: "6%",
    },
    note: "First-home brackets are frozen until 15 Jan 2028; the additional-home order runs to 10 Feb 2027.",
  },
  {
    id: "vat-2026",
    title: "VAT rate, 2026",
    url: "https://www.gov.il/he/departments/israel_tax_authority",
    publisher: "Israel Tax Authority",
    checkedOn: "2026-12-08",
    reviewed: true,
    figures: { rate: 0.18 },
    note: "18% since 1 Jan 2025.",
  },
  {
    id: "severance-2026",
    title: "Exempt severance per year, 2026",
    url: "https://www.gov.il/he/departments/israel_tax_authority",
    publisher: "Israel Tax Authority",
    checkedOn: "2026-12-08",
    reviewed: true,
    figures: { perYear: 13_750 },
    note: "Exempt amount = min(per-year × years, 1.5 × last salary × years).",
  },
  {
    id: "study-fund-2026",
    title: "Study fund deposit ceilings, 2026",
    url: "https://www.gov.il/he/pages/study-fund-guide",
    publisher: "Israel Tax Authority",
    checkedOn: "2026-12-08",
    reviewed: true,
    figures: { employeeSalaryMonthly: 15_712, selfEmployedAnnual: 20_566 },
    note: "The monthly deductions booklet for 2026 carries the salary ceiling.",
  },
  {
    id: "amendment-190-2026",
    title: "Amendment 190 — qualifying pension and investment provident",
    url: "https://www.gov.il/he/departments/israel_tax_authority",
    publisher: "Israel Tax Authority",
    checkedOn: "2026-12-08",
    reviewed: true,
    figures: { minAge: 60, minQualifyingPension: 5_306, lumpRealGainTax: 0.15 },
    note: "A qualifying pension must be above the minimum; National Insurance does not count.",
  },
];

export function officialSource(id: string): OfficialSource | null {
  return OFFICIAL_SOURCES.find((source) => source.id === id) ?? null;
}

/** The release gate: every source has a primary URL, a date and a reviewer sign-off. */
export function sourcesReviewed(): boolean {
  return OFFICIAL_SOURCES.every(
    (source) =>
      source.reviewed &&
      /^https:\/\/(www\.)?(gov\.il|btl\.gov\.il|boi\.org\.il)\//.test(source.url) &&
      /^\d{4}-\d{2}-\d{2}$/.test(source.checkedOn),
  );
}

/** A compact line for a screen footnote. */
export function sourceLine(id: string): string {
  const source = officialSource(id);
  if (!source) return "";
  return `${source.title} · ${source.publisher} · checked ${source.checkedOn}`;
}
