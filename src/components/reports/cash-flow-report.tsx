"use client";

import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { getSummary } from "@/lib/api";
import { Money } from "@/components/ui/money";
import { israelToday } from "@/lib/dates";
import { calendarMonthRange } from "@/lib/finance-period";
import { MoneyFlowCard } from "@/components/overview/money-flow-card";
import { monthLabel } from "@/components/reports/month-label";
import { SettingCard } from "@/components/settings/section-shell";
import { QueryState } from "@/components/ui/data-state";

export function CashFlowReport() {
  const t = useTranslations("reports");
  const locale = useLocale();
  const range = calendarMonthRange(israelToday());
  const q = useQuery({
    queryKey: ["report-cash-flow", range.from],
    queryFn: () => getSummary({ from: range.from, to: range.to, months: 12 }),
  });
  const income = q.data?.income ?? 0;
  const spend = q.data?.periodTotal ?? 0;
  const rate = income > 0 ? Math.round(((income - spend) / income) * 100) : null;
  return (
    <div className="space-y-5">
      <SettingCard card description={t("cashFlowDesc")}>
        <QueryState
          loading={q.isLoading}
          error={q.isError}
          empty={!q.data}
          onRetry={() => void q.refetch()}
        >
          <dl className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl bg-hover p-3">
              <dt className="text-xs text-muted-foreground">{t("income")}</dt>
              <dd className="mt-1 text-lg font-semibold tabular-nums">
                <Money value={income} locale={locale} />
              </dd>
            </div>
            <div className="rounded-2xl bg-hover p-3">
              <dt className="text-xs text-muted-foreground">{t("spend")}</dt>
              <dd className="mt-1 text-lg font-semibold tabular-nums">
                <Money value={spend} locale={locale} />
              </dd>
            </div>
            <div className="rounded-2xl bg-hover p-3">
              <dt className="text-xs text-muted-foreground">{t("savingsRate")}</dt>
              <dd className="mt-1 text-lg font-semibold tabular-nums">
                {rate == null ? "—" : `${rate}%`}
              </dd>
            </div>
          </dl>
        </QueryState>
      </SettingCard>
      {q.data && (
        <MoneyFlowCard
          data={{
            totals: { income },
            categories: q.data.categoryBreakdown.map((c) => ({
              name: c.name,
              spent: c.amount,
              color: c.color,
            })),
          }}
        />
      )}
      <SettingCard card title={t("trends")}>
        <QueryState
          loading={q.isLoading}
          error={q.isError}
          empty={(q.data?.monthlySpend ?? []).length === 0}
          onRetry={() => void q.refetch()}
        >
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-muted-foreground">
                <th className="py-2 text-start font-medium">{t("month")}</th>
                <th className="py-2 ps-3 text-end font-medium">{t("amount")}</th>
              </tr>
            </thead>
            <tbody>
              {(q.data?.monthlySpend ?? []).map((month) => (
                <tr key={month.month} className="border-t border-border">
                  <td className="py-2 tabular-nums">{monthLabel(month.month, locale)}</td>
                  <td className="py-2 ps-3 text-end tabular-nums">
                    <Money value={month.amount} locale={locale} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </QueryState>
      </SettingCard>
    </div>
  );
}
