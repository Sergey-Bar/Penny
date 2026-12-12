"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { savePlanItem } from "@/lib/api";
import { goalMonthly } from "@/lib/plan";
import { shekels } from "@/lib/money";
import { useUndoableDelete } from "@/hooks/use-undoable-delete";
import { CardShell } from "@/components/home/card-shell";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { NumberField } from "@/components/ui/number-field";
import { Label } from "@/components/ui/label";
import type { Goal } from "@/lib/types";

export function Goals({ goals }: { goals: Goal[] }) {
  const t = useTranslations("plan");
  const locale = useLocale();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState({
    name: "",
    targetAmount: "",
    targetDate: "",
    savedAmount: "",
  });
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["plan"] });
  const add = useMutation({
    mutationFn: () => savePlanItem("goal", draft),
    onSuccess: () => {
      setDraft({ name: "", targetAmount: "", targetDate: "", savedAmount: "" });
      void refresh();
    },
    onError: (e: Error) => toast.error(e.message || t("saveFailed")),
  });
  const remove = useUndoableDelete<Goal & Record<string, unknown>>(
    "goal",
    "plan",
    (g) => g.id,
    (g) => g.name,
  );
  const today = new Date();

  return (
    <CardShell label={t("goalsTitle")} className="lg:col-span-2">
      {goals.length > 0 && (
        <ul className="mb-5 grid gap-4 sm:grid-cols-2">
          {goals.map((g) => {
            const pct = Math.min(100, (g.savedAmount / g.targetAmount) * 100);
            // Stored as YYYY-MM, but an older row or an import can carry a full date; only the month matters here.
            const month = g.targetDate.slice(0, 7);
            const monthly = goalMonthly(g.targetAmount, g.savedAmount, month, today);
            const due = /^\d{4}-\d{2}$/.test(month)
              ? new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(
                  new Date(`${month}-15T12:00:00`),
                )
              : null;
            return (
              <li key={g.id} className="rounded-2xl bg-muted/60 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-footnote font-semibold">{g.name}</p>
                    <p className="text-caption text-muted-foreground">
                      {due
                        ? t("goalDue", { date: due, target: shekels(g.targetAmount, locale) })
                        : shekels(g.targetAmount, locale)}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={t("removeGoal", { name: g.name })}
                    onClick={() => remove.mutate(g as Goal & Record<string, unknown>)}
                  >
                    <Trash2 className="size-4" aria-hidden />
                  </Button>
                </div>
                <div
                  className="mt-3 h-1.5 overflow-hidden rounded-full bg-background"
                  role="meter"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(pct)}
                  aria-label={g.name}
                >
                  <div className="h-full rounded-full bg-foreground" style={{ width: `${pct}%` }} />
                </div>
                <p className="mt-2 text-caption text-muted-foreground">
                  {monthly === 0
                    ? t("goalDone")
                    : t("goalMonthly", {
                        amount: shekels(monthly, locale),
                        saved: shekels(g.savedAmount, locale),
                      })}
                </p>
              </li>
            );
          })}
        </ul>
      )}
      <form
        className="grid grid-cols-2 items-end gap-3 md:grid-cols-[2fr_1fr_1fr_1fr_1fr_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          add.mutate();
        }}
      >
        <div className="col-span-2 space-y-1.5 md:col-span-1">
          <Label htmlFor="goal-name">{t("goalName")}</Label>
          <Input
            id="goal-name"
            required
            maxLength={60}
            placeholder={t("goalPlaceholder")}
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          />
        </div>
        <NumberField
          id="goal-target"
          label={t("goalTarget")}
          unit="₪"
          min="1"
          value={draft.targetAmount}
          onChange={(v) => setDraft({ ...draft, targetAmount: v })}
        />
        <div className="space-y-1.5">
          <Label htmlFor="goal-date">{t("goalDate")}</Label>
          <Input
            id="goal-date"
            required
            type="month"
            dir="ltr"
            value={draft.targetDate}
            onChange={(e) => setDraft({ ...draft, targetDate: e.target.value })}
          />
        </div>
        <NumberField
          id="goal-saved"
          label={t("goalSaved")}
          unit="₪"
          value={draft.savedAmount}
          onChange={(v) => setDraft({ ...draft, savedAmount: v })}
        />
        <IconButton
          showLabel
          label={t("addGoal")}
          variant="default"
          type="submit"
          disabled={
            add.isPending ||
            !draft.name.trim() ||
            !(Number(draft.targetAmount) > 0) ||
            !draft.targetDate
          }
        >
          <Plus className="size-4" aria-hidden />
        </IconButton>
      </form>
    </CardShell>
  );
}
