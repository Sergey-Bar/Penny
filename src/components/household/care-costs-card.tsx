"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { HeartHandshake, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatCurrency } from "@/lib/money";
import { createCareCost, deleteCareCost, getCareCosts } from "@/lib/api";

const initial = {
  person: "",
  date: "",
  category: "",
  amount: "",
  benefit: "",
  notes: "",
};

export function CareCostsCard() {
  const t = useTranslations("householdHub.care");
  const locale = useLocale();
  const qc = useQueryClient();
  const [form, setForm] = useState(initial);
  const data = useQuery({ queryKey: ["care-costs"], queryFn: getCareCosts });
  const money = (value: number) => formatCurrency(value, "ILS", locale, 0);
  const set = (key: keyof typeof initial, value: string) =>
    setForm((current) => ({ ...current, [key]: value }));
  const invalidate = () => qc.invalidateQueries({ queryKey: ["care-costs"] });
  const add = useMutation({
    mutationFn: () =>
      createCareCost({
        ...form,
        amount: Number(form.amount),
        benefit: Number(form.benefit) || 0,
      }),
    onSuccess: () => {
      setForm(initial);
      toast.success(t("added"));
      void invalidate();
    },
    onError: () => toast.error(t("invalid")),
  });
  const remove = useMutation({
    mutationFn: (id: number) => deleteCareCost(id),
    onSuccess: () => {
      toast.success(t("deleted"));
      void invalidate();
    },
    onError: () => toast.error(t("invalid")),
  });
  const rows = data.data?.costs ?? [];
  const summary = data.data?.summary;

  return (
    <section className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div>
        <h2 className="flex items-center gap-2 font-semibold text-strong">
          <HeartHandshake className="size-5" aria-hidden />
          {t("title")}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">{t("hint")}</p>
      </div>
      <form
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
        onSubmit={(e) => {
          e.preventDefault();
          add.mutate();
        }}
      >
        <Field label={t("person")}>
          <Input
            aria-label={t("person")}
            required
            value={form.person}
            onChange={(e) => set("person", e.target.value)}
          />
        </Field>
        <Field label={t("date")}>
          <Input
            aria-label={t("date")}
            type="date"
            required
            value={form.date}
            onChange={(e) => set("date", e.target.value)}
          />
        </Field>
        <Field label={t("category")}>
          <Input
            aria-label={t("category")}
            value={form.category}
            placeholder={t("categoryPlaceholder")}
            onChange={(e) => set("category", e.target.value)}
          />
        </Field>
        <Field label={t("amount")}>
          <Input
            aria-label={t("amount")}
            type="number"
            min="0"
            step="any"
            required
            value={form.amount}
            onChange={(e) => set("amount", e.target.value)}
          />
        </Field>
        <Field label={t("benefit")}>
          <Input
            aria-label={t("benefit")}
            type="number"
            min="0"
            step="any"
            value={form.benefit}
            onChange={(e) => set("benefit", e.target.value)}
          />
        </Field>
        <Field label={t("notes")}>
          <Input
            aria-label={t("notes")}
            value={form.notes}
            onChange={(e) => set("notes", e.target.value)}
          />
        </Field>
        <div className="flex items-end sm:col-span-2">
          <Button type="submit" disabled={add.isPending}>
            <Plus className="size-4" aria-hidden />
            {t("add")}
          </Button>
        </div>
      </form>

      {summary && summary.total > 0 && (
        <div className="grid gap-3 sm:grid-cols-3">
          <Stat label={t("total")} value={money(summary.total)} />
          <Stat label={t("benefitTotal")} value={money(summary.benefit)} />
          <Stat label={t("outOfPocket")} value={money(summary.outOfPocket)} strong />
        </div>
      )}

      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("empty")}</p>
      ) : (
        <ul className="divide-y divide-border">
          {rows.map((row) => (
            <li key={row.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
              <span className="tabular-nums text-muted-foreground">{row.date}</span>
              <span className="min-w-0 flex-1 truncate">
                {row.person} · {row.category}
              </span>
              <span className="tabular-nums">{money(row.amount)}</span>
              <span className="text-muted-foreground">
                {t("benefitShort", { value: money(row.benefit) })}
              </span>
              <span className="font-medium tabular-nums">{money(row.outOfPocket)}</span>
              <Button
                variant="ghost"
                size="sm"
                aria-label={t("delete")}
                disabled={remove.isPending}
                onClick={() => remove.mutate(row.id)}
              >
                <Trash2 className="size-4" aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {summary && summary.byCategory.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {summary.byCategory.map((row) => (
            <span key={row.category} className="rounded-full bg-selection px-2.5 py-1 text-xs">
              {row.category}: {money(row.outOfPocket)}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1 text-sm">
      {label}
      {children}
    </label>
  );
}

function Stat({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="rounded-xl bg-muted p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={strong ? "text-lg font-semibold tabular-nums" : "text-lg tabular-nums"}>
        {value}
      </p>
    </div>
  );
}
