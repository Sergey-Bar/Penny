import "server-only";

import { getDb } from "../db/index";
import { normalizeMerchant } from "../rules/normalize";
import { addDays, daysBetween, israelDay, monthKey } from "../lib/date-utils";
import { isCardProvider } from "../lib/card-providers";
import { detectRecurring, isActive, type Series } from "./recurring";
import { createManualRecurring } from "./manual-recurring-legacy";
import { projectInstallments, type ProjectedPayment } from "./installments";
import { averagingMonths, findAnomalies, type Anomaly } from "./anomalies";
import { upcomingBillingDates, type CardForecastInput } from "./forecast";
import { listInsightState } from "../db/queries/insight-state-legacy";
import { applyRecurringReview } from "@/lib/recurring-review";

interface Row {
  id: number;
  description: string;
  amount: number;
  /** The household's own part of the amount, after any business share. */
  personal: number;
  currency: string;
  date: string;
  billingDate: string;
  account: string;
  cardRef?: string;
  num: number | null;
  total: number | null;
  category: string | null;
  provider: string;
}

function excludeClause(column: string, accounts: string[]) {
  return accounts.length
    ? { sql: ` AND ${column} NOT IN (${accounts.map(() => "?").join(",")})`, params: accounts }
    : { sql: "", params: [] as string[] };
}

export function cardRef(number: string, provider: string, id: number | null, login: number | null) {
  return JSON.stringify([provider, number, id, login]);
}

function loadRows(
  workspaceId: number,
  excludeAccounts: string[] = [],
  connected?: ReadonlyMap<string, string>,
): Row[] {
  const excluded = excludeClause("t.account_number", excludeAccounts);
  return (
    getDb()
      .prepare(
        `SELECT t.id, t.description, t.charged_amount as amount, t.personal_amount as personal,
              COALESCE(t.charged_currency, t.original_currency) as currency,
              t.date as date, t.processed_date as billingDate,
              t.account_id AS accountId, t.credential_id AS login, t.account_number as account,
              t.installment_number as num, t.installment_total as total,
              c.name as category, t.provider as provider
       FROM transactions t LEFT JOIN categories c ON t.category_id = c.id
       WHERE t.workspace_id = ? AND t.status = 'completed' AND t.kind = 'expense' AND t.is_excluded = 0
         AND t.deleted_at IS NULL
         AND UPPER(COALESCE(t.charged_currency, t.original_currency, 'ILS')) = 'ILS'${excluded.sql}`,
      )
      .all(workspaceId, ...excluded.params)
      // Synced dates are stored as Israeli days (migration 073); israelDay is a no-op on those and still converts any
      // instant-style date from an older import path.
      .flatMap((r) => {
        const row = r as Row & { login: number | null; accountId: number | null };
        if (isCardProvider(row.provider)) {
          row.cardRef = cardRef(row.account, row.provider, row.accountId, row.login);
          if (connected) {
            const account = connected.get(row.cardRef);
            if (account === undefined) return [];
            row.account = account;
          }
        }
        return { ...row, date: israelDay(row.date), billingDate: israelDay(row.billingDate) };
      })
  );
}

/** Pending card charges, net of pending refunds: not on a statement yet, so they land on each card's next bill. */
function loadPendingByAccount(
  workspaceId: number,
  excludeAccounts: string[] = [],
  connected?: ReadonlyMap<string, string>,
): Map<string, number> {
  const excluded = excludeClause("account_number", excludeAccounts);
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT account_id AS accountId, credential_id AS login, account_number as account,
              charged_amount as amount, provider,
              UPPER(COALESCE(charged_currency, original_currency, 'ILS')) as currency
       FROM transactions
       WHERE workspace_id = ? AND status = 'pending' AND kind = 'expense' AND is_excluded = 0
         AND deleted_at IS NULL${excluded.sql}`,
    )
    .all(workspaceId, ...excluded.params) as {
    account: string;
    amount: number;
    login: number | null;
    accountId: number | null;
    provider: string;
    currency: string;
  }[];
  // Cal reports a pending foreign charge in its own currency with no charged currency. Convert it at
  // the rate the workspace's latest billed charge in that currency was settled at.
  const latestRate = db.prepare(
    `SELECT ABS(charged_amount * 1.0 / original_amount) as rate FROM transactions
     WHERE workspace_id = ? AND status = 'completed' AND deleted_at IS NULL
       AND UPPER(original_currency) = ? AND UPPER(charged_currency) = 'ILS'
       AND original_amount <> 0 AND charged_amount <> 0
     ORDER BY date DESC, id DESC LIMIT 1`,
  );
  const rates = new Map<string, number | undefined>([["ILS", 1]]);
  const byAccount = new Map<string, number>();
  for (const r of rows) {
    if (!isCardProvider(r.provider)) continue;
    const account = connected
      ? connected.get(cardRef(r.account, r.provider, r.accountId, r.login))
      : r.account;
    if (account === undefined) continue;
    if (!rates.has(r.currency))
      rates.set(
        r.currency,
        (latestRate.get(workspaceId, r.currency) as { rate: number } | undefined)?.rate,
      );
    const rate = rates.get(r.currency);
    // No settled charge to learn a rate from: leave it out rather than count dollars as shekels.
    if (rate === undefined) continue;
    // Ingestion signs pending rows like completed ones: charges negative, refunds positive.
    const charge = Math.round(-r.amount * rate * 100) / 100;
    byAccount.set(account, (byAccount.get(account) ?? 0) + charge);
  }
  return byAccount;
}

export interface Insights {
  ignoredSeries: Series[];
  series: Series[];
  installments: ProjectedPayment[];
  /** Per-card inputs for forecastCards. */
  cards: CardForecastInput[];
  anomalies: Anomaly[];
  monthTotal: number;
  topCategories: { name: string; total: number }[];
}

const monthlyEquivalent = (s: Series) =>
  s.cadence === "weekly"
    ? s.expectedAmount * 4.33
    : s.cadence === "yearly"
      ? s.expectedAmount / 12
      : s.expectedAmount;

/** The day of month a card is billed on: the most common day among its billing dates. */
function billingDayOf(billingDates: string[], fallback: number): number {
  const counts = new Map<number, number>();
  for (const d of billingDates) {
    const day = Number(d.slice(8, 10));
    if (day) counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  let best = fallback;
  let bestCount = 0;
  for (const [day, n] of counts) if (n > bestCount) [best, bestCount] = [day, n];
  return best;
}

const normalizeRow = (r: Row) => ({ ...r, merchant: normalizeMerchant(r.description) });

/** Recheck decisions against the same visible series without rebuilding every forecast on write. */
export function loadRecurringSeries(
  workspaceId: number,
  today: string,
  excludeAccounts: string[],
  norm = loadRows(workspaceId, excludeAccounts).map(normalizeRow),
) {
  // Installment plans are projected separately; as monthly charges they would also look like subscriptions.
  // Series the person made by hand own their attached charges; detection only looks at the rest.
  const manual = createManualRecurring(getDb(), workspaceId).forInsights(excludeAccounts);
  const detected = detectRecurring(
    norm
      .filter((r) => !(r.total != null && r.total > 1) && !manual.owned.has(r.id))
      .map((r) => ({
        transactionId: r.id,
        cardRef: r.cardRef,
        provider: r.cardRef && r.provider !== "file" ? r.provider : undefined,
        billingDate: r.billingDate,
        merchant: r.merchant,
        account: r.account,
        currency: r.currency,
        amount: r.amount,
        date: r.date,
      })),
  ).filter((s) => isActive(s, today));
  const ignoredSeries: Series[] = [];
  const series: Series[] = applyRecurringReview(
    [...detected, ...manual.series.map((s) => ({ ...s, reviewId: -s.manualId }))],
    listInsightState(workspaceId),
    today,
    ignoredSeries,
  );
  return { series, ignoredSeries };
}

export function loadInsights(
  workspaceId: number,
  today: string,
  fallbackBillingDay = 10,
  excludeAccounts: string[] = [],
  connected?: ReadonlyMap<string, string>,
): Insights {
  const rows = loadRows(workspaceId, excludeAccounts, connected);
  // Scrapers store expenses negative; refunds (positive) are kept so recurring detection can ignore them.
  const norm = rows.map(normalizeRow);
  const { series, ignoredSeries } = loadRecurringSeries(workspaceId, today, excludeAccounts, norm);

  const installments = projectInstallments(
    norm
      .filter((r) => r.num != null && r.total != null)
      .map((r) => ({
        merchant: r.merchant,
        account: r.account,
        amount: r.amount,
        number: r.num!,
        total: r.total!,
        date: r.billingDate,
      })),
    today,
  );
  const anomalies = findAnomalies(
    norm.map((r) => ({
      merchant: r.merchant,
      category: r.category ?? "Uncategorized",
      amount: r.amount,
      date: r.date,
    })),
    today,
  );

  // Net of refunds, the same rule as v_spend_rows: a refund is negative spending, not income.
  const spent = (r: Row) => -r.personal;
  const thisMonth = monthKey(today, 0);
  const nextMonth = monthKey(today, 1);
  const prior = [-1, -2, -3].map((s) => monthKey(today, s));
  const monthRows = rows.filter((r) => r.date.slice(0, 7) === thisMonth);
  const monthTotal = monthRows.reduce((s, r) => s + spent(r), 0);

  const cats = new Map<string, number>();
  for (const r of monthRows) {
    const name = r.category ?? "Uncategorized";
    cats.set(name, (cats.get(name) ?? 0) + spent(r));
  }
  const topCategories = [...cats]
    .map(([name, total]) => ({ name, total }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 5);

  const pending = loadPendingByAccount(workspaceId, excludeAccounts, connected);
  // Only cards have bills; bank-account debits are spending but not part of a card forecast.
  const cardRows = rows.filter((r) => isCardProvider(r.provider));
  const accounts = [...new Set([...cardRows.map((r) => r.account), ...pending.keys()])].sort(
    (a, b) => a.localeCompare(b),
  );
  const cards: CardForecastInput[] = accounts.map((account) => {
    const own = cardRows.filter((r) => r.account === account);
    const billingDay = billingDayOf(
      own.map((r) => r.billingDate),
      fallbackBillingDay,
    );
    const posted: Record<string, number> = {};
    for (const r of own) {
      // Charges are negative and refunds positive, so this nets refunds out of the bill.
      if (r.billingDate >= today) posted[r.billingDate] = (posted[r.billingDate] ?? 0) - r.amount;
    }
    const pendingTotal = pending.get(account) ?? 0;
    if (pendingTotal !== 0) {
      // A charge still pending on billing day misses today's statement.
      const [next] = upcomingBillingDates(addDays(today, 1), billingDay, 1);
      posted[next] = (posted[next] ?? 0) + pendingTotal;
    }
    // shortcut: discretionary = prior 3-month mean spend minus recurring and next month's installments; refine once forecasts are compared with real bills.
    const covered = averagingMonths(prior, own.map((r) => r.date).sort()[0]);
    const priorMean =
      own.filter((r) => covered.includes(r.date.slice(0, 7))).reduce((s, r) => s + spent(r), 0) /
      covered.length;
    const recurring = series
      .filter((s) => s.account === account && s.status === "suggested")
      .reduce((sum, s) => sum + monthlyEquivalent(s), 0);
    const nextInstallments = installments
      .filter((p) => p.account === account && p.month === nextMonth)
      .reduce((sum, p) => sum + p.amount, 0);
    // Median days from charge to bill over this card's single-payment charges: how late a new charge gets billed.
    const lags = own
      .filter((r) => !(r.total != null && r.total > 1) && r.billingDate > r.date)
      .map((r) => daysBetween(r.date, r.billingDate))
      .sort((a, b) => a - b);
    return {
      account,
      billingDay,
      posted,
      avgDiscretionary: Math.max(0, priorMean - recurring - nextInstallments),
      lagDays: lags.length ? lags[Math.floor(lags.length / 2)] : undefined,
    };
  });

  return { series, ignoredSeries, installments, cards, anomalies, monthTotal, topCategories };
}
