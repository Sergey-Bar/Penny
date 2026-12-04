/**
 * "net worth drivers": each month's change in net worth, split into what was saved
 * (income minus expenses) and everything else (market moves, revaluations, debt paid from outside the books).
 */
export interface DriverMonth {
  month: string;
  change: number;
  saved: number;
  market: number;
}

/** `history` is any number of dated net worth points; a month's value is its last point. */
export function netWorthDrivers(
  history: { date: string; netWorth: number }[],
  savedByMonth: Record<string, number>,
): DriverMonth[] {
  const last = new Map<string, number>();
  for (const p of [...history].sort((a, b) => a.date.localeCompare(b.date)))
    last.set(p.date.slice(0, 7), p.netWorth);
  const months = [...last.keys()].sort((a, b) => a.localeCompare(b));
  const out: DriverMonth[] = [];
  for (let i = 1; i < months.length; i++) {
    const month = months[i];
    // Without the previous calendar month the change covers more than one month. Skip it
    // instead of folding the missing month into this one.
    if (previousMonth(month) !== months[i - 1]) continue;
    const change = (last.get(month) as number) - (last.get(months[i - 1]) as number);
    const saved = savedByMonth[month] ?? 0;
    out.push({ month, change, saved, market: change - saved });
  }
  return out;
}

function previousMonth(month: string): string {
  const [year, m] = month.split("-").map(Number);
  return m === 1 ? `${year - 1}-12` : `${year}-${String(m - 1).padStart(2, "0")}`;
}
