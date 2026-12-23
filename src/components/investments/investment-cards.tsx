"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { TrendingDown, TrendingUp } from "lucide-react";
import { assetProviderKey } from "@/lib/account-groups";
import { getAssets } from "@/lib/api";
import { formatPercent, shekels } from "@/lib/money";
import type { AssetType } from "@/lib/types";

const INVESTMENT_TYPES = new Set<AssetType>([
  "stock",
  "fund",
  "bond",
  "crypto",
  "metal",
  "study_fund",
  "provident",
  "pension",
]);

/** Investments page: a card per holding with its value, gain since buying and cost basis. */
export function InvestmentCards() {
  const t = useTranslations("investments");
  const locale = useLocale();
  const selectedProvider = useSearchParams().get("provider");
  const q = useQuery({ queryKey: ["assets"], queryFn: getAssets });
  const holdings = (q.data?.assets ?? [])
    .filter(
      (a) =>
        !a.isLiability &&
        INVESTMENT_TYPES.has(a.type) &&
        (!selectedProvider || assetProviderKey(a) === selectedProvider),
    )
    .sort((a, b) => (b.valueIls ?? 0) - (a.valueIls ?? 0));
  if (holdings.length === 0) return null;
  const money = (n: number) => shekels(Math.round(n), locale);
  const pct = (ratio: number) => formatPercent(ratio * 100, locale, 2, "always");
  return (
    <ul aria-label={t("holdingsCards")} className="space-y-1 rounded-3xl bg-card p-2">
      {holdings.map((a) => {
        const cost = a.valueIls != null && a.gainIls != null ? a.valueIls - a.gainIls : null;
        const up = (a.gainIls ?? 0) >= 0;
        const Trend = up ? TrendingUp : TrendingDown;
        return (
          <li key={a.id}>
            <Link
              href={`/accounts/${a.id}`}
              className="flex min-h-18 items-center gap-3.5 rounded-2xl px-3 py-3 hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring"
            >
              <span className="flex min-w-0 flex-1 items-center gap-3.5">
                <span
                  className="grid size-11 shrink-0 place-items-center rounded-full bg-selection text-sm font-semibold text-accent-c"
                  aria-hidden
                >
                  {a.symbol?.slice(0, 3) ?? a.name.slice(0, 2)}
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-semibold" title={a.name}>
                    {a.name}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {t(`type_${a.type}`)}
                    {a.expiresOn ? ` · ${t("expiresOn", { date: a.expiresOn })}` : ""}
                  </span>
                  {a.note && (
                    <span className="block truncate text-xs text-muted-foreground" title={a.note}>
                      {a.note}
                    </span>
                  )}
                </span>
              </span>
              <span className="shrink-0 text-end">
                <bdi data-money className="block font-semibold tabular-nums">
                  {a.valueIls == null ? "—" : money(a.valueIls)}
                </bdi>
                {a.gainIls != null && cost ? (
                  <span
                    className={`mt-0.5 flex items-center justify-end gap-1 text-footnote tabular-nums ${up ? "text-status-on-track" : "text-expense"}`}
                  >
                    <Trend className="size-3.5" aria-hidden />
                    <bdi data-money>{money(a.gainIls)}</bdi>
                    <bdi className="text-xs">({pct(a.gainIls / cost)})</bdi>
                  </span>
                ) : null}
                {cost != null && (
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {t("costBasisLine", { amount: money(cost) })}
                  </span>
                )}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
