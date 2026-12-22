"use client";

import { LoadingRows } from "@/components/ui/skeleton";
import { startTransition, useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { Plus, Trash2 } from "lucide-react";

import { CardShell } from "@/components/home/card-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getAllTransactions } from "@/components/home/simple-home-parts";
import { getBudgetPeriod } from "@/lib/api";
import { safeToSpend } from "@/lib/budget-insights";
import { tagBudgetProgress, tagTotals, type TagBudget } from "@/lib/tag-budgets";
import { israelToday } from "@/lib/dates";
import { shekels } from "@/lib/money";
import { parseAmount } from "@/lib/quick-add";

const STORE = "penny.tagBudgets.v2";

export function BudgetInsightsCard() {
  const t = useTranslations("budgetInsights");
  const locale = useLocale();
  const period = useQuery({ queryKey: ["budget-period-lines"], queryFn: () => getBudgetPeriod() });
  const transactions = useQuery({
    queryKey: ["budget-insight-transactions", period.data?.view.period.from],
    queryFn: () =>
      getAllTransactions(period.data!.view.period.from, period.data!.view.period.to).then((rows) =>
        rows.filter((row) => row.kind === "expense"),
      ),
    enabled: Boolean(period.data),
  });
  const [budgets, setBudgets] = useState<TagBudget[]>([]);
  const [draft, setDraft] = useState({ tag: "", amount: "", class: "need" });
  const [error, setError] = useState<"tagRequired" | "invalidAmount" | "duplicateTag" | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORE);
      if (raw) startTransition(() => setBudgets(JSON.parse(raw) as TagBudget[]));
    } catch {
      // A corrupt local list must not block the budget screen.
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORE, JSON.stringify(budgets));
    } catch {
      // Private browsing may refuse storage; the card still works for this visit.
    }
  }, [budgets]);

  const rows = useMemo(
    () =>
      (transactions.data ?? []).map((row) => ({
        amount: Math.abs(row.chargedAmount),
        kind: "expense" as const,
        tags: row.tags ?? [],
        date: row.date,
      })),
    [transactions.data],
  );
  const totals = useMemo(() => tagTotals(rows), [rows]);
  const view = period.data?.view;
  const daysLeft = view
    ? Math.max(
        1,
        Math.round(
          (Date.parse(`${view.period.to}T00:00:00Z`) - Date.parse(`${israelToday()}T00:00:00Z`)) /
            86_400_000,
        ) + 1,
      )
    : 1;
  const safe = view ? safeToSpend({ budget: view.planned, spent: view.spent, daysLeft }) : null;
  const money = (value: number) => shekels(Math.round(value), locale);

  function add() {
    const tag = draft.tag.trim();
    const amount = parseAmount(draft.amount);
    if (!tag) return setError("tagRequired");
    if (amount === null || amount <= 0) return setError("invalidAmount");
    if (budgets.some((budget) => budget.tag === tag)) return setError("duplicateTag");
    setError(null);
    setBudgets((current) => [
      ...current,
      { tag, monthlyAmount: amount, class: draft.class as TagBudget["class"] },
    ]);
    setDraft({ tag: "", amount: "", class: "need" });
  }

  return (
    <CardShell label={t("title")}>
      <div className="grid gap-4 px-4 pb-4 lg:grid-cols-2">
        <div>
          {safe ? (
            <>
              <p className="text-caption text-muted-foreground">{t("safeToSpend")}</p>
              <p className="text-title tabular-nums">{money(safe.daily)}</p>
              <p className="mt-1 text-footnote text-muted-foreground">
                {t("safeWeek", { amount: money(safe.weekly) })}
              </p>
              <p className="mt-1 text-caption text-muted-foreground">
                {t("remainingDays", { amount: money(safe.remaining), days: daysLeft })}
              </p>
            </>
          ) : (
            <LoadingRows label={t("loading")} />
          )}
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <div>
            <Label htmlFor="tag-budget-name">{t("tag")}</Label>
            <Input
              id="tag-budget-name"
              value={draft.tag}
              aria-invalid={error === "tagRequired" || error === "duplicateTag"}
              aria-describedby={error ? "tag-budget-error" : undefined}
              onChange={(event) => setDraft({ ...draft, tag: event.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="tag-budget-amount">{t("amount")}</Label>
            <Input
              id="tag-budget-amount"
              inputMode="decimal"
              dir="ltr"
              aria-invalid={error === "invalidAmount"}
              aria-describedby={error ? "tag-budget-error" : undefined}
              value={draft.amount}
              onChange={(event) => setDraft({ ...draft, amount: event.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="tag-budget-class">{t("class")}</Label>
            <Select
              value={draft.class}
              onValueChange={(value) =>
                setDraft({ ...draft, class: value as "need" | "want" | "saving" })
              }
            >
              <SelectTrigger id="tag-budget-class">
                <SelectValue>{(v: "need" | "want" | "saving") => t(`class_${v}`)}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="need">{t("class_need")}</SelectItem>
                <SelectItem value="want">{t("class_want")}</SelectItem>
                <SelectItem value="saving">{t("class_saving")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-end">
            <Button onClick={add}>
              <Plus aria-hidden /> {t("add")}
            </Button>
          </div>
          {error && (
            <p
              id="tag-budget-error"
              className="text-footnote text-destructive sm:col-span-2"
              role="alert"
            >
              {t(error)}
            </p>
          )}
        </div>
        {budgets.length > 0 && (
          <ul className="divide-y divide-border/60 lg:col-span-2">
            {budgets.map((budget) => {
              const progress = tagBudgetProgress(budget, rows);
              return (
                <li key={budget.tag} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{budget.tag}</span>
                    <span className="block text-caption text-muted-foreground">
                      {t("spentOf", {
                        spent: money(progress.spent),
                        budget: money(progress.budget),
                      })}
                    </span>
                  </span>
                  <span className="flex items-center gap-3">
                    <span className="text-footnote tabular-nums">{progress.usedPct}%</span>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={t("remove", { tag: budget.tag })}
                      onClick={() =>
                        setBudgets((current) => current.filter((row) => row.tag !== budget.tag))
                      }
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        {totals.length > 0 && (
          <div className="lg:col-span-2">
            <p className="text-caption text-muted-foreground">{t("tagAnalysis")}</p>
            <p className="text-footnote">
              {totals
                .slice(0, 5)
                .map((row) => `${row.tag} ${money(row.net)}`)
                .join(" · ")}
            </p>
          </div>
        )}
      </div>
    </CardShell>
  );
}
