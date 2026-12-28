/**
 * Seasonal budget templates (sinking funds) for the big Israeli money months.
 * Amounts are rough 2025 starting points; the user edits them.
 */
import type { PeriodicSuggestion } from "./periodic";

// Gregorian months of 15 Nisan (Pesach) and 1 Tishrei (Rosh Hashana), computed from the Hebrew
// calendar for 2026-2050. Past the table the suggestion returns null instead of guessing a month.
const PESACH: Record<number, string> = {
  2026: "04",
  2027: "04",
  2028: "04",
  2029: "03",
  2030: "04",
  2031: "04",
  2032: "03",
  2033: "04",
  2034: "04",
  2035: "04",
  2036: "04",
  2037: "03",
  2038: "04",
  2039: "04",
  2040: "03",
  2041: "04",
  2042: "04",
  2043: "04",
  2044: "04",
  2045: "04",
  2046: "04",
  2047: "04",
  2048: "03",
  2049: "04",
  2050: "04",
};
const ROSH_HASHANA: Record<number, string> = {
  2026: "09",
  2027: "10",
  2028: "09",
  2029: "09",
  2030: "09",
  2031: "09",
  2032: "09",
  2033: "09",
  2034: "09",
  2035: "10",
  2036: "09",
  2037: "09",
  2038: "09",
  2039: "09",
  2040: "09",
  2041: "09",
  2042: "09",
  2043: "10",
  2044: "09",
  2045: "09",
  2046: "10",
  2047: "09",
  2048: "09",
  2049: "09",
  2050: "09",
};

const HOLIDAYS = [
  { key: "holiday:pesach", name: "פסח", amount: 4500, months: PESACH },
  { key: "holiday:rosh-hashana", name: "ראש השנה וחגי תשרי", amount: 3000, months: ROSH_HASHANA },
  { key: "holiday:august", name: "אוגוסט: קייטנות וחופש", amount: 3500, months: null },
] as const;

/** The next due month (YYYY-MM) at least `lead` months away, so there is time to save; null past the table. */
function nextDue(months: Record<number, string> | null, today: string, lead = 2): string | null {
  const y = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const day = Number(today.slice(8, 10));
  for (let year = y; year <= y + 2; year++) {
    const m = months ? months[year] : "08";
    if (!m) return null;
    const due = `${year}-${m}`;
    const gap = (year - y) * 12 + Number(m) - month;
    // A partial current month is not a full saving month: on the 2nd or later it counts as zero,
    // so the suggestion never promises more set-aside months than the household really has.
    const fullMonths = gap - (day > 1 ? 1 : 0);
    if (fullMonths >= lead) return due;
  }
  return null;
}

/** Holiday templates not yet added or dismissed. */
export function holidaySuggestions(today: string, known: Set<string>): PeriodicSuggestion[] {
  const out: PeriodicSuggestion[] = [];
  for (const h of HOLIDAYS) {
    if (known.has(h.key)) continue;
    const due = nextDue(h.months, today);
    if (due)
      out.push({ name: h.name, amount: h.amount, everyMonths: 12, nextDue: due, autoKey: h.key });
  }
  return out;
}
