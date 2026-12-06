"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import {
  Area,
  AreaChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Check,
  FileUp,
  Landmark,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  TriangleAlert,
  WalletCards,
} from "lucide-react";
import { getBalanceForecast } from "@/lib/api";
import { useHousehold } from "@/hooks/use-household";
import { MonthNav, monthKey } from "@/components/ui/month-nav";
import { useMoney } from "./board-tile";

/** One round action under the balance: an icon in a glass circle with its name below. */
function HeroAction({
  label,
  icon,
  href,
  onClick,
  primary,
  badge,
  pressed,
}: {
  label: string;
  icon: React.ReactNode;
  href?: string;
  onClick?: () => void;
  primary?: boolean;
  badge?: number;
  pressed?: boolean;
}) {
  const body = (
    <>
      <span className={`hero-circle ${primary ? "is-primary" : ""}`}>
        {icon}
        {badge ? (
          <span className="hero-badge" dir="ltr">
            {badge}
          </span>
        ) : null}
      </span>
      <span className="text-footnote font-medium">{label}</span>
    </>
  );
  const cls =
    "press group grid w-16 justify-items-center gap-2 rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring";
  return href ? (
    <Link href={href} className={cls}>
      {body}
    </Link>
  ) : (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={pressed}
      aria-controls="board-customize"
      className={cls}
    >
      {body}
    </button>
  );
}

/**
 * The top of Home: whose money and which month, the balance today, the lowest point ahead, the things people do
 * here, and the forecast as one line. Pip sits in the corner and carries what needs attention.
 */
export function HomeHero({
  showBalance,
  owner,
  onOwnerChange,
  month,
  onMonthChange,
  monthLabel,
  editing,
  onEdit,
  review,
}: {
  showBalance: boolean;
  owner: string;
  onOwnerChange?: (owner: string) => void;
  month: string;
  onMonthChange?: (month: string) => void;
  monthLabel: string;
  editing: boolean;
  onEdit: () => void;
  review: number;
}) {
  const t = useTranslations("board");
  const tData = useTranslations("dataState");
  const tOwner = useTranslations("ownerFilter");
  const tShell = useTranslations("shell");
  const tTop = useTranslations("topBar");
  const router = useRouter();
  const money = useMoney();
  const locale = useLocale();
  const { household } = useHousehold();
  const q = useQuery({
    queryKey: ["balance-forecast"],
    queryFn: getBalanceForecast,
    enabled: showBalance,
  });
  const points = useMemo(() => q.data?.forecast?.points ?? [], [q.data]);
  const first = points[0]?.balance ?? 0;
  const low = q.data?.forecast?.low;
  // The line is a glance, not a ledger: one point a week (plus today, the lowest day and the last day) drawn as a
  // curve. Every point shown is a real day's balance; the day-by-day steps live on the "What's ahead" screen.
  const line = useMemo(
    () =>
      points.filter(
        (p, i) => i === 0 || i === points.length - 1 || i % 7 === 0 || p.date === low?.date,
      ),
    [points, low?.date],
  );
  // Room above and below the line, so it never touches the edge of the pane.
  const pad = useMemo(() => {
    const values = points.map((p) => p.balance);
    return values.length ? (Math.max(...values) - Math.min(...values)) * 0.18 || 1 : 1;
  }, [points]);
  // One tick per month, on the first sampled day of that month.
  const monthTicks = useMemo(
    () =>
      line
        .filter((p, i) => i > 0 && p.date.slice(0, 7) !== line[i - 1].date.slice(0, 7))
        .map((p) => p.date),
    [line],
  );
  const day = (d: string) =>
    new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" }).format(new Date(d));
  return (
    <section aria-label={t("balance")} className="home-hero md:col-span-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {onOwnerChange && household.members.length >= 2 && (
            <label className="hero-pill">
              <span className="sr-only">{tOwner("filter")}</span>
              <select
                value={owner}
                onChange={(e) => onOwnerChange(e.target.value)}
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
          {/* Month arrows: the month's figures (budget, cash flow, structure, watchlist) follow; balance, goals and FIRE stay today's. */}
          {onMonthChange ? (
            <MonthNav
              value={month || monthKey(new Date())}
              onChange={(m) => onMonthChange(m === monthKey(new Date()) ? "" : m)}
            />
          ) : (
            <span className="hero-pill px-3.5 text-sm font-medium">{monthLabel}</span>
          )}
        </div>
      </div>

      {showBalance &&
        (q.isError ? (
          // A failed load says so and offers another try; "no bank yet" here would send people to connect one again.
          <div className="py-10">
            <p className="text-sm font-medium" role="alert">
              {tData("error")}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">{tData("errorHint")}</p>
            <button
              type="button"
              onClick={() => void q.refetch()}
              className="hero-pill mx-auto mt-4 px-4 text-sm font-medium"
            >
              {tData("retry")}
            </button>
          </div>
        ) : q.isLoading ? (
          <div className="mx-auto mt-8 mb-6 h-28 w-64 animate-pulse rounded-3xl bg-pane-clear" />
        ) : points.length === 0 ? (
          <p className="py-12 text-sm text-muted-foreground">{t("noBalance")}</p>
        ) : (
          <>
            <p className="mt-6 text-footnote font-medium text-muted-foreground">
              {t("balance")} · {t("today")}
            </p>
            <p
              className="mt-1 text-[3.5rem] leading-none font-semibold tracking-tight tabular-nums sm:text-7xl"
              data-money
              data-figure
            >
              <bdi>{money(first)}</bdi>
            </p>
            {low && (
              <p
                className={`hero-pill mx-auto mt-4 w-fit px-3.5 text-sm font-medium ${low.balance < 0 ? "text-expense" : ""}`}
                data-money
              >
                {low.balance < 0 && <TriangleAlert className="size-4 shrink-0" aria-hidden />}
                <span>{t("heroLow", { amount: money(low.balance), date: day(low.date) })}</span>
              </p>
            )}
          </>
        ))}

      <div className="mt-7 flex justify-center gap-3 sm:gap-6">
        {/* Add opens the same choices as the + in the top bar: a transaction, a file, a bank, an account. */}
        <DropdownMenu>
          <DropdownMenuTrigger className="press group grid w-16 justify-items-center gap-2 rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
            <span className="hero-circle is-primary">
              <Plus className="size-[22px]" strokeWidth={2.4} aria-hidden />
            </span>
            <span className="text-footnote font-medium">{t("heroAdd")}</span>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="center" className="min-w-56 bg-popover">
            <DropdownMenuItem onClick={() => router.push("/transactions?add=1")}>
              <Plus className="size-4" aria-hidden />
              {tShell("addTransaction")}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => router.push("/settings/connections?tab=import")}>
              <FileUp className="size-4" aria-hidden />
              {tTop("importFile")}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => router.push("/settings/connections?tab=add")}>
              <Landmark className="size-4" aria-hidden />
              {tTop("connectBank")}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => router.push("/investments")}>
              <WalletCards className="size-4" aria-hidden />
              {tTop("addAccount")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <HeroAction
          label={t("heroReview")}
          href="/transactions?review=1"
          badge={review}
          icon={<Check className="size-5" strokeWidth={2.2} aria-hidden />}
        />
        <HeroAction
          label={t("heroSync")}
          href="/settings/connections?sync=1"
          icon={<RefreshCw className="size-5" strokeWidth={2.2} aria-hidden />}
        />
        <HeroAction
          label={t("customize")}
          onClick={onEdit}
          pressed={editing}
          icon={<SlidersHorizontal className="size-5" strokeWidth={2.2} aria-hidden />}
        />
      </div>

      {showBalance && points.length > 1 && (
        <Link
          href="/overview?tab=ahead"
          aria-label={t("open", { title: t("balance") })}
          className="hero-chart"
        >
          {/* The forecast as one line. A dotted rule marks today's balance, so "above or below where I am now" reads
              at a glance; months run along the bottom; where it ends is said in words above the line. */}
          <p className="flex items-baseline justify-between gap-3 px-5 pt-4 text-footnote text-muted-foreground">
            <span>{t("heroAhead")}</span>
            <span data-money>
              {t("heroEnd", {
                amount: money(points.at(-1)!.balance),
                date: day(points.at(-1)!.date),
              })}
            </span>
          </p>
          <div
            className="h-40 sm:h-48"
            dir="ltr"
            role="img"
            aria-label={t("balanceChart", {
              from: money(first),
              to: money(points.at(-1)!.balance),
            })}
          >
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={line} margin={{ top: 12, right: 0, bottom: 4, left: 0 }}>
                <defs>
                  <linearGradient id="bal" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--accent-color)" stopOpacity={0.34} />
                    <stop offset="70%" stopColor="var(--accent-color)" stopOpacity={0.04} />
                    <stop offset="100%" stopColor="var(--accent-color)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis
                  dataKey="date"
                  ticks={monthTicks}
                  tickFormatter={(d: string) =>
                    new Intl.DateTimeFormat(locale, { month: "short" }).format(new Date(d))
                  }
                  tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
                  axisLine={false}
                  tickLine={false}
                  height={26}
                  padding={{ left: 20, right: 20 }}
                />
                <YAxis hide domain={[(min: number) => min - pad, (max: number) => max + pad]} />
                <ReferenceLine
                  y={first}
                  stroke="var(--muted-foreground)"
                  strokeOpacity={0.45}
                  strokeDasharray="2 6"
                  strokeLinecap="round"
                />
                <Tooltip
                  formatter={(v) => money(Number(v))}
                  labelFormatter={(l) => day(String(l))}
                  cursor={{ stroke: "var(--muted-foreground)", strokeOpacity: 0.35 }}
                  contentStyle={{
                    background: "var(--popover)",
                    border: "1px solid var(--border)",
                    borderRadius: 14,
                    color: "var(--foreground)",
                    boxShadow: "0 12px 30px -16px rgb(0 0 0 / 50%)",
                  }}
                />
                <Area
                  isAnimationActive={false}
                  type="monotone"
                  dataKey="balance"
                  name={t("balance")}
                  stroke="var(--accent-color)"
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  fill="url(#bal)"
                  dot={false}
                  activeDot={{
                    r: 5,
                    strokeWidth: 3,
                    stroke: "var(--surface)",
                    fill: "var(--accent-color)",
                  }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Link>
      )}
    </section>
  );
}
