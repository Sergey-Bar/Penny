/**
 * Israeli figures the app relies on, in one dated place. Update every January.
 * Sources: Israel Tax Authority, Capital Market Authority, Bank of Israel (research notes, Nov 2026).
 */
const BANK_OF_ISRAEL_RATE = 3.25;
const PRIME_SPREAD = 1.5;

export const IL = {
  year: 2026,
  /** When the figures above were last checked against their sources. */
  checkedOn: "2026-11",
  /** Monthly salary ceiling for tax-exempt study fund deposits (salaried). 2026, frozen. https://www.mygemel.net/blog/?p=3453 */
  studyFundSalaryCeiling: 15_712,
  /** A study fund is free to withdraw, tax-free, six years after the first deposit (three at retirement age). Income Tax Ordinance §3(e1). https://www.kolzchut.org.il/he/קרן_השתלמות */
  studyFundLiquidYears: 6,
  /** Study-fund liquidity rule, with its own source and checked date. */
  studyFundLiquidity: {
    years: 6,
    source:
      "https://www.kolzchut.org.il/he/%D7%A7%D7%A8%D7%9F_%D7%94%D7%A9%D7%AA%D7%9C%D7%9E%D7%95%D7%AA",
    checkedOn: "2026-12-06",
  },
  /**
   * Savings for every child: the state deposits ₪58 a month from 1 Jan 2026 and a parent may
   * match it from the child allowance; the account is released at 18 and 21.
   * https://www.btl.gov.il/benefits/children/HisahoLayeled/Pages/default.aspx
   */
  childSavings: {
    year: 2026,
    stateMonthly: 58,
    parentMatchMonthly: 58,
    releaseAges: [18, 21],
    checkedOn: "2026-12-06",
    source: "https://www.btl.gov.il/benefits/children/HisahoLayeled/Pages/default.aspx",
  },
  /** Value of one tax credit point, per month. 2026, frozen (₪2,904/year). https://www.kolzchut.org.il/he/נקודות_זיכוי_ממס_הכנסה */
  creditPointMonthly: 242,
  /** Tax on real capital gains for an individual (Ordinance §91); 30% for a substantial shareholder. */
  capitalGainsTax: 0.25,
  /** Additional 3% surtax on annual income above ₪721,560 (2026). Apply once, after the base tax. */
  surtax: { thresholdAnnual: 721_560, rate: 0.03 },
  /** The 10% flat track on gross residential rent (Income Tax Ordinance §122). */
  rentalFlatRate: 0.1,
  /** Legal caps on pension fees, % from deposits / % of balance. */
  pensionFeeCap: { deposit: 6, balance: 0.5 },
  /** Years back a tax refund can be claimed (form 135). */
  taxRefundYears: 6,
  bankOfIsraelRate: BANK_OF_ISRAEL_RATE,
  /** Prime = Bank of Israel rate + 1.5, derived so a rate update cannot drift. */
  primeRate: BANK_OF_ISRAEL_RATE + PRIME_SPREAD,
  /** Typical prime-track mortgage rate (prime − 0.5), Nov 2026. A reference for comparison, not an offer. */
  typicalMortgageRate: 4.25,
  /**
   * Monthly income-tax brackets [upTo, rate] for 2026: indexation stays frozen, but the 2026 budget
   * widened the 20% bracket to ₪19,000 and the 31% bracket to ₪25,100. Top 50% includes the 3% surtax.
   * Sources (checked Nov 2026): simplecalc.co.il/guides/tax-brackets, mechushav.co.il/guide-madregot-mas.html.
   */
  taxBracketsMonthly: [
    [7_010, 0.1],
    [10_060, 0.14],
    [19_000, 0.2],
    [25_100, 0.31],
    [46_690, 0.35],
    [60_130, 0.47],
    [Infinity, 0.5],
  ],
  /** Credit points for a resident: 2.25 (man), 2.75 (woman). Income Tax Ordinance §34, §36. */
  creditPoints: { man: 2.25, woman: 2.75 },
  /**
   * Extra credit points, 2026. Children [birth year, turning 1–2, 3, 4–5, 6–17, 18] per child, mother vs father:
   * https://www.kolzchut.org.il/he/נקודות_זיכוי_ממס_הכנסה_להורה_לילד_עד_גיל_5 and .../נקודות_זיכוי_ממס_הכנסה_להורים_לילדים_בגיל_12-6
   * The mother's 2 points on the 6–17 bucket include ages 13–17 (since 2024), verified 2026-12-04.
   * Degree (one year after finishing): BA 1, MA 0.5. Discharge (36 months): full service 2, short 1.
   * Single parent +1. New immigrant by year since aliyah (8.5 points over 54 months): 1, 3, 2.5, 1.5, 0.5.
   * Degree, discharge and immigrant figures: kolzchut.org.il and protocol.co.il/income-tax-credit-points (secondary, Nov 2026).
   */
  creditPointRules: {
    childWoman: [2.5, 4.5, 3.5, 2.5, 2, 0.5],
    childMan: [2.5, 4.5, 3.5, 2.5, 1, 0],
    degree: { ba: 1, ma: 0.5 },
    service: { full: 2, short: 1 },
    aliyahByYear: [1, 3, 2.5, 1.5, 0.5],
    singleParent: 1,
    /** Divorced/separated parent raising or supporting children: one point, never more than one. */
    divorcedParent: 1,
    /** "One parent" (the other parent died or is unknown): one point plus both child-point columns. */
    soleParent: 1,
    /** Remarried person (or their spouse) paying support to a former spouse: one point. */
    exSpouseSupport: 1,
    /** A child with a disability: 2 points, under section 45. */
    disabledChild: 2,
    /** Father in shared custody where the support/raising condition is met. */
    sharedCustody: 1,
    /** Section 44 alternative: 35% of institutional payments above 12.5% of taxable income. */
    institutionCreditRate: 0.35,
    institutionIncomeShare: 0.125,
    year: 2026,
    checkedOn: "2026-12-06",
    sources: {
      divorcedParent:
        "https://www.kolzchut.org.il/he/%D7%A0%D7%A7%D7%95%D7%93%D7%95%D7%AA_%D7%96%D7%99%D7%9B%D7%95%D7%99_%D7%9E%D7%9E%D7%A1_%D7%94%D7%9B%D7%A0%D7%A1%D7%94_%D7%9C%D7%94%D7%95%D7%A8%D7%94_%D7%92%D7%A8%D7%95%D7%A9_%D7%90%D7%95_%D7%A4%D7%A8%D7%95%D7%93_%D7%A2%D7%91%D7%95%D7%A8_%D7%92%D7%99%D7%93%D7%95%D7%9C_%D7%99%D7%9C%D7%93%D7%99%D7%95",
      soleParent:
        "https://www.kolzchut.org.il/he/%D7%A0%D7%A7%D7%95%D7%93%D7%95%D7%AA_%D7%96%D7%99%D7%9B%D7%95%D7%99_%D7%9E%D7%9E%D7%A1_%D7%94%D7%9B%D7%A0%D7%A1%D7%94_%D7%9C%22%D7%94%D7%95%D7%A8%D7%94_%D7%90%D7%97%D7%93%22_%D7%A2%D7%91%D7%95%D7%A8_%D7%92%D7%99%D7%93%D7%95%D7%9C_%D7%99%D7%9C%D7%93%D7%99%D7%95",
      exSpouseSupport:
        "https://www.kolzchut.org.il/he/%D7%A0%D7%A7%D7%95%D7%93%D7%95%D7%AA_%D7%96%D7%99%D7%9B%D7%95%D7%99_%D7%9E%D7%9E%D7%A1_%D7%94%D7%9B%D7%A0%D7%A1%D7%94_%D7%91%D7%92%D7%99%D7%9F_%D7%AA%D7%A9%D7%9C%D7%95%D7%9D_%D7%9E%D7%96%D7%95%D7%A0%D7%95%D7%AA_%D7%9C%D7%91%D7%9F_%D7%96%D7%95%D7%92_%D7%9C%D7%A9%D7%A2%D7%91%D7%A8",
      disabledChild: "https://www.gov.il/he/service/itc-request-for-tax-credits-disabled-relative",
      sharedCustody:
        "https://www.kolzchut.org.il/he/%D7%A0%D7%A7%D7%95%D7%93%D7%95%D7%AA_%D7%96%D7%99%D7%9B%D7%95%D7%99_%D7%9E%D7%9E%D7%A1_%D7%94%D7%9B%D7%A0%D7%A1%D7%94_%D7%9C%D7%94%D7%95%D7%A8%D7%94_%D7%92%D7%A8%D7%95%D7%A9_%D7%90%D7%95_%D7%A4%D7%A8%D7%95%D7%93_%D7%A2%D7%91%D7%95%D7%A8_%D7%92%D7%99%D7%93%D7%95%D7%9C_%D7%99%D7%9C%D7%93%D7%99%D7%95",
      institutionRelative: "https://www.gov.il/he/service/itc116",
    },
  },
  /** Donations (§46): 35% credit above ₪207/year, up to 30% of taxable income. 2026. https://www.kolzchut.org.il/he/זיכוי_ממס_הכנסה_בשל_תרומה_(סעיף_46) */
  donationCredit: { rate: 0.35, min: 207, maxShareOfIncome: 0.3 },
  /** Private life-insurance premiums (§45א): 25% credit. Premium caps not modelled. */
  lifeInsuranceCreditRate: 0.25,
  /**
   * Self-employed, 2026 (https://www.mygemel.net/blog/?p=3453, secondary; frozen since 2025):
   * pension 16.5% of qualifying income up to ₪232,800/yr (first 5.5% → 35% credit, next 11% → deduction);
   * study fund deduction 4.5% of income up to ₪293,397/yr; deposits up to ₪20,566/yr keep gains tax-free.
   */
  selfEmployedDeposits: {
    pensionIncomeCap: 232_800,
    pensionCreditPct: 0.055,
    pensionDeductPct: 0.11,
    studyIncomeCap: 293_397,
    studyDeductPct: 0.045,
    studyGainsFreeCap: 20_566,
  },
  /**
   * 2026 deposit ceilings for the tracker. Every amount is for one person and one tax year.
   * The Tax Authority's January 2026 deductions booklet and its study-fund guide are the
   * primary sources; the investment-provident ceiling is set by the Gemel supervision law.
   */
  depositCeilings: {
    year: 2026,
    checkedOn: "2026-12-06",
    /** Investment provident fund (קופת גמל להשקעה), all accounts per person. */
    investmentProvidentAnnual: 83_641,
    /** Salaried study fund: the salary from which deposits stay tax-exempt. */
    studyFundEmployeeSalaryMonthly: 15_712,
    /** Self-employed study fund: tax-free deposit for capital-gains purposes. */
    studyFundSelfEmployedAnnual: 20_566,
    sources: {
      investmentProvident:
        "https://www.gov.il/BlobFolder/guide/economic-plan/he/EconomicPlan_EconomicPlan_2026_budget-2026-changes-file-12.pdf",
      studyFundEmployee:
        "https://www.gov.il/BlobFolder/generalpage/income-tax-monthly-deductions-booklet/he/generalInformation_income-tax-monthly-deductions-booklet_monthly-deductions-booklet-2026.pdf",
      studyFundSelfEmployed: "https://www.gov.il/he/pages/study-fund-guide",
    },
  },
  /** Credit for employee pension deposits: 35% of up to 7% of salary, salary capped (ITA, 2025 figure). */
  pensionCredit: { rate: 0.35, ofSalary: 0.07, salaryCeiling: 9_700 },
  /**
   * Bituach Leumi + health tax, 2026. From 2026 the reduced-rate band is indexed to the CPI from
   * ₪7,522 (not 60% of the average wage): ₪7,703. Ceiling ₪51,910. Self-employed reduced NI rose
   * from 2.87% to 4.47% on 1 Jan 2025, so NI + health is 7.70% (full band stays 18%).
   * Verified 2026-12-04: https://www.btl.gov.il/Insurance/Rates/pages/לעצמאים.aspx
   * and https://www.btl.gov.il/insurance/national%20insurance/type_list/self_employed/pages/hishov.dmey.bituach.aspx
   */
  bituach: {
    reducedUpTo: 7_703,
    ceiling: 51_910,
    /** [reduced, full] — national insurance + health tax combined. */
    employee: [0.0104 + 0.0323, 0.07 + 0.0517],
    selfEmployed: [0.0447 + 0.0323, 0.1283 + 0.0517],
  },
  /** Mandatory pension for the self-employed (Pension Law §6B, 2017): 4.45% up to half the avg wage, 12.55% up to the full avg wage. Avg wage 2026: ₪13,769 (btl.gov.il). */
  selfEmployedPension: { averageWage: 13_769, lowRate: 0.0445, highRate: 0.1255 },
  /** VAT 18% since 1 Jan 2025 (was 17%). Bimonthly report due by the 15th of the following month. */
  vat: { rate: 0.18, dueDay: 15 },
  /**
   * Purchase tax (מס רכישה) for a single home, [upTo, marginal rate]. Brackets frozen 16.01.2024–15.01.2028
   * (not indexed). Checked Nov 2026 against secondary sources, not the ITA page itself:
   * bizportal.co.il/realestates/news/article/20038028, bscpa.co.il (מס רכישה 2026). Editable in the calculator.
   */
  purchaseTaxSingleHome: [
    [1_978_745, 0],
    [2_347_040, 0.035],
    [6_055_070, 0.05],
    [20_183_565, 0.08],
    [Infinity, 0.1],
  ],
  /**
   * Amendment 190 (תיקון 190): from age 60, with a "qualifying pension" (קצבה מזכה) above the minimum,
   * a provident fund for investment can pay a tax-free annuity; a lump sum pays 15% on the real gain.
   * Minimum ₪5,306/month for 2026 per pensuni.com/?p=2795 and gilisaar.co.il (citing the Jan 2026 ITA table);
   * not checked against the ITA directly. National Insurance old-age pension does not count.
   */
  amendment190: { minAge: 60, minQualifyingPension: 5_306, lumpRealGainTax: 0.15 },
  /**
   * Bank fee tracks every bank must offer, ₪/month, 2026. Basic: up to 10 direct actions + 1 teller action, price capped at ₪10
   * by the Bank of Israel. Extended: up to 50 direct + 10 teller, not capped; ₪20–30 at the big banks, 25 is a midpoint.
   * From 1 Jul 2027 both are replaced by one "account management" fee (BoI circular 2851, up to ₪10 for 100 actions).
   * Sources (checked Nov 2026): supermarker.themarker.com/Account/BankFeesReform2027.aspx (BoI data Q4 2025), boi.org.il.
   */
  bankFeeTracks: {
    basic: { price: 10, direct: 10, teller: 1 },
    extended: { price: 25, direct: 50, teller: 10 },
  },
  /** Legal retirement age (men; women rise gradually from 62 to 65). Old-age Bituach Leumi and most pension annuities start here. */
  pensionAge: 67,
  /**
   * Tax-exempt severance per year of service (Income Tax Ordinance §9(7a)); exempt = min(this × years, 1.5 × last salary × years).
   * ₪13,750 for 2026 (indexation frozen), per bizportal.co.il and moreinvest.co.il "תקרות וסכומים 2026"; not checked against the ITA directly.
   */
  severanceExemptPerYear: 13_750,
} as const;
