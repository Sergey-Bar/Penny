/**
 * Child-support arithmetic. The user enters the base amount and the annual indexation they were
 * told to apply; Penny compounds it and shows expected versus paid. It is not a legal calculation.
 */
function monthsBetween(start: string, through: string): number {
  const [sy, sm, sd = 1] = start.split("-").map(Number);
  const [ty, tm, td = 1] = through.split("-").map(Number);
  if (!sy || !sm || !ty || !tm) return 0;
  if (ty < sy || (ty === sy && (tm < sm || (tm === sm && td < sd)))) return 0;
  return Math.max(0, (ty - sy) * 12 + (tm - sm) + 1);
}

/** The monthly amount after whole years of indexation, from the start date through the month. */
function indexedMonthly(base: number, annualPct: number, yearsElapsed: number): number {
  const baseValue = Number.isFinite(base) ? Math.max(0, base) : 0;
  const pct = Number.isFinite(annualPct) ? Math.max(0, annualPct) : 0;
  const years = Number.isFinite(yearsElapsed) ? Math.max(0, yearsElapsed) : 0;
  const value = baseValue * (1 + pct / 100) ** years;
  return Math.round(value * 100) / 100;
}

export interface SupportSchedule {
  months: number;
  currentMonthly: number;
  expected: number;
  paid: number;
  arrears: number;
}

export function supportSchedule(input: {
  baseMonthly: number;
  annualIndexPct: number;
  startDate: string;
  throughDate: string;
  payments: { paidAt: string; amount: number }[];
}): SupportSchedule {
  const months = monthsBetween(input.startDate, input.throughDate);
  let expected = 0;
  for (let index = 0; index < months; index++) {
    // Indexation starts after each full year from the start month, not at the calendar year change.
    expected += indexedMonthly(input.baseMonthly, input.annualIndexPct, Math.floor(index / 12));
  }
  const paid = input.payments
    .filter((payment) => payment.paidAt <= input.throughDate)
    .reduce(
      (sum, payment) => sum + Math.max(0, Number.isFinite(payment.amount) ? payment.amount : 0),
      0,
    );
  const yearsElapsed = months > 0 ? Math.floor((months - 1) / 12) : 0;
  const round = (value: number) => Math.round(value * 100) / 100;
  return {
    months,
    currentMonthly: indexedMonthly(input.baseMonthly, input.annualIndexPct, yearsElapsed),
    expected: round(expected),
    paid: round(paid),
    arrears: round(Math.max(0, expected - paid)),
  };
}
