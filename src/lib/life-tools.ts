/** Pure logic for the bank-fees audit, the lost-money checklist and the rights checker. Estimates, not advice. */
import { IL } from "./il-defaults";
import type { RelationshipStatus } from "./household";

// ── Bank fees ───────────────────────────────────────────────────────────────

export type FeeTrack = keyof typeof IL.bankFeeTracks;

/** The cheapest legally required track that fits your monthly actions, and the yearly saving against what you pay now. */
export function bankFeeAudit(p: { monthlyPaid: number; direct: number; teller: number }): {
  track: FeeTrack | null;
  price: number;
  yearlySaving: number;
} {
  const track =
    (Object.keys(IL.bankFeeTracks) as FeeTrack[]).find(
      (k) => p.direct <= IL.bankFeeTracks[k].direct && p.teller <= IL.bankFeeTracks[k].teller,
    ) ?? null;
  const price = track ? IL.bankFeeTracks[track].price : 0;
  return { track, price, yearlySaving: track ? Math.max(0, (p.monthlyPaid - price) * 12) : 0 };
}

// ── Lost money (הר הכסף) ────────────────────────────────────────────────────

export const FOUND_KINDS = ["pension", "gemel", "hishtalmut", "bank", "policy"] as const;
export type FoundKind = (typeof FOUND_KINDS)[number];
export type FoundAction = "merge" | "move" | "claim";

/**
 * What to do with an item the official search found.
 * Inactive pension with an active fund elsewhere: merge (איחוד) into the active one, so one set of fees and full cover.
 * Provident or study fund: move (ניוד) to a fund you choose, with low fees; a matured study fund can also be withdrawn.
 * Dormant bank account or a life policy (often of a relative who died): claim it from the bank or insurer.
 */
export function foundAction(kind: FoundKind, hasActivePension: boolean): FoundAction {
  if (kind === "pension") return hasActivePension ? "merge" : "move";
  if (kind === "gemel" || kind === "hishtalmut") return "move";
  return "claim";
}

// ── Rights checker ──────────────────────────────────────────────────────────

export interface RightsAnswers {
  worked: boolean;
  /** Gross monthly income of the household's main earner. */
  income: number;
  kids: number;
  age55: boolean;
  /** Reserve-duty days this year. */
  reserveDays: number;
  renting: boolean;
  lostJob: boolean;
  singleParent: boolean;
  disability: boolean;
  /** Household structure; when present it drives the single-parent checklist. */
  relationshipStatus?: RelationshipStatus | null;
  /** Ages of the children this year; used for daycare and study-grant rules. */
  childAges?: number[];
  /** A child with a recognized disability. */
  disabledChild?: boolean;
}

export type Right =
  | "workGrant"
  | "reserveTax"
  | "reserveGrant"
  | "childAllowance"
  | "childSavings"
  | "arnona"
  | "rent"
  | "unemployment"
  | "incomeSupport"
  | "supportAdvance"
  | "studyGrant"
  | "higherWorkGrant"
  | "daycare"
  | "disabledChildBenefit"
  | "disabilityPension"
  | "disabilityTaxExemption";

/**
 * Likely entitlements worth checking. Thresholds are rough on purpose; the official site decides.
 * Reserve duty: tax credit points from 30 days a year, personal-expenses grant from 40 (miluim.idf.il, 2026 policy).
 * Work grant: working parents, or 55+, with a low wage; the average wage stands in for "low" (shortcut: the real
 * ceiling depends on family size, upgrade if the Tax Authority's yearly table is added to il-defaults).
 */
export interface RightInfo {
  link: string;
  year: number;
  checkedOn: string;
  source: "btl" | "gov" | "kolzchut" | "idf";
}

const RIGHT_META = { year: IL.year, checkedOn: "2026-12-06" } as const;

/** Official page, year and check date for every right. */
export const RIGHT_INFO: Record<Right, RightInfo> = {
  workGrant: {
    link: "https://www.gov.il/he/service/submitting-an-online-claim-for-job-grant",
    source: "gov",
    ...RIGHT_META,
  },
  reserveTax: {
    link: "https://www.miluim.idf.il/benefits-list/",
    source: "idf",
    ...RIGHT_META,
  },
  reserveGrant: {
    link: "https://www.miluim.idf.il/benefits-list/",
    source: "idf",
    ...RIGHT_META,
  },
  childAllowance: {
    link: "https://www.btl.gov.il/benefits/children/Pages/default.aspx",
    source: "btl",
    ...RIGHT_META,
  },
  childSavings: {
    link: "https://www.btl.gov.il/benefits/children/HisahoLayed/Pages/default.aspx",
    source: "btl",
    ...RIGHT_META,
  },
  arnona: {
    link: "https://www.kolzchut.org.il/he/%D7%90%D7%A8%D7%A0%D7%95%D7%A0%D7%94",
    source: "kolzchut",
    ...RIGHT_META,
  },
  rent: {
    link: "https://www.gov.il/he/service/assistance-rent-or-public-housing",
    source: "gov",
    ...RIGHT_META,
  },
  unemployment: {
    link: "https://www.btl.gov.il/benefits/Unemployment/Pages/default.aspx",
    source: "btl",
    ...RIGHT_META,
  },
  incomeSupport: {
    link: "https://www.btl.gov.il/benefits/Income_support/Pages/default.aspx",
    source: "btl",
    ...RIGHT_META,
  },
  supportAdvance: {
    link: "https://www.btl.gov.il/benefits/Alimony/Pages/default.aspx",
    source: "btl",
    ...RIGHT_META,
  },
  studyGrant: {
    link: "https://www.kolzchut.org.il/he/%D7%9E%D7%93%D7%A8%D7%99%D7%9A_%D7%9E%D7%99%D7%A6%D7%95%D7%99_%D7%96%D7%9B%D7%95%D7%99%D7%95%D7%AA_%D7%9C%D7%9E%D7%A9%D7%A4%D7%97%D7%95%D7%AA_%D7%A9%D7%91%D7%A8%D7%90%D7%A9%D7%9F_%D7%94%D7%95%D7%A8%D7%94_%D7%A2%D7%A6%D7%9E%D7%90%D7%99_(%D7%9E%D7%A9%D7%A4%D7%97%D7%95%D7%AA_%D7%97%D7%93_%D7%94%D7%95%D7%A8%D7%99%D7%95%D7%AA)",
    source: "kolzchut",
    ...RIGHT_META,
  },
  higherWorkGrant: {
    link: "https://www.gov.il/he/service/submitting-an-online-claim-for-job-grant",
    source: "gov",
    ...RIGHT_META,
  },
  daycare: {
    link: "https://www.kolzchut.org.il/he/%D7%9E%D7%A2%D7%95%D7%A0%D7%95%D7%AA_%D7%99%D7%95%D7%9D",
    source: "kolzchut",
    ...RIGHT_META,
  },
  disabledChildBenefit: {
    link: "https://www.btl.gov.il/benefits/children/Pages/default.aspx",
    source: "btl",
    ...RIGHT_META,
  },
  disabilityPension: {
    link: "https://www.btl.gov.il/benefits/Disability/Pages/default.aspx",
    source: "btl",
    ...RIGHT_META,
  },
  disabilityTaxExemption: {
    link: "https://www.gov.il/he/departments/guides/income-tax-guide-for--tax-relief-and-tax-coordination",
    source: "gov",
    ...RIGHT_META,
  },
};

/** Table of single-parent/disability rights; the household structure and child ages pick the rows. */
const FAMILY_RIGHTS: readonly {
  right: Right;
  when: (a: RightsAnswers, ages: number[], single: boolean, lowIncome: boolean) => boolean;
}[] = [
  {
    right: "supportAdvance",
    when: (a, _ages, single, _low) => single && a.relationshipStatus === "divorced",
  },
  {
    right: "studyGrant",
    when: (a, ages, single) => single && (ages.length > 0 || a.kids > 0),
  },
  {
    right: "higherWorkGrant",
    when: (a, ages, single, lowIncome) =>
      single && a.worked && lowIncome && (ages.length > 0 || a.kids > 0 || a.age55),
  },
  {
    right: "daycare",
    when: (_a, ages, single) => single && ages.some((age) => age >= 0 && age < 5),
  },
  {
    right: "incomeSupport",
    when: (a, ages, single, lowIncome) =>
      (single && (ages.length > 0 || a.kids > 0) && lowIncome) || (a.disability && lowIncome),
  },
  {
    right: "disabledChildBenefit",
    when: (a) => a.disabledChild === true,
  },
  {
    right: "disabilityPension",
    when: (a) => a.disability,
  },
  {
    right: "disabilityTaxExemption",
    when: (a) => a.disability,
  },
];

export function likelyRights(a: RightsAnswers): Right[] {
  const lowIncome = a.income > 0 && a.income <= IL.selfEmployedPension.averageWage;
  const ages = a.childAges ?? [];
  const kids = Math.max(a.kids, ages.length);
  const single =
    a.singleParent ||
    a.relationshipStatus === "single" ||
    a.relationshipStatus === "divorced" ||
    a.relationshipStatus === "widowed";
  const out: Right[] = [];
  if (a.worked && lowIncome && (kids > 0 || a.age55)) out.push("workGrant");
  if (a.reserveDays >= 30) out.push("reserveTax");
  if (a.reserveDays >= 40) out.push("reserveGrant");
  if (kids > 0) out.push("childAllowance", "childSavings");
  if (lowIncome || single || a.disability || a.age55) out.push("arnona");
  if (a.renting && (lowIncome || single || a.disability)) out.push("rent");
  if (a.lostJob) out.push("unemployment");
  for (const rule of FAMILY_RIGHTS)
    if (!out.includes(rule.right) && rule.when(a, ages, single, lowIncome)) out.push(rule.right);
  return out;
}

/** Official lost-money searches (Finance Ministry). */
export const LOST_MONEY_LINKS = {
  pension: "https://itur.mof.gov.il/",
  bank: "https://itur.mof.gov.il/home/bank",
  pensionInfo: "https://www.gov.il/he/service/pension_savings_search",
};
