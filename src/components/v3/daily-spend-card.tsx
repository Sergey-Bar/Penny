"use client";

import type { DailyAnalytics } from "@penny/core/daily-analytics";
import { useTranslations } from "next-intl";
import { Money } from "@/components/ui/money";

export function DailySpendCard({ analytics }: { analytics: DailyAnalytics | null }) {
  const t = useTranslations("v3");
  if (!analytics || analytics.totalSpend === 0) {
    return (
      <section className="rounded-2xl border border-border bg-card p-5">
        <h2 className="font-semibold">{t("dailyTitle")}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{t("dailyEmpty")}</p>
      </section>
    );
  }
  const max = Math.max(1, ...analytics.series.map((point) => point.spend));
  const top = analytics.byCategory.slice(0, 3);
  return (
    <section className="rounded-2xl border border-border bg-card p-5">
      <div>
        <h2 className="font-semibold">{t("dailyTitle")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t("dailyLead")}</p>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-background p-3">
          <p className="text-xs text-muted-foreground">{t("dailyBurn")}</p>
          <p className="mt-1 text-lg font-semibold tabular-nums">
            <Money value={analytics.burnRate30} />
          </p>
        </div>
        <div className="rounded-xl border border-border bg-background p-3">
          <p className="text-xs text-muted-foreground">{t("dailyProjected")}</p>
          <p className="mt-1 text-lg font-semibold tabular-nums">
            <Money value={analytics.projectedMonthEnd} />
          </p>
        </div>
        <div className="rounded-xl border border-border bg-background p-3">
          <p className="text-xs text-muted-foreground">{t("dailyAnomalies")}</p>
          <p className="mt-1 text-lg font-semibold tabular-nums">{analytics.anomalies.length}</p>
        </div>
      </div>
      <div className="mt-5 flex h-24 items-end gap-1" role="img" aria-label={t("dailyChart")}>
        {analytics.series.map((point) => (
          <span
            key={point.date}
            aria-hidden="true"
            className="min-h-px flex-1 rounded-t-sm bg-primary/70"
            style={{ height: `${Math.max(2, (point.spend / max) * 100)}%` }}
          />
        ))}
      </div>
      <div className="mt-5">
        <h3 className="text-sm font-semibold">{t("dailyTop")}</h3>
        <ul className="mt-2 divide-y divide-border">
          {top.map((row) => (
            <li key={row.label} className="flex items-center justify-between gap-3 py-1.5 text-sm">
              <span>{row.label}</span>
              <span className="tabular-nums">
                <Money value={row.amount} /> · {row.share.toFixed(0)}%
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
