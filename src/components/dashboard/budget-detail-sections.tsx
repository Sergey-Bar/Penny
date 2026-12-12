"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Check, ChevronDown, HelpCircle, Pencil } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { IconButton } from "@/components/ui/icon-button";
import { translateCategoryName } from "@/lib/i18n-data";
import { formatCurrency, formatDate } from "@/lib/formatters";
import type { Category, TransactionWithCategory } from "@/lib/types";
import type { CategoryChildBreakdown } from "@/lib/api";
import { shade, tint } from "./budget-detail-colors";

export function ChildrenBreakdownSection({
  subcategories: children,
  budgetSource,
  color,
}: {
  subcategories: CategoryChildBreakdown[];
  budgetSource: "own" | "rollup" | "leaf";
  color: string;
}) {
  const tb = useTranslations("budgetDetail");
  const tCat = useTranslations("categoriesSeeded");
  const td = useTranslations("dashboard");
  const ts = useTranslations("settings.categories");
  const banner = budgetSource === "own" ? tb("bannerOwn") : tb("bannerRollup");
  return (
    <div className="space-y-3 rounded-2xl p-4" style={{ background: tint(color, 0.12) }}>
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-medium">
          {tb("subcategoriesHeading", { count: children.length })}
        </h3>
        <span className="text-xs uppercase tracking-wide text-muted-foreground">
          {budgetSource === "own" ? td("ownBudgetTag") : td("rolledUpTag")}
        </span>
      </div>
      <p className="text-xs text-muted-foreground">{banner}</p>
      <ul className="space-y-1.5">
        {children.map((c) => {
          const pct = Math.min(100, Math.round(c.percentSpent));
          return (
            <li
              key={c.id}
              className="flex items-center justify-between gap-3 rounded-xl bg-background/70 px-3 py-2"
            >
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ background: c.color }}
                />
                <span className="line-clamp-2 text-sm leading-tight font-medium">
                  {translateCategoryName(c.name, tCat)}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-3 text-xs tabular-nums">
                <div className="text-end">
                  <div className="font-medium">{formatCurrency(c.spent)}</div>
                  <div className="text-xs text-muted-foreground">
                    {c.budget > 0
                      ? td("ofBudget", { amount: formatCurrency(c.budget) })
                      : c.budgetMode === "tracking"
                        ? ts("tracking")
                        : ts("noBudget")}
                  </div>
                </div>
                {c.budget > 0 && (
                  <div className="h-1.5 w-16 overflow-hidden rounded-full bg-muted max-sm:hidden">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${pct}%`,
                        background: shade(c.color),
                      }}
                    />
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function NeedsReviewSection({
  transactions,
  categories,
  onApprove,
  onChange,
  color,
}: {
  transactions: TransactionWithCategory[];
  categories: Category[];
  onApprove: (id: number) => void;
  onChange: (id: number, categoryId: number) => void;
  color: string;
}) {
  const tb = useTranslations("budgetDetail");
  const tCat = useTranslations("categoriesSeeded");
  return (
    <div className="space-y-2 rounded-2xl p-4" style={{ background: tint(color, 0.12) }}>
      <div className="flex items-center gap-2">
        <HelpCircle className="h-4 w-4" style={{ color: "var(--status-heads-up)" }} />
        <h3 className="text-sm font-medium">
          {tb("needsReviewHeading", { count: transactions.length })}
        </h3>
      </div>
      <p className="text-xs text-muted-foreground">{tb("needsReviewHint")}</p>
      <ul className="mt-2 space-y-2">
        {transactions.map((t) => (
          <li
            key={t.id}
            className="flex items-center justify-between gap-3 rounded-xl bg-background/70 p-3"
          >
            <div className="min-w-0 flex-1">
              <div className="break-words text-sm font-medium">{t.description}</div>
              <div className="text-xs text-muted-foreground tabular-nums">
                {formatDate(t.date)} · {formatCurrency(t.chargedAmount)}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <DropdownMenu>
                <DropdownMenuTrigger className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs hover:bg-accent">
                  <Badge
                    variant="outline"
                    className="border-none p-0"
                    style={{
                      color: t.categoryColor ?? undefined,
                    }}
                  >
                    {t.categoryName ?? tb("uncategorized")}
                  </Badge>
                  <ChevronDown className="h-3 w-3 text-muted-foreground" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {categories.map((cat) => (
                    <DropdownMenuItem key={cat.id} onClick={() => onChange(t.id, cat.id)}>
                      <div
                        className="me-2 h-2 w-2 rounded-full"
                        style={{ backgroundColor: cat.color }}
                      />
                      {translateCategoryName(cat.name, tCat)}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
              <IconButton
                label={tb("approve")}
                variant="default"
                size="icon-sm"
                onClick={() => onApprove(t.id)}
              >
                <Check className="size-3.5" aria-hidden />
              </IconButton>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function BudgetStat({
  amount,
  isAuto,
  onSave,
}: {
  amount: number;
  isAuto: boolean;
  onSave: (amount: number | null) => Promise<void> | void;
}) {
  const tb = useTranslations("budgetDetail");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  const startEdit = () => {
    setDraft(amount > 0 ? Math.round(amount).toString() : "");
    setEditing(true);
  };

  const cancel = () => {
    setEditing(false);
    setDraft("");
  };

  const commit = async () => {
    if (saving) return;
    const trimmed = draft.trim();
    let next: number | null;
    if (trimmed === "") {
      next = null;
    } else {
      const parsed = Number(trimmed);
      if (!Number.isFinite(parsed) || parsed < 0) {
        cancel();
        return;
      }
      next = parsed === 0 ? null : parsed;
    }
    setSaving(true);
    try {
      await onSave(next);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="text-xs font-bold uppercase tracking-[0.08em] text-muted-foreground">
        {tb("budget")}
      </div>
      {editing ? (
        <input
          ref={inputRef}
          aria-label={tb("budget")}
          type="number"
          inputMode="numeric"
          min={0}
          step={1}
          value={draft}
          disabled={saving}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void commit();
            } else if (e.key === "Escape") {
              e.preventDefault();
              cancel();
            }
          }}
          className="mt-0.5 w-full rounded-md border border-border bg-background/70 px-1.5 py-0.5 font-semibold text-xl tabular-nums outline-none focus:border-foreground/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
          placeholder={tb("auto")}
        />
      ) : (
        <button
          type="button"
          onClick={startEdit}
          className="group mt-0.5 flex w-full cursor-pointer items-center gap-1.5 rounded-md text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          aria-label={tb("editBudgetAmount")}
        >
          <span className="font-semibold text-xl tabular-nums">
            {amount > 0 ? formatCurrency(amount) : "—"}
          </span>
          <Pencil className="h-3 w-3 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
        </button>
      )}
      {!editing && isAuto && amount > 0 && (
        <div className="text-xs uppercase tracking-wide text-muted-foreground">{tb("auto")}</div>
      )}
    </div>
  );
}
