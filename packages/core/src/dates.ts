/** Bare ISO business-date helpers. Calendar arithmetic is UTC; "today" needs a named zone. */

/** True only for a real calendar day written YYYY-MM-DD. */
export function isISODate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

export function toLocalISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function utcDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function parts(date: string): [number, number, number] {
  const [year, month, day] = date.slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) throw new Error(`Invalid ISO date: ${date}`);
  return [year, month, day];
}

export function dayNumber(date: string): number {
  const [year, month, day] = parts(date);
  return Math.round(Date.UTC(year, month - 1, day) / 86_400_000);
}

export function daysBetween(from: string, to: string): number {
  return dayNumber(to) - dayNumber(from);
}

export function addDays(date: string, days: number): string {
  const [year, month, day] = parts(date);
  return utcDay(new Date(Date.UTC(year, month - 1, day + days)));
}

export function monthDate(year: number, month1: number, day: number): string {
  const shifted = Number.isFinite(month1) ? Math.trunc(month1) - 1 : 0;
  const y = year + Math.floor(shifted / 12);
  const m1 = (((shifted % 12) + 12) % 12) + 1;
  const last = new Date(Date.UTC(y, m1, 0)).getUTCDate();
  const safeDay = Number.isFinite(day) ? Math.trunc(day) : 1;
  return `${y}-${String(m1).padStart(2, "0")}-${String(Math.max(1, Math.min(safeDay, last))).padStart(2, "0")}`;
}

export function addMonths(date: string, months: number): string {
  const [year, month, day] = parts(date);
  const index = year * 12 + (month - 1) + months;
  return monthDate(Math.floor(index / 12), (index % 12) + 1, day);
}

export function monthKey(date: string, shift = 0): string {
  const [year, month] = parts(date);
  const index = year * 12 + (month - 1) + shift;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

export function endOfMonth(date: string): string {
  const [year, month] = parts(date);
  return monthDate(year, month, 31);
}

export function todayInZone(timeZone: string, now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(now);
}

export function dayInZone(value: string, timeZone: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value.slice(0, 10) : todayInZone(timeZone, date);
}

export function israelToday(now: Date = new Date()): string {
  return todayInZone("Asia/Jerusalem", now);
}

export function israelDay(value: string): string {
  return dayInZone(value, "Asia/Jerusalem");
}

export function israelNoon(now: Date = new Date()): Date {
  const [year, month, day] = israelToday(now).split("-").map(Number);
  return new Date(year, month - 1, day, 12);
}
