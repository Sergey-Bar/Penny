"use client";

import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { getAssets } from "@/lib/api";
import { shekels } from "@/lib/money";
import { QueryState } from "@/components/ui/data-state";

const PORTFOLIO_TYPES = new Set(["stock", "fund", "bond", "crypto", "metal"]);

export function Portfolios() {
  const t = useTranslations("portfolios");
  const locale = useLocale();
  const q = useQuery({ queryKey: ["assets"], queryFn: getAssets });
  const holdings = (q.data?.assets ?? []).filter(
    (asset) => !asset.isLiability && PORTFOLIO_TYPES.has(asset.type),
  );
  const total = holdings.reduce((sum, asset) => sum + (asset.valueIls ?? 0), 0);
  return (
    <section className="rounded-3xl bg-card p-5 sm:p-6">
      <p className="mb-4 text-sm text-muted-foreground">{t("description")}</p>
      {q.isError || !q.data ? (
        <QueryState bare loading={!q.isError} error={q.isError} onRetry={() => void q.refetch()} />
      ) : holdings.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">{t("empty")}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm sm:min-w-[620px]">
            <thead>
              <tr className="text-xs text-muted-foreground">
                <th className="py-2 text-start font-medium">{t("holding")}</th>
                <th className="py-2 text-end font-medium max-sm:hidden">{t("quantity")}</th>
                <th className="py-2 text-end font-medium">{t("value")}</th>
                <th className="py-2 text-end font-medium">{t("gain")}</th>
                <th className="py-2 text-end font-medium max-sm:hidden">{t("allocation")}</th>
              </tr>
            </thead>
            <tbody>
              {holdings
                .sort((a, b) => (b.valueIls ?? 0) - (a.valueIls ?? 0))
                .map((asset) => (
                  <tr key={asset.id} className="border-t border-border">
                    <td className="py-2">
                      <div className="font-medium">{asset.symbol ?? asset.name}</div>
                      <div className="text-xs text-muted-foreground">{asset.name}</div>
                    </td>
                    <td className="py-2 text-end tabular-nums max-sm:hidden">
                      {asset.quantity ?? "-"}
                    </td>
                    <td className="py-2 text-end tabular-nums">
                      {asset.valueIls == null ? "-" : shekels(asset.valueIls, locale)}
                    </td>
                    <td className="py-2 text-end tabular-nums">
                      {asset.gainIls == null ? "-" : shekels(asset.gainIls, locale)}
                    </td>
                    <td className="py-2 text-end tabular-nums max-sm:hidden">
                      {total > 0 && asset.valueIls != null
                        ? `${Math.round((asset.valueIls / total) * 100)}%`
                        : "-"}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
