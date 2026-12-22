"use client";

import { addDays, israelToday } from "@/lib/dates";
import { useState } from "react";

import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { InfoTip } from "@/components/ui/info-tip";
import { RotateCw } from "lucide-react";
import { getAssets, getCashflowHealth, getPlan } from "@/lib/api";
import { shekels } from "@/lib/money";
import { Sparkline } from "@/components/ui/sparkline";
import type { StatStripItem } from "@/components/ui/stat-strip";
import { FigureHero } from "@/components/ui/figure-hero";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { usePathname, useSearchParams } from "next/navigation";
import { assetProviderKey } from "@/lib/account-groups";
import {
  buildFutureBreakdowns,
  UNTAXED_ASSET_TYPES,
} from "@/components/investments/future-breakdowns";
import { usePlan } from "@/hooks/use-plan";
import { wantsExplanations } from "@/lib/plan";
import { pagePurposeKey } from "@/lib/orientation";

/** The figure that opens a page, with its loading and error states and the page's "what is this for" note. */
function PageHero({
  title,
  meta,
  label,
  amount,
  value,
  sentence,
  stats,
  loading,
  error,
  onRetry,
  children,
}: {
  title: string;
  /** Above the figure: the period picker. */
  meta?: React.ReactNode;
  label?: React.ReactNode;
  amount?: number;
  value?: React.ReactNode;
  sentence?: React.ReactNode;
  children?: React.ReactNode;
  stats?: StatStripItem[];
  loading?: boolean;
  error?: boolean;
  onRetry?: () => void;
}) {
  const t = useTranslations("pageHero");
  // The page title can be hidden when a hero opens the page, so the page's "what is this for" (i) lives here.
  const tPurpose = useTranslations("purpose");
  const pathname = usePathname();
  const { plan } = usePlan();
  const key = wantsExplanations(plan) ? pagePurposeKey(pathname) : null;
  const purpose = key && tPurpose.has(key) ? tPurpose(key) : null;
  if (error || loading)
    return (
      <section className="home-hero" aria-label={title} aria-busy={loading || undefined}>
        <div className="flex min-h-44 flex-col items-center justify-center gap-4">
          {error ? (
            <>
              <p className="text-sm">{t("error")}</p>
              {onRetry && (
                <Button variant="outline" onClick={onRetry}>
                  <RotateCw className="size-4" aria-hidden />
                  {t("retry")}
                </Button>
              )}
            </>
          ) : (
            <>
              <Skeleton className="h-4 w-32 rounded-full" />
              <Skeleton className="h-14 w-64 max-w-full rounded-2xl" />
              <Skeleton className="h-4 w-48 rounded-full" />
            </>
          )}
        </div>
      </section>
    );
  return (
    <FigureHero
      name={title}
      top={meta}
      label={
        <>
          {label}
          {purpose && <InfoTip text={purpose} className="-my-3" />}
        </>
      }
      amount={amount}
      value={value}
      sentence={sentence}
      stats={stats}
    >
      {children}
    </FigureHero>
  );
}

export function FutureHero() {
  const t = useTranslations("pageHero");
  const ti = useTranslations("investments");
  const tf = useTranslations("futureBreakdowns");
  const tn = useTranslations("nav");
  const locale = useLocale();
  const selectedProvider = useSearchParams().get("provider");
  const q = useQuery({ queryKey: ["assets"], queryFn: getAssets });

  const rawTot = q.data?.totals;
  const scopedAssets = selectedProvider
    ? (q.data?.assets ?? []).filter((a) => assetProviderKey(a) === selectedProvider)
    : (q.data?.assets ?? []);
  const tot =
    selectedProvider && rawTot
      ? (() => {
          let assets = 0,
            liquid = 0,
            liabilities = 0,
            mortgages = 0,
            deferredTax = 0;
          for (const a of scopedAssets) {
            const v = a.valueIls ?? 0;
            if (a.isLiability) {
              liabilities += v;
              if (a.type === "mortgage") mortgages += v;
              continue;
            }
            assets += v;
            if (a.liquid) liquid += v;
            if (a.gainIls != null && a.gainIls > 0 && !UNTAXED_ASSET_TYPES.has(a.type)) {
              deferredTax += a.gainIls * 0.25;
            }
          }
          const netWorth = assets - liabilities - deferredTax;
          return {
            assets,
            liquid,
            liabilities,
            deferredTax,
            netWorth,
            liquidNetWorth: liquid - (liabilities - mortgages) - deferredTax,
          };
        })()
      : rawTot;
  const hist = q.data?.history ?? [];
  const first = hist[0];
  const change = !selectedProvider && tot && hist.length > 1 ? tot.netWorth - first.netWorth : null;
  const since = change != null && (
    <>
      <bdi className="font-semibold tabular-nums">{shekels(change, locale)}</bdi>{" "}
      {ti("sinceFirst", {
        date: new Intl.DateTimeFormat(locale, {
          day: "numeric",
          month: "short",
          year: "numeric",
        }).format(new Date(`${first.date}T12:00:00`)),
      })}
    </>
  );
  const breakdowns = tot
    ? buildFutureBreakdowns({
        assets: scopedAssets,
        totals: tot,
        locale,
        ti: (key) => ti(key as Parameters<typeof ti>[0]),
        tf: tf as unknown as (key: string, values?: Record<string, string | number>) => string,
      })
    : null;
  const fact = (key: string, label: string, v: number, info?: React.ReactNode): StatStripItem => ({
    key,
    label,
    info,
    infoClassName: "w-80 sm:w-96 max-w-sm",
    value: <bdi>{shekels(v, locale)}</bdi>,
  });
  return (
    <PageHero
      title={tn("future")}
      loading={q.isPending}
      error={q.isError}
      onRetry={() => q.refetch()}
      label={t("netWorth")}
      amount={tot?.netWorth}
      stats={
        tot && q.data!.assets.length > 0
          ? [
              fact("assets", ti("totalAssets"), tot.assets, breakdowns?.assetsInfo),
              fact(
                "liabilities",
                ti("totalLiabilities"),
                -tot.liabilities,
                breakdowns?.liabilitiesInfo,
              ),
              fact("tax", ti("deferredTax"), -tot.deferredTax, breakdowns?.deferredTaxInfo),
              fact(
                "liquid",
                ti("liquidNetWorth"),
                tot.liquidNetWorth,
                breakdowns?.liquidNetWorthInfo,
              ),
            ]
          : undefined
      }
      sentence={
        tot &&
        (q.data!.assets.length ? (
          <>
            {t("futureSentence", {
              assets: shekels(tot.assets, locale),
              debts: shekels(tot.liabilities, locale),
            })}
            {since && <> · {since}</>}
          </>
        ) : (
          t("futureEmpty")
        ))
      }
    >
      {tot && q.data!.assets.length > 0 && (
        <>
          {/* 0-1 points: no trend to draw, so the chart is hidden */}
          {!selectedProvider && hist.length > 1 && (
            <Sparkline
              values={hist.map((h) => h.netWorth)}
              color="var(--chart-1)"
              label={`${ti("netWorthTrend")}: ${shekels(first.netWorth, locale)} → ${shekels(tot.netWorth, locale)}`}
              fitToRange
              className="mx-auto mt-5 h-14 w-full max-w-xl"
            />
          )}
        </>
      )}
    </PageHero>
  );
}

type HeroState = { loading: boolean; error: boolean; onRetry: () => void };
const pct = (n: number) => `${Math.round(Math.max(0, Math.min(1, n)) * 100)}%`;

export function PeriodHero({
  totals,
  nav,
  stats,
  ...s
}: HeroState & {
  totals?: { income: number; expenses: number; net: number };
  /** The period pager, shown above the figure. */ nav?: React.ReactNode;
  stats?: StatStripItem[];
}) {
  const t = useTranslations("pageHero");
  const ts = useTranslations("sections");
  return (
    <PageHero
      title={ts("summary")}
      meta={nav}
      stats={stats}
      {...s}
      label={t("periodLabel")}
      amount={totals?.net}
    />
  );
}

export function AheadHero({
  forecast,
  ...s
}: HeroState & { forecast?: { date: string; total: number }[] }) {
  const t = useTranslations("pageHero");
  const ts = useTranslations("sections");
  const [now] = useState(() => Date.now());
  const until = addDays(israelToday(new Date(now)), 30);
  const soon = (forecast ?? []).filter((f) => f.date <= until);
  return (
    <PageHero
      title={ts("ahead")}
      {...s}
      label={t("aheadLabel")}
      amount={soon.reduce((sum, f) => sum + f.total, 0)}
      sentence={soon.length ? t("aheadSentence", { count: soon.length }) : t("aheadEmpty")}
    />
  );
}

export function RecurringHero({
  monthly,
  count,
  ...s
}: HeroState & { monthly: number; count: number }) {
  const t = useTranslations("pageHero");
  const ts = useTranslations("sections");
  const locale = useLocale();
  // Strip: a year of it, how many, and its share of an average month's income.
  const health = useQuery({ queryKey: ["cashflow-health"], queryFn: getCashflowHealth });
  const income = health.data?.avgIncome ?? 0;
  const stats: StatStripItem[] = count
    ? [
        {
          key: "year",
          label: t("recurringYear"),
          value: <bdi>{shekels(monthly * 12, locale)}</bdi>,
        },
        { key: "count", label: t("recurringActive"), value: count },
        ...(income > 0
          ? [{ key: "share", label: t("recurringShare"), value: pct(monthly / income) }]
          : []),
      ]
    : [];
  return (
    <PageHero
      title={ts("recurring")}
      {...s}
      label={t("recurringLabel")}
      amount={monthly}
      stats={stats}
      sentence={count ? t("recurringSentence", { count }) : t("recurringEmpty")}
    />
  );
}

export function FiHero({ savings, target }: { savings: number; target: number }) {
  const t = useTranslations("pageHero");
  const ts = useTranslations("sections");
  const locale = useLocale();
  const ok = target > 0 && Number.isFinite(target);
  return (
    <PageHero
      title={ts("fi")}
      label={t("fiLabel")}
      value={ok ? pct(savings / target) : "—"}
      sentence={
        ok && t("fiSentence", { amount: shekels(savings, locale), target: shekels(target, locale) })
      }
    />
  );
}

export function GoalsHero() {
  const t = useTranslations("pageHero");
  const ts = useTranslations("sections");
  const locale = useLocale();
  const q = useQuery({ queryKey: ["plan"], queryFn: getPlan });
  const goals = q.data?.goals ?? [];
  const saved = goals.reduce((sum, g) => sum + g.savedAmount, 0);
  const target = goals.reduce((sum, g) => sum + g.targetAmount, 0);
  return (
    <PageHero
      title={ts("goals")}
      loading={q.isPending}
      error={q.isError}
      onRetry={() => q.refetch()}
      label={t("goalsLabel")}
      value={target > 0 ? pct(saved / target) : "—"}
      sentence={
        goals.length
          ? t("goalsSentence", {
              saved: shekels(saved, locale),
              target: shekels(target, locale),
              count: goals.length,
            })
          : t("goalsEmpty")
      }
    />
  );
}

export function LifeHero({
  stage,
  done,
  total,
  ...s
}: HeroState & { stage?: string; done: number; total: number }) {
  const t = useTranslations("pageHero");
  const ts = useTranslations("sections");
  return (
    <PageHero
      title={ts("life")}
      {...s}
      label={t("lifeLabel")}
      value={stage ?? "—"}
      sentence={stage ? t("lifeSentence", { done, total }) : t("lifeEmpty")}
    />
  );
}
