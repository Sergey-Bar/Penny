/** Whole months from today's month to a YYYY-MM renewal (negative once passed), and days to its first day. */
export function renewalIn(month: string, today: Date): { months: number; days: number } {
  const [y, m] = month.split("-").map(Number);
  const dayNumber = (year: number, month: number, day: number) =>
    Date.UTC(year, month - 1, day) / 86_400_000;
  const days =
    dayNumber(y, m, 1) - dayNumber(today.getFullYear(), today.getMonth() + 1, today.getDate());
  return { months: (y - today.getFullYear()) * 12 + (m - 1 - today.getMonth()), days };
}

/** Compare prices from this many days before the renewal month starts. */
export const RENEWAL_HEADS_UP_DAYS = 45;
