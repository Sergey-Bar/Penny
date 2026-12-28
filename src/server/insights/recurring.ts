import "server-only";

import { dayNumber, daysBetween } from "../lib/date-utils";

export interface RecurringTxn {
  transactionId?: number;
  /** Group by the same card identity in reviews and forecasts, keeping the display number separate. */
  cardRef?: string;
  provider?: string;
  billingDate?: string;
  /** Normalized merchant key. */
  merchant: string;
  /** Card account the charge was made on. */
  account: string;
  currency: string;
  /** Charges are negative; refunds and income (>= 0) are ignored. */
  amount: number;
  /** YYYY-MM-DD */
  date: string;
}

export type Cadence = "weekly" | "monthly" | "yearly";

export interface Series {
  /** Earliest inserted row in the current chain. Negative IDs identify manual series. */
  reviewId?: number;
  provider?: string;
  merchant: string;
  account: string;
  currency: string;
  cadence: Cadence;
  /** Latest charge, or the mean when the price never changed. */
  expectedAmount: number;
  occurrences: number;
  /** Date of the most recent charge, YYYY-MM-DD. */
  lastDate: string;
  status: "candidate" | "suggested";
  /** Next review date after the household pressed "keep"; absent when never reviewed. */
  reviewAfter?: string;
  priceChange?: { from: number; to: number; date: string };
  /** Days from the latest charge to the card bill it landed on; set for card charges so forecasts bill it right. */
  billingLagDays?: number;
}

const CADENCES: { name: Cadence; min: number; max: number }[] = [
  { name: "weekly", min: 6, max: 8 },
  { name: "monthly", min: 26, max: 35 },
  { name: "yearly", min: 350, max: 380 },
];
// Amounts within this fraction of the previous charge are the same price.
const SAME_PRICE = 0.075;
// Bigger jumps than this are a different purchase, not a price change.
const MAX_PRICE_JUMP = 0.5;

/** A series that has not charged within 1.5 cycles is treated as cancelled. */
export function isActive(s: Series, today: string): boolean {
  const cadence = CADENCES.find((c) => c.name === s.cadence)!;
  return dayNumber(today) - dayNumber(s.lastDate) <= cadence.max * 1.5;
}

/** Walk back from the latest charge, allowing one price change, and describe the resulting series. */
function seriesFromChain(sorted: RecurringTxn[]): Series | null {
  const n = sorted.length;
  if (n < 2) return null;

  const lastGap = dayNumber(sorted[n - 1].date) - dayNumber(sorted[n - 2].date);
  const cadence = CADENCES.find((c) => lastGap >= c.min && lastGap <= c.max);
  if (!cadence) return null;

  const chain = [sorted[n - 1]];
  let jumps = 0;
  let change: Series["priceChange"];
  for (let i = n - 2; i >= 0; i--) {
    const head = chain[0];
    const gap = dayNumber(head.date) - dayNumber(sorted[i].date);
    if (gap < cadence.min || gap > cadence.max) break;
    const prev = Math.abs(sorted[i].amount);
    const cur = Math.abs(head.amount);
    const jump = Math.abs(cur - prev) / prev;
    if (jump > MAX_PRICE_JUMP) break;
    if (jump > SAME_PRICE) {
      // A second, older price change ends the run: the series is what has been stable since.
      if (jumps >= 1) break;
      jumps++;
      change = { from: prev, to: cur, date: head.date };
    }
    chain.unshift(sorted[i]);
  }
  if (chain.length < 2) return null;

  // Anchor only to this run. A new series after a long gap needs a fresh decision.
  let reviewId: number | undefined;
  for (const { transactionId } of chain) {
    if (transactionId != null && (reviewId == null || reviewId > transactionId))
      reviewId = transactionId;
  }
  const amounts = chain.map((c) => Math.abs(c.amount));
  const last = chain[chain.length - 1];
  return {
    ...(reviewId != null && { reviewId }),
    ...(last.provider && { provider: last.provider }),
    ...(last.billingDate &&
      last.billingDate > last.date && {
        billingLagDays: daysBetween(last.date, last.billingDate),
      }),
    merchant: sorted[0].merchant,
    account: sorted[0].account,
    currency: sorted[0].currency,
    cadence: cadence.name,
    expectedAmount: change
      ? amounts[amounts.length - 1]
      : amounts.reduce((a, b) => a + b, 0) / amounts.length,
    occurrences: chain.length,
    lastDate: last.date,
    status: chain.length >= 3 ? "suggested" : "candidate",
    ...(change ? { priceChange: change } : {}),
  };
}

const byDateThenAmount = (a: RecurringTxn, b: RecurringTxn) =>
  a.date.localeCompare(b.date) || Math.abs(a.amount) - Math.abs(b.amount);

// shortcut: gap windows stand in for the +/-2 day-of-month rule, and one price change per series; refine if real data shows false positives.
export function detectRecurring(txns: RecurringTxn[]): Series[] {
  const groups = new Map<string, RecurringTxn[]>();
  for (const t of txns) {
    if (!(t.amount < 0)) continue;
    const key = JSON.stringify([t.cardRef ?? t.account, t.merchant, t.currency]);
    const list = groups.get(key);
    if (list) list.push(t);
    else groups.set(key, [t]);
  }

  const out: Series[] = [];
  for (const group of groups.values()) {
    const sorted = [...group].sort(byDateThenAmount);
    if (sorted.length < 2) continue;

    // A merchant can charge two subscriptions on the same day (iCloud and Apple Music). Split by
    // exact amount first, then merge price levels that continue the same timeline, so each level
    // gets its own chain instead of the same-day pair breaking both.
    const levels = new Map<number, RecurringTxn[]>();
    for (const t of sorted) {
      const key = Math.round(Math.abs(t.amount) * 100);
      const list = levels.get(key);
      if (list) list.push(t);
      else levels.set(key, [t]);
    }
    const ordered = [...levels.values()]
      .map((list) => {
        list.sort(byDateThenAmount);
        return {
          list,
          first: dayNumber(list[0].date),
          last: dayNumber(list[list.length - 1].date),
          firstAmount: Math.abs(list[0].amount),
          lastAmount: Math.abs(list[list.length - 1].amount),
        };
      })
      .sort((a, b) => a.first - b.first || a.firstAmount - b.firstAmount);

    const clusters: { txns: RecurringTxn[]; last: number; lastAmount: number }[] = [];
    for (const level of ordered) {
      let best = -1;
      let bestJump = Infinity;
      for (const [i, cluster] of clusters.entries()) {
        // Concurrent levels are separate subscriptions, never a price change.
        if (level.first <= cluster.last) continue;
        const gap = level.first - cluster.last;
        if (!CADENCES.some((c) => gap >= c.min && gap <= c.max)) continue;
        const jump = Math.abs(level.firstAmount - cluster.lastAmount) / cluster.lastAmount;
        if (jump > MAX_PRICE_JUMP || jump >= bestJump) continue;
        best = i;
        bestJump = jump;
      }
      if (best >= 0) {
        const cluster = clusters[best];
        cluster.txns.push(...level.list);
        cluster.txns.sort(byDateThenAmount);
        cluster.last = level.last;
        cluster.lastAmount = level.lastAmount;
      } else {
        clusters.push({ txns: [...level.list], last: level.last, lastAmount: level.lastAmount });
      }
    }

    for (const cluster of clusters) {
      const series = seriesFromChain(cluster.txns);
      if (series) out.push(series);
    }
  }
  return out;
}
