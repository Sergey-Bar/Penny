"use client";

import { LoadingRows } from "@/components/ui/skeleton";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { ArrowDown, ArrowUp } from "lucide-react";
import { getCurrencies, getSettings, updateSettings } from "@/lib/api";
import { allCurrencies } from "@/lib/currencies";
import { formatMoney } from "@/lib/money";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SettingCard, SettingRow } from "@/components/settings/section-shell";

/** Currencies: the base currency, then every currency in use with today's rate in shekels. */
export function CurrenciesList() {
  const t = useTranslations("settings.currencies");
  const locale = useLocale();
  const q = useQuery({ queryKey: ["currencies"], queryFn: getCurrencies });
  const settings = useQuery({ queryKey: ["settings"], queryFn: getSettings });
  const qc = useQueryClient();
  const base = settings.data?.baseCurrency ?? q.data?.base ?? "ILS";
  const setBase = useMutation({
    mutationFn: (code: string) => updateSettings({ baseCurrency: code }),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["settings"] }),
        qc.invalidateQueries({ queryKey: ["base-currency"] }),
        qc.invalidateQueries({ queryKey: ["currencies"] }),
      ]);
    },
  });
  const name = (code: string) => {
    try {
      return new Intl.DisplayNames([locale], { type: "currency" }).of(code) ?? code;
    } catch {
      return code;
    }
  };
  const rate = (n: number) => formatMoney(n, { locale, currency: "ILS", digits: 4 });
  const others = (q.data?.currencies ?? []).filter((c) => c.currency !== "ILS");
  // The currencies already in use come first; every other one follows by code.
  const codes = [
    ...new Set(["ILS", ...others.map((c) => c.currency), ...allCurrencies().map((c) => c.code)]),
  ];
  return (
    <>
      <SettingCard>
        <SettingRow label={t("base")} labelId="base-currency-label" hint={t("baseFixed")}>
          <Select
            value={base}
            disabled={setBase.isPending}
            onValueChange={(code) => code && setBase.mutate(code)}
          >
            <SelectTrigger aria-labelledby="base-currency-label" className="w-64 max-w-full">
              <SelectValue>{(code: string) => `${name(code)} · ${code}`}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {codes.map((code) => (
                <SelectItem key={code} value={code}>
                  {name(code)} · {code}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </SettingRow>
      </SettingCard>
      <SettingCard title={t("listTitle", { n: others.length })} description={t("listHint")}>
        {q.isError ? (
          <p role="alert" className="text-sm">
            {t("failed")}
          </p>
        ) : !q.data ? (
          <LoadingRows label={t("loading")} />
        ) : others.length === 0 ? (
          <p className="py-4 text-sm text-muted-foreground">{t("onlyShekel")}</p>
        ) : (
          <ul className="divide-y divide-border/60">
            {others.map((c) => {
              const up = (c.change30d ?? 0) >= 0;
              const Icon = up ? ArrowUp : ArrowDown;
              return (
                <li key={c.currency} className="flex min-h-16 items-center gap-4 py-3">
                  <span className="grid size-11 shrink-0 place-items-center rounded-full bg-selection text-caption font-semibold text-accent-c">
                    {c.currency}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{name(c.currency)}</span>
                    <span className="block text-footnote text-muted-foreground">
                      {[
                        c.transactions ? t("transactions", { n: c.transactions }) : null,
                        c.assets ? t("assets", { n: c.assets }) : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  {c.rate === null ? (
                    <span className="text-xs text-muted-foreground">{t("noRate")}</span>
                  ) : (
                    <span className="text-end">
                      <bdi className="block font-medium tabular-nums">{rate(c.rate)}</bdi>
                      {c.change30d !== null && (
                        <span className="inline-flex items-center gap-0.5 text-footnote text-muted-foreground">
                          <Icon className="size-3" aria-hidden />
                          <bdi>{Math.abs(c.change30d * 100).toFixed(1)}%</bdi> {t("in30Days")}
                        </span>
                      )}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </SettingCard>
    </>
  );
}
