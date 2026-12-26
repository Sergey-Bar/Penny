"use client";

import { useHousehold } from "@/hooks/use-household";
import { ChevronDown } from "lucide-react";
import { CountUp } from "@/hooks/use-count-up";
import { BudgetSidePanel } from "./budget-side-panel";
import { BudgetTable } from "./budget-table";
import {
  useState,
  useCallback,
  useEffect,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { MonthNav, monthKey } from "@/components/ui/month-nav";
import { shekels } from "@/lib/money";
import { QueryState } from "@/components/ui/data-state";
import { getPlan, getSummary, getTransactions, listIntegrations, getBudgetMoves } from "@/lib/api";
import { IncomeSmoothingCard } from "./income-smoothing-card";
import { activeBudgetPeriodOf, budgetPeriodRange, budgetScheduleOf } from "@/lib/finance-period";
import { PageHeader } from "@/components/layout/app-shell";
import { StudioDistribution } from "./studio-distribution";
import { StudioJourney } from "./studio-journey";
import { StudioTransactions } from "./studio-transactions";
import { useStudio } from "@/components/studio-provider";
import { CategoryGrid } from "./category-grid";
import { BudgetFromAverage } from "./budget-from-average";
import { PeriodicCard } from "./periodic-card";
import { AINotConnectedBanner } from "@/components/ai-not-connected-banner";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { CategoryViewMode } from "@/lib/types";
import { VacationPlans } from "@/components/household/vacation-plans";

const VIEW_MODE_KEY = "penny.dashboard.viewMode";

function readViewMode(): CategoryViewMode {
  if (typeof window === "undefined") return "collapsed";
  try {
    const raw = window.localStorage.getItem(VIEW_MODE_KEY);
    if (raw === "expanded" || raw === "collapsed" || raw === "table") return raw;
    return "table";
  } catch {
    return "table";
  }
}

const noSubscribe = () => () => {}; // read once per render; this component's own writes go through state

/** `children` follow the budget once it has loaded, so they never jump when the loading rows give way. */
export function Dashboard({ children }: { children?: ReactNode }) {
  const t = useTranslations("dashboard");
  const tTable = useTranslations("budgetTable");
  const tPanel = useTranslations("budgetPanel");
  const locale = useLocale();
  const [selectedDate, setSelectedDate] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [chosenViewMode, setViewMode] = useState<CategoryViewMode | null>(null);
  const storedViewMode = useSyncExternalStore(
    noSubscribe,
    readViewMode,
    (): CategoryViewMode => "table",
  );
  const viewMode = chosenViewMode ?? storedViewMode;
  const { preferences, save, resolvedStudioTheme } = useStudio();

  const handleViewModeChange = useCallback((mode: CategoryViewMode) => {
    setViewMode(mode);
    try {
      window.localStorage.setItem(VIEW_MODE_KEY, mode);
    } catch {
      // Storage may be unavailable; in-memory state still works.
    }
  }, []);

  // Budgets are kept by the household period (10th-to-9th by default), not the calendar month.
  // Ask for the period explicitly so the category spend and its budget cover the same dates.
  const plan = useQuery({ queryKey: ["plan"], queryFn: getPlan });
  const schedule = budgetScheduleOf(plan.data?.plan);
  const startDay = schedule.anchorDay;
  const periodInitialised = useRef(false);
  useEffect(() => {
    if (periodInitialised.current || !plan.isSuccess) return;
    periodInitialised.current = true;
    const current = activeBudgetPeriodOf(plan.data?.plan, new Date()).period;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initialise the selected period once when the plan arrives
    if (/^\d{4}-\d{2}$/.test(current.key)) setSelectedDate(new Date(`${current.key}-01T12:00:00`));
  }, [plan.isSuccess, plan.data?.plan]);

  const selectedKey = monthKey(selectedDate);
  const cashDay = String(Math.max(1, Math.min(28, startDay))).padStart(2, "0");
  const budgetPeriod =
    schedule.kind === "monthly"
      ? budgetPeriodRange(startDay, `${selectedKey}-${cashDay}`)
      : activeBudgetPeriodOf(plan.data?.plan, new Date()).period;
  const from = budgetPeriod.from;
  const to = budgetPeriod.to;

  // "view as member": spend figures for one household member; budgets stay the household's.
  const { household } = useHousehold();
  const [owner, setOwner] = useState("");
  const tOwner = useTranslations("ownerFilter");
  const summaryQuery = useQuery({
    queryKey: ["summary", from, to, "budget", owner],
    queryFn: () => getSummary({ from, to, basis: "budget", owner: owner || undefined }),
    // Keeps the overview (and its month picker) on screen while the next month loads.
    placeholderData: keepPreviousData,
  });

  const month = budgetPeriod.key;
  const currentBudgetKey = activeBudgetPeriodOf(plan.data?.plan, new Date()).period.key;
  const moves = useQuery({
    queryKey: ["budget-moves", month],
    queryFn: () => getBudgetMoves(month),
  });
  // The budgets in the summary already include base, carry-in and moves; the moves query only
  // lists them for the card's own "moved from" rows and undo.
  const summary = summaryQuery.data;
  const period = useQuery({
    queryKey: ["budget-period", from, to],
    queryFn: () => getTransactions({ from, to, limit: 1 }),
    placeholderData: keepPreviousData,
  });
  const recent = useQuery({
    queryKey: ["transactions", "budget-recent", from, to],
    queryFn: () =>
      getTransactions({ from, to, limit: 5, sort: "date", order: "desc", kind: "all" }),
  });
  const banks = useQuery({ queryKey: ["integrations"], queryFn: listIntegrations });

  // Nothing connected, nothing spent and no budget set: the page says how to begin, with no rows of zeros around it.
  const fresh =
    period.data?.total === 0 &&
    !banks.data?.some((bank) => bank.lastSyncAt) &&
    (summaryQuery.data?.totalBudget ?? 0) === 0;

  const loading = summaryQuery.isPending || period.isPending || banks.isPending;

  return (
    <>
      <div
        className="studio-page"
        // The server cannot know the device's light or dark setting, so this attribute may differ on first render;
        // the theme itself is set on <html> before paint, and nothing styles this copy.
        suppressHydrationWarning
        data-studio-theme={resolvedStudioTheme}
        data-studio-accent={preferences.accent}
        data-studio-density={preferences.density}
        data-studio-layout={preferences.layout}
        data-studio-motion={preferences.motion}
      >
        <PageHeader title={t("pageTitle")} largeTitle={false} />

        <div className="studio-content">
          {summaryQuery.isError || period.isError || banks.isError ? (
            <QueryState
              page
              error
              onRetry={() => {
                void summaryQuery.refetch();
                void period.refetch();
                void banks.refetch();
              }}
            >
              {null}
            </QueryState>
          ) : loading ? (
            <QueryState page loading>
              {null}
            </QueryState>
          ) : (
            <div className="flex w-full min-w-0 flex-col gap-[26px]">
              {/* The month's budget in one pane: what is left is the figure people come for, so it leads, with a bar
                  for how much is used; the budget, spent and any overspending sit under it. */}
              {summary &&
                !fresh &&
                (() => {
                  const lines = summary.categoriesWithData.filter((c) => !c.isParent);
                  const over = lines.reduce(
                    (sum, c) => sum + Math.max(0, c.budget > 0 ? c.spent - c.budget : 0),
                    0,
                  );
                  const spent = lines.reduce((sum, c) => sum + c.spent, 0);
                  const left = summary.totalBudget - spent;
                  const used = summary.totalBudget > 0 ? spent / summary.totalBudget : null;
                  const stat = (key: string, value: number, tone = "") => (
                    <div className="min-w-0">
                      <dt className="text-footnote text-muted-foreground">{t(key)}</dt>
                      <dd className={`text-lg font-semibold tabular-nums ${tone}`}>
                        <bdi data-money>{shekels(Math.round(value), locale)}</bdi>
                      </dd>
                    </div>
                  );
                  return (
                    <section className="home-hero shrink-0">
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        {household.members.length >= 2 && (
                          <label className="hero-pill">
                            <span className="sr-only">{tOwner("filter")}</span>
                            <select
                              value={owner}
                              onChange={(e) => setOwner(e.target.value)}
                              className="max-w-36 border-0! bg-transparent! py-0 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring"
                            >
                              <option value="">{tOwner("everyone")}</option>
                              {household.members.map((m) => (
                                <option key={m.id} value={m.id}>
                                  {m.name}
                                </option>
                              ))}
                              <option value="shared">{tOwner("shared")}</option>
                            </select>
                          </label>
                        )}
                        <MonthNav
                          value={month}
                          max={monthKey(
                            new Date(new Date().getFullYear(), new Date().getMonth() + 1, 1),
                          )}
                          onChange={(m) => setSelectedDate(new Date(`${m}-01T12:00:00`))}
                        />
                        <span className="text-xs text-muted-foreground" dir="ltr">
                          {new Date(`${from}T12:00:00`).toLocaleDateString(locale, {
                            day: "numeric",
                            month: "short",
                          })}{" "}
                          -{" "}
                          {new Date(`${to}T12:00:00`).toLocaleDateString(locale, {
                            day: "numeric",
                            month: "short",
                          })}
                        </span>
                      </div>
                      <p className="mt-6 text-footnote font-medium text-muted-foreground">
                        {t("stripLeft")}
                      </p>
                      <p
                        className={`mt-1 leading-none font-semibold tracking-tight tabular-nums ${left < 0 ? "text-expense" : ""}`}
                        data-money
                        data-figure
                      >
                        <bdi>
                          <CountUp value={left}>{(n) => shekels(Math.round(n), locale)}</CountUp>
                        </bdi>
                      </p>
                      {used != null && (
                        <div className="mx-auto mt-6 max-w-md">
                          <div className="h-3 overflow-hidden rounded-full bg-hover" aria-hidden>
                            <div
                              className={`bar-in h-full rounded-full transition-[width] duration-500 ease-[var(--ease-soft)] ${used > 1 ? "bg-expense" : "bg-[var(--accent-color)]"}`}
                              style={{ width: `${Math.min(100, Math.max(0, used * 100))}%` }}
                            />
                          </div>
                          <p className="mt-2 text-footnote text-muted-foreground tabular-nums">
                            {tTable("used", { pct: Math.round(used * 100) })}
                          </p>
                        </div>
                      )}
                      <dl className="mt-5 flex flex-wrap justify-center gap-x-10 gap-y-3">
                        {stat("stripBudget", summary.totalBudget)}
                        {stat("stripSpent", -spent)}
                        {over > 0 && stat("stripOver", -over, "text-expense")}
                      </dl>
                    </section>
                  );
                })()}
              {period.data?.total === 0 ? (
                <QueryState page period={banks.data?.some((bank) => bank.lastSyncAt)}>
                  {null}
                </QueryState>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <BudgetFromAverage
                      modes={
                        new Map(
                          (summary?.categoriesWithData ?? []).map((c) => [
                            c.categoryId,
                            c.budgetMode,
                          ]),
                        )
                      }
                    />
                    <Tabs
                      value={viewMode}
                      onValueChange={(v) =>
                        handleViewModeChange(v === "expanded" || v === "table" ? v : "collapsed")
                      }
                    >
                      <TabsList>
                        <TabsTrigger value="collapsed">{t("viewModeGrouped")}</TabsTrigger>
                        <TabsTrigger value="expanded">{t("viewModeAll")}</TabsTrigger>
                        <TabsTrigger value="table">{t("viewModeTable")}</TabsTrigger>
                      </TabsList>
                    </Tabs>
                  </div>

                  {viewMode === "table" ? (
                    <BudgetTable
                      categories={summary?.categoriesWithData ?? []}
                      frame={summary?.totalBudget ?? 0}
                      elapsed={summary?.timeElapsedPercent ?? 0}
                    />
                  ) : (
                    <div className="studio-category-section">
                      <CategoryGrid
                        categories={summary?.categoriesWithData ?? []}
                        loading={summaryQuery.isLoading}
                        periodTotal={summary?.periodTotal ?? 0}
                        from={from}
                        to={to}
                        viewMode={viewMode}
                        month={month}
                        moves={moves.data ?? []}
                      />
                    </div>
                  )}
                  {summary && preferences.showChart && (
                    <StudioDistribution
                      categories={summary.categoriesWithData}
                      uncategorized={summary.uncategorized}
                      chart={preferences.chart}
                      onChartChange={(chart) => save({ ...preferences, chart })}
                    />
                  )}
                  {recent.isError ? (
                    <QueryState page error onRetry={() => void recent.refetch()}>
                      {null}
                    </QueryState>
                  ) : recent.isPending ? (
                    <QueryState page loading>
                      {null}
                    </QueryState>
                  ) : (
                    <StudioTransactions
                      transactions={recent.data.transactions}
                      from={from}
                      to={to}
                    />
                  )}
                  {/* The month in detail: what used to be a side column, one tap away. */}
                  {summary && !fresh && (
                    <details className="group rounded-3xl bg-card">
                      <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-3xl px-5 font-semibold hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
                        {tPanel("title")}
                        <ChevronDown
                          className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
                          aria-hidden
                        />
                      </summary>
                      <BudgetSidePanel summary={summary} />
                    </details>
                  )}
                  <VacationPlans compact />
                  {summary && preferences.showJourney && (
                    <StudioJourney data={summary} month={month} />
                  )}
                  {month === currentBudgetKey && <IncomeSmoothingCard />}
                  <PeriodicCard />
                  <AINotConnectedBanner />
                </>
              )}
            </div>
          )}
        </div>
      </div>
      {!loading && children}
    </>
  );
}
