"use client";

import { usePlan } from "@/hooks/use-plan";
import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { getFi } from "@/lib/api";
import { fmt, shekels } from "@/lib/money";
import { useGentle } from "@/hooks/use-gentle";
import { fiNumber, fiOdds, yearsToTarget, yearsToTargetWithEvents } from "@/lib/fi";
import { RotateCw } from "lucide-react";
import { CardShell } from "@/components/home/card-shell";
import { IconButton } from "@/components/ui/icon-button";
import { FiHero } from "@/components/ui/page-hero";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import type { FiPayload } from "@/lib/types";
import { FiExtras, PlanSettingsButton } from "./fi-extras";
import { LifetimeCard } from "./lifetime-card";
import { TABS, useStored, useTab, type Tab } from "./fi-hooks";
import { Field, Stat } from "./fi-shared";
import { LifeEvents } from "./fi-life-events";
import { AggressiveSaving, Bridge, FireVariants, Inflation } from "./fi-cards";
import { Calculators } from "./fi-calculators";
import { CarCalculator } from "./fi-tools";

const RATES = [0.04, 0.035, 0.03];

export function FiView() {
  const t = useTranslations("fi");
  const query = useQuery({ queryKey: ["fi"], queryFn: getFi });
  if (query.isError) {
    return (
      <CardShell>
        <p className="text-footnote text-muted-foreground">{t("loadFailed")}</p>
        <IconButton
          label={t("retry")}
          variant="outline"
          className="mt-3 self-start"
          onClick={() => query.refetch()}
        >
          <RotateCw className="size-4" aria-hidden />
        </IconButton>
      </CardShell>
    );
  }
  if (!query.data) {
    return (
      <div className="grid gap-4 md:grid-cols-3">
        <Skeleton className="h-64 rounded-2xl md:col-span-2" />
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    );
  }
  return <Body data={query.data} />;
}

interface Plan {
  spend: string;
  income: string;
  savings: string;
  returnPct: string;
  rate: number;
}

function Body({ data }: { data: FiPayload }) {
  const { plan: saved, update } = usePlan();
  const simple = saved.simpleMode;
  const gentle = useGentle();
  const t = useTranslations("fi");
  const tt = useTranslations("tools");
  const thisYear = new Date().getFullYear();
  const locale = useLocale();
  // Empty fields fall back to the figures from your own data.
  const [plan, setPlan] = useStored<Plan>("fi-plan", {
    spend: "",
    income: "",
    savings: "",
    returnPct: "5",
    rate: 0.04,
  });
  const set = (k: keyof Plan, v: string | number) => setPlan({ ...plan, [k]: v });
  const num = (s: string, fallback: number) =>
    s.trim() === "" || !Number.isFinite(Number(s)) ? fallback : Number(s);

  const spend = num(plan.spend, Math.round(data.monthlyExpenses));
  const income = num(plan.income, Math.round(data.monthlyIncome));
  const savings = num(plan.savings, Math.round(Math.max(0, data.liquidNetWorth)));
  const annualReturn = num(plan.returnPct, 5) / 100;
  const target = fiNumber(spend * 12, plan.rate);
  const monthlySaving = income - spend;
  const plainYears = yearsToTarget(savings, Math.max(0, monthlySaving), annualReturn, target);
  const events = saved.events;
  const years = events.length
    ? yearsToTargetWithEvents(
        savings,
        Math.max(0, monthlySaving),
        annualReturn,
        target,
        events,
        thisYear,
      )
    : plainYears;
  const age = saved.birthYear ? thisYear - saved.birthYear : null;
  const horizon = age != null ? Math.max(1, saved.retirementAge - age) : 20;
  // React Compiler memoizes this; the seeded run is deterministic anyway.
  const odds = Number.isFinite(target)
    ? fiOdds(savings, Math.max(0, monthlySaving), annualReturn, target, horizon, events, thisYear)
    : null;
  const progress =
    target > 0 && Number.isFinite(target) ? Math.min(1, Math.max(0, savings / target)) : 0;
  const savingsRate = income > 0 ? monthlySaving / income : null;

  // Gentle mode keeps the years and odds one tap away instead of as the headline.
  const heroNumbers = (
    <>
      <p className="figure text-[3.5rem] leading-none">
        {years == null
          ? t("never")
          : years === 0
            ? t("already")
            : t("years", { years: fmt(years, locale, 1) })}
      </p>
      <p className="mt-3 text-footnote text-muted-foreground">
        {years == null
          ? t("neverHint")
          : t("heroHint", {
              target: shekels(target, locale),
              rate: Math.round(plan.rate * 1000) / 10,
            })}
      </p>
      {odds && (
        <p className="mt-2 text-footnote tabular-nums">
          {age != null
            ? tt("oddsByAge", { age: saved.retirementAge, pct: Math.round(odds.probability * 100) })
            : tt("oddsInYears", { years: horizon, pct: Math.round(odds.probability * 100) })}{" "}
          {odds.p10 != null && odds.p90 != null && (
            <span className="text-muted-foreground">
              {tt("oddsRange", { good: fmt(odds.p10, locale, 0), bad: fmt(odds.p90, locale, 0) })}
            </span>
          )}
        </p>
      )}
    </>
  );

  const [tab, setTab] = useTab();
  const fiTab = (
    <>
      <CardShell wallet label={t("heroLabel")} className="lg:col-span-2">
        {gentle ? (
          <>
            <p className="text-2xl font-semibold leading-relaxed text-pretty">{t("gentleHero")}</p>
            <details className="mt-3 text-footnote">
              <summary className="min-h-11 w-fit cursor-pointer content-center font-medium text-muted-foreground">
                {t("gentleMore")}
              </summary>
              {heroNumbers}
            </details>
          </>
        ) : (
          heroNumbers
        )}
        <div className="mt-8">
          <div
            className="h-1.5 overflow-hidden rounded-full bg-muted"
            role="meter"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress * 100)}
            aria-label={t("progressLabel")}
          >
            <div
              className="h-full rounded-full bg-foreground"
              style={{ width: `${progress * 100}%` }}
            />
          </div>
          <div className="mt-2 flex justify-between text-caption text-muted-foreground tabular-nums">
            <span>
              {t("youHave", { amount: shekels(savings, locale), pct: Math.round(progress * 100) })}
            </span>
            <span>{shekels(target, locale)}</span>
          </div>
        </div>
        <dl className="mt-8 grid grid-cols-3 gap-4 sm:gap-6">
          <Stat
            label={t("savingsRate")}
            value={savingsRate == null ? "—" : `${Math.round(savingsRate * 100)}%`}
            ltr
          />
          <Stat
            label={t("yearsOfLiving")}
            value={spend > 0 ? fmt(savings / (spend * 12), locale, 1) : "—"}
            hint={t("yearsOfLivingHint")}
          />
          <Stat
            label={t("safeWithdrawal")}
            value={shekels((savings * plan.rate) / 12, locale)}
            hint={t("safeWithdrawalHint")}
          />
        </dl>
      </CardShell>

      <CardShell label={t("assumptions")}>
        <form className="space-y-4" onSubmit={(e) => e.preventDefault()}>
          <Field
            id="fi-spend"
            label={t("monthlySpend")}
            value={plan.spend}
            placeholder={fmt(data.monthlyExpenses, locale)}
            onChange={(v) => set("spend", v)}
          />
          <Field
            id="fi-income"
            label={t("monthlyIncome")}
            value={plan.income}
            placeholder={fmt(data.monthlyIncome, locale)}
            onChange={(v) => set("income", v)}
          />
          <Field
            id="fi-savings"
            label={t("invested")}
            value={plan.savings}
            placeholder={fmt(Math.max(0, data.liquidNetWorth), locale)}
            onChange={(v) => set("savings", v)}
          />
          <Field
            id="fi-return"
            label={t("expectedReturn")}
            value={plan.returnPct}
            onChange={(v) => set("returnPct", v)}
            suffix="%"
          />
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">{t("withdrawalRate")}</legend>
            <Segmented
              label={t("withdrawalRate")}
              value={plan.rate}
              options={RATES.map((r) => ({ value: r, label: `${Math.round(r * 1000) / 10}%` }))}
              onChange={(r) => set("rate", r)}
            />
          </fieldset>
          <p className="text-caption text-pretty text-muted-foreground">
            {t("dataNote", { months: data.monthsOfData })}
            {!data.hasAssets && <> {t("noAssetsNote")}</>}
          </p>
        </form>
      </CardShell>

      <LifeEvents
        events={events}
        plainYears={plainYears}
        years={years}
        onSave={(e) => update({ events: e })}
      />
      <FireVariants
        spend={spend}
        savings={savings}
        monthlySaving={monthlySaving}
        annualReturn={annualReturn}
        rate={plan.rate}
        yearsToRetirement={age != null ? Math.max(0, saved.retirementAge - age) : null}
      />
      <FiExtras data={data} tab="fi" />
      {!simple && (
        <div className="grid gap-4 lg:col-span-3 lg:grid-cols-2">
          <AggressiveSaving
            spend={spend}
            income={income}
            savings={savings}
            annualReturn={annualReturn}
            rate={plan.rate}
          />
          <Inflation data={data.inflation} />
          <Bridge
            age={age}
            years={years}
            spend={spend}
            income={income}
            savings={savings}
            annualReturn={annualReturn}
            rate={plan.rate}
          />
        </div>
      )}
    </>
  );

  return (
    <div className="space-y-4">
      {/* The FI tab opens with its own purple card; the others get the progress summary. */}
      {tab !== "fi" && <FiHero savings={savings} target={target} />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented<Tab>
          label={t("tabsLabel")}
          value={tab}
          onChange={setTab}
          options={TABS.map((k) => ({ value: k, label: t(`tab_${k}`) }))}
        />
        <PlanSettingsButton />
      </div>
      <LifetimeCard data={data} />
      <div className="grid items-start gap-4 lg:grid-cols-3">
        {tab === "fi" && fiTab}
        {tab === "safety" && <FiExtras data={data} tab="safety" />}
        {tab === "tools" &&
          (simple ? (
            <CardShell className="lg:col-span-3">
              <p className="text-footnote text-muted-foreground">{t("toolsSimple")}</p>
            </CardShell>
          ) : (
            <>
              <Calculators returnPct={annualReturn} />
              <CarCalculator rate={plan.rate} />
            </>
          ))}
      </div>
    </div>
  );
}
