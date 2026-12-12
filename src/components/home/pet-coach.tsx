"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { getCashAhead, getHome, getInsights, getOverview, getResilience } from "@/lib/api";
import { pipGuru, pipInsights, type PipInput, type PipTone } from "@/lib/pip-coach";
import { usePlan } from "@/hooks/use-plan";
import { translateCategoryName } from "@/lib/i18n-data";
import { shekels } from "@/lib/money";

const TONE_DOT: Record<PipTone, string> = {
  act: "bg-destructive",
  watch: "bg-status-heads-up",
  good: "bg-status-on-track",
};

/** The soonest card charge the forecast expects, with its distance in days from today. */
function nextBill(
  forecast: { date: string; total: number }[],
): { amount: number; days: number } | null {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const next = [...forecast]
    .map((b) => ({
      ...b,
      days: Math.round((new Date(`${b.date}T12:00:00`).getTime() - today.getTime()) / 86_400_000),
    }))
    .filter((b) => b.days >= 0 && b.total > 0)
    .sort((a, b) => a.days - b.days)[0];
  return next ? { amount: next.total, days: next.days } : null;
}

/**
 * Pip's read of the month: the resilience score, the single thing worth fixing first, then the numbers behind it.
 * Every line comes from data the rest of the app already loaded, so it never guesses.
 */
export function PipCoach({ onNavigate }: { onNavigate: () => void }) {
  const t = useTranslations("pet.coach");
  const tCat = useTranslations("categoriesSeeded");
  const locale = useLocale();
  const { plan } = usePlan();
  const money = (n: number) => shekels(Math.abs(n), locale);
  // Same query keys as Home, so opening Pip costs no extra round trip once the page has loaded.
  const home = useQuery({ queryKey: ["home"], queryFn: () => getHome() });
  const res = useQuery({ queryKey: ["resilience"], queryFn: getResilience });
  const cash = useQuery({ queryKey: ["cash-ahead"], queryFn: getCashAhead });
  const overview = useQuery({
    queryKey: ["overview", "month", 1],
    queryFn: () => getOverview("month", 1),
  });
  const insights = useQuery({ queryKey: ["insights"], queryFn: getInsights });

  const month = home.data?.thisMonth;
  const o = overview.data;
  const mover = o?.categories.length
    ? [...o.categories].sort(
        (a, b) => Math.abs(b.spent - b.previous) - Math.abs(a.spent - a.previous),
      )[0]
    : null;
  const input: PipInput = {
    month: month
      ? {
          spent: month.spent,
          budget: month.budget,
          elapsed: (month.timeElapsedPercent ?? 50) / 100,
        }
      : null,
    flow: o
      ? {
          income: o.totals.income,
          expenses: o.totals.expenses,
          previousExpenses: o.previous.expenses,
          savingsRate: o.totals.savingsRate,
          uncategorized: o.uncategorized,
        }
      : null,
    mover: mover ? { name: mover.name, spent: mover.spent, previous: mover.previous } : null,
    runway: res.data ? { months: res.data.emergencyMonths, target: plan.emergencyMonths } : null,
    cash: cash.data
      ? {
          safeToSpend: cash.data.safeToSpend,
          billsDue: cash.data.billsDue,
          daysLeft: cash.data.daysLeft,
          bank: cash.data.bank,
        }
      : null,
    debts: insights.data
      ? {
          installments: insights.data.installments.total,
          anomalies: insights.data.anomalies.length,
        }
      : null,
    nextBill: nextBill(insights.data?.forecast ?? []),
    fmt: money,
  };
  const list = pipInsights(input).slice(0, 5);
  const guru = pipGuru(res.data?.weakest, input);

  // A category named in a line is shown in the reader's language, like everywhere else.
  const named = <V extends Record<string, unknown> | undefined>(vars: V): V =>
    vars && typeof vars.name === "string"
      ? { ...vars, name: translateCategoryName(vars.name, tCat) }
      : vars;
  return (
    <section
      aria-label={t("title")}
      className="space-y-2.5 rounded-2xl border border-border/60 bg-card p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{t("title")}</h3>
        {res.data && (
          <span className="rounded-full bg-muted px-2 py-0.5 text-caption font-medium tabular-nums">
            {t("score", { score: res.data.score })} · {t(`band_${res.data.band}`)}
          </span>
        )}
      </div>
      <p className="text-footnote leading-relaxed">{t(guru.key, named(guru.vars))}</p>
      {list.length > 0 && (
        <ul className="space-y-1.5">
          {list.map((x) => (
            <li key={x.key} className="flex items-start gap-2 text-footnote text-muted-foreground">
              <span
                aria-hidden
                className={`mt-1.5 size-1.5 shrink-0 rounded-full ${TONE_DOT[x.tone]}`}
              />
              <span className="min-w-0 flex-1">{t(x.key, named(x.vars))}</span>
            </li>
          ))}
        </ul>
      )}
      <Link
        href="/insights"
        onClick={onNavigate}
        className="inline-flex min-h-9 items-center rounded-full px-2 text-footnote font-medium text-primary hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
      >
        {t("openInsights")}
      </Link>
    </section>
  );
}
