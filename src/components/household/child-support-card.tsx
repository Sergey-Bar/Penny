"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { Baby, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatCurrency } from "@/lib/money";
import {
  addChildSupportPayment,
  createChildSupport,
  deleteChildSupport,
  getChildSupport,
} from "@/lib/api";

const initial = {
  payer: "",
  recipient: "",
  startDate: "",
  baseMonthly: "",
  annualIndexPct: "0",
};

export function ChildSupportCard() {
  const t = useTranslations("householdHub.childSupport");
  const locale = useLocale();
  const qc = useQueryClient();
  const [form, setForm] = useState(initial);
  const [payments, setPayments] = useState<Record<number, { paidAt: string; amount: string }>>({});
  const data = useQuery({ queryKey: ["child-support"], queryFn: getChildSupport });
  const money = (value: number) => formatCurrency(value, "ILS", locale, 0);
  const invalidate = () => qc.invalidateQueries({ queryKey: ["child-support"] });
  const set = (key: keyof typeof initial, value: string) =>
    setForm((current) => ({ ...current, [key]: value }));

  const add = useMutation({
    mutationFn: () =>
      createChildSupport({
        ...form,
        baseMonthly: Number(form.baseMonthly),
        annualIndexPct: Number(form.annualIndexPct) || 0,
      }),
    onSuccess: () => {
      setForm(initial);
      toast.success(t("added"));
      void invalidate();
    },
    onError: () => toast.error(t("invalid")),
  });
  const pay = useMutation({
    mutationFn: (id: number) =>
      addChildSupportPayment(id, {
        paidAt: payments[id]?.paidAt ?? "",
        amount: Number(payments[id]?.amount ?? 0),
      }),
    onSuccess: () => {
      toast.success(t("paymentAdded"));
      void invalidate();
    },
    onError: () => toast.error(t("invalid")),
  });
  const remove = useMutation({
    mutationFn: (id: number) => deleteChildSupport(id),
    onSuccess: () => {
      toast.success(t("deleted"));
      void invalidate();
    },
    onError: () => toast.error(t("invalid")),
  });
  const rows = data.data?.arrangements ?? [];

  return (
    <section className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div>
        <h2 className="flex items-center gap-2 font-semibold text-strong">
          <Baby className="size-5" aria-hidden />
          {t("title")}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">{t("hint")}</p>
      </div>
      <form
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
        onSubmit={(e) => {
          e.preventDefault();
          add.mutate();
        }}
      >
        <Field label={t("payer")}>
          <Input
            aria-label={t("payer")}
            required
            value={form.payer}
            onChange={(e) => set("payer", e.target.value)}
          />
        </Field>
        <Field label={t("recipient")}>
          <Input
            aria-label={t("recipient")}
            required
            value={form.recipient}
            onChange={(e) => set("recipient", e.target.value)}
          />
        </Field>
        <Field label={t("startDate")}>
          <Input
            aria-label={t("startDate")}
            type="date"
            required
            value={form.startDate}
            onChange={(e) => set("startDate", e.target.value)}
          />
        </Field>
        <Field label={t("baseMonthly")}>
          <Input
            aria-label={t("baseMonthly")}
            type="number"
            min="0"
            step="any"
            required
            value={form.baseMonthly}
            onChange={(e) => set("baseMonthly", e.target.value)}
          />
        </Field>
        <Field label={t("annualIndex")}>
          <Input
            aria-label={t("annualIndex")}
            type="number"
            min="0"
            step="any"
            value={form.annualIndexPct}
            onChange={(e) => set("annualIndexPct", e.target.value)}
          />
        </Field>
        <div className="flex items-end sm:col-span-2 lg:col-span-5">
          <Button type="submit" disabled={add.isPending}>
            <Plus className="size-4" aria-hidden />
            {t("add")}
          </Button>
        </div>
      </form>

      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("empty")}</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((row) => (
            <li key={row.id} className="rounded-xl bg-muted p-3 text-sm">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-medium">
                  {row.payer} → {row.recipient}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t("since", { date: row.startDate })}
                </p>
              </div>
              <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Stat label={t("current")} value={money(row.schedule.currentMonthly)} />
                <Stat label={t("expected")} value={money(row.schedule.expected)} />
                <Stat label={t("paid")} value={money(row.schedule.paid)} />
                <Stat label={t("arrears")} value={money(row.schedule.arrears)} strong />
              </dl>
              <div className="mt-2 flex flex-wrap items-end gap-2">
                <label className="grid gap-1 text-xs">
                  {t("paymentDate")}
                  <Input
                    type="date"
                    aria-label={t("paymentDate")}
                    value={payments[row.id]?.paidAt ?? ""}
                    onChange={(e) =>
                      setPayments((current) => ({
                        ...current,
                        [row.id]: { ...current[row.id], paidAt: e.target.value },
                      }))
                    }
                  />
                </label>
                <label className="grid gap-1 text-xs">
                  {t("paymentAmount")}
                  <Input
                    type="number"
                    min="0"
                    step="any"
                    aria-label={t("paymentAmount")}
                    value={payments[row.id]?.amount ?? ""}
                    onChange={(e) =>
                      setPayments((current) => ({
                        ...current,
                        [row.id]: { ...current[row.id], amount: e.target.value },
                      }))
                    }
                  />
                </label>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={pay.isPending}
                  onClick={() => pay.mutate(row.id)}
                >
                  {t("recordPayment")}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={t("delete")}
                  disabled={remove.isPending}
                  onClick={() => remove.mutate(row.id)}
                >
                  <Trash2 className="size-4" aria-hidden />
                </Button>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">{t("indexNote")}</p>
            </li>
          ))}
        </ul>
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
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={strong ? "font-semibold tabular-nums" : "tabular-nums"}>{value}</dd>
    </div>
  );
}
