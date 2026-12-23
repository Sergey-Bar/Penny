/**
 * Card month basis: a purchase can belong to a different month than the calendar month it was
 * made in. The billing cycle is defined by the card's charge day and the posting delay, so the
 * budget month, the statement and the cash-flow forecast all agree on where a charge lands.
 */
import { addDays, addMonths, isCalendarDate, monthKey, monthDate } from "./dates";

export interface CardCycle {
  /** Day of month the card is charged, 1..28. */
  chargeDay: number;
  /** Days between the purchase and the charge. */
  postingDays: number;
  /** Optional first cycle month, for a new card. */
  firstMonth?: string | null;
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Math.trunc(value)));

/** The month the purchase is paid in. A purchase after the cut-off moves to the next cycle. */
export function cardBillingMonth(purchaseDate: string, cycle: CardCycle): string {
  const chargeDay = clamp(cycle.chargeDay, 1, 28);
  const posting = clamp(cycle.postingDays, 0, 30);
  const [year, month, day] = purchaseDate.slice(0, 10).split("-").map(Number);
  const effective = addDays(
    `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
    posting,
  );
  const key = monthKey(effective);
  const billDate = monthDate(Number(key.slice(0, 4)), Number(key.slice(5, 7)), chargeDay);
  return effective <= billDate ? key : monthKey(addMonths(`${key}-01`, 1));
}

/** The period of one billing month: from the day after the previous charge to this charge day. */
export function cardBillingPeriod(
  cycle: CardCycle,
  billingMonth: string,
): { from: string; to: string; chargeDate: string } {
  const [year, month] = billingMonth.split("-").map(Number);
  const to = monthDate(year, month, clamp(cycle.chargeDay, 1, 28));
  const previous = addMonths(`${billingMonth}-01`, -1);
  const from = addDays(
    monthDate(
      Number(previous.slice(0, 4)),
      Number(previous.slice(5, 7)),
      clamp(cycle.chargeDay, 1, 28),
    ),
    1,
  );
  return { from, to, chargeDate: to };
}

/** Assign purchases to their billing month and sum each month. */
export function cardMonthTotals(
  purchases: { date: string; amount: number }[],
  cycle: CardCycle,
): { month: string; total: number; count: number }[] {
  const map = new Map<string, { month: string; total: number; count: number }>();
  for (const purchase of purchases) {
    if (!isCalendarDate(purchase.date) || !Number.isFinite(purchase.amount)) continue;
    const month = cardBillingMonth(purchase.date, cycle);
    const found = map.get(month) ?? { month, total: 0, count: 0 };
    found.total += purchase.amount;
    found.count++;
    map.set(month, found);
  }
  return [...map.values()]
    .map((row) => ({ ...row, total: Math.round(row.total * 100) / 100 }))
    .sort((a, b) => a.month.localeCompare(b.month));
}

/** The next charge date for a card with a known cycle. */
export function nextChargeDate(cycle: CardCycle, today: string): string {
  const key = monthKey(today);
  const charge = monthDate(
    Number(key.slice(0, 4)),
    Number(key.slice(5, 7)),
    clamp(cycle.chargeDay, 1, 28),
  );
  return charge >= today
    ? charge
    : monthDate(
        Number(monthKey(addMonths(`${key}-01`, 1)).slice(0, 4)),
        Number(monthKey(addMonths(`${key}-01`, 1)).slice(5, 7)),
        clamp(cycle.chargeDay, 1, 28),
      );
}

const numeric = (value: unknown): number => {
  if (typeof value === "number") return value;
  if (typeof value === "string" && value.trim() !== "") return Number(value);
  return Number.NaN;
};

/** A cycle is valid when the day is real and the posting delay is plausible. */
export function parseCardCycle(raw: unknown): CardCycle | string {
  const body = (raw ?? {}) as Record<string, unknown>;
  const chargeDay = numeric(body.chargeDay);
  const postingDays =
    body.postingDays === undefined || body.postingDays === null ? 0 : numeric(body.postingDays);
  if (!Number.isInteger(chargeDay) || chargeDay < 1 || chargeDay > 28)
    return "chargeDay must be 1-28";
  if (!Number.isInteger(postingDays) || postingDays < 0 || postingDays > 30)
    return "postingDays must be 0-30";
  return { chargeDay, postingDays };
}
