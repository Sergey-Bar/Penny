import { israelNoon } from "@/lib/dates";

/**
 * How far back a sync reads. The user chooses 1–36 months (the settings validator enforces it); the
 * helper clamps again so a bad row cannot ask a scraper for a decade of history.
 */
export function syncStartDate(months: number, now: Date = israelNoon()): Date {
  const clamped = Math.min(36, Math.max(1, Math.trunc(months)));
  const start = new Date(now);
  start.setMonth(start.getMonth() - clamped);
  return start;
}
