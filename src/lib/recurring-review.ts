import type { InsightState } from "./insight-lifecycle";

export const RECURRING_REVIEW_DAYS = 90;

export function recurringReviewKey(merchant: string): string {
  return `recurring:${merchant.trim().replace(/\s+/g, " ").toLowerCase()}`;
}

export interface ReviewableSeries {
  merchant: string;
  reviewAfter?: string;
}

/**
 * Applies a household's review decisions to detected subscriptions. "Not a subscription" hides the
 * series; "keep" keeps it but schedules the next review, so the list does not nag every visit.
 */
export function applyRecurringReview<T extends ReviewableSeries>(
  series: T[],
  states: Map<string, InsightState>,
  _today: string,
): T[] {
  return series.flatMap((item) => {
    const state = states.get(recurringReviewKey(item.merchant));
    if (state?.status === "dismissed" || state?.status === "done") return [];
    return state?.status === "snoozed" && state.snoozedUntil
      ? [{ ...item, reviewAfter: state.snoozedUntil }]
      : [item];
  });
}
