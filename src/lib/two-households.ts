/**
 * A dry-run two-household budget. It is deliberately arithmetic: incomes, shared costs, personal
 * costs and child support. It does not decide custody, rights or what a court would order.
 */
export interface TwoHouseholdInput {
  incomeA: number;
  incomeB: number;
  sharedExpenses: number;
  personalExpensesA: number;
  personalExpensesB: number;
  /** Paid by A to B (positive), not a recommendation. */
  childSupport: number;
  /** A's share of the shared expenses, 0-100. */
  splitPctA: number;
}

export interface HouseholdSide {
  income: number;
  shared: number;
  personal: number;
  supportPaid: number;
  supportReceived: number;
  remaining: number;
}

export interface TwoHouseholdResult {
  a: HouseholdSide;
  b: HouseholdSide;
  sharedA: number;
  sharedB: number;
  combinedRemaining: number;
}

const round = (value: number) => Math.round(value * 100) / 100;
const nonNegative = (value: number) => (Number.isFinite(value) ? Math.max(0, value) : 0);

export function modelTwoHouseholds(input: TwoHouseholdInput): TwoHouseholdResult {
  const incomeA = nonNegative(input.incomeA);
  const incomeB = nonNegative(input.incomeB);
  const shared = nonNegative(input.sharedExpenses);
  const personalA = nonNegative(input.personalExpensesA);
  const personalB = nonNegative(input.personalExpensesB);
  const support = nonNegative(input.childSupport);
  const splitA = Math.min(
    100,
    Math.max(0, Number.isFinite(input.splitPctA) ? input.splitPctA : 50),
  );
  const sharedA = round((shared * splitA) / 100);
  const sharedB = round(shared - sharedA);
  const a: HouseholdSide = {
    income: round(incomeA),
    shared: sharedA,
    personal: round(personalA),
    supportPaid: round(support),
    supportReceived: 0,
    remaining: round(incomeA - sharedA - personalA - support),
  };
  const b: HouseholdSide = {
    income: round(incomeB),
    shared: sharedB,
    personal: round(personalB),
    supportPaid: 0,
    supportReceived: round(support),
    remaining: round(incomeB - sharedB - personalB + support),
  };
  return {
    a,
    b,
    sharedA,
    sharedB,
    combinedRemaining: round(a.remaining + b.remaining),
  };
}
