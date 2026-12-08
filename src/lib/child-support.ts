/**
 * Child-support arithmetic. The user enters the base amount and the annual indexation they were
 * told to apply; Penny compounds it and shows expected versus paid. It is not a legal calculation.
 */
export function monthsBetween(start: string, through: string): number {
  const [sy, sm] = start.split("-").map(Number);
  const [ty, tm] = through.split("-").map(Number);
  if (!sy || !sm || !ty || !tm) return 0;
  return Math.max(0, (ty - sy) * 12 + (tm - sm) + 1);
}

/** The monthly amount after whole years of indexation, from the start date through the month. */
export function indexedMonthly(base: number, annualPct: number, yearsElapsed: number): number {
  const value = Math.max(0, base) * (1 + Math.max(0, annualPct) / 100) ** Math.max(0, yearsElapsed);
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
  const startYear = Number(input.startDate.slice(0, 4));
  const throughYear = Number(input.throughDate.slice(0, 4));
  const years = Math.max(0, throughYear - startYear);
  let expected = 0;
  for (let index = 0; index < months; index++) {
    const date = new Date(`${input.startDate}T12:00:00`);
    date.setMonth(date.getMonth() + index);
    const elapsed = Math.max(0, date.getFullYear() - startYear);
    expected += indexedMonthly(input.baseMonthly, input.annualIndexPct, elapsed);
  }
  const paid = input.payments
    .filter((payment) => payment.paidAt <= input.throughDate)
    .reduce((sum, payment) => sum + Math.max(0, payment.amount), 0);
  const round = (value: number) => Math.round(value * 100) / 100;
  return {
    months,
    currentMonthly: indexedMonthly(input.baseMonthly, input.annualIndexPct, years),
    expected: round(expected),
    paid: round(paid),
    arrears: round(Math.max(0, expected - paid)),
  };
}
