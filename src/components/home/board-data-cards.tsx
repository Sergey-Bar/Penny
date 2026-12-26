"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Bar, ComposedChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import { CategoryIcon } from "@/components/ui/category-icon";
import { MerchantMark } from "@/components/transactions/merchant-mark";
import { merchantMark } from "@/lib/merchant-mark";
import { motionReduced } from "@/lib/a11y-prefs";
import { CHART_PALETTE } from "@/lib/chart-palettes";
import { Sparkline } from "@/components/ui/sparkline";
import { formatMoney, shekels } from "@/lib/money";
import { localCalendarDate } from "@/lib/formatters";
import { Delta, Tile, useCategoryName, useMoney } from "./board-tile";
import { CardError } from "./card-shell";
import type { HomePayload } from "@/lib/types";

const PALETTE = CHART_PALETTE;

export function LatestTransactions({ data }: { data: HomePayload }) {
  const cat = useCategoryName();
  const t = useTranslations("board");
  const locale = useLocale();
  const rows = (data.recentTransactions ?? []).slice(0, 6);
  // sign: "always" puts the plus inside the bidi isolate, so it stays on the number's left in Hebrew.
  const fmt = (n: number, cur: string | null, sign: "auto" | "always") =>
    formatMoney(n, { locale, currency: cur || "ILS", digits: 2, sign });
  return (
    <Tile title={t("latest")} href="/transactions">
      {rows.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">{t("noTransactions")}</p>
      ) : (
        <ul className="-mx-2 flex flex-col">
          {rows.map((r) => (
            <li key={r.id}>
              <Link
                href={`/transactions?search=${encodeURIComponent(r.description)}&month=${r.date.slice(0, 7)}`}
                className="flex min-h-14 items-center gap-3.5 rounded-2xl px-2 py-2 hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring"
              >
                {/* A known merchant shows its real logo (bundled, never fetched); anything else its category's icon. */}
                {merchantMark(r.description).logo ? (
                  <MerchantMark name={r.description} size={44} />
                ) : (
                  <CategoryIcon
                    icon={r.categoryIcon}
                    color={r.categoryColor ?? "var(--muted-foreground)"}
                    size="lg"
                  />
                )}
                <span className="min-w-0 flex-1">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-footnote font-medium" title={r.description}>
                      {r.description}
                    </span>
                  </span>
                  <span className="hidden truncate text-footnote text-muted-foreground @xs:block">
                    {r.categoryName ? cat(r.categoryName) : t("uncategorized")}
                    {" · "}
                    {new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" }).format(
                      localCalendarDate(r.date),
                    )}
                  </span>
                </span>
                {/* Spending is plain; only money coming in takes a colour (and its plus sign). */}
                <bdi
                  data-money
                  className={`shrink-0 whitespace-nowrap text-footnote font-medium tabular-nums ${r.kind === "income" ? "text-status-on-track" : ""}`}
                >
                  {fmt(
                    r.kind === "expense" ? -Math.abs(r.chargedAmount) : r.chargedAmount,
                    r.chargedCurrency,
                    r.kind === "income" ? "always" : "auto",
                  )}
                </bdi>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Tile>
  );
}

export function CashFlow({ data }: { data: HomePayload }) {
  const locale = useLocale();
  const t = useTranslations("board");
  const money = useMoney();
  const flow = data.cashFlow;
  const trend = data.historicalTrend ?? [];
  if (!flow) return <CardError label={t("cashFlow")} />;
  const saved = flow.income > 0 ? Math.round((flow.net / flow.income) * 100) : null;
  // Spending so far against the same days of last month, not against all of last month.
  const delta = data.thisMonth?.deltaVsLastMonth ?? null;
  return (
    <Tile title={t("cashFlow")} href="/overview?tab=period">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p
            className={`text-[1.75rem] leading-tight font-semibold tracking-tight tabular-nums ${flow.net >= 0 ? "text-status-on-track" : "text-expense"}`}
            data-money
          >
            <bdi>{shekels(Math.round(flow.net), locale, "always")}</bdi>
          </p>
          <p className="text-footnote text-muted-foreground">{t("thisMonth")}</p>
        </div>
        {delta != null ? <Delta value={-delta} suffix={t("vsPrevious")} /> : null}
      </div>
      <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-footnote text-muted-foreground">
        {[
          [t("income"), money(flow.income)],
          [t("expenses"), money(flow.expenses)],
          [t("saved"), saved === null ? "—" : `${saved}%`],
        ].map(([k, v]) => (
          <div key={k} className="flex items-baseline gap-1.5">
            <dt>{k}</dt>
            <dd className="font-medium text-foreground tabular-nums">
              <bdi data-money>{v}</bdi>
            </dd>
          </div>
        ))}
      </dl>
      {trend.length > 1 && (
        <>
          <p className="mt-5 text-footnote text-muted-foreground">{t("previousMonths")}</p>
          <div className="mt-1 h-28" dir="ltr" role="img" aria-label={t("spendTrend")}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={trend.slice(-6).map((m) => ({
                  ...m,
                  label: new Intl.DateTimeFormat(locale, { month: "short" }).format(
                    new Date(`${m.month.slice(0, 7)}-01T12:00:00`),
                  ),
                }))}
                margin={{ top: 4, right: 4, bottom: 0, left: 4 }}
              >
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(v) => money(Number(v))}
                  contentStyle={{
                    background: "var(--popover)",
                    border: "1px solid var(--border)",
                    borderRadius: 10,
                    color: "var(--foreground)",
                  }}
                  cursor={{ fill: "var(--hover)" }}
                />
                <Bar
                  isAnimationActive={!motionReduced()}
                  dataKey="total"
                  name={t("expenses")}
                  radius={[7, 7, 7, 7]}
                  maxBarSize={14}
                  fill="var(--accent-color)"
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </>
      )}
    </Tile>
  );
}

export function ExpensesStructure({ data }: { data: HomePayload }) {
  const cat = useCategoryName();
  const t = useTranslations("board");
  const money = useMoney();
  const rows = (data.categorySnapshot ?? [])
    .filter((c) => c.spent > 0)
    .sort((a, b) => b.spent - a.spent);
  const total = rows.reduce((s, c) => s + c.spent, 0);
  return (
    <Tile title={t("structure")} href="/budget">
      {rows.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">{t("noSpend")}</p>
      ) : (
        <>
          <div className="relative mx-auto h-48 w-48">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={rows.map((c, i) => ({
                    ...c,
                    name: cat(c.name),
                    fill: c.color || PALETTE[i % PALETTE.length],
                  }))}
                  dataKey="spent"
                  nameKey="name"
                  innerRadius="66%"
                  outerRadius="100%"
                  paddingAngle={2}
                  stroke="none"
                  isAnimationActive={false}
                />
                <Tooltip
                  formatter={(v) => money(Number(v))}
                  contentStyle={{
                    background: "var(--popover)",
                    border: "1px solid var(--border)",
                    borderRadius: 10,
                    color: "var(--foreground)",
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
              <span className="text-xs text-muted-foreground">{t("total")}</span>
              <bdi data-money className="text-lg font-semibold tabular-nums">
                {money(total)}
              </bdi>
            </div>
          </div>
          <ul className="mt-4 grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
            {rows.slice(0, 6).map((c, i) => (
              <li key={c.categoryId} className="flex min-w-0 items-center gap-1.5">
                <span
                  className="size-2 shrink-0 rounded-full"
                  style={{ background: c.color || PALETTE[i % PALETTE.length] }}
                  aria-hidden
                />
                <span className="truncate" title={cat(c.name)}>
                  {cat(c.name)}
                </span>
                <span className="ms-auto tabular-nums text-muted-foreground">
                  {Math.round((c.spent / total) * 100)}%
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Tile>
  );
}

export function CategoriesWatchlist({ data }: { data: HomePayload }) {
  const cat = useCategoryName();
  const t = useTranslations("board");
  const money = useMoney();
  const rows = (data.categories ?? []).slice(0, 6);
  return (
    <Tile title={t("watchlist")} href="/budget" className="@container lg:col-span-2">
      {rows.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">{t("noSpend")}</p>
      ) : (
        <ul className="-mx-2 grid gap-x-6 @2xl:grid-cols-2">
          {rows.map((c) => (
            <li key={c.categoryId}>
              <Link
                href={`/transactions?category=${c.categoryId}`}
                className="flex min-h-11 items-center gap-3 rounded-lg px-2 hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
              >
                <span
                  className="size-3 shrink-0 rounded-full"
                  style={{ background: c.color }}
                  aria-hidden
                />
                <span className="min-w-0 flex-1 truncate text-sm" title={cat(c.name)}>
                  {cat(c.name)}
                </span>
                <Sparkline
                  values={c.trend}
                  color={c.color}
                  label={t("trendOf", { name: cat(c.name) })}
                  className="h-6 w-16"
                />
                <bdi
                  data-money
                  className="w-24 text-end text-sm font-semibold tabular-nums text-expense"
                >
                  {money(-c.spent)}
                </bdi>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Tile>
  );
}

/** This month's spending against the budget, with the month's pace marked on the bar. */
export function BudgetTile({ data }: { data: HomePayload }) {
  const t = useTranslations("board");
  const locale = useLocale();
  const m = data.thisMonth;
  if (!m) return null;
  const used = m.budget > 0 ? m.spent / m.budget : null;
  const over = used != null && used > 1;
  return (
    <Tile title={t("budgetTile")} href="/budget">
      {used != null ? (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          {/* How much of the budget is gone, as one proportion; the sentence beside it says the same in words. */}
          <div className="relative size-24 shrink-0" aria-hidden>
            <svg viewBox="0 0 100 100" className="size-full -rotate-90">
              <circle cx="50" cy="50" r="42" fill="none" stroke="var(--hover)" strokeWidth="10" />
              <circle
                cx="50"
                cy="50"
                r="42"
                fill="none"
                stroke={over ? "var(--expense)" : "var(--accent-color)"}
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={`${Math.min(1, used) * 263.9} 263.9`}
              />
            </svg>
            <span className="absolute inset-0 grid place-items-center text-xl font-semibold tabular-nums">
              {Math.round(used * 100)}%
            </span>
          </div>
          <div className="min-w-0">
            <p
              className="text-[1.75rem] leading-tight font-semibold tracking-tight tabular-nums"
              data-money
              data-figure
            >
              <bdi>{shekels(Math.round(m.spent), locale)}</bdi>
            </p>
            <p className="text-footnote text-muted-foreground" data-money>
              {t("ofBudget", { amount: shekels(Math.round(m.budget), locale) })}
            </p>
            <p
              className={`mt-1.5 text-footnote ${over ? "text-expense" : "text-muted-foreground"}`}
            >
              {over
                ? t("budgetOver", { amount: shekels(Math.round(m.spent - m.budget), locale) })
                : t("budgetPace", {
                    used: Math.round(used * 100),
                    month: Math.round(m.timeElapsedPercent),
                  })}
            </p>
          </div>
        </div>
      ) : (
        <>
          <p
            className="text-[1.75rem] leading-tight font-semibold tracking-tight tabular-nums"
            data-money
            data-figure
          >
            <bdi>{shekels(Math.round(m.spent), locale)}</bdi>
          </p>
          <p className="mt-2 text-sm text-muted-foreground">{t("noBudget")}</p>
        </>
      )}
    </Tile>
  );
}

/** What waits for a look: uncategorized, unsure and flagged transactions, each a link to the review list. */
export function AttentionTile({ data }: { data: HomePayload }) {
  const t = useTranslations("board");
  const th = useTranslations("home");
  const a = data.needsAttention;
  if (!a) return null;
  const rows = [
    { label: th("needsAttentionUncategorized"), n: a.uncategorized },
    { label: th("needsAttentionLowConfidence"), n: a.lowConfidence },
    { label: th("needsAttentionFlagged"), n: a.flagged },
  ];
  const total = a.uncategorized + a.lowConfidence + a.flagged;
  return (
    <Tile title={th("needsAttention")} href="/transactions?review=1">
      {total === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">{t("allReviewed")}</p>
      ) : (
        <ul className="divide-y divide-border">
          {rows.map((r) => (
            <li key={r.label}>
              <Link
                href="/transactions?review=1"
                className="flex min-h-11 items-center gap-3 text-sm hover:text-primary focus-visible:outline-2 focus-visible:outline-ring"
              >
                <span className="flex-1">{r.label}</span>
                <span
                  className={`min-w-7 rounded-full px-2 py-0.5 text-center text-xs font-semibold tabular-nums ${r.n ? "bg-primary/12 text-primary" : "bg-muted text-muted-foreground"}`}
                >
                  {r.n}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Tile>
  );
}
