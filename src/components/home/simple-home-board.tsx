"use client";

import { useLocale, useTranslations } from "next-intl";
import { SlidersHorizontal } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { updateBudget, updateCategoryBudgetMode } from "@/lib/api";
import type { Category } from "@/lib/types";
import {
  CardMenu,
  Expand,
  Head,
  HeatMap,
  Items,
  Meter,
  TrackPicker,
  WeeksList,
  type LineView,
} from "./simple-home-parts";
import {
  buildCategoryLines,
  buildFlowLines,
  filterLines,
  visibleLines,
  type Cashflow,
  type ChartFilter,
  type ChartSort,
} from "./simple-home-lines";

export function SimpleHomeBoard({
  cf,
  trackable,
  catName,
  growth,
  selected,
  onSelect,
  chartSort,
  onChartSort,
  chartDesc,
  onChartDesc,
  chartFilter,
  onChartFilter,
  act,
}: {
  cf: Cashflow;
  trackable: Category[];
  catName: (name: string) => string;
  growth: { total: number; content: React.ReactNode } | null;
  selected: string;
  onSelect: (key: string) => void;
  chartSort: ChartSort;
  onChartSort: (sort: ChartSort) => void;
  chartDesc: boolean;
  onChartDesc: (desc: boolean) => void;
  chartFilter: ChartFilter;
  onChartFilter: (filter: ChartFilter) => void;
  act: (promise: Promise<unknown>) => Promise<void>;
}) {
  const t = useTranslations("home.simple");
  const locale = useLocale();
  const labels = {
    variable: t("variable"),
    spent: t("spent"),
    expected: t("expected"),
    recommended: t("recommended"),
    byWeek: t("byWeek"),
    details: t("details"),
    savingsDeposits: t("savingsDeposits"),
    deposited: t("deposited"),
    fixed: t("fixed"),
    income: t("income"),
    received: t("received"),
    expectedIn: t("expectedIn"),
    incomeFixed: t("incomeFixed"),
    incomeVariable: t("incomeVariable"),
    wealthGrowth: t("wealthGrowth"),
    offCashflow: t("offCashflow"),
    offIncome: t("offIncome"),
    offExpenses: t("offExpenses"),
  };
  const categoryLines = visibleLines(
    buildCategoryLines(cf.tracked, labels, {
      title: catName,
      menu: (c) => (
        <CardMenu
          label={catName(c.name)}
          expected={c.expected}
          onSave={(v) => act(updateBudget(c.id, v))}
          onStop={() =>
            void act(
              updateBudget(c.id, null).then(() => updateCategoryBudgetMode(c.id, "tracking")),
            ).catch(() => {})
          }
        />
      ),
      weeks: (weeks) => <WeeksList weeks={weeks} />,
      items: (items) => <Items items={items} />,
    }),
    { filter: chartFilter, sort: chartSort, desc: chartDesc, locale },
  );
  const flowLines = filterLines(
    buildFlowLines(cf, labels, {
      weeks: (weeks) => <WeeksList weeks={weeks} />,
      items: (items) => <Items items={items} />,
      growth,
    }),
    chartFilter,
  );
  const heatLines = [...categoryLines, ...flowLines];
  const current = heatLines.find((l) => l.key === selected) ?? heatLines[0] ?? null;
  const trackButton = (
    <TrackPicker
      compact
      options={trackable.map((c) => ({
        id: c.id,
        name: catName(c.name),
        on: c.budgetMode === "budgeted",
      }))}
      onChange={(ids, on) => {
        if (on && ids.length === 1) onSelect(`cat-${ids[0]}`);
        void act(
          Promise.all(ids.map((id) => updateCategoryBudgetMode(id, on ? "budgeted" : "tracking"))),
        ).catch(() => {});
      }}
    />
  );
  const panel = (l: LineView, openFirst = false) => (
    <>
      <Head title={l.title}>{l.menu}</Head>
      {!l.noMeter && (
        <Meter
          title={l.title}
          spent={l.spent}
          expected={l.expected}
          spentLabel={l.spentLabel}
          expectedLabel={l.expectedLabel}
          tone={l.tone}
          showLeft={l.showLeft}
        />
      )}
      {l.noMeter && <div className="h-3" />}
      {l.sections.map((s, i) => (
        <Expand
          key={s.label}
          id={`home.${l.key}.${s.label}`}
          label={s.label}
          total={s.total}
          defaultOpen={openFirst && i === 0}
        >
          {s.content}
        </Expand>
      ))}
    </>
  );
  return (
    <div className="mt-2.5 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,23rem)] lg:items-start lg:gap-3">
      <div className="rounded-2xl border border-border/60 bg-card p-2">
        <div className="flex items-center justify-between gap-2 px-0.5 pb-1.5">
          <h2 className="text-footnote font-medium text-muted-foreground">{t("linesTitle")}</h2>
          <div className="flex items-center gap-0.5">
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label={t("filterLabel")}
                className="tap-target grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
              >
                <SlidersHorizontal className="size-4" aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuRadioGroup
                  value={chartFilter}
                  onValueChange={(v) => onChartFilter(v as ChartFilter)}
                >
                  <DropdownMenuRadioItem value="all">{t("filterAll")}</DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="over">{t("filterOver")}</DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="active">{t("filterActive")}</DropdownMenuRadioItem>
                </DropdownMenuRadioGroup>
                <DropdownMenuSeparator />
                <DropdownMenuRadioGroup
                  value={chartSort === "name" ? "name" : chartDesc ? "desc" : "asc"}
                  onValueChange={(v) => {
                    if (v === "name") onChartSort("name");
                    else {
                      onChartSort("amount");
                      onChartDesc(v === "desc");
                    }
                  }}
                >
                  <DropdownMenuRadioItem value="desc">{t("sortAmountDesc")}</DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="asc">{t("sortAmountAsc")}</DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="name">{t("sortName")}</DropdownMenuRadioItem>
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
            {trackButton}
          </div>
        </div>
        {heatLines.length === 0 ? (
          <p className="px-2 py-6 text-center text-footnote text-muted-foreground">
            {t("noLines")}
          </p>
        ) : (
          <HeatMap
            lines={heatLines}
            split={categoryLines.length}
            selected={current?.key ?? ""}
            onSelect={onSelect}
            label={t("linesTitle")}
          />
        )}
      </div>
      {current && (
        <section
          aria-live="polite"
          aria-label={current.title}
          className="mt-2.5 rounded-2xl border border-border/60 bg-card pb-1 lg:sticky lg:top-3 lg:mt-0"
        >
          <div key={current.key}>{panel(current)}</div>
        </section>
      )}
    </div>
  );
}
