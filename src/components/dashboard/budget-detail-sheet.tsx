"use client";

import { translateCategoryName } from "@/lib/i18n-data";
import { useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { IconButton } from "@/components/ui/icon-button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Plus, ChevronDown, type LucideIcon, CircleDot } from "lucide-react";
import {
  ShoppingBasket,
  UtensilsCrossed,
  TramFront,
  ShoppingBag,
  Ticket,
  HeartPulse,
  GraduationCap,
  Receipt,
  RefreshCw,
  Plane,
  Banknote,
  ArrowLeftRight,
  Shield,
  Home,
  Sparkles,
  Briefcase,
} from "lucide-react";
import {
  approveTransactionCategory,
  getCategories,
  getCategoryDetail,
  updateBudget,
  updateCategoryBudgetMode,
  updateTransactionCategory,
  type CategoryDetail,
} from "@/lib/api";
import { formatCurrency, formatDate } from "@/lib/formatters";
import { formatMoney } from "@/lib/money";
import { Switch } from "@/components/ui/switch";
import { BudgetStat, ChildrenBreakdownSection, NeedsReviewSection } from "./budget-detail-sections";
import { shade, tint } from "./budget-detail-colors";

const ICON_MAP: Record<string, LucideIcon> = {
  "shopping-basket": ShoppingBasket,
  "utensils-crossed": UtensilsCrossed,
  "tram-front": TramFront,
  "shopping-bag": ShoppingBag,
  ticket: Ticket,
  "heart-pulse": HeartPulse,
  "graduation-cap": GraduationCap,
  receipt: Receipt,
  "refresh-cw": RefreshCw,
  plane: Plane,
  banknote: Banknote,
  "arrow-left-right": ArrowLeftRight,
  shield: Shield,
  home: Home,
  sparkles: Sparkles,
  "circle-dot": CircleDot,
  briefcase: Briefcase,
};

interface BudgetDetailSheetProps {
  categoryId: number | null;
  from: string;
  to: string;
  onClose: () => void;
}

export function BudgetDetailSheet({ categoryId, from, to, onClose }: BudgetDetailSheetProps) {
  const open = categoryId !== null;

  const detailQuery = useQuery({
    enabled: open && categoryId !== null,
    queryKey: ["category-detail", categoryId, from, to],
    queryFn: () => getCategoryDetail(categoryId as number, { from, to }),
  });

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <SheetContent side="right" className="w-full p-0 sm:max-w-xl! md:max-w-2xl! lg:max-w-[35vw]!">
        {detailQuery.isLoading || !detailQuery.data ? (
          <DetailSkeleton />
        ) : (
          <DetailContent data={detailQuery.data} />
        )}
      </SheetContent>
    </Sheet>
  );
}

function DetailSkeleton() {
  return (
    <div className="flex flex-col gap-4 p-6">
      <Skeleton className="h-12 w-3/4" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-32 w-full" />
      <Skeleton className="h-48 w-full" />
    </div>
  );
}

function DetailContent({ data }: { data: CategoryDetail }) {
  const tb = useTranslations("budgetDetail");
  const tCat = useTranslations("categoriesSeeded");
  const tc = useTranslations("common");
  const queryClient = useQueryClient();
  const sameKindCategoriesQuery = useQuery({
    queryKey: ["categories", data.category.kind],
    queryFn: () => getCategories(data.category.kind),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["category-detail"] });
    void queryClient.invalidateQueries({ queryKey: ["summary"] });
    void queryClient.invalidateQueries({ queryKey: ["transactions"] });
    void queryClient.invalidateQueries({ queryKey: ["transactions-summary"] });
  };

  const handleApprove = async (id: number) => {
    await approveTransactionCategory(id);
    invalidate();
  };
  const handleChangeCategory = async (id: number, categoryId: number) => {
    await updateTransactionCategory(id, categoryId);
    invalidate();
  };

  const handleToggleMode = async (checked: boolean) => {
    await updateCategoryBudgetMode(data.category.id, checked ? "budgeted" : "tracking");
    invalidate();
  };

  const handleSaveBudget = async (amount: number | null) => {
    await updateBudget(data.category.id, amount);
    invalidate();
  };

  const Icon = ICON_MAP[data.category.icon ?? "circle-dot"] ?? CircleDot;
  const iconColor = shade(data.category.color);
  const pct = Math.min(100, Math.round(data.percentSpent));
  const isTracking = data.category.budgetMode === "tracking";

  const chartData = useMemo(
    () =>
      data.dailySpend.map((d) => ({
        day: d.date.slice(8, 10),
        amount: d.amount,
        date: d.date,
      })),
    [data.dailySpend],
  );

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <SheetHeader
        className="gap-3 p-6 pb-5"
        style={{ background: tint(data.category.color, 0.22) }}
      >
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-background/70">
            <Icon className="h-5 w-5" style={{ color: iconColor }} />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold uppercase tracking-[0.08em] text-muted-foreground">
              {data.category.kind === "income" ? tb("incomeCategory") : tb("expenseCategory")}
            </div>
            <SheetTitle className="text-xl leading-tight font-semibold sm:text-2xl">
              {translateCategoryName(data.category.name, tCat)}
            </SheetTitle>
          </div>
          {data.category.kind !== "income" && (
            <label className="flex shrink-0 cursor-pointer items-center gap-2 text-xs text-muted-foreground">
              <span>{tb("budget")}</span>
              <Switch size="sm" checked={!isTracking} onCheckedChange={handleToggleMode} />
            </label>
          )}
        </div>

        {isTracking ? (
          <div className="mt-2 grid grid-cols-2 gap-3">
            <Stat label={tc("spent")} value={formatCurrency(data.spent)} />
            <Stat
              label={tb("typicalPerMonth")}
              value={
                data.vsTypical && data.vsTypical.typical > 0
                  ? formatCurrency(data.vsTypical.typical)
                  : "—"
              }
              sublabel={
                data.vsTypical && data.vsTypical.typical > 0
                  ? tb("pctThisMonth", {
                      pct: `${Math.round(data.vsTypical.percentDiff) >= 0 ? "+" : ""}${Math.round(data.vsTypical.percentDiff)}`,
                    })
                  : undefined
              }
            />
          </div>
        ) : (
          <>
            <div className="mt-2 grid grid-cols-3 gap-3">
              <Stat label={tc("spent")} value={formatCurrency(data.spent)} />
              <BudgetStat
                amount={data.budget}
                isAuto={data.isAutoBudget}
                onSave={handleSaveBudget}
              />
              <Stat
                label={tb("left")}
                value={formatCurrency(Math.max(0, data.budget - data.spent))}
              />
            </div>

            {data.budget > 0 && (
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-background/40">
                <div
                  className="h-full rounded-full transition-[width,opacity,background-color,color,transform]"
                  style={{
                    width: `${pct}%`,
                    background: shade(data.category.color),
                  }}
                />
              </div>
            )}
          </>
        )}
      </SheetHeader>

      <div className="space-y-5 p-6 pt-3">
        {data.category.isParent && data.children && data.children.length > 0 && (
          <ChildrenBreakdownSection
            subcategories={data.children}
            budgetSource={data.budgetSource}
            color={data.category.color}
          />
        )}
        {data.needsReviewCount > 0 && (
          <NeedsReviewSection
            transactions={data.needsReviewTransactions}
            categories={sameKindCategoriesQuery.data ?? []}
            onApprove={handleApprove}
            onChange={handleChangeCategory}
            color={data.category.color}
          />
        )}

        <div className="grid grid-cols-2 gap-3">
          <Card>
            <CardLabel>{tb("vsLastMonth")}</CardLabel>
            <div className="mt-1 font-semibold text-2xl tabular-nums">
              {data.prevSpent > 0
                ? formatMoney(data.spent - data.prevSpent, { sign: "always", digits: 2 })
                : "—"}
            </div>
            <div className="mt-0.5 text-xs text-muted-foreground">
              {data.prevSpent > 0 ? (
                <>
                  {data.prevPeriodLabel}: {formatCurrency(data.prevSpent)}
                  {data.vsLastMonth != null && (
                    <>
                      {" · "}
                      {data.vsLastMonth < 0
                        ? tb("pctLower", { pct: Math.abs(Math.round(data.vsLastMonth)) })
                        : tb("pctHigher", { pct: Math.abs(Math.round(data.vsLastMonth)) })}
                    </>
                  )}
                </>
              ) : (
                tb("noSpendingLastPeriod")
              )}
            </div>
          </Card>

          <Card>
            <CardLabel>{tb("avgPerTransaction")}</CardLabel>
            <div className="mt-1 font-semibold text-2xl tabular-nums">
              {formatCurrency(data.avgPerTransaction)}
            </div>
            <div className="mt-0.5 text-xs text-muted-foreground">
              {tb("transactionsThisPeriod", { count: data.transactionCount })}
            </div>
          </Card>
        </div>

        <Card>
          <CardLabel>{tb("dailySpend")}</CardLabel>
          <div className="mt-2 h-32">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 0, bottom: 4, left: 0 }}>
                <XAxis
                  dataKey="day"
                  tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                  axisLine={false}
                  tickLine={false}
                  interval="preserveStartEnd"
                  minTickGap={20}
                />
                <Tooltip
                  cursor={{ fill: tint(data.category.color, 0.1) }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const p = payload[0].payload as {
                      day: string;
                      amount: number;
                      date: string;
                    };
                    return (
                      <div className="rounded-md border bg-popover px-2 py-1 text-xs shadow-md">
                        <div className="font-medium">{formatDate(p.date)}</div>
                        <div className="tabular-nums text-muted-foreground">
                          {formatCurrency(p.amount)}
                        </div>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="amount" radius={[3, 3, 0, 0]}>
                  {chartData.map((entry, i) => (
                    <Cell
                      key={i}
                      fill={
                        entry.amount > 0
                          ? shade(data.category.color)
                          : tint(data.category.color, 0.18)
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-medium">
              {tb("transactionsHeading", { count: data.transactionCount })}
            </h3>
            <IconButton
              label={tc("add")}
              title={tb("manualEntryUnavailable")}
              size="icon-sm"
              disabled
            >
              <Plus className="size-3.5" aria-hidden />
            </IconButton>
          </div>
          <div className="overflow-hidden rounded-2xl border bg-card">
            {data.transactions.length === 0 ? (
              <div className="p-6 text-center text-sm text-muted-foreground">
                {tb("noTransactions")}
              </div>
            ) : (
              <ul className="divide-y">
                {data.transactions.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="break-words text-sm font-medium">{t.description}</div>
                      <div className="text-xs text-muted-foreground tabular-nums">
                        {formatDate(t.date)}
                      </div>
                    </div>
                    <DropdownMenu>
                      <DropdownMenuTrigger className="inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-xs hover:bg-accent">
                        <Badge
                          variant="outline"
                          className="border-none p-0"
                          style={{ color: t.categoryColor ?? undefined }}
                        >
                          {t.categoryName ?? tb("uncategorized")}
                        </Badge>
                        <ChevronDown className="h-3 w-3 text-muted-foreground" />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {(sameKindCategoriesQuery.data ?? []).map((cat) => (
                          <DropdownMenuItem
                            key={cat.id}
                            onClick={() => handleChangeCategory(t.id, cat.id)}
                          >
                            <div
                              className="me-2 h-2 w-2 rounded-full"
                              style={{ backgroundColor: cat.color }}
                            />
                            {translateCategoryName(cat.name, tCat)}
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>
                    <div className="shrink-0 text-sm font-medium tabular-nums">
                      {formatCurrency(t.chargedAmount)}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, sublabel }: { label: string; value: string; sublabel?: string }) {
  return (
    <div>
      <div className="text-xs font-bold uppercase tracking-[0.08em] text-muted-foreground">
        {label}
      </div>
      <div className="mt-0.5 font-semibold text-xl tabular-nums">{value}</div>
      {sublabel && (
        <div className="text-xs uppercase tracking-wide text-muted-foreground">{sublabel}</div>
      )}
    </div>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return <div className="rounded-2xl bg-muted/60 p-4">{children}</div>;
}

function CardLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-xs font-bold uppercase tracking-[0.08em] text-muted-foreground">
      {children}
    </div>
  );
}
