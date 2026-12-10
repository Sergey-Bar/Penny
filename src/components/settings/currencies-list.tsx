"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { ArrowDown, ArrowUp } from "lucide-react";
import { getCurrencies, getSettings, updateSettings } from "@/lib/api";
import { allCurrencies, parseCustomCurrency, type CurrencyInfo } from "@/lib/currencies";
import { formatMoney } from "@/lib/money";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SettingCard, SettingList, SettingRow } from "@/components/settings/section-shell";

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
  const [search, setSearch] = useState("");
  const [custom, setCustom] = useState<CurrencyInfo[]>([]);
  const [draft, setDraft] = useState({ code: "", name: "", decimals: "2" });
  const [error, setError] = useState("");
  const catalogue = useMemo(() => {
    const query = search.trim().toLowerCase();
    return allCurrencies()
      .filter((currency) => currency.code !== "ILS")
      .filter(
        (currency) =>
          !query ||
          currency.code.toLowerCase().includes(query) ||
          currency.name.toLowerCase().includes(query),
      )
      .slice(0, 40);
  }, [search]);
  return (
    <>
      <SettingCard title={t("baseTitle")} description={t("baseHint")}>
        <SettingList>
          <SettingRow label={t("base")} hint={t("baseHint")}>
            <select
              aria-label={t("base")}
              value={base}
              onChange={(event) => setBase.mutate(event.target.value)}
              disabled={setBase.isPending}
              className="h-9 rounded-md border border-input bg-background px-2 text-sm"
            >
              {["ILS", ...allCurrencies().map((c) => c.code)]
                .filter((code, index, all) => all.indexOf(code) === index)
                .map((code) => (
                  <option key={code} value={code}>
                    {code} · {name(code)}
                  </option>
                ))}
            </select>
          </SettingRow>
        </SettingList>
        <p className="px-4 pb-3 text-caption text-muted-foreground">{t("baseFixed")}</p>
      </SettingCard>
      <SettingCard title={t("listTitle", { n: others.length })} description={t("listHint")}>
        {q.isError ? (
          <p role="alert" className="text-sm">
            {t("failed")}
          </p>
        ) : !q.data ? (
          <p role="status" className="text-sm text-muted-foreground">
            {t("loading")}
          </p>
        ) : others.length === 0 ? (
          <p className="py-4 text-sm text-muted-foreground">{t("onlyShekel")}</p>
        ) : (
          <ul className="divide-y divide-border">
            {others.map((c) => {
              const up = (c.change30d ?? 0) >= 0;
              const Icon = up ? ArrowUp : ArrowDown;
              return (
                <li key={c.currency} className="flex min-h-14 flex-wrap items-center gap-3 py-2">
                  <span className="grid h-9 w-12 shrink-0 place-items-center rounded-lg bg-primary/12 text-xs font-semibold text-primary">
                    {c.currency}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{name(c.currency)}</span>
                    <span className="block text-xs text-muted-foreground">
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
                      <bdi className="block text-sm font-semibold tabular-nums">
                        1 {c.currency} = {rate(c.rate)}
                      </bdi>
                      {c.change30d !== null && (
                        <span className="inline-flex items-center gap-0.5 text-xs text-muted-foreground">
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

      <SettingCard title={t("catalogueTitle")} description={t("catalogueHint")}>
        <div className="space-y-3">
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("catalogueSearch")}
            aria-label={t("catalogueSearch")}
            className="max-w-sm"
          />
          <ul className="grid max-h-72 grid-cols-2 gap-1 overflow-y-auto sm:grid-cols-3">
            {catalogue.map((currency) => (
              <li
                key={currency.code}
                className="flex items-center justify-between gap-2 rounded-lg border border-border/60 px-2 py-1.5 text-footnote"
              >
                <span className="truncate">
                  <bdi className="font-semibold">{currency.code}</bdi> {currency.name}
                </span>
                <span className="text-caption text-muted-foreground">
                  {currency.decimals} · {currency.kind}
                </span>
              </li>
            ))}
            {custom.map((currency) => (
              <li
                key={currency.code}
                className="flex items-center justify-between gap-2 rounded-lg border border-primary/40 px-2 py-1.5 text-footnote"
              >
                <span className="truncate">
                  <bdi className="font-semibold">{currency.code}</bdi> {currency.name}
                </span>
                <span className="text-caption text-muted-foreground">custom</span>
              </li>
            ))}
          </ul>
          <div className="grid max-w-lg gap-2 sm:grid-cols-4">
            <div>
              <Label htmlFor="custom-code">{t("customCode")}</Label>
              <Input
                id="custom-code"
                value={draft.code}
                onChange={(event) => setDraft({ ...draft, code: event.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="custom-name">{t("customName")}</Label>
              <Input
                id="custom-name"
                value={draft.name}
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="custom-decimals">{t("customDecimals")}</Label>
              <Input
                id="custom-decimals"
                inputMode="numeric"
                value={draft.decimals}
                onChange={(event) => setDraft({ ...draft, decimals: event.target.value })}
              />
            </div>
            <div className="flex items-end">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  const parsed = parseCustomCurrency({
                    code: draft.code,
                    name: draft.name,
                    decimals: Number(draft.decimals),
                  });
                  if (typeof parsed === "string") {
                    setError(parsed);
                    return;
                  }
                  setCustom((current) => [...current, parsed]);
                  setDraft({ code: "", name: "", decimals: "2" });
                  setError("");
                }}
              >
                {t("customAdd")}
              </Button>
            </div>
          </div>
          {error && (
            <p role="alert" className="text-caption text-destructive">
              {error}
            </p>
          )}
          <p className="text-caption text-muted-foreground">{t("baseFixed")}</p>
        </div>
      </SettingCard>
    </>
  );
}
