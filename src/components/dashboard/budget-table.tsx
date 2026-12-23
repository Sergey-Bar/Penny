"use client";

import { useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, ChevronDown } from "lucide-react";
import { updateBudget } from "@/lib/api";
import { shekels } from "@/lib/money";
import { translateCategoryName } from "@/lib/i18n-data";
import { CategoryIcon } from "@/components/ui/category-icon";
import type { CategoryWithData } from "@/lib/types";

/** The budget amount, edited in place: a tap turns it into a field; Enter or leaving it saves, Escape cancels. */
function AssignedCell({ c, money }: { c: CategoryWithData; money: (n: number) => string }) {
  const t = useTranslations("budgetTable");
  const tCat = useTranslations("categoriesSeeded");
  const label = t("editAssigned", { name: translateCategoryName(c.categoryName, tCat) });
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const save = useMutation({
    mutationFn: (amount: number) => updateBudget(c.categoryId, amount),
    onSuccess: () =>
      ["summary", "budgets", "budget-period", "home"].forEach(
        (k) => void qc.invalidateQueries({ queryKey: [k] }),
      ),
    onError: () => toast.error(t("saveFailed")),
  });
  // The accessible name must contain the visible amount (axe label-content-name-mismatch).
  const shown = save.isPending ? money(save.variables ?? c.budget) : money(c.budget);
  const commit = (raw: string) => {
    setEditing(false);
    const n = Number(raw);
    if (raw.trim() === "" || !Number.isFinite(n) || n < 0 || Math.round(n) === Math.round(c.budget))
      return;
    save.mutate(Math.round(n));
  };
  if (editing) {
    return (
      <input
        type="number"
        inputMode="numeric"
        min={0}
        step={50}
        defaultValue={Math.round(c.budget) || ""}
        aria-label={label}
        onBlur={(e) => commit(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit(e.currentTarget.value);
          if (e.key === "Escape") setEditing(false);
        }}
        className="h-8 w-24 rounded-md border border-primary bg-background px-2 text-end text-sm text-foreground tabular-nums focus-visible:outline-2 focus-visible:outline-ring"
      />
    );
  }
  return (
    <button
      type="button"
      onClick={() => setEditing(true)}
      disabled={save.isPending}
      aria-label={`${label}, ${shown}`}
      className="tap-target -mx-1 rounded-md px-1 tabular-nums underline decoration-dotted decoration-1 underline-offset-4 hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-60"
    >
      <bdi data-money>{shown}</bdi>
    </button>
  );
}

/**
 * The budget as a list: groups that open and close, each line with its icon, spending out of its budget
 * (edited in place), and a bar marked with how much of the month has passed.
 */
export function BudgetTable({
  categories,
  frame,
  elapsed = 0,
}: {
  categories: CategoryWithData[];
  frame: number;
  elapsed?: number;
}) {
  const t = useTranslations("budgetTable");
  const tCat = useTranslations("categoriesSeeded");
  const locale = useLocale();
  const [closed, setClosed] = useState<string[]>([]);
  const money = (n: number) => shekels(Math.round(n), locale);
  const name = (c: CategoryWithData) => translateCategoryName(c.categoryName, tCat);
  const parents = categories.filter((c) => c.isParent);
  const loose = categories.filter(
    (c) => !c.isParent && c.parentId == null && (c.budget > 0 || c.spent > 0),
  );
  const groups = [
    ...parents.map((p) => ({
      key: String(p.categoryId),
      title: name(p),
      rows: categories.filter((c) => c.parentId === p.categoryId && (c.budget > 0 || c.spent > 0)),
    })),
    ...(loose.length ? [{ key: "loose", title: t("ungrouped"), rows: loose }] : []),
  ].filter((g) => g.rows.length > 0);
  const sum = (rows: CategoryWithData[], f: (c: CategoryWithData) => number) =>
    rows.reduce((s, c) => s + f(c), 0);
  const all = groups.flatMap((g) => g.rows);
  if (!all.length)
    return (
      <p className="rounded-3xl bg-card px-6 py-8 text-center text-sm text-muted-foreground">
        {t("empty")}
      </p>
    );
  const noLines = sum(all, (c) => c.budget) === 0;
  return (
    <div className="space-y-3">
      {/* Only a monthly frame, no category budgets: say so, instead of a column of zeros with no reason. */}
      {noLines && (
        <p className="rounded-xl border border-[var(--status-heads-up)]/30 bg-[var(--status-heads-up)]/10 px-4 py-3 text-sm">
          {frame > 0 ? t("onlyFrame", { frame: money(frame) }) : t("noBudgets")}
        </p>
      )}
      <div
        role="group"
        aria-label={t("caption")}
        className="divide-y divide-border/60 rounded-3xl bg-card px-2 sm:px-3"
      >
        {groups.map((g) => {
          const isOpen = !closed.includes(g.key);
          const left = sum(g.rows, (c) => c.budget - c.spent);
          return (
            <section key={g.key} aria-label={g.title} className="py-2">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() =>
                  setClosed(isOpen ? [...closed, g.key] : closed.filter((k) => k !== g.key))
                }
                className="flex min-h-11 w-full items-center gap-2 rounded-2xl px-3 text-start hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring"
              >
                <span className="min-w-0 flex-1 truncate font-semibold">
                  {g.title}
                  <span className="ms-2 text-footnote font-normal text-muted-foreground">
                    {t("lines", { n: g.rows.length })}
                  </span>
                </span>
                <span
                  className={`text-footnote font-medium tabular-nums ${left < 0 ? "text-expense" : "text-muted-foreground"}`}
                >
                  {t("col_available")} <bdi data-money>{money(left)}</bdi>
                </span>
                <ChevronDown
                  className={`size-4 shrink-0 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none ${isOpen ? "rotate-180" : ""}`}
                  aria-hidden
                />
              </button>
              {isOpen && (
                <ul>
                  {g.rows.map((c) => {
                    const pct = c.budget > 0 ? (c.spent / c.budget) * 100 : c.spent > 0 ? 100 : 0;
                    const over = c.budget > 0 && c.spent > c.budget;
                    // Spending ahead of the month's pace gets the heads-up colour before it is over.
                    const ahead = !over && c.budget > 0 && elapsed > 0 && pct > elapsed + 15;
                    return (
                      <li
                        key={c.categoryId}
                        className="flex items-center gap-3.5 rounded-2xl px-3 py-3 hover:bg-hover"
                      >
                        <CategoryIcon icon={c.categoryIcon} color={c.categoryColor} size="lg" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline justify-between gap-3">
                            <Link
                              href={`/transactions?category=${c.categoryId}`}
                              className="min-w-0 truncate text-sm font-medium hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                            >
                              {name(c)}
                            </Link>
                            <span className="shrink-0 text-sm font-medium tabular-nums">
                              <bdi data-money>{money(c.spent)}</bdi>
                              <span className="font-normal text-muted-foreground">
                                {" / "}
                                <AssignedCell c={c} money={money} />
                              </span>
                            </span>
                          </div>
                          <div className="relative mt-1.5 h-2 rounded-full bg-muted" aria-hidden>
                            <div
                              className={`bar-in h-full rounded-full transition-[width] duration-500 ease-[var(--ease-soft)] motion-reduce:transition-none ${over ? "bg-[var(--flow-expense)]" : ahead ? "bg-[var(--fill-warn)]" : "bg-[var(--accent-color)]"}`}
                              style={{ width: `${Math.min(100, pct)}%` }}
                            />
                            {c.budget > 0 && elapsed > 0 && elapsed < 100 && (
                              <span
                                className="absolute -top-0.5 h-3 w-px bg-foreground/50"
                                style={{ insetInlineStart: `${elapsed}%` }}
                              />
                            )}
                          </div>
                          <p
                            className={`mt-1.5 flex flex-wrap items-center gap-x-1.5 text-footnote ${over ? "text-expense" : ahead ? "text-[var(--status-heads-up)]" : "text-muted-foreground"}`}
                          >
                            {c.budget <= 0 ? (
                              t("noBudget")
                            ) : over ? (
                              t("overBy", { amount: money(c.spent - c.budget) })
                            ) : pct >= 100 ? (
                              <span className="inline-flex items-center gap-1 text-status-on-track">
                                <CheckCircle2 className="size-3.5" aria-hidden />
                                {t("funded")}
                              </span>
                            ) : (
                              <span className="tabular-nums">
                                {t("col_available")}{" "}
                                <bdi data-money>{money(c.budget - c.spent)}</bdi> ·{" "}
                                {t("used", { pct: Math.round(pct) })}
                              </span>
                            )}
                            {!!c.carryIn && Math.round(c.carryIn) !== 0 && (
                              <span className="tabular-nums">
                                · {t("carried", { amount: money(c.carryIn) })}
                              </span>
                            )}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })}
      </div>
      <p className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 text-sm font-semibold">
        {t("total", { n: all.length })}
        <span className="tabular-nums">
          <bdi data-money>{money(sum(all, (c) => c.spent))}</bdi>
          {" / "}
          <bdi data-money>{money(sum(all, (c) => c.budget))}</bdi>
        </span>
      </p>
      {elapsed > 0 && elapsed < 100 && (
        <p className="px-5 text-xs text-muted-foreground">
          {t("paceHint", { pct: Math.round(elapsed) })}
        </p>
      )}
    </div>
  );
}
