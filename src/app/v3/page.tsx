import { getTranslations } from "next-intl/server";
import Link from "next/link";
import {
  dailyAnalytics,
  toDailyTransactions,
  type DailyAnalytics,
} from "@penny/core/daily-analytics";
import { israelToday, monthKey } from "@penny/core/dates";
import { safeToSpendForToday } from "@/lib/safe-to-spend-v3";
import { ONBOARDING_STEPS } from "@penny/core/onboarding";
import {
  countPendingInbox,
  countTransactionsNeedingReview,
  getObligationsSummary,
  getTodaySummary,
  listTransactions,
  onboardingStep,
  type ObligationsSummary,
} from "@penny/db";
import { DailySpendCard } from "@/components/v3/daily-spend-card";
import { Money } from "@/components/ui/money";
import { V3SetupState } from "@/components/v3/setup-state";
import { pageWorkspaceId } from "@/server/v3/page-workspace";
import { v3Database } from "@/server/v3/db";
import { classifyV3SetupError, unconfiguredSetupState } from "@/server/v3/setup-state";

export const dynamic = "force-dynamic";

/** The calendar month before `today` (YYYY-MM-DD), or null when the date is malformed. */
function previousMonthRange(today: string): { from: string; to: string } | null {
  const [year, month] = today.split("-").map(Number);
  if (!year || !month) return null;
  const prevYear = month === 1 ? year - 1 : year;
  const prevMonth = month === 1 ? 12 : month - 1;
  const lastDay = new Date(prevYear, prevMonth, 0).getDate();
  const mm = String(prevMonth).padStart(2, "0");
  return {
    from: `${prevYear}-${mm}-01`,
    to: `${prevYear}-${mm}-${String(lastDay).padStart(2, "0")}`,
  };
}

export default async function V3TodayPage() {
  const t = await getTranslations("v3");
  const tSetup = await getTranslations("v3SetupWizard");
  const db = v3Database();
  if (!db) {
    const setup = unconfiguredSetupState();
    return <V3SetupState state={setup.state} code={setup.code} />;
  }

  const today = israelToday();
  const workspaceId = await pageWorkspaceId();
  let resumeStep: string | null = null;
  try {
    resumeStep = await onboardingStep(db, workspaceId);
  } catch {
    resumeStep = null;
  }
  let summary;
  try {
    summary = await getTodaySummary(db, workspaceId, { from: `${monthKey(today)}-01`, to: today });
  } catch (error) {
    const setup = classifyV3SetupError(error);
    return <V3SetupState state={setup.state} code={setup.code} />;
  }

  let daily: DailyAnalytics | null = null;
  try {
    const from = `${monthKey(today)}-01`;
    const ledger = await listTransactions(db, workspaceId, { from, to: today, limit: 500 });
    daily = dailyAnalytics({
      from,
      to: today,
      transactions: toDailyTransactions(ledger.transactions),
    });
  } catch {
    daily = null;
  }

  const safe = safeToSpendForToday(summary, today);

  let obligations: ObligationsSummary | null = null;
  try {
    obligations = await getObligationsSummary(db, workspaceId);
  } catch {
    obligations = null;
  }

  let previousExpense: number | null = null;
  const prevRange = previousMonthRange(today);
  if (prevRange) {
    try {
      const prev = await getTodaySummary(db, workspaceId, prevRange);
      previousExpense = Number(prev.month.expense);
    } catch {
      previousExpense = null;
    }
  }

  let inboxPending = 0;
  let reviewCount = 0;
  try {
    [inboxPending, reviewCount] = await Promise.all([
      countPendingInbox(db, workspaceId),
      countTransactionsNeedingReview(db, workspaceId),
    ]);
  } catch {
    inboxPending = 0;
    reviewCount = 0;
  }

  const currentExpense = Number(summary.month.expense);
  const hasPrevious =
    previousExpense !== null && Number.isFinite(previousExpense) && previousExpense > 0;
  const expenseDelta = hasPrevious ? currentExpense - (previousExpense ?? 0) : 0;
  const expensePercent =
    hasPrevious && previousExpense ? Math.round((expenseDelta / previousExpense) * 100) : 0;
  const hasNoAccounts = summary.accounts.length === 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("today")}</h1>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>

      {resumeStep ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-4 text-sm">
          <span>
            {tSetup("stepOf", {
              current: Math.max(1, ONBOARDING_STEPS.indexOf(resumeStep as never) + 1),
              total: ONBOARDING_STEPS.length,
            })}
          </span>
          <Link
            href="/v3/setup"
            className="inline-flex min-h-11 items-center rounded-xl bg-primary px-4 font-medium text-primary-foreground hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-ring"
          >
            {tSetup("resume")}
          </Link>
        </div>
      ) : null}

      {/* One hero: how much is free until the end of the month, with its "why?" breakdown. */}
      <section className="rounded-2xl border border-border bg-card p-5" data-home-hero>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-semibold">{t("homeHero")}</h2>
          <p className="text-caption text-muted-foreground">{t("asOf", { date: summary.asOf })}</p>
        </div>
        {hasNoAccounts ? (
          <div className="mt-3 space-y-2 text-sm text-muted-foreground">
            <p>{t("noAccountsHero")}</p>
            <Link href="/v3/setup" className="text-primary hover:underline">
              {t("openMoney")}
            </Link>
          </div>
        ) : !safe ? (
          <p className="mt-3 text-sm text-muted-foreground">{t("safeUnavailable")}</p>
        ) : (
          <>
            <p className="mt-3 text-4xl font-semibold tracking-tight tabular-nums">
              <Money value={safe.available} tone={safe.overspent} />
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {safe.overspent ? t("safeOverspent") : t("safePerDay")}: <Money value={safe.perDay} />
            </p>
            <details className="group mt-4 rounded-xl border border-border bg-background/50 p-3">
              <summary className="cursor-pointer text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring">
                {t("why")}
              </summary>
              <dl className="mt-3 space-y-1.5 text-sm">
                <BreakdownRow label={t("whyBalance")} value={safe.balance} />
                <BreakdownRow label={t("whyBudget")} value={-safe.committed} />
                <BreakdownRow label={t("whyGoals")} value={-safe.goals} />
                <BreakdownRow label={t("whyBuffer")} value={-safe.buffer} />
                <div className="flex items-center justify-between gap-3 text-muted-foreground">
                  <dt>{t("whyDays")}</dt>
                  <dd className="tabular-nums">{safe.daysRemaining}</dd>
                </div>
              </dl>
            </details>
          </>
        )}
      </section>

      {/* Three cards: what's ahead, what changed, what needs a decision. */}
      <section className="grid gap-3 md:grid-cols-3">
        <HomeCard title={t("expected")} href="/v3/plan" linkLabel={t("openPlan")}>
          <CardRow label={t("expectedPlanned")} value={Number(obligations?.planned ?? "0")} />
          <CardRow
            label={t("expectedCommitments")}
            value={Number(obligations?.commitmentsMonthly ?? "0")}
          />
          <CardRow
            label={t("expectedInsurance")}
            value={Number(obligations?.insuranceMonthly ?? "0")}
          />
        </HomeCard>

        <HomeCard title={t("changed")} href="/v3/money" linkLabel={t("openMoney")}>
          <p className="text-2xl font-semibold tabular-nums">
            <Money value={currentExpense} />
          </p>
          <p className="text-caption text-muted-foreground">{t("changedSpend")}</p>
          {hasPrevious ? (
            <p className="mt-2 text-sm">
              {t("changedPrev")}: <Money value={expenseDelta} tone />{" "}
              <span className="text-muted-foreground tabular-nums" dir="ltr">
                {expensePercent > 0 ? "+" : ""}
                {expensePercent}%
              </span>
            </p>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">{t("changedNoPrev")}</p>
          )}
        </HomeCard>

        <HomeCard
          title={t("decide")}
          href={inboxPending > 0 ? "/v3/inbox" : "/v3/money"}
          linkLabel={inboxPending > 0 ? t("openInbox") : t("openMoney")}
        >
          {inboxPending === 0 && reviewCount === 0 ? (
            <p className="text-sm text-muted-foreground">{t("decideClear")}</p>
          ) : (
            <ul className="space-y-2 text-sm">
              <li className="flex items-center justify-between gap-2">
                <Link href="/v3/inbox" className="text-primary hover:underline">
                  {t("decideInbox")}
                </Link>
                <span className="font-semibold tabular-nums">{inboxPending}</span>
              </li>
              <li className="flex items-center justify-between gap-2">
                <Link href="/v3/money" className="text-primary hover:underline">
                  {t("decideReview")}
                </Link>
                <span className="font-semibold tabular-nums">{reviewCount}</span>
              </li>
            </ul>
          )}
        </HomeCard>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card label={t("netWorth")} value={summary.netWorth} />
        <Card label={t("monthIncome")} value={summary.month.income} />
        <Card label={t("monthExpense")} value={summary.month.expense} />
        <Card
          label={t("monthNet")}
          value={summary.month.net}
          tone={Number(summary.month.net) < 0}
        />
      </section>

      <section className="rounded-2xl border border-border bg-card p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-semibold">{t("accounts")}</h2>
          <a href="/v3/money" className="text-sm text-primary hover:underline">
            {t("openMoney")}
          </a>
        </div>
        {hasNoAccounts ? (
          <p className="mt-3 text-sm text-muted-foreground">{t("noAccounts")}</p>
        ) : (
          <ul className="mt-3 divide-y divide-border">
            {summary.accounts.map((account) => (
              <li key={account.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span>
                  <span className="font-medium">{account.label}</span>{" "}
                  <span className="text-muted-foreground">{account.number}</span>
                </span>
                {account.currency?.trim() ? (
                  <Money value={Number(account.balance)} currency={account.currency.trim()} tone />
                ) : (
                  <span className="text-muted-foreground">{t("unknownCurrency")}</span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <DailySpendCard analytics={daily} />

      <section className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-border bg-card p-5">
          <h2 className="font-semibold">{t("budgets")}</h2>
          <p className="mt-2 text-2xl font-semibold tabular-nums">
            <Money value={Number(summary.budgetsTotal)} />
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5">
          <h2 className="font-semibold">{t("goals")}</h2>
          <p className="mt-2 text-2xl font-semibold tabular-nums">
            <Money value={Number(summary.goals.saved)} /> /{" "}
            <Money value={Number(summary.goals.target)} />
          </p>
          <p className="text-sm text-muted-foreground">{summary.goals.count}</p>
        </div>
      </section>
    </div>
  );
}

function Card({ label, value, tone = false }: { label: string; value: string; tone?: boolean }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="mt-2 text-2xl font-semibold tabular-nums">
        <Money value={Number(value)} tone={tone} />
      </p>
    </div>
  );
}

function HomeCard({
  title,
  href,
  linkLabel,
  children,
}: {
  title: string;
  href: string;
  linkLabel: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col rounded-2xl border border-border bg-card p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-semibold">{title}</h2>
        <Link href={href} className="text-sm text-primary hover:underline">
          {linkLabel}
        </Link>
      </div>
      <div className="mt-3 flex-1 space-y-1.5 text-sm">{children}</div>
    </div>
  );
}

function CardRow({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <Money value={value} />
    </div>
  );
}

function BreakdownRow({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="tabular-nums">
        <Money value={value} tone={value < 0} />
      </dd>
    </div>
  );
}
