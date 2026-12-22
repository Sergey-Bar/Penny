"use client";

import { useTranslations } from "next-intl";
import { AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { MonthNav, MonthStrip } from "@/components/ui/month-nav";
import { BalancePill, Signed, SyncLine, useMoney, type Run } from "./simple-home-parts";
import { CountUp } from "@/hooks/use-count-up";
import { HeroActions } from "./hero-actions";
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
  review,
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
  review: number;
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
    <section className="wallet home-hero shrink-0" data-tour="home">
      <div className="flex justify-center">
        <MonthNav value={month} onChange={onMonthChange} max={max} />
      </div>
      {heroAside && <div className="hero-aside mx-auto">{heroAside}</div>}
      {name && !cardOnly && (
        <p className="mt-5 text-footnote text-muted-foreground">{t("hi", { name })}</p>
      )}
      <h2 className="mt-1 text-sm font-medium text-pretty text-muted-foreground">
        {t(offset === 0 ? "forecastTitle" : "endedTitle", { month: monthName })}
      </h2>
      <p
        className={cn(
          "figure mt-2 leading-none tabular-nums",
          cf.forecast < 0 && "text-status-heads-up",
        )}
        data-money
        data-figure
      >
        <bdi>
          <CountUp value={cf.forecast}>{(n) => <Signed n={n} />}</CountUp>
        </bdi>
      </p>
      {cf.forecast < 0 && (
        <p className="mt-3 flex items-center justify-center gap-1 text-footnote font-medium text-status-heads-up">
          <AlertCircle className="size-4 shrink-0" aria-hidden />
          {t("forecastShort")}
        </p>
      )}
      <div className="mt-2 flex flex-wrap items-center justify-center gap-x-3 text-footnote text-muted-foreground">
        {offset === 0 && <BalancePill bank={cash?.bank ?? null} accounts={cash?.accounts ?? []} />}
        <SyncLine run={run} />
      </div>
      <HeroActions review={review} />
      <div className="mx-auto mt-7 max-w-md">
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
            className="bar-in h-full rounded-full transition-[width] duration-500 ease-out"
            style={{ width: `${spentPct}%`, background: "var(--accent-color)" }}
          />
        </div>
      </div>
      {cardOnly && extra && <div className="mt-5 text-start">{extra}</div>}
      <MonthStrip value={month} onChange={onMonthChange} max={max} />
    </section>
  );
}
