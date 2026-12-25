import { IL } from "./il-defaults";
import { bracketTax } from "./net-salary";
import { RELATIONSHIP_STATUSES, type RelationshipStatus } from "./household";

const annualTax = (annualIncome: number) => bracketTax(Math.max(0, annualIncome) / 12) * 12;
const deductionSaving = (annualIncome: number, deduction: number) =>
  annualTax(annualIncome) - annualTax(Math.max(0, annualIncome - deduction));

/** Estimates for an Israeli resident, not tax advice. All money is annual unless named monthly. */

const POINT_YEAR = IL.creditPointMonthly * 12;
const R = IL.creditPointRules;

/** Rate of the bracket the next shekel of monthly income falls in. */
export function marginalRate(monthly: number): number {
  return IL.taxBracketsMonthly.find(([upTo]) => monthly < upTo)?.[1] ?? 0.5;
}

export const CREDIT_STRUCTURES = RELATIONSHIP_STATUSES;
export type CreditStructure = RelationshipStatus;

export interface CreditAnswers {
  sex: "man" | "woman";
  /** Children counted by age this tax year: [born this year, 1–2, 3, 4–5, 6–17, 18]. */
  children: number[];
  /** Household structure. `single` means "one parent" (other parent dead or unknown). */
  structure?: CreditStructure | null;
  /** Legacy flag: treated as the divorced/separated or one-parent point, never both. */
  singleParent: boolean;
  /** Divorced/separated shared custody where the support/raising condition is met. */
  sharedCustody?: boolean;
  paysChildSupport?: boolean;
  /** Remarried after divorce. */
  remarried?: boolean;
  /** The person or their new spouse pays support to the former spouse. */
  paysExSpouseSupport?: boolean;
  /** Number of children entitled to the disabled-child 2 points (section 45). */
  disabledChild?: number;
  /** Section 44 alternative to the disabled-child points; never both. */
  institutionalizedRelative?: boolean;
  /** Annual payments for keeping the relative in an institution (section 44). */
  institutionAnnualCost?: number;
  /** Finished a degree last year. */
  degree: "none" | "ba" | "ma";
  /** Discharged within the last 3 years. */
  service: "none" | "short" | "full";
  /** Year since aliyah, 1–5; 0 = not a recent immigrant. */
  aliyahYear: number;
  monthlyGross: number;
  donations: number;
  lifeInsurance: number;
  /** Private pension deposits (as self-employed / independent member). */
  privatePension: number;
  changedJobs: boolean;
  qualifyingTown: boolean;
}

type CreditCheck =
  | "form101"
  | "fatherKids"
  | "donations"
  | "lifeInsurance"
  | "privatePension"
  | "changedJobs"
  | "qualifyingTown";

type CreditLineId =
  | "divorcedParent"
  | "soleParent"
  | "sharedCustody"
  | "exSpouseSupport"
  | "disabledChild"
  | "institutionRelative"
  | "singleParent"
  | "degree"
  | "service"
  | "aliyah";

interface CreditLine {
  id: CreditLineId;
  /** Points added by this line (0 for a shekel credit). */
  points: number;
  /** Annual shekel value of this line. */
  amount: number;
  year: number;
  checkedOn: string;
  source: string;
}

export const FORM_135_URL = "https://www.gov.il/he/service/itc135";

/**
 * Points payroll usually applies (resident, sex, children) vs everything the answers entitle to.
 * The refund is capped by the tax actually left to offset.
 */
export function creditCheck(a: CreditAnswers) {
  const structure = a.structure ?? null;
  const sole = structure === "single" || structure === "widowed";
  // A sole parent gets both parents' child-point columns, plus one point for raising the children.
  const table = sole
    ? R.childWoman.map((points, i) => points + R.childMan[i])
    : a.sex === "woman"
      ? R.childWoman
      : R.childMan;
  const childPoints = table.reduce((s: number, p, i) => s + p * Math.max(0, a.children[i] ?? 0), 0);
  const likely = IL.creditPoints[a.sex] + childPoints;

  const institution = a.institutionalizedRelative === true;
  const disabledChildCount = institution ? 0 : Math.max(0, Math.floor(a.disabledChild ?? 0));
  const parentPoint = sole
    ? R.soleParent
    : structure === "divorced"
      ? R.divorcedParent
      : a.singleParent
        ? R.singleParent
        : 0;
  const sharedCustody =
    structure === "divorced" && a.sharedCustody === true && a.paysChildSupport === true
      ? R.sharedCustody
      : 0;
  const exSpouseSupport =
    structure === "divorced" && a.remarried === true && a.paysExSpouseSupport === true
      ? R.exSpouseSupport
      : 0;
  const disabledChild = disabledChildCount * R.disabledChild;
  const degree = a.degree === "none" ? 0 : R.degree[a.degree];
  const service = a.service === "none" ? 0 : R.service[a.service];
  const aliyah = R.aliyahByYear[a.aliyahYear - 1] ?? 0;
  const extra =
    parentPoint + sharedCustody + exSpouseSupport + disabledChild + degree + service + aliyah;

  const income = a.monthlyGross * 12;
  const d = IL.donationCredit;
  const donation =
    a.donations >= d.min ? d.rate * Math.min(a.donations, d.maxShareOfIncome * income) : 0;
  const life = IL.lifeInsuranceCreditRate * a.lifeInsurance;
  const se = IL.selfEmployedDeposits;
  // shortcut: treats all salary as eligible for the 5.5% credit part, ignores the 11% deduction; fine for a "worth checking" flag.
  const pension =
    IL.pensionCredit.rate *
    Math.min(a.privatePension, se.pensionCreditPct * Math.min(income, se.pensionIncomeCap));
  // Section 44: only payments above 12.5% of taxable income qualify; the relative's own income cap is not modelled.
  const institutionCredit = institution
    ? R.institutionCreditRate *
      Math.max(0, (a.institutionAnnualCost ?? 0) - R.institutionIncomeShare * income)
    : 0;

  const taxLeft = Math.max(0, bracketTax(a.monthlyGross) * 12 - likely * POINT_YEAR);
  const missedValue = extra * POINT_YEAR + donation + life + pension + institutionCredit;
  const refund = Math.min(taxLeft, missedValue);

  const meta = {
    year: R.year,
    checkedOn: R.checkedOn,
  };
  const lines: CreditLine[] = [];
  const pointLine = (id: CreditLineId, points: number, source: string) => {
    if (points <= 0) return;
    lines.push({ id, points, amount: points * POINT_YEAR, ...meta, source });
  };
  if (sole) pointLine("soleParent", parentPoint, R.sources.soleParent);
  else if (structure === "divorced")
    pointLine("divorcedParent", parentPoint, R.sources.divorcedParent);
  else if (a.singleParent) pointLine("singleParent", parentPoint, R.sources.divorcedParent);
  pointLine("sharedCustody", sharedCustody, R.sources.sharedCustody);
  pointLine("exSpouseSupport", exSpouseSupport, R.sources.exSpouseSupport);
  pointLine("disabledChild", disabledChild, R.sources.disabledChild);
  if (institutionCredit > 0)
    lines.push({
      id: "institutionRelative",
      points: 0,
      amount: institutionCredit,
      ...meta,
      source: R.sources.institutionRelative,
    });
  pointLine("degree", degree, "https://www.kolzchut.org.il/he/נקודות_זיכוי_ממס_הכנסה");
  pointLine("service", service, "https://www.kolzchut.org.il/he/נקודות_זיכוי_ממס_הכנסה");
  pointLine("aliyah", aliyah, "https://www.kolzchut.org.il/he/נקודות_זיכוי_ממס_הכנסה_לעולה_חדש");

  const checks: CreditCheck[] = [];
  if (extra > 0) checks.push("form101");
  if (a.sex === "man" && childPoints > 0) checks.push("fatherKids");
  if (donation > 0) checks.push("donations");
  if (life > 0) checks.push("lifeInsurance");
  if (pension > 0) checks.push("privatePension");
  if (a.changedJobs) checks.push("changedJobs");
  if (a.qualifyingTown) checks.push("qualifyingTown");

  return { likely, entitled: likely + extra, extra, refund, checks, lines };
}

export interface DepositInput {
  selfEmployed: boolean;
  monthlyIncome: number;
  /** Current monthly deposits: salaried = your own pension share; self-employed = total. */
  pensionMonthly: number;
  /** Salaried = employee + employer together. */
  studyMonthly: number;
}

/**
 * How much pension and study-fund deposit gets the full tax benefit, its ₪ value, and what is left this year.
 * shortcut: one marginal rate for the whole deduction (ignores dropping a bracket); upgrade if users sit on a bracket edge.
 */
export function depositPlan({
  selfEmployed,
  monthlyIncome,
  pensionMonthly,
  studyMonthly,
}: DepositInput) {
  const income = Number.isFinite(monthlyIncome) ? Math.max(0, monthlyIncome) : 0;
  const annual = income * 12;
  const m = marginalRate(income);
  const se = IL.selfEmployedDeposits;
  const credit = IL.pensionCredit.rate;
  let pension: { max: number; value: (d: number) => number };
  let study: { max: number; value: (d: number) => number };
  if (selfEmployed) {
    const q = Math.min(annual, se.pensionIncomeCap);
    const creditPart = se.pensionCreditPct * q;
    pension = {
      max: (se.pensionCreditPct + se.pensionDeductPct) * q,
      value: (d) =>
        credit * Math.min(d, creditPart) +
        deductionSaving(annual, Math.min(Math.max(0, d - creditPart), se.pensionDeductPct * q)),
    };
    const sMax = se.studyDeductPct * Math.min(annual, se.studyIncomeCap);
    study = {
      max: sMax,
      value: (d) => deductionSaving(annual, Math.min(d, sMax)),
    };
  } else {
    const pMax = IL.pensionCredit.ofSalary * Math.min(income, IL.pensionCredit.salaryCeiling) * 12;
    pension = { max: pMax, value: (d) => credit * Math.min(d, pMax) };
    // 10% of salary up to the ceiling (7.5% employer + 2.5% you); the employer's three quarters is untaxed income.
    const sMax = 0.1 * Math.min(income, IL.studyFundSalaryCeiling) * 12;
    study = {
      max: sMax,
      value: (d) => annualTax(annual + 0.75 * Math.min(d, sMax)) - annualTax(annual),
    };
  }
  const row = (p: typeof pension, monthly: number) => {
    const now = (Number.isFinite(monthly) ? Math.max(0, monthly) : 0) * 12;
    return {
      max: p.max,
      now,
      unused: Math.max(0, p.max - now),
      benefit: p.value(now),
      benefitMax: p.value(p.max),
    };
  };
  const rows = { pension: row(pension, pensionMonthly), study: row(study, studyMonthly) };
  return {
    ...rows,
    marginal: m,
    missed:
      rows.pension.benefitMax - rows.pension.benefit + rows.study.benefitMax - rows.study.benefit,
  };
}

/** Tax saved by selling at a loss in the same year as a gain (Form 867 / annual report). Real gains, 25%. */
export function lossOffset(gains: number, losses: number) {
  const r = IL.capitalGainsTax;
  const g = Number.isFinite(gains) ? Math.max(0, gains) : 0;
  const l = Number.isFinite(losses) ? Math.max(0, losses) : 0;
  return {
    taxBefore: r * g,
    taxAfter: r * Math.max(0, g - l),
    saved: r * Math.min(g, l),
    carryForward: Math.max(0, l - g),
  };
}

// ── 2026 deposit ceilings ─────────────────────────────────────────────────────────────────────

export type DepositCeilingProduct =
  "investmentProvident" | "studyFundEmployee" | "studyFundSelfEmployed";

export interface DepositCeiling {
  amount: number;
  source: string;
  label: "annual" | "monthlySalary";
}

/** The official 2026 ceiling for one product, with its source. */
export function depositCeilingFor(product: DepositCeilingProduct): DepositCeiling {
  const c = IL.depositCeilings;
  switch (product) {
    case "investmentProvident":
      return {
        amount: c.investmentProvidentAnnual,
        source: c.sources.investmentProvident,
        label: "annual",
      };
    case "studyFundEmployee":
      return {
        // The salary ceiling is ₪15,712/month; employee + employer deposits are exempt up to 10% of it.
        amount: Math.round(c.studyFundEmployeeSalaryMonthly * 0.1 * 12),
        source: c.sources.studyFundEmployee,
        label: "annual",
      };
    case "studyFundSelfEmployed":
      return {
        amount: c.studyFundSelfEmployedAnnual,
        source: c.sources.studyFundSelfEmployed,
        label: "annual",
      };
  }
}

export interface DepositCeilingProgress {
  product: DepositCeilingProduct;
  year: number;
  checkedOn: string;
  ceiling: number;
  ytdDeposits: number;
  remaining: number;
  over: number;
  percent: number;
  crossed: boolean;
  yearEnd: string;
  source: string;
  label: DepositCeiling["label"];
}

/**
 * Year-to-date deposits against a tax ceiling. Crossing the ceiling is not an error:
 * the excess simply loses the benefit, so the tracker reports both the room left and the excess.
 */
export function depositCeilingProgress(input: {
  product: DepositCeilingProduct;
  ytdDeposits: number;
  ceiling?: number;
  yearEnd: string;
}): DepositCeilingProgress {
  const official = depositCeilingFor(input.product);
  const ceiling = Math.max(0, input.ceiling ?? official.amount);
  const ytdDeposits = Number.isFinite(input.ytdDeposits) ? Math.max(0, input.ytdDeposits) : 0;
  return {
    product: input.product,
    year: IL.depositCeilings.year,
    checkedOn: IL.depositCeilings.checkedOn,
    ceiling,
    ytdDeposits,
    remaining: Math.max(0, ceiling - ytdDeposits),
    over: Math.max(0, ytdDeposits - ceiling),
    percent: ceiling > 0 ? Math.min(100, (ytdDeposits / ceiling) * 100) : 0,
    crossed: ytdDeposits > ceiling,
    yearEnd: input.yearEnd,
    source: official.source,
    label: official.label,
  };
}
