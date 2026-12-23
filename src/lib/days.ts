// Calendar math on "YYYY-MM-DD" in UTC, so DST and the viewer's time zone never shift a day.
const DAY = 864e5;
const toUtc = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));

/** Today's calendar date on this device, as "YYYY-MM-DD". */
export const localToday = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Today or yesterday as 0 or -1, or null for any other day. */
export function nearDay(iso: string, today: string): 0 | -1 | null {
  const diff = Math.round((toUtc(iso) - toUtc(today)) / DAY);
  return diff === 0 ? 0 : diff === -1 ? -1 : null;
}

export type DayGroup<T> = { date: string; items: T[] };

/** Splits a date-sorted list into runs of the same day, keeping the list's order. */
export function groupByDay<T extends { date: string }>(items: T[]): DayGroup<T>[] {
  const out: DayGroup<T>[] = [];
  for (const item of items) {
    const date = item.date.slice(0, 10);
    const last = out.at(-1);
    if (last?.date === date) last.items.push(item);
    else out.push({ date, items: [item] });
  }
  return out;
}
