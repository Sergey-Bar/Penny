"use client";

import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";

import { CardShell } from "@/components/home/card-shell";
import { getAssets } from "@/lib/api";
import { portfolioAnalytics, type AnalyticsHolding } from "@/lib/portfolio-analytics";
import { shekels } from "@/lib/money";

export function PortfolioAnalyticsCard() {
  const t = useTranslations("portfolioAnalytics");
  const locale = useLocale();
  const query = useQuery({ queryKey: ["assets"], queryFn: getAssets });
  const assets = query.data?.assets ?? [];
  const holdings: AnalyticsHolding[] = assets.map((asset) => ({
    id: asset.id,
    name: asset.name,
    symbol: asset.symbol ?? null,
    type: asset.type,
    currency: asset.currency,
    valueIls: asset.valueIls,
    changeDay: asset.change?.changePct != null ? asset.change.changePct / 100 : null,
  }));
  const analytics = portfolioAnalytics(holdings);
  const money = (value: number) => shekels(Math.round(value), locale);

  return (
    <CardShell label={t("title")}>
      <div className="grid gap-4 px-4 pb-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <p className="text-caption text-muted-foreground">{t("priced")}</p>
          <p className="text-title tabular-nums">{analytics.priced}</p>
        </div>
        <div>
          <p className="text-caption text-muted-foreground">{t("topCurrency")}</p>
          <p className="text-title tabular-nums">
            {analytics.concentration.top
              ? `${analytics.concentration.top.key} ${analytics.concentration.top.share}%`
              : "—"}
          </p>
        </div>
        <div>
          <p className="text-caption text-muted-foreground">{t("concentration")}</p>
          <p className="text-title">{t(`level_${analytics.concentration.level}`)}</p>
        </div>
        <div>
          <p className="text-caption text-muted-foreground">{t("dayChange")}</p>
          <p className="text-title tabular-nums">
            {money(analytics.dayChange.amount)} ({analytics.dayChange.pct}%)
          </p>
        </div>
        <div className="sm:col-span-2">
          <p className="text-caption text-muted-foreground">{t("exposure")}</p>
          <p className="text-footnote">
            {analytics.byCurrency.length === 0
              ? t("noData")
              : analytics.byCurrency
                  .slice(0, 5)
                  .map((row) => `${row.key} ${row.share}%`)
                  .join(" · ")}
          </p>
        </div>
        <div className="sm:col-span-2">
          <p className="text-caption text-muted-foreground">{t("movers")}</p>
          <ul className="space-y-1 text-footnote">
            {analytics.dayChange.movers.length === 0 && <li>{t("noMovers")}</li>}
            {analytics.dayChange.movers.map((mover) => (
              <li key={mover.id} className="flex justify-between gap-2">
                <span className="truncate">{mover.name}</span>
                <span className="tabular-nums">
                  {money(mover.contributionIls)} ({mover.changePct}%)
                </span>
              </li>
            ))}
          </ul>
        </div>
        {analytics.unpriced.length > 0 && (
          <p className="text-caption text-muted-foreground sm:col-span-2 lg:col-span-4">
            {t("unpriced", { names: analytics.unpriced.map((row) => row.name).join(", ") })}
          </p>
        )}
      </div>
    </CardShell>
  );
}
