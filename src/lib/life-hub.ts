/**
 * The life hub: child plans and teen mode, service and career transitions, couple planning,
 * estate and long-term-care checklists, and the stage coaching that decides how much to say.
 * Checklists link to the official owner of the rule; the math is an estimate, never advice.
 */
import { addMonths as addCalendarMonths } from "./dates";
import { IL } from "./il-defaults";

const round2 = (value: number) => Math.round(value * 100) / 100;
const positive = (value: number) => (Number.isFinite(value) && value > 0 ? value : 0);

// ---- Child plan ----

export interface ChildPlanInput {
  memberId: string;
  name: string;
  birthYear: number;
  /** The monthly child allowance the household receives for this child. */
  monthlyAllowance: number;
  /** The state savings deposit (₪58 in 2026) and whether the parent matches it. */
  stateMonthly?: number;
  parentMatch?: boolean;
  /** Monthly spending the household budgets for the child. */
  monthlyBudget: number;
}

export interface ChildPlan {
  age: number;
  stage: "baby" | "preschool" | "school" | "teen" | "adult";
  stateMonthly: number;
  parentMonthly: number;
  monthlyTotal: number;
  annualCost: number;
  allowanceCoversPct: number;
  stateAccountAt18: number;
  stateAccountAt21: number;
  teenMode: TeenMode | null;
  checks: string[];
}

/** Age on 1 January of the given year; a missing birth year returns null. */
function childAge(birthYear: number | null, year = IL.year): number | null {
  if (birthYear == null || !Number.isFinite(birthYear) || !Number.isFinite(year)) return null;
  return Math.max(0, year - birthYear);
}

function childStage(age: number | null): ChildPlan["stage"] {
  if (age == null) return "school";
  if (age < 3) return "baby";
  if (age < 6) return "preschool";
  if (age < 13) return "school";
  if (age < 18) return "teen";
  return "adult";
}

/** Teen mode: an age band, a monthly limit and the permissions the household chose. */
export interface TeenMode {
  age: number;
  monthlyLimit: number;
  canSeeFamilyTotals: boolean;
  needsApprovalAbove: number;
  checks: string[];
}

export function teenMode(age: number | null, monthlyLimit: number): TeenMode | null {
  if (age == null || !Number.isFinite(age) || age < 13 || age >= 18) return null;
  return {
    age,
    monthlyLimit: round2(positive(monthlyLimit)),
    canSeeFamilyTotals: false,
    needsApprovalAbove: round2(positive(monthlyLimit) * 0.5),
    checks: ["separateCardOrWallet", "familyRules", "monthlyReview"],
  };
}

/** Project the state savings account with the 2026 state deposit and the parent match. */
export function childPlan(input: ChildPlanInput): ChildPlan {
  const age = childAge(input.birthYear) ?? 0;
  const stateMonthly = positive(input.stateMonthly ?? IL.childSavings.stateMonthly);
  const parentMonthly = input.parentMatch ? stateMonthly : 0;
  const monthlyTotal = round2(stateMonthly + parentMonthly);
  const yearsTo18 = Math.max(0, 18 - age);
  const yearsTo21 = Math.max(0, 21 - age);
  // No return assumption here: the savings plan projects with the rate the user sets elsewhere.
  const stateAccountAt18 = round2(monthlyTotal * 12 * yearsTo18);
  const stateAccountAt21 = round2(monthlyTotal * 12 * yearsTo21);
  const budget = positive(input.monthlyBudget);
  return {
    age,
    stage: childStage(age),
    stateMonthly,
    parentMonthly,
    monthlyTotal,
    annualCost: round2(budget * 12),
    allowanceCoversPct: budget > 0 ? round2((positive(input.monthlyAllowance) / budget) * 100) : 0,
    stateAccountAt18,
    stateAccountAt21,
    teenMode: teenMode(age, budget * 0.15),
    checks:
      age >= 13
        ? ["teenMode", "spendingReview", "savingsGoal"]
        : ["savingsPlan", "monthlyBudget", "documents"],
  };
}

// ---- Service and career ----

export interface ServiceGrant {
  releaseDate: string;
  serviceMonths: number;
  /** The monthly grant the authority publishes for the release year. */
  monthlyGrant: number;
  claimed?: boolean;
  claimedAt?: string | null;
}

/** Months since release, and whether the one-time grant is still claimable (12 months). */
export function serviceGrantStatus(
  grant: ServiceGrant,
  today: string,
): {
  monthsSince: number;
  eligible: boolean;
  amount: number;
  deadline: string | null;
} {
  const months = monthsBetween(grant.releaseDate.slice(0, 7), today.slice(0, 7));
  const releaseDay = grant.releaseDate.slice(0, 10);
  const todayDay = today.slice(0, 10);
  const deadline = addMonthsIso(releaseDay, 12);
  const serviceMonths = Number.isFinite(grant.serviceMonths) ? Math.max(1, grant.serviceMonths) : 1;
  return {
    monthsSince: Math.max(0, months),
    eligible: !grant.claimed && todayDay >= releaseDay && todayDay <= deadline,
    amount: round2(positive(grant.monthlyGrant) * serviceMonths),
    deadline,
  };
}

export interface CareerChecklist {
  id: string;
  title: string;
  items: string[];
  link: string;
}

export function serviceChecklist(): CareerChecklist {
  return {
    id: "service",
    title: "Release and reserve service",
    items: [
      "Check the release grant and its 12-month window.",
      "Keep the discharge certificate for the tax credit.",
      "Check pension continuity from the first civilian payslip.",
      "Track reserve days and the reserve grant.",
    ],
    link: "https://www.btl.gov.il/benefits/Reservists/Pages/default.aspx",
  };
}

export function careerChecklist(): CareerChecklist {
  return {
    id: "career",
    title: "Job change or self-employment",
    items: [
      "Compare the new payslip with the previous one before signing.",
      "Check pension and study-fund continuity.",
      "For self-employment, set aside tax and National Insurance monthly.",
      "Keep every Form 106 for the refund request.",
    ],
    link: "https://www.gov.il/he/departments/israel_tax_authority",
  };
}

// ---- Couple planning ----

export interface WeddingPlan {
  budget: number;
  guests: number;
  costPerGuest: number;
  avgGift: number;
  plannedMonths: number;
  totalCost: number;
  netCost: number;
  monthlySaving: number;
  giftCoverPct: number;
  overBudget: number;
}

export function weddingPlan(input: {
  budget: number;
  guests: number;
  costPerGuest: number;
  avgGift?: number;
  plannedMonths?: number;
}): WeddingPlan {
  const guests = Math.max(0, Math.round(positive(input.guests)));
  const cost = round2(guests * positive(input.costPerGuest));
  const gifts = round2(guests * positive(input.avgGift ?? 0));
  const months = Math.max(1, Math.round(positive(input.plannedMonths ?? 12)));
  const budget = positive(input.budget);
  return {
    budget: round2(budget),
    guests,
    costPerGuest: round2(positive(input.costPerGuest)),
    avgGift: round2(positive(input.avgGift ?? 0)),
    plannedMonths: months,
    totalCost: cost,
    netCost: round2(cost - gifts),
    monthlySaving: round2(Math.max(0, cost - gifts - budget) / months),
    giftCoverPct: cost > 0 ? round2((gifts / cost) * 100) : 0,
    overBudget: round2(Math.max(0, cost - budget)),
  };
}

export interface BirthLeavePlan {
  months: number;
  /** Percent of salary replaced by the authority (the user enters the official rate). */
  replacementPct: number;
  monthlySalary: number;
  monthlyIncome: number;
  monthlyGap: number;
  totalGap: number;
}

export function birthLeavePlan(input: {
  months: number;
  replacementPct: number;
  monthlySalary: number;
}): BirthLeavePlan {
  const months = Math.max(0, Math.round(positive(input.months)));
  const salary = positive(input.monthlySalary);
  const replacement = Math.min(100, positive(input.replacementPct)) / 100;
  const monthlyIncome = round2(salary * replacement);
  const monthlyGap = round2(salary - monthlyIncome);
  return {
    months,
    replacementPct: round2(replacement * 100),
    monthlySalary: round2(salary),
    monthlyIncome,
    monthlyGap,
    totalGap: round2(monthlyGap * months),
  };
}

export function coupleChecklist(): CareerChecklist {
  return {
    id: "couple",
    title: "Living together and money",
    items: [
      "Agree whether money is joint, mixed or separate.",
      "Review beneficiaries on pension and life insurance.",
      "Write a household budget both partners can see.",
      "Update the will and guardianship after a birth.",
    ],
    link: "https://www.kolzchut.org.il/he/%D7%96%D7%95%D7%92%D7%99%D7%95%D7%AA",
  };
}

// ---- Estate and long-term care ----

export interface EstateCheck {
  id: string;
  label: string;
  done: boolean;
  why: string;
  link: string;
}

/** The estate checklist: each item says why it matters and links to the official owner. */
export function estateChecklist(input: {
  hasWill?: boolean;
  hasPOA?: boolean;
  beneficiariesReviewed?: boolean;
  guardianshipSet?: boolean;
  hasDigitalInventory?: boolean;
}): EstateCheck[] {
  return [
    {
      id: "will",
      label: "A will",
      done: input.hasWill === true,
      why: "Without a will the default inheritance rules decide, not your wishes.",
      link: "https://www.gov.il/he/service/inheritance_order",
    },
    {
      id: "poa",
      label: "A durable power of attorney",
      done: input.hasPOA === true,
      why: "Lets a trusted person act if you cannot.",
      link: "https://www.gov.il/he/service/power_of_attorney",
    },
    {
      id: "beneficiaries",
      label: "Beneficiaries reviewed",
      done: input.beneficiariesReviewed === true,
      why: "A pension or life policy pays the beneficiary on file, not the will.",
      link: "https://www.gov.il/he/departments/israel_tax_authority",
    },
    {
      id: "guardianship",
      label: "A guardian for minor children",
      done: input.guardianshipSet === true,
      why: "Names who raises the children if both parents die.",
      link: "https://www.gov.il/he/service/guardianship",
    },
    {
      id: "inventory",
      label: "An inventory of accounts and documents",
      done: input.hasDigitalInventory === true,
      why: "The family can find every account without guessing.",
      link: "https://www.gov.il/he/departments/israel_tax_authority",
    },
  ];
}

export interface CarePlan {
  monthlyCost: number;
  years: number;
  coverageMonthly: number;
  monthlyGap: number;
  totalGap: number;
  fundedPct: number;
  sources: string[];
}

/** Long-term-care cost against an existing benefit, with the gap and the official sources. */
export function carePlan(input: {
  monthlyCost: number;
  years: number;
  coverageMonthly?: number;
}): CarePlan {
  const cost = positive(input.monthlyCost);
  const coverage = positive(input.coverageMonthly ?? 0);
  const years = Math.max(0, positive(input.years));
  const gap = round2(Math.max(0, cost - coverage));
  return {
    monthlyCost: round2(cost),
    years,
    coverageMonthly: round2(coverage),
    monthlyGap: gap,
    totalGap: round2(gap * 12 * years),
    fundedPct: cost > 0 ? round2((Math.min(cost, coverage) / cost) * 100) : 0,
    sources: [
      "https://www.btl.gov.il/benefits/long_term_care/Pages/default.aspx",
      "https://www.gov.il/he/departments/israel_tax_authority",
    ],
  };
}

// ---- Stage coaching ----

export type CoachingMode = "gentle" | "focus" | "normal";

/** How much the product should say: gentle after a hard event, focus during a transition. */
export function coachingMode(input: {
  gentle: boolean;
  hasRecentHardEvent: boolean;
  focusStage: boolean;
}): CoachingMode {
  if (input.gentle || input.hasRecentHardEvent) return "gentle";
  return input.focusStage ? "focus" : "normal";
}

/** At most three checks for a stage; the caller localizes the ids. */
export function stageChecks(stage: { checks?: string[] } | null): string[] {
  return (stage?.checks ?? []).slice(0, 3);
}

/** A scenario for a stage: one line the screen can show without making a recommendation. */
export function stageScenario(
  stageId: string,
): { id: string; prompt: string; link: string } | null {
  const scenarios: Record<string, { prompt: string; link: string }> = {
    birth: { prompt: "What if leave lasts three months longer?", link: "/plan" },
    home: { prompt: "What if the rate rises by 2%?", link: "/housing" },
    wedding: { prompt: "What if the guest count grows by 20%?", link: "/household" },
    retirement: { prompt: "What if retirement income is 10% lower?", link: "/pension" },
    divorce: { prompt: "What does each household need each month?", link: "/household" },
    jobLoss: { prompt: "How many months does the buffer cover?", link: "/plan" },
  };
  const found = scenarios[stageId];
  return found ? { id: stageId, ...found } : null;
}

function monthsBetween(from: string, to: string): number {
  const [fy, fm] = from.slice(0, 7).split("-").map(Number);
  const [ty, tm] = to.slice(0, 7).split("-").map(Number);
  return (ty - fy) * 12 + (tm - fm);
}

function addMonthsIso(day: string, months: number): string {
  return addCalendarMonths(day, months);
}
