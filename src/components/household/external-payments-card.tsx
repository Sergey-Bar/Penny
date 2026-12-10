"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { HandCoins, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatCurrency } from "@/lib/money";
import { createExternalPayment, deleteExternalPayment, getExternalPayments } from "@/lib/api";

export function ExternalPaymentsCard() {
  const t = useTranslations("householdHub.external");
  const locale = useLocale();
  const qc = useQueryClient();
  const [form, setForm] = useState({
    date: "",
    description: "",
    category: "",
    amount: "",
    paidBy: "",
    householdSharePct: "50",
  });
  const data = useQuery({ queryKey: ["external-payments"], queryFn: getExternalPayments });
  const money = (value: number) => formatCurrency(value, "ILS", locale, 0);
  const invalidate = () => qc.invalidateQueries({ queryKey: ["external-payments"] });

  const add = useMutation({
    mutationFn: () =>
      createExternalPayment({
        ...form,
        amount: Number(form.amount),
        householdSharePct: Number(form.householdSharePct),
      }),
    onSuccess: () => {
      setForm({
        date: "",
        description: "",
        category: "",
        amount: "",
        paidBy: "",
        householdSharePct: "50",
      });
      toast.success(t("added"));
      void invalidate();
    },
    onError: () => toast.error(t("invalid")),
  });
  const remove = useMutation({
    mutationFn: (id: number) => deleteExternalPayment(id),
    onSuccess: () => {
      toast.success(t("deleted"));
      void invalidate();
    },
    onError: () => toast.error(t("invalid")),
  });
  const set = (key: keyof typeof form, value: string) =>
    setForm((current) => ({ ...current, [key]: value }));
  const summary = data.data?.summary;
  const rows = data.data?.payments ?? [];

  return (
    <section className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div>
        <h2 className="flex items-center gap-2 font-semibold text-strong">
          <HandCoins className="size-5" aria-hidden />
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
        <Field label={t("date")}>
          <Input
            aria-label={t("date")}
            type="date"
            required
            value={form.date}
            onChange={(e) => set("date", e.target.value)}
          />
        </Field>
        <Field label={t("description")}>
          <Input
            aria-label={t("description")}
            required
            maxLength={200}
            value={form.description}
            onChange={(e) => set("description", e.target.value)}
          />
        </Field>
        <Field label={t("category")}>
          <Input
            aria-label={t("category")}
            maxLength={60}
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
        <Field label={t("paidBy")}>
          <Input
            aria-label={t("paidBy")}
            required
            maxLength={120}
            value={form.paidBy}
            onChange={(e) => set("paidBy", e.target.value)}
          />
        </Field>
        <Field label={t("share")}>
          <Input
            aria-label={t("share")}
            type="number"
            min="0"
            max="100"
            step="any"
            value={form.householdSharePct}
            onChange={(e) => set("householdSharePct", e.target.value)}
          />
        </Field>
        <div className="flex items-end sm:col-span-2 lg:col-span-2">
          <Button type="submit" disabled={add.isPending}>
            <Plus className="size-4" aria-hidden />
            {t("add")}
          </Button>
        </div>
      </form>

      {summary && summary.total > 0 && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl bg-muted p-3">
            <p className="text-xs text-muted-foreground">{t("totalPaid")}</p>
            <p className="text-lg font-semibold tabular-nums">{money(summary.total)}</p>
          </div>
          <div className="rounded-xl bg-muted p-3">
            <p className="text-xs text-muted-foreground">{t("ourShare")}</p>
            <p className="text-lg font-semibold tabular-nums">{money(summary.householdShare)}</p>
          </div>
        </div>
      )}

      {rows.length > 0 ? (
        <ul className="divide-y divide-border">
          {rows.map((row) => (
            <li key={row.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
              <span className="tabular-nums text-muted-foreground">{row.date}</span>
              <span className="min-w-0 flex-1 truncate font-medium">{row.description}</span>
              <span className="text-muted-foreground">{row.category}</span>
              <span className="tabular-nums">{money(row.amount)}</span>
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs">
                {row.paidBy} · {row.householdSharePct}%
              </span>
              <span className="tabular-nums font-medium">{money(row.householdShare)}</span>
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
      ) : (
        <p className="text-sm text-muted-foreground">{t("empty")}</p>
      )}
      {summary && summary.byCategory.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {summary.byCategory.map((row) => (
            <span key={row.category} className="rounded-full bg-selection px-2.5 py-1 text-xs">
              {row.category}: {money(row.householdShare)}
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
