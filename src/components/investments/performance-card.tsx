"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";

import { CardShell } from "@/components/home/card-shell";
import { getPerformance } from "@/lib/api";
import { israelToday } from "@/lib/dates";

const pct = (fraction: number | null, digits = 1) =>
  fraction == null || !Number.isFinite(fraction)
    ? "—"
    : `${fraction >= 0 ? "+" : "−"}${Math.abs(fraction * 100).toFixed(digits)}%`;

const RANGES = ["1y", "5y", "all"] as const;

function fromFor(range: (typeof RANGES)[number]): string | undefined {
  if (range === "all") return undefined;
  const years = range === "1y" ? 1 : 5;
  const [year, month, day] = israelToday().split("-");
  return `${Number(year) - years}-${month}-${day}`;
}

export function PerformanceCard() {
  const t = useTranslations("investments");
  const [range, setRange] = useState<(typeof RANGES)[number]>("1y");
  const query = useQuery({
    queryKey: ["performance", range],
    queryFn: () => getPerformance({ from: fromFor(range) }),
  });
  const data = query.data;
  if (!data) return null;
  const benchmarkReturn =
    data.benchmark.length >= 2
      ? data.benchmark[data.benchmark.length - 1].benchmark / data.benchmark[0].benchmark - 1
      : null;
  if (data.points.length < 2) {
    return (
      <CardShell label={t("performanceTitle")}>
        <p className="px-4 pb-4 text-footnote text-muted-foreground">{t("performanceNoData")}</p>
      </CardShell>
    );
  }
  return (
    <CardShell label={t("performanceTitle")}>
      <div className="grid gap-4 px-4 pb-4 sm:grid-cols-3">
        <div className="flex items-center gap-2 sm:col-span-3 print:hidden">
          {RANGES.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={range === option}
              className={`rounded-full border px-3 py-1 text-caption ${
                range === option
                  ? "border-primary bg-selection text-strong"
                  : "border-border text-muted-foreground"
              }`}
              onClick={() => setRange(option)}
            >
              {t(`performanceRange_${option}`)}
            </button>
          ))}
        </div>
        <div>
          <p className="text-caption text-muted-foreground">{t("performanceTwr")}</p>
          <p className="text-title tabular-nums">{pct(data.twr)}</p>
        </div>
        <div>
          <p className="text-caption text-muted-foreground">{t("performanceMwr")}</p>
          <p className="text-title tabular-nums">{pct(data.mwr)}</p>
        </div>
        <div>
          <p className="text-caption text-muted-foreground">{t("performanceDrawdown")}</p>
          <p className="text-title tabular-nums">
            {`${(data.drawdown.maxDrawdown * 100).toFixed(1)}%`}
          </p>
        </div>
        <div className="sm:col-span-3">
          <p className="text-caption text-muted-foreground">
            {t("performanceBenchmark", { symbol: data.benchmarkMeta.symbol })}
          </p>
          {data.benchmarkMeta.available ? (
            <p className="text-title tabular-nums">{pct(benchmarkReturn)}</p>
          ) : (
            <p className="text-footnote text-muted-foreground">
              {data.benchmarkMeta.reason ?? t("performanceBenchmarkMissing")}
            </p>
          )}
        </div>
        <p className="text-caption text-muted-foreground sm:col-span-3">{t("performanceHint")}</p>
      </div>
    </CardShell>
  );
}
