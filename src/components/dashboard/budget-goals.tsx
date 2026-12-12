"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Target } from "lucide-react";
import { shekels } from "@/lib/money";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SettingCard } from "@/components/settings/section-shell";
import { fetchJSON } from "@/lib/api";
import { translateCategoryName } from "@/lib/i18n-data";

interface Line {
  categoryId: number;
  name: string;
  base: number;
  goalAmount: number | null;
  goalDue: string | null;
}

interface Payload {
  view: { period: { key: string } };
  lines: Line[];
}

async function load(): Promise<Payload> {
  return fetchJSON<Payload>("/api/budgets/period");
}

function GoalRow({
  line,
  period,
  onSaved,
}: {
  line: Line;
  period: string;
  onSaved: () => Promise<void>;
}) {
  const t = useTranslations("budgetGoals");
  const tCat = useTranslations("categoriesSeeded");
  const locale = useLocale();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [amount, setAmount] = useState(line.goalAmount?.toString() ?? "");
  const [due, setDue] = useState(line.goalDue ?? "");
  const [saving, setSaving] = useState(false);

  async function save() {
    setSaving(true);
    try {
      await fetchJSON("/api/budgets/period", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          categoryId: line.categoryId,
          period,
          goalAmount: amount.trim() === "" ? null : Number(amount),
          goalDue: due.trim() === "" ? null : due,
        }),
      });
    } catch {
      setSaving(false);
      return toast.error(t("saveFailed"));
    }
    setSaving(false);
    await onSaved();
    toast.success(t("saved"));
  }

  return (
    <li className="flex flex-wrap items-end gap-2 py-3">
      <div className="min-w-0 flex-1">
        <Dialog>
          <DialogTrigger
            render={
              <button
                ref={triggerRef}
                type="button"
                aria-label={t("openGoal", { name: translateCategoryName(line.name, tCat) })}
                className="max-w-full truncate text-start text-sm font-medium underline-offset-4 hover:underline focus-visible:underline"
              />
            }
          >
            {translateCategoryName(line.name, tCat)}
          </DialogTrigger>
          <DialogContent finalFocus={() => triggerRef.current}>
            <DialogHeader>
              <DialogTitle>{translateCategoryName(line.name, tCat)}</DialogTitle>
              <DialogDescription>{t("description")}</DialogDescription>
            </DialogHeader>
            <label className="text-xs text-muted-foreground">
              {t("goal")}
              <Input
                className="mt-1"
                inputMode="numeric"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
              />
            </label>
            <label className="text-xs text-muted-foreground">
              {t("due")}
              <Input
                className="mt-1"
                type="date"
                value={due}
                onChange={(event) => setDue(event.target.value)}
              />
            </label>
            <DialogFooter>
              <Button variant="outline" onClick={() => void save()} disabled={saving}>
                <Target className="size-4" aria-hidden />
                {t("save")}
              </Button>
              <DialogClose render={<Button variant="ghost">{t("cancel")}</Button>} />
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <div className="text-xs text-muted-foreground">
          {t("base")} {shekels(line.base, locale)}
        </div>
      </div>
      <label className="text-xs text-muted-foreground">
        {t("goal")}
        <Input
          className="mt-1 w-28"
          inputMode="numeric"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
        />
      </label>
      <label className="text-xs text-muted-foreground">
        {t("due")}
        <Input
          className="mt-1 w-36"
          type="date"
          value={due}
          onChange={(event) => setDue(event.target.value)}
        />
      </label>
      <Button variant="outline" size="sm" onClick={() => void save()} disabled={saving}>
        <Target className="size-4" aria-hidden />
        {t("save")}
      </Button>
    </li>
  );
}

export function BudgetGoals() {
  const t = useTranslations("budgetGoals");
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["budget-goals"], queryFn: load });

  return (
    <SettingCard title={t("title")}>
      <p className="mb-4 text-sm text-muted-foreground">{t("description")}</p>
      {q.isError ? (
        <div className="flex flex-wrap items-center gap-2">
          <p role="alert" className="text-sm text-destructive">
            {t("loadFailed")}
          </p>
          <Button variant="ghost" size="sm" onClick={() => void q.refetch()}>
            {t("retry")}
          </Button>
        </div>
      ) : !q.data ? (
        <p role="status" className="text-sm text-muted-foreground">
          {t("loading")}
        </p>
      ) : q.data.lines.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">{t("empty")}</p>
      ) : (
        <ul className="divide-y divide-border">
          {q.data.lines.map((line) => (
            <GoalRow
              key={line.categoryId}
              line={line}
              period={q.data.view.period.key}
              onSaved={async () => {
                await qc.invalidateQueries({ queryKey: ["budget-goals"] });
              }}
            />
          ))}
        </ul>
      )}
    </SettingCard>
  );
}
