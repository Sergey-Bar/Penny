"use client";

import { useTranslations } from "next-intl";
import { AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { MonthNav, MonthStrip } from "@/components/ui/month-nav";
import { BalancePill, RING, Signed, SyncLine, useMoney, type Run } from "./simple-home-parts";
import type { CashAhead } from "@/lib/cash-ahead";
import type { Cashflow } from "./simple-home-lines";

export function SimpleHomeHero({
  name,
  cardOnly,
  extra,
  heroAside,
  cf,
  offset,
  monthName,
  month,
  max,
  onMonthChange,
  cash,
  run,
}: {
  name?: string | null;
  cardOnly?: boolean;
  extra?: React.ReactNode;
  heroAside?: React.ReactNode;
  cf: Cashflow;
  offset: number;
  monthName: string;
  month: string;
  max: string;
  onMonthChange: (month: string) => void;
  cash: CashAhead | undefined;
  run: Run;
}) {
  const t = useTranslations("home.simple");
  const formatCurrency = useMoney();
  const spentPct =
    cf.totalExpected > 0
      ? Math.min(100, (cf.totalSpent / cf.totalExpected) * 100)
      : cf.totalSpent > 0
        ? 100
        : 0;
  return (
    <section className="wallet shrink-0 overflow-hidden rounded-3xl px-5 pb-4 pt-[22px] shadow-sm min-[600px]:rounded-[28px] min-[600px]:px-[30px] min-[600px]:pb-5 min-[600px]:pt-7">
      <div
        className={cn(
          "lg:items-start",
          cardOnly && extra
            ? "lg:grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-x-12"
            : "",
        )}
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-footnote text-muted-foreground">
            <span className="min-w-0 truncate">
              {name && !cardOnly ? t("hi", { name }) : <SyncLine run={run} />}
            </span>
            <MonthNav value={month} onChange={onMonthChange} max={max} />
          </div>
          {name && !cardOnly && (
            <div className="mt-1 text-footnote text-muted-foreground">
              <SyncLine run={run} />
            </div>
          )}
          <div
            className={cn(
              "lg:items-end",
              !cardOnly && "lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-x-10",
            )}
          >
            <div className="hero-with-aside">
              <div className="min-w-0 flex-1">
                <h2 className="mt-4 text-sm font-medium text-pretty">
                  {t(offset === 0 ? "forecastTitle" : "endedTitle", { month: monthName })}
                </h2>
                {cf.forecast < 0 && (
                  <p className="mt-2 flex items-center gap-1 text-footnote font-medium text-status-heads-up">
                    <AlertCircle className="size-4 shrink-0" aria-hidden />
                    {t("forecastShort")}
                  </p>
                )}
                <p
                  className={`studio-amount figure ${cf.forecast < 0 ? "text-status-heads-up" : ""}`}
                >
                  <Signed n={cf.forecast} />
                </p>
                {offset === 0 && (
                  <BalancePill bank={cash?.bank ?? null} accounts={cash?.accounts ?? []} />
                )}
              </div>
              {heroAside && <div className="hero-aside">{heroAside}</div>}
            </div>
            <div className="mt-5 lg:mt-0 lg:pb-1">
              <div className="flex items-baseline justify-between gap-3 text-footnote">
                <span className="text-muted-foreground">{t("spentSoFar")}</span>
                <span className="tabular-nums">
                  <bdi className="font-semibold">{formatCurrency(cf.totalSpent)}</bdi> /{" "}
                  <bdi className="text-muted-foreground">{formatCurrency(cf.totalExpected)}</bdi>
                </span>
              </div>
              <div
                className="mt-1.5 h-2 overflow-hidden rounded-full bg-[var(--hover)]"
                role="progressbar"
                aria-valuenow={Math.round(spentPct)}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={t("spentSoFar")}
                aria-valuetext={t("meterText", {
                  spent: formatCurrency(cf.totalSpent),
                  expected: formatCurrency(cf.totalExpected),
                })}
              >
                <div
                  className="h-full rounded-full transition-[width] duration-500 ease-out"
                  style={{
                    width: `${spentPct}%`,
                    background: `linear-gradient(90deg, ${RING.spending}, var(--status-heads-up))`,
                  }}
                />
              </div>
            </div>
          </div>
        </div>
        {cardOnly && extra && (
          <div className="mt-5 lg:mt-1 lg:border-s lg:border-border lg:ps-8">{extra}</div>
        )}
      </div>
      <MonthStrip value={month} onChange={onMonthChange} max={max} />
    </section>
  );
}
