"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { MonthNav, monthKey, shiftMonth } from "@/components/ui/month-nav";
import { translateCategoryName } from "@/lib/i18n-data";
import {
  getAssets,
  getBudgets,
  getCashAhead,
  getCategories,
  getHome,
  getOverview,
} from "@/lib/api";
import { usePlan } from "@/hooks/use-plan";
import { wealthGroups, type WealthGroup } from "@/lib/wealth-growth";
import { buildCashflow } from "@/lib/simple-cashflow";
import { activeBudgetPeriodOf } from "@/lib/finance-period";
import { Card, getAllTransactions, Signed, useMoney, type Run } from "./simple-home-parts";
import { SimpleHomeHero } from "./simple-home-hero";
import { SimpleHomeBoard } from "./simple-home-board";
import { FreshHome } from "./simple-home-empty";
import { RecentTransactionsCard } from "./recent-transactions-card";
import type { ChartFilter, ChartSort } from "./simple-home-lines";

/**
 * Simple mode: one scrolling page, one card per cash-flow line, newest month first.
 * Order: month bar, end-of-month forecast, variable spending by week, each tracked category,
 * savings deposits, fixed costs, total, income (with savings growth), off-cash-flow.
 */
/** `cardOnly`: just this month's forecast card , for Advanced mode's Home. */
export function SimpleHome({
  name,
  cardOnly,
  extra,
  heroAside,
  initialFresh = false,
}: {
  name?: string | null;
  cardOnly?: boolean;
  /** Shown under the bank balance (Advanced mode puts its next step here). */ extra?: React.ReactNode;
  /** Beside the forecast figure, at the end side (visual left in Hebrew); shrinks on phones. */ heroAside?: React.ReactNode;
  /** The server already knows this workspace has no financial data, so the first paint is final. */
  initialFresh?: boolean;
}) {
  const formatCurrency = useMoney();
  const t = useTranslations("home.simple");
  const locale = useLocale();
  const [offset, setOffset] = useState(0);
  // Desktop: which line the detail panel shows, and how the chart is ordered and narrowed.
  const [selected, setSelected] = useState("variable");
  const [chartSort, setChartSort] = useState<ChartSort>("amount");
  const [chartDesc, setChartDesc] = useState(true);
  const [chartFilter, setChartFilter] = useState<ChartFilter>("all");

  const queryClient = useQueryClient();
  const tCat = useTranslations("categoriesSeeded");
  const catName = (n: string) => translateCategoryName(n, tCat);
  // One month start for the whole app: the plan's, which the overview API also uses.
  const { plan, loaded: planLoaded, failed: planFailed } = usePlan();
  const activePeriod = activeBudgetPeriodOf(plan, new Date(), -offset).period;
  const first = new Date(`${activePeriod.from}T12:00:00`);
  const last = new Date(`${activePeriod.to}T12:00:00`);
  const iso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  // Named after the month most of the range falls in.
  const monthName = new Date(
    first.getFullYear(),
    first.getMonth(),
    first.getDate() + 14,
  ).toLocaleDateString(locale, { month: "long", year: "numeric" });
  // The month picker speaks "YYYY-MM"; this page counts months back from the current one.
  const month = monthKey(new Date(first.getFullYear(), first.getMonth(), first.getDate() + 14));
  const thisMonth = shiftMonth(month, offset);
  const goMonth = (m: string) => {
    const [y, mo] = m.split("-").map(Number),
      [cy, cm] = thisMonth.split("-").map(Number);
    setOffset(Math.max(0, (cy - y) * 12 + cm - mo));
  };

  const previousPeriod = activeBudgetPeriodOf(plan, new Date(), -(offset + 1)).period;
  const txns = useQuery({
    queryKey: ["simple-txns", iso(first), iso(last)],
    queryFn: () => getAllTransactions(iso(first), iso(last)),
    // Wait for the plan, so the range never jumps from the 1st to the start day mid-load.
    enabled: planLoaded || planFailed,
  });
  const prevTxns = useQuery({
    queryKey: ["simple-txns", previousPeriod.from, previousPeriod.to],
    queryFn: () => getAllTransactions(previousPeriod.from, previousPeriod.to),
    enabled: planLoaded || planFailed,
  });
  // The whole previous month is the baseline for "expected" (the API's own `previous` stops at today's day).
  const overview = useQuery({
    queryKey: ["overview", "month", offset + 1],
    queryFn: () => getOverview("month", offset + 1),
  });
  const cats = useQuery({ queryKey: ["categories"], queryFn: () => getCategories() });
  const budgets = useQuery({ queryKey: ["budgets"], queryFn: getBudgets });
  const assets = useQuery({ queryKey: ["assets"], queryFn: getAssets, enabled: offset === 0 });
  const cash = useQuery({ queryKey: ["cash-ahead"], queryFn: getCashAhead, enabled: offset === 0 });
  // Freshness from the per-bank health Home already loads: the newest sync, or a failure if any bank failed.
  const homeQuery = useQuery({ queryKey: ["home"], queryFn: () => getHome() });
  const banks = homeQuery.data?.bankHealth ?? [];
  const lastAt =
    banks
      .map((b) => b.lastSyncAt)
      .filter((d): d is string => !!d)
      .sort((a, b) => a.localeCompare(b))
      .at(-1) ?? null;
  const run: Run = banks.some((b) => b.status === "error")
    ? { failed: true, at: lastAt }
    : lastAt
      ? { failed: false, at: lastAt }
      : null;
  const refresh = () => {
    for (const key of ["budgets", "categories", "home", "overview", "simple-txns", "cash-ahead"])
      void queryClient.invalidateQueries({ queryKey: [key] });
  };
  const act = (p: Promise<unknown>) =>
    p.then(refresh, (e: unknown) => {
      toast.error(t("saveFailed"));
      throw e;
    });
  const queries = [txns, overview, cats, budgets];
  const failed = queries.some((q) => q.isError);
  const retry = () => {
    for (const q of queries) if (q.isError) void q.refetch();
  };

  const ready = txns.data && overview.data && cats.data && budgets.data;
  const cf = ready
    ? buildCashflow(
        txns.data!,
        cats.data!,
        budgets.data!,
        overview.data!,
        { from: first, to: last },
        new Date(),
        prevTxns.data ?? [],
      )
    : null;
  // Anything that isn't a fixed bill or savings can be tracked (variable and unplanned alike); parents roll up their children.
  // Only top-level categories can be tracked: sub-category spending rolls into its parent, so the list stays short.
  const trackable = (cats.data ?? []).filter(
    (c) =>
      c.kind === "expense" &&
      c.costType !== "fixed" &&
      c.needType !== "saving" &&
      c.parentId == null,
  );
  const groups = assets.data ? wealthGroups(assets.data.assets) : null;
  const wealth = groups
    ? (Object.keys(groups) as WealthGroup[]).filter((g) => groups[g].value > 0)
    : [];

  // A new household has nothing to show yet: one card that says how to begin, instead of a page of zeros.
  if (initialFresh) return <FreshHome cardOnly={cardOnly} extra={extra} />;
  const fresh =
    offset === 0 &&
    homeQuery.isSuccess &&
    !banks.some((b) => b.lastSyncAt) &&
    Array.isArray(txns.data) &&
    txns.data.length === 0 &&
    wealth.length === 0;
  if (fresh) return <FreshHome cardOnly={cardOnly} extra={extra} />;

  return (
    <div className={cardOnly ? "" : "w-full"}>
      {failed ? (
        <Card>
          <div role="alert" className="flex flex-col items-start gap-3 p-5 sm:p-6">
            <p className="text-headline font-semibold">{t("loadFailed")}</p>
            <button
              type="button"
              onClick={retry}
              className="min-h-11 rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground"
            >
              {t("tryAgain")}
            </button>
          </div>
        </Card>
      ) : !cf ? (
        <div className="wallet h-64 rounded-3xl px-5 pt-[22px] min-[600px]:rounded-[28px] min-[600px]:px-[30px] min-[600px]:pt-7">
          <div className="flex justify-end">
            <MonthNav value={month} onChange={goMonth} max={thisMonth} />
          </div>
          <div role="status" className="mt-6 h-24 animate-pulse rounded-2xl bg-[var(--hover)]">
            <span className="sr-only">{t("loading")}</span>
          </div>
        </div>
      ) : (
        (() => {
          const growth =
            offset === 0 && wealth.length > 0
              ? {
                  total: wealth.reduce((sum, g) => sum + groups![g].growth, 0),
                  content: (
                    <>
                      <ul className="divide-y divide-border text-sm">
                        {wealth.map((g) => (
                          <li key={g} className="flex items-center justify-between py-2.5">
                            <span>
                              {t(g)}
                              <span className="block text-xs text-muted-foreground">
                                {t("worth", { value: formatCurrency(groups![g].value) })}
                              </span>
                            </span>
                            <span className="font-medium tabular-nums text-status-on-track">
                              {groups![g].estimated ? <Signed n={groups![g].growth} /> : "—"}
                            </span>
                          </li>
                        ))}
                      </ul>
                      <p className="pb-2 text-xs text-muted-foreground">{t("estimateNote")}</p>
                    </>
                  ),
                }
              : null;
          const hero = (
            <SimpleHomeHero
              name={name}
              cardOnly={cardOnly}
              extra={extra}
              heroAside={heroAside}
              cf={cf}
              offset={offset}
              monthName={monthName}
              month={month}
              max={thisMonth}
              onMonthChange={goMonth}
              cash={cash.data}
              run={run}
              review={homeQuery.data?.needsAttention?.flagged ?? 0}
            />
          );
          if (cardOnly) return <div className="mb-6 md:mb-8">{hero}</div>;

          return (
            <>
              {hero}
              {offset === 0 && homeQuery.data?.recentTransactions && (
                <div className="mt-4">
                  <RecentTransactionsCard items={homeQuery.data.recentTransactions} />
                </div>
              )}
              <SimpleHomeBoard
                cf={cf}
                trackable={trackable}
                catName={catName}
                growth={growth}
                selected={selected}
                onSelect={setSelected}
                chartSort={chartSort}
                onChartSort={setChartSort}
                chartDesc={chartDesc}
                onChartDesc={setChartDesc}
                chartFilter={chartFilter}
                onChartFilter={setChartFilter}
                act={act}
              />
            </>
          );
        })()
      )}
    </div>
  );
}
