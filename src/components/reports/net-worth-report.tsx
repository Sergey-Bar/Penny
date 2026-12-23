"use client";

import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { Money } from "@/components/ui/money";
import { monthLabel } from "@/components/reports/month-label";
import { cn } from "@/lib/utils";
import { SettingCard } from "@/components/settings/section-shell";
import { QueryState } from "@/components/ui/data-state";
import { fetchJSON } from "@/lib/api";

interface Report {
  history: { date: string; netWorth: number }[];
  drivers: { month: string; change: number; saved: number; market: number }[];
}

async function load(): Promise<Report> {
  return fetchJSON<Report>("/api/reports/net-worth-drivers?months=24");
}

export function NetWorthReport({ mode }: { mode: "drivers" | "contributions" }) {
  const t = useTranslations("reports");
  const locale = useLocale();
  const q = useQuery({ queryKey: ["report-net-worth-drivers"], queryFn: load });
  const rows = q.data?.drivers ?? [];
  const cumulativeSaved = rows.map((_, index) =>
    rows.slice(0, index + 1).reduce((sum, row) => sum + row.saved, 0),
  );
  const cumulativeMarket = rows.map((_, index) =>
    rows.slice(0, index + 1).reduce((sum, row) => sum + row.market, 0),
  );
  const withCumulative = rows.map((row, index) => ({
    ...row,
    cumulativeSaved: cumulativeSaved[index],
    cumulativeMarket: cumulativeMarket[index],
  }));
  const totals = mode === "contributions";
  const latest = q.data?.history.at(-1)?.netWorth ?? null;
  return (
    <div className="space-y-5">
      <SettingCard
        card
        description={mode === "drivers" ? t("netWorthDriversDesc") : t("contributionsDesc")}
      >
        <QueryState
          loading={q.isLoading}
          error={q.isError}
          empty={rows.length === 0}
          onRetry={() => void q.refetch()}
        >
          <div className="overflow-x-auto">
            <table className="w-full text-sm [&_th]:hyphens-auto">
              <thead>
                <tr className="text-xs text-muted-foreground">
                  <th className="py-2 text-start font-medium">{t("month")}</th>
                  <th className={cn("py-2 ps-3 text-end font-medium", totals && "max-sm:hidden")}>
                    {t("change")}
                  </th>
                  <th className="py-2 ps-3 text-end font-medium">{t("saved")}</th>
                  <th className="py-2 ps-3 text-end font-medium">{t("market")}</th>
                  {totals && <th className="py-2 ps-3 text-end font-medium">{t("cumulative")}</th>}
                </tr>
              </thead>
              <tbody>
                {withCumulative.map((row) => (
                  <tr key={row.month} className="border-t border-border">
                    <td className="py-2 tabular-nums">{monthLabel(row.month, locale)}</td>
                    <td
                      className={cn("py-2 ps-3 text-end tabular-nums", totals && "max-sm:hidden")}
                    >
                      <Money value={row.change} locale={locale} />
                    </td>
                    <td className="py-2 ps-3 text-end tabular-nums">
                      <Money value={row.saved} locale={locale} />
                    </td>
                    <td className="py-2 ps-3 text-end tabular-nums">
                      <Money value={row.market} locale={locale} />
                    </td>
                    {totals && (
                      <td className="py-2 ps-3 text-end tabular-nums">
                        <span className="max-sm:block">
                          <Money value={row.cumulativeSaved} locale={locale} />
                        </span>
                        <span className="max-sm:hidden"> / </span>
                        <span className="max-sm:block max-sm:text-muted-foreground">
                          <Money value={row.cumulativeMarket} locale={locale} />
                        </span>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </QueryState>
        {latest != null && (
          <p className="mt-4 text-sm">
            {t("netWorth")}:{" "}
            <strong className="tabular-nums">
              <Money value={latest} locale={locale} />
            </strong>
          </p>
        )}
      </SettingCard>
    </div>
  );
}
