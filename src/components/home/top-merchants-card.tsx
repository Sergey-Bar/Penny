"use client";

import { useLocale, useTranslations } from "next-intl";
import { CardShell } from "./card-shell";
import { Money } from "@/components/ui/money";
import type { HomeTopMerchant } from "@/lib/types";

interface Props {
  items: HomeTopMerchant[];
}

export function TopMerchantsCard({ items }: Props) {
  const t = useTranslations("home");
  const locale = useLocale();
  if (items.length === 0) {
    return (
      <CardShell label={t("topMerchants")}>
        <div className="flex flex-1 items-center justify-center py-6 text-sm text-muted-foreground">
          {t("noSpendingMonth")}
        </div>
      </CardShell>
    );
  }

  const max = items[0]?.total ?? 0;

  return (
    <CardShell label={t("topMerchantsMonth")}>
      <ul className="flex flex-1 flex-col gap-3">
        {items.map((m, i) => {
          const widthPct = max > 0 ? (m.total / max) * 100 : 0;
          return (
            <li key={`${m.name}-${i}`} className="space-y-1">
              <div className="flex items-baseline justify-between gap-3">
                <span className="truncate text-sm font-medium">{m.name}</span>
                <Money className="shrink-0 text-sm" value={m.total} locale={locale} />
              </div>
              <div className="flex items-center gap-2">
                <div className="h-1 flex-1 overflow-hidden rounded-full bg-muted">
                  <div className="h-full bg-chart-1" style={{ width: `${widthPct}%` }} />
                </div>
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                  {m.count} {m.count === 1 ? t("txnsOne") : t("txnsOther")}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </CardShell>
  );
}
