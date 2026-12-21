import { getTranslations } from "next-intl/server";
import {
  dailyAnalytics,
  toDailyTransactions,
  type DailyAnalytics,
} from "@penny/core/daily-analytics";
import { israelToday, monthKey } from "@penny/core/dates";
import { safeToSpendForToday, type SafeToSpendView } from "@/lib/safe-to-spend-v3";
import { ONBOARDING_STEPS } from "@penny/core/onboarding";
import { getTodaySummary, listTransactions, onboardingStep } from "@penny/db";
import { DailySpendCard } from "@/components/v3/daily-spend-card";
import { Money } from "@/components/ui/money";
import { V3SetupState } from "@/components/v3/setup-state";
import { pageWorkspaceId } from "@/server/v3/page-workspace";
import { v3Database } from "@/server/v3/db";
import { classifyV3SetupError, unconfiguredSetupState } from "@/server/v3/setup-state";
import Link from "next/link";

export const dynamic = "force-dynamic";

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

  let safe: SafeToSpendView | null = null;
  try {
    safe = safeToSpendForToday(summary, today);
  } catch {
    safe = null;
  }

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
        {summary.accounts.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">{t("noAccounts")}</p>
        ) : (
          <ul className="mt-3 divide-y divide-border">
            {summary.accounts.map((account) => (
              <li key={account.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span>
                  <span className="font-medium">{account.label}</span>{" "}
                  <span className="text-muted-foreground">{account.number}</span>
                </span>
                <Money value={Number(account.balance)} currency={account.currency} tone />
              </li>
            ))}
          </ul>
        )}
      </section>

      <DailySpendCard analytics={daily} />

      {safe ? (
        <section className="rounded-2xl border border-border bg-card p-5">
          <h2 className="font-semibold">{t("safeToSpend")}</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <p className="text-2xl font-semibold tabular-nums">
                <Money value={safe.available} tone={safe.overspent} />
              </p>
              <p className="text-caption text-muted-foreground">
                {safe.overspent ? t("safeOverspent") : t("safePerDay")}
              </p>
            </div>
            <div>
              <p className="text-2xl font-semibold tabular-nums">
                <Money value={safe.perDay} />
              </p>
              <p className="text-caption text-muted-foreground">{t("safePerDay")}</p>
            </div>
          </div>
        </section>
      ) : null}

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
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-2 text-2xl font-semibold tabular-nums">
        <Money value={Number(value)} tone={tone} />
      </p>
    </div>
  );
}
