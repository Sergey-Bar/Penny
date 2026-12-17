import { addDays, monthDate } from "./dates";

/**
 * The household's own month: it starts on the plan's monthStartDay (salary or card-bill day), not
 * on the 1st. Budgets, recaps and summaries read this one range.
 */
export interface BudgetMonth {
  /** YYYY-MM of the calendar month the period starts in. */
  key: string;
  from: string;
  to: string;
}

const clampDay = (day: number) => Math.max(1, Math.min(28, Math.trunc(Number(day)) || 1));
const pad = (n: number) => String(n).padStart(2, "0");

export function shiftBudgetMonthKey(key: string, offset: number): string {
  const [year, month] = key.split("-").map(Number);
  const index = year * 12 + (month - 1) + offset;
  return `${Math.floor(index / 12)}-${pad((((index % 12) + 12) % 12) + 1)}`;
}

/** The period that starts in the calendar month `key`. */
export function budgetMonthByKey(startDay: number, key: string): BudgetMonth {
  const day = clampDay(startDay);
  const [year, month] = key.split("-").map(Number);
  const nextIndex = year * 12 + month;
  const next = monthDate(Math.floor(nextIndex / 12), (nextIndex % 12) + 1, day);
  return { key: `${year}-${pad(month)}`, from: monthDate(year, month, day), to: addDays(next, -1) };
}

/** The period containing `today`, shifted back `offset` periods (0 = current). */
export function budgetMonthRange(startDay: number, today: string, offset = 0): BudgetMonth {
  const day = clampDay(startDay);
  const [year, month, date] = today.split("-").map(Number);
  let index = year * 12 + (month - 1);
  if (date < day) index -= 1;
  index += offset;
  const key = `${Math.floor(index / 12)}-${pad((((index % 12) + 12) % 12) + 1)}`;
  return budgetMonthByKey(day, key);
}
