"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeftRight } from "lucide-react";
import { Input } from "@/components/ui/input";
import { formatCurrency } from "@/lib/money";
import { modelTwoHouseholds } from "@/lib/two-households";

const initial = {
  incomeA: "",
  incomeB: "",
  sharedExpenses: "",
  personalExpensesA: "",
  personalExpensesB: "",
  childSupport: "",
  splitPctA: "50",
};

export function TwoHouseholdsCard() {
  const t = useTranslations("householdHub.twoHouseholds");
  const locale = useLocale();
  const [form, setForm] = useState(initial);
  const money = (value: number) => formatCurrency(value, "ILS", locale, 0);
  const set = (key: keyof typeof form, value: string) =>
    setForm((current) => ({ ...current, [key]: value }));
  const result = modelTwoHouseholds({
    incomeA: Number(form.incomeA) || 0,
    incomeB: Number(form.incomeB) || 0,
    sharedExpenses: Number(form.sharedExpenses) || 0,
    personalExpensesA: Number(form.personalExpensesA) || 0,
    personalExpensesB: Number(form.personalExpensesB) || 0,
    childSupport: Number(form.childSupport) || 0,
    splitPctA: Number(form.splitPctA) || 0,
  });

  return (
    <section className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div>
        <h2 className="flex items-center gap-2 font-semibold text-strong">
          <ArrowLeftRight className="size-5" aria-hidden />
          {t("title")}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">{t("hint")}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label={t("incomeA")}>
          <Input
            aria-label={t("incomeA")}
            type="number"
            min="0"
            step="any"
            value={form.incomeA}
            onChange={(e) => set("incomeA", e.target.value)}
          />
        </Field>
        <Field label={t("incomeB")}>
          <Input
            aria-label={t("incomeB")}
            type="number"
            min="0"
            step="any"
            value={form.incomeB}
            onChange={(e) => set("incomeB", e.target.value)}
          />
        </Field>
        <Field label={t("shared")}>
          <Input
            aria-label={t("shared")}
            type="number"
            min="0"
            step="any"
            value={form.sharedExpenses}
            onChange={(e) => set("sharedExpenses", e.target.value)}
          />
        </Field>
        <Field label={t("split")}>
          <Input
            aria-label={t("split")}
            type="number"
            min="0"
            max="100"
            step="any"
            value={form.splitPctA}
            onChange={(e) => set("splitPctA", e.target.value)}
          />
        </Field>
        <Field label={t("personalA")}>
          <Input
            aria-label={t("personalA")}
            type="number"
            min="0"
            step="any"
            value={form.personalExpensesA}
            onChange={(e) => set("personalExpensesA", e.target.value)}
          />
        </Field>
        <Field label={t("personalB")}>
          <Input
            aria-label={t("personalB")}
            type="number"
            min="0"
            step="any"
            value={form.personalExpensesB}
            onChange={(e) => set("personalExpensesB", e.target.value)}
          />
        </Field>
        <Field label={t("support")}>
          <Input
            aria-label={t("support")}
            type="number"
            min="0"
            step="any"
            value={form.childSupport}
            onChange={(e) => set("childSupport", e.target.value)}
          />
        </Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {(["a", "b"] as const).map((side) => {
          const value = result[side];
          return (
            <div key={side} className="rounded-xl bg-muted p-3 text-sm">
              <p className="font-medium">{side === "a" ? t("sideA") : t("sideB")}</p>
              <dl className="mt-2 space-y-1">
                <Row label={t("income")} value={money(value.income)} />
                <Row label={t("sharedCost")} value={money(value.shared)} />
                <Row label={t("personalCost")} value={money(value.personal)} />
                <Row label={t("supportPaid")} value={money(value.supportPaid)} />
                <Row label={t("supportReceived")} value={money(value.supportReceived)} />
                <Row label={t("remaining")} value={money(value.remaining)} strong />
              </dl>
            </div>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">{t("estimate")}</p>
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

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={strong ? "font-semibold tabular-nums" : "tabular-nums"}>{value}</dd>
    </div>
  );
}
