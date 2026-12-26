import { commitmentDates, type Commitment } from "@/lib/financial-control";
import { chargesBetween } from "@/lib/balance-forecast";
import { isBankProvider } from "@/server/lib/transfers";
import type { Series } from "./recurring";
import type { BankObligation } from "./obligations-types";

/** Shared assembly for direct-bank obligations used by the PostgreSQL and legacy loaders. */
export function assembleBankObligations(
  accountRows: { account: string; provider: string }[],
  commitments: Commitment[],
  series: Series[],
  from: string,
  to: string,
): BankObligation[] {
  const accounts = new Set(
    accountRows.filter((a) => isBankProvider(a.provider)).map((a) => a.account),
  );
  const overrides = new Set(commitments.map((c) => c.seriesKey).filter(Boolean));
  const detected = series
    .filter(
      (s) =>
        s.status === "suggested" &&
        accounts.has(s.account) &&
        !overrides.has(`${s.account}|${s.merchant}|${s.currency}`),
    )
    .flatMap((s) =>
      chargesBetween(s.cadence, s.lastDate, from, to).map((date) => ({
        date,
        total: s.expectedAmount,
        name: s.merchant,
        account: s.account as string | null,
      })),
    );
  const manual = commitments
    .filter((c) => c.source === "bank")
    .flatMap((c) =>
      commitmentDates(c, from, to).map((date) => ({
        date,
        total: c.amount,
        name: c.name,
        account: null,
      })),
    );
  return [...detected, ...manual].sort((a, b) => a.date.localeCompare(b.date));
}
