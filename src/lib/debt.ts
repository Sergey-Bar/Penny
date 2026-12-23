/**
 * Debt cockpit math: weighted cost, payoff order, credit utilization, installments and a
 * refinance comparison. It only calculates; it never recommends a loan, a settlement or a card.
 */

export type DebtKind = "card" | "overdraft" | "installment" | "loan" | "mortgage";
export type DebtState = "current" | "default" | "settlement";

export interface Debt {
  id: string | number;
  name: string;
  kind: DebtKind;
  /** What is still owed. */
  balance: number;
  /** Annual percentage rate, in percent (12.5 means 12.5%). */
  apr: number;
  /** Contractual monthly payment, when known. */
  monthlyPayment?: number | null;
  /** Remaining term in months, when known. */
  termMonths?: number | null;
  /** A card's credit limit, for utilization. */
  creditLimit?: number | null;
  /** The account the debt is linked to, for reconciliation. */
  linkedAccount?: string | null;
  /** Current, in default or under a settlement agreement. */
  state?: DebtState;
  /** Who guaranteed the debt, when someone did. */
  guarantor?: string | null;
}

export interface DebtSummary {
  total: number;
  count: number;
  weightedApr: number;
  monthlyPayments: number;
  byKind: Record<DebtKind, number>;
  highestApr: Debt | null;
  utilization: number | null;
}

const round2 = (value: number) => Math.round(value * 100) / 100;
const positive = (value: number | null | undefined) =>
  Number.isFinite(value) && (value as number) > 0 ? (value as number) : 0;

/** Balance-weighted APR across every debt with a balance. */
export function weightedApr(debts: Debt[]): number {
  const total = debts.reduce((sum, debt) => sum + positive(debt.balance), 0);
  if (total <= 0) return 0;
  const weighted = debts.reduce(
    (sum, debt) => sum + positive(debt.balance) * positive(debt.apr),
    0,
  );
  return round2(weighted / total);
}

/** Card utilization across cards that carry a limit, 0..1, or null when no limit is known. */
export function creditUtilization(debts: Pick<Debt, "kind" | "balance" | "creditLimit">[]): {
  used: number;
  limit: number;
  ratio: number | null;
} {
  const cards = debts.filter((debt) => debt.kind === "card" && positive(debt.creditLimit) > 0);
  const used = round2(cards.reduce((sum, card) => sum + positive(card.balance), 0));
  const limit = round2(cards.reduce((sum, card) => sum + positive(card.creditLimit), 0));
  return { used, limit, ratio: limit > 0 ? round2((used / limit) * 100) : null };
}

/**
 * A payoff order. `highest_apr` costs less interest when payments stay the same; `smallest_balance`
 * clears a line sooner. The screen shows both and labels them as orders, not as advice.
 */
export function payoffOrder(
  debts: Debt[],
  strategy: "highest_apr" | "smallest_balance" = "highest_apr",
): Debt[] {
  return [...debts]
    .filter((debt) => positive(debt.balance) > 0)
    .sort((a, b) =>
      strategy === "smallest_balance"
        ? positive(a.balance) - positive(b.balance) || positive(b.apr) - positive(a.apr)
        : positive(b.apr) - positive(a.apr) || positive(a.balance) - positive(b.balance),
    );
}

export function debtSummary(debts: Debt[]): DebtSummary {
  const byKind: Record<DebtKind, number> = {
    card: 0,
    overdraft: 0,
    installment: 0,
    loan: 0,
    mortgage: 0,
  };
  let total = 0;
  let monthlyPayments = 0;
  let highestApr: Debt | null = null;
  for (const debt of debts) {
    const balance = positive(debt.balance);
    if (balance <= 0) continue;
    total += balance;
    byKind[debt.kind] = round2(byKind[debt.kind] + balance);
    monthlyPayments += positive(debt.monthlyPayment);
    if (!highestApr || positive(debt.apr) > positive(highestApr.apr)) highestApr = debt;
  }
  return {
    total: round2(total),
    count: debts.filter((debt) => positive(debt.balance) > 0).length,
    weightedApr: weightedApr(debts),
    monthlyPayments: round2(monthlyPayments),
    byKind,
    highestApr,
    utilization: creditUtilization(debts).ratio,
  };
}

/** The monthly payment of a fully amortizing loan. */
export function monthlyPayment(principal: number, annualRatePct: number, months: number): number {
  if (principal <= 0 || months <= 0) return 0;
  const rate = positive(annualRatePct) / 100 / 12;
  if (rate === 0) return round2(principal / months);
  return round2((principal * rate) / (1 - (1 + rate) ** -months));
}

/** Total interest paid over the life of an amortizing debt. */
export function totalInterest(principal: number, annualRatePct: number, months: number): number {
  if (principal <= 0 || months <= 0) return 0;
  return round2(monthlyPayment(principal, annualRatePct, months) * months - principal);
}

export interface RefinanceComparison {
  currentMonthly: number;
  nextMonthly: number;
  monthlySaving: number;
  currentTotalInterest: number;
  nextTotalInterest: number;
  /** Fees plus the remaining current interest minus the new interest. */
  breakEvenMonths: number | null;
  fiveYearSaving: number;
}

/**
 * Compare the current loan with a refinance offer. The break-even counts the new fees against the
 * monthly saving; it is null when the offer does not save anything.
 */
export function refinanceComparison(input: {
  balance: number;
  currentApr: number;
  currentMonths: number;
  nextApr: number;
  nextMonths: number;
  fees?: number;
}): RefinanceComparison {
  const balance = positive(input.balance);
  const currentMonthly = monthlyPayment(balance, input.currentApr, input.currentMonths);
  const nextMonthly = monthlyPayment(balance, input.nextApr, input.nextMonths);
  const monthlySaving = round2(currentMonthly - nextMonthly);
  const currentTotalInterest = totalInterest(balance, input.currentApr, input.currentMonths);
  const nextTotalInterest = totalInterest(balance, input.nextApr, input.nextMonths);
  const fees = positive(input.fees);
  const breakEvenMonths = monthlySaving > 0 ? Math.ceil(fees / monthlySaving) : null;
  return {
    currentMonthly,
    nextMonthly,
    monthlySaving,
    currentTotalInterest,
    nextTotalInterest,
    breakEvenMonths,
    fiveYearSaving: round2(monthlySaving * 60 - fees),
  };
}

/** One installment plan: the monthly payment, the total cost and the effective markup. */
export function installmentPlan(input: {
  price: number;
  downPayment?: number;
  months: number;
  annualRatePct?: number;
  fixedFee?: number;
}) {
  const principal = Math.max(0, positive(input.price) - positive(input.downPayment));
  const months = Math.max(1, Math.round(positive(input.months)));
  const payment = monthlyPayment(principal, input.annualRatePct ?? 0, months);
  const total = round2(payment * months + positive(input.fixedFee));
  return {
    principal: round2(principal),
    monthly: payment,
    total,
    markup: principal > 0 ? round2(((total - principal) / principal) * 100) / 100 : 0,
  };
}

/** A debt linked to a synced account: the difference between the ledger and the account balance. */
export function debtReconciliation(
  debt: Pick<Debt, "balance">,
  accountBalance: number | null,
): { difference: number | null; matches: boolean } {
  if (accountBalance == null || !Number.isFinite(accountBalance)) {
    return { difference: null, matches: false };
  }
  const difference = round2(positive(debt.balance) - Math.abs(accountBalance));
  return { difference, matches: Math.abs(difference) < 1 };
}

/** Emergency fund coverage: how many months of expenses the cash reserve buys. */
export function emergencyCoverage(
  cashReserve: number,
  monthlyExpenses: number,
): { months: number; level: "thin" | "ok" | "solid"; targetMonths: number } {
  const months =
    positive(monthlyExpenses) > 0 ? round2(positive(cashReserve) / positive(monthlyExpenses)) : 0;
  return {
    months,
    level: months >= 6 ? "solid" : months >= 3 ? "ok" : "thin",
    targetMonths: 6,
  };
}

/** A temporary income shock: how long the reserve and the reduced income cover obligations. */
export function incomeShock(input: {
  monthlyIncome: number;
  dropPct: number;
  monthlyObligations: number;
  cashReserve: number;
  months?: number;
}): { monthlyGap: number; coveredMonths: number; shortfall: number; survives: boolean } {
  const income = positive(input.monthlyIncome);
  const drop = Math.min(100, positive(input.dropPct)) / 100;
  const reduced = income * (1 - drop);
  const gap = round2(Math.max(0, positive(input.monthlyObligations) - reduced));
  const months = Math.max(0, Math.round(positive(input.months ?? 6)));
  const coveredMonths = gap > 0 ? round2(positive(input.cashReserve) / gap) : months;
  return {
    monthlyGap: gap,
    coveredMonths: Math.min(months, coveredMonths),
    shortfall: round2(Math.max(0, gap * months - positive(input.cashReserve))),
    survives: gap === 0 || positive(input.cashReserve) >= gap * months,
  };
}

/** Debt payments as a share of income; null when income is unknown. */
export function debtToIncome(
  monthlyDebtPayments: number,
  monthlyIncome: number,
): { pct: number | null; level: "low" | "moderate" | "high" | "unknown" } {
  if (positive(monthlyIncome) <= 0) return { pct: null, level: "unknown" };
  const pct = round2((positive(monthlyDebtPayments) / positive(monthlyIncome)) * 100);
  return { pct, level: pct >= 40 ? "high" : pct >= 25 ? "moderate" : "low" };
}

/** A user-entered credit score band; Penny does not pull a score from a bureau. */
export function creditScoreBand(score: number | null): {
  band: "excellent" | "good" | "fair" | "poor" | "unknown";
  note: { he: string; en: string };
} {
  if (score == null || !Number.isFinite(score)) {
    return {
      band: "unknown",
      note: {
        he: "לא הוזן דירוג. דירוג אשראי לא נשלף אוטומטית.",
        en: "No score entered; Penny does not fetch a credit score.",
      },
    };
  }
  const value = Math.max(0, Math.min(1000, Math.round(score)));
  return {
    band: value >= 750 ? "excellent" : value >= 680 ? "good" : value >= 600 ? "fair" : "poor",
    note: {
      he: "דירוג שהזנתם בעצמכם, לא דוח של לשכת אשראי.",
      en: "A score you entered, not a bureau report.",
    },
  };
}
