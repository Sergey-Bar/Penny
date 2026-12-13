import { getTranslations } from "next-intl/server";
import { dailyAnalytics, type DailyAnalytics } from "@penny/core/daily-analytics";
import { israelToday, monthKey } from "@penny/core/dates";
import { getTodaySummary, listTransactions } from "@penny/db";
import { DailySpendCard } from "@/components/v3/daily-spend-card";
import { Money } from "@/components/ui/money";
import { v3Database } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export default async function V3TodayPage() {
  const t = await getTranslations("v3");
  const db = v3Database();
  if (!db) return <Setup t={t} />;

  const today = israelToday();
  const workspaceId = process.env.PENNY_WORKSPACE_ID ?? "1";
  let summary;
  try {
    summary = await getTodaySummary(db, workspaceId, { from: `${monthKey(today)}-01`, to: today });
  } catch {
    return <Setup t={t} />;
  }

  let daily: DailyAnalytics | null = null;
  try {
    const from = `${monthKey(today)}-01`;
    const ledger = await listTransactions(db, workspaceId, { from, to: today, limit: 500 });
    daily = dailyAnalytics({
      from,
      to: today,
      transactions: ledger.transactions.map((row) => ({
        date: row.date,
        amount: row.kind === "income" ? Number(row.chargedAmount) : -Number(row.chargedAmount),
        category: row.categoryName ?? undefined,
        payee: row.description,
        excluded: row.isExcluded || row.flowType === "transfer",
      })),
    });
  } catch {
    daily = null;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("today")}</h1>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>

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

function Setup({ t }: { t: (key: string) => string }) {
  return (
    <div className="mx-auto max-w-2xl space-y-4 rounded-2xl border border-border bg-card p-6">
      <p className="text-xs font-semibold uppercase tracking-wide text-primary">
        {t("freshInstall")}
      </p>
      <h1 className="text-2xl font-semibold">{t("setupTitle")}</h1>
      <p className="text-sm text-muted-foreground">{t("setupBody")}</p>
      <pre className="overflow-x-auto rounded-xl bg-muted p-4 text-xs leading-relaxed" dir="ltr">
        {`npm run v3:db:migrate -- "$PENNY_DATABASE_URL"\nnpm run v3:db:seed -- "$PENNY_DATABASE_URL"`}
      </pre>
    </div>
  );
}
