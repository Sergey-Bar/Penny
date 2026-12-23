"use client";

import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { getSummary } from "@/lib/api";
import { Money } from "@/components/ui/money";
import { israelToday } from "@/lib/dates";
import { calendarMonthRange } from "@/lib/finance-period";
import { useCategoryName } from "@/components/home/board-tile";
import { monthLabel } from "@/components/reports/month-label";
import { SettingCard } from "@/components/settings/section-shell";
import { QueryState } from "@/components/ui/data-state";

export function TrendsReport() {
  const t = useTranslations("reports");
  const locale = useLocale();
  const categoryName = useCategoryName();
  const range = calendarMonthRange(israelToday());
  const q = useQuery({
    queryKey: ["report-trends", range.from],
    queryFn: () => getSummary({ from: range.from, to: range.to, months: 24 }),
  });
  const months = q.data?.monthlySpend ?? [];
  const byMonth = new Map(months.map((month) => [month.month, month.amount]));
  const runningTotals = months.map((_, index) =>
    months.slice(0, index + 1).reduce((sum, month) => sum + month.amount, 0),
  );
  const rows = months.map((month, index) => {
    const [year, monthNumber] = month.month.split("-");
    const previous = byMonth.get(`${Number(year) - 1}-${monthNumber}`) ?? null;
    return {
      ...month,
      previous,
      yoy: previous == null ? null : month.amount - previous,
      running: runningTotals[index],
    };
  });
  return (
    <div className="space-y-5">
      <SettingCard card description={t("trendsDesc")}>
        <QueryState
          loading={q.isLoading}
          error={q.isError}
          empty={months.length === 0}
          onRetry={() => void q.refetch()}
        >
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-muted-foreground">
                  <th className="py-2 text-start font-medium">{t("month")}</th>
                  <th className="py-2 ps-3 text-end font-medium">{t("amount")}</th>
                  <th className="py-2 ps-3 text-end font-medium">{t("yoy")}</th>
                  <th className="py-2 ps-3 text-end font-medium">{t("runningTotal")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.month} className="border-t border-border">
                    <td className="py-2 tabular-nums">{monthLabel(row.month, locale)}</td>
                    <td className="py-2 ps-3 text-end tabular-nums">
                      <Money value={row.amount} locale={locale} />
                    </td>
                    <td className="py-2 ps-3 text-end tabular-nums">
                      {row.yoy == null ? "—" : <Money value={row.yoy} locale={locale} />}
                    </td>
                    <td className="py-2 ps-3 text-end tabular-nums">
                      <Money value={row.running} locale={locale} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </QueryState>
      </SettingCard>
      <SettingCard card title={t("category")}>
        {(q.data?.categoryBreakdown ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("noData")}</p>
        ) : (
          <ul className="divide-y divide-border">
            {q.data!.categoryBreakdown.map((category) => (
              <li key={category.categoryId} className="flex items-center gap-3 py-2 text-sm">
                <span
                  className="size-2.5 rounded-full"
                  style={{ backgroundColor: category.color }}
                  aria-hidden
                />
                <span className="min-w-0 flex-1 truncate">{categoryName(category.name)}</span>
                <span className="tabular-nums">
                  <Money value={category.amount} locale={locale} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </SettingCard>
    </div>
  );
}
