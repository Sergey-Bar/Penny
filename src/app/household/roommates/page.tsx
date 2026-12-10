import { getLocale, getTranslations } from "next-intl/server";
import Link from "next/link";
import { AppShell, PageHeader } from "@/components/layout/app-shell";
import { queryTransactions } from "@/server/db/queries/transactions";
import { listExternalPayments } from "@/server/household/external-payments";
import { activeWorkspaceId, requireOnboardingComplete } from "@/server/lib/active-workspace";
import { formatCurrency } from "@/lib/money";

export const dynamic = "force-dynamic";

/** The roommate view: only rows explicitly tagged `shared`, plus the external payer ledger. */
export default async function RoommatesPage() {
  await requireOnboardingComplete();
  const t = await getTranslations("roommates");
  const locale = await getLocale();
  const ws = await activeWorkspaceId();
  const { transactions } = queryTransactions(ws, { tag: "shared", limit: 200 });
  const payments = listExternalPayments(ws);
  const total = transactions.reduce((sum, row) => sum + Math.abs(row.chargedAmount), 0);
  const currency = (value: number) => formatCurrency(value, "ILS", locale, 0);

  return (
    <AppShell>
      <PageHeader title={t("title")} meta={t("subtitle")} />
      <div className="mx-auto w-full max-w-[1000px] space-y-5 px-4 pb-10 md:px-6 lg:px-8">
        <p className="rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground">
          {t("hint")}
        </p>

        <section className="rounded-2xl border border-border bg-card p-5">
          <h2 className="font-semibold text-strong">{t("sharedTitle")}</h2>
          <p className="text-sm text-muted-foreground">
            {t("sharedTotal", { total: currency(total), count: transactions.length })}
          </p>
          {transactions.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">{t("empty")}</p>
          ) : (
            <ul className="mt-3 divide-y divide-border">
              {transactions.map((row) => (
                <li key={row.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                  <span className="tabular-nums text-muted-foreground">{row.date}</span>
                  <span className="min-w-0 flex-1 truncate">{row.description}</span>
                  <span className="font-medium tabular-nums">
                    {currency(Math.abs(row.chargedAmount))}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-border bg-card p-5">
          <h2 className="font-semibold text-strong">{t("paidTitle")}</h2>
          {payments.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">{t("paidEmpty")}</p>
          ) : (
            <ul className="mt-3 divide-y divide-border">
              {payments.map((row) => (
                <li key={row.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                  <span className="tabular-nums text-muted-foreground">{row.date}</span>
                  <span className="min-w-0 flex-1 truncate">{row.description}</span>
                  <span className="text-muted-foreground">{row.paidBy}</span>
                  <span className="font-medium tabular-nums">{currency(row.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <Link
          className="inline-flex text-sm font-medium text-primary hover:underline"
          href="/household"
        >
          {t("back")}
        </Link>
      </div>
    </AppShell>
  );
}
