import type { BenefitMatch } from "./benefits";
import { daysBetween } from "./dates";

/** Dismissing the reminder stores one of these keys, so no new table is needed: the date is inside the key. */
const HALF_YEAR = "benefits-reminder:";
const HALF_YEAR_DAYS = 182;
/** Two reminders never come closer than this, however many chances turn up. */
const QUIET_DAYS = 14;
/** A chance worth interrupting for, in shekels a year. */
const CHANCE = 300;

export interface BenefitsReminder {
  kind: "chance" | "halfYear";
  /** Yearly saving the reminder can promise; 0 when only rights are waiting. */
  saving: number;
  count: number;
  /** What to dismiss once it was seen. */
  keys: string[];
}

/**
 * Offers the benefits once every half year when something fits, and in between only when a new, sizeable
 * chance shows up in the data. `rights` is how many state or city rights fit the household.
 */
export function benefitsReminder(
  matches: BenefitMatch[],
  rights: number,
  dismissed: string[],
  today: string,
): BenefitsReminder | null {
  const last = dismissed
    .filter((key) => key.startsWith(HALF_YEAR))
    .map((key) => key.slice(HALF_YEAR.length))
    .filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date))
    .sort()
    .at(-1);
  const since = last ? daysBetween(last, today) : Infinity;
  if (since < QUIET_DAYS) return null;
  const seen = new Set(dismissed);
  const good = matches.filter((m) => m.eligibility !== "unlikely" && !m.stale);
  const chanceKey = (m: BenefitMatch) => `benefits-chance:${m.benefitId}:${m.opportunityType}`;
  const chances = good.filter(
    (m) => m.confidence !== "low" && m.estimatedAnnualSaving >= CHANCE && !seen.has(chanceKey(m)),
  );
  // One saving at a time: two offers for the same fees do not add up.
  const best = (list: BenefitMatch[]) => Math.max(0, ...list.map((m) => m.estimatedAnnualSaving));
  const keys = [`${HALF_YEAR}${today}`, ...chances.map(chanceKey)];
  if (since >= HALF_YEAR_DAYS)
    return good.length + rights > 0
      ? { kind: "halfYear", saving: best(good), count: good.length + rights, keys }
      : null;
  return chances.length > 0
    ? { kind: "chance", saving: best(chances), count: chances.length, keys }
    : null;
}
