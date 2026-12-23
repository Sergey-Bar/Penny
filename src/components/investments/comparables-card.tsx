"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { CardShell } from "@/components/home/card-shell";
import { Input } from "@/components/ui/input";
import { shekels } from "@/lib/money";
import { getPropertyComparables, savePropertyComparables } from "@/lib/api";
import type { Locale } from "@/i18n/routing";

export function ComparablesCard() {
  const t = useTranslations("comparables");
  const locale = useLocale() as Locale;
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ["comparables"], queryFn: getPropertyComparables });
  const [source, setSource] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [region, setRegion] = useState("");
  const [date, setDate] = useState("");
  const [price, setPrice] = useState("");
  const [area, setArea] = useState("");
  const range = query.data?.range;
  const rows = (query.data?.comparables ?? []) as Record<string, unknown>[];
  const add = () => {
    const p = Number(price);
    const a = Number(area);
    if (!source.trim() || !sourceUrl.trim() || !region.trim() || !date || !(p > 0) || !(a > 0)) {
      toast.error(t("invalid"));
      return;
    }
    const next = [
      ...rows,
      {
        source: source.trim(),
        official: true,
        sourceUrl: sourceUrl.trim(),
        region: region.trim(),
        date,
        price: p,
        areaSqm: a,
      },
    ];
    void savePropertyComparables(next)
      .then(() => {
        setPrice("");
        setArea("");
        toast.success(t("saved"));
        return qc.invalidateQueries({ queryKey: ["comparables"] });
      })
      .catch((error: unknown) =>
        toast.error(error instanceof Error ? error.message : t("invalid")),
      );
  };
  return (
    <CardShell label={t("title")}>
      <div className="grid gap-3 px-4 pb-4">
        <p className="text-footnote text-muted-foreground">{t("hint")}</p>
        {range ? (
          <p className="text-sm">
            {t("range", {
              region: range.region,
              min: shekels(range.minPricePerSqm, locale),
              median: shekels(range.medianPricePerSqm, locale),
              max: shekels(range.maxPricePerSqm, locale),
              count: range.count,
            })}
          </p>
        ) : (
          <p className="text-footnote text-muted-foreground">{t("empty")}</p>
        )}
        <div className="grid gap-2 sm:grid-cols-3">
          <Input
            value={source}
            onChange={(e) => setSource(e.target.value)}
            placeholder={t("source")}
            aria-label={t("source")}
          />
          <Input
            value={sourceUrl}
            onChange={(e) => setSourceUrl(e.target.value)}
            placeholder={t("sourceUrl")}
            aria-label={t("sourceUrl")}
          />
          <Input
            value={region}
            onChange={(e) => setRegion(e.target.value)}
            placeholder={t("region")}
            aria-label={t("region")}
          />
          <Input
            value={date}
            onChange={(e) => setDate(e.target.value)}
            type="date"
            aria-label={t("date")}
          />
          <Input
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            inputMode="numeric"
            placeholder={t("price")}
            aria-label={t("price")}
          />
          <Input
            value={area}
            onChange={(e) => setArea(e.target.value)}
            inputMode="decimal"
            placeholder={t("area")}
            aria-label={t("area")}
          />
        </div>
        <div>
          <button
            type="button"
            onClick={add}
            className="h-9 rounded-md border border-border px-3 text-sm"
          >
            {t("add")}
          </button>
        </div>
      </div>
    </CardShell>
  );
}
