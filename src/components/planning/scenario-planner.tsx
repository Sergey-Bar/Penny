"use client";

import { formatDate } from "@/lib/formatters";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { ChevronDown } from "lucide-react";
import { getBalanceForecast } from "@/lib/api";
import { scenarioPoints } from "@/lib/scenario";
import { shekels } from "@/lib/money";
import { CardError, CardShell, CardSkeleton } from "@/components/home/card-shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Five-dimension what-if: expense, income, housing, retirement and investment return. */
export function ScenarioPlanner() {
  const t = useTranslations("planning");
  const locale = useLocale();
  const q = useQuery({ queryKey: ["balance-forecast"], queryFn: getBalanceForecast });
  const [date, setDate] = useState("");
  const [expense, setExpense] = useState("");
  const [saving, setSaving] = useState("");
  const [income, setIncome] = useState("");
  const [recurring, setRecurring] = useState("");
  const [housing, setHousing] = useState("");
  const [retirementDate, setRetirementDate] = useState("");
  const [pension, setPension] = useState("");
  const [annualReturn, setAnnualReturn] = useState("");
  const money = (value: number) => shekels(value, locale);

  if (q.isPending) return <CardSkeleton label={t("title")} />;
  if (q.isError) return <CardError label={t("title")} />;
  const base = q.data.forecast?.points ?? [];
  if (!base.length)
    return (
      <CardShell label={t("title")}>
        <p>{t("empty")}</p>
      </CardShell>
    );

  const start = base[0].date;
  const end = base[base.length - 1].date;
  const points = scenarioPoints(base, {
    expense: Number(expense) || 0,
    date: date || start,
    monthlySaving: Number(saving) || 0,
    monthlyIncome: Number(income) || 0,
    monthlyExpense: Number(recurring) || 0,
    housingCost: Number(housing) || 0,
    retirementDate: retirementDate || undefined,
    retirementMonthlyIncome: Number(pension) || 0,
    investmentReturnPct: Number(annualReturn) || 0,
  });
  const low = points.reduce((a, b) => (a.balance < b.balance ? a : b), points[0]);
  const last = points[points.length - 1];
  const baseline = base[base.length - 1];
  const min = Math.min(0, ...points.map((p) => p.balance), ...base.map((p) => p.balance));
  const max = Math.max(1, ...points.map((p) => p.balance), ...base.map((p) => p.balance));
  const line = (rows: typeof points) =>
    rows
      .map(
        (p, i) =>
          `${10 + (i / Math.max(1, rows.length - 1)) * 580},${150 - ((p.balance - min) / (max - min)) * 130}`,
      )
      .join(" ");

  return (
    <div className="space-y-6">
      <CardShell label={t("results")}>
        <svg viewBox="0 0 600 175" role="img" aria-label={t("chartLabel")} className="w-full">
          <polyline
            points={line(base)}
            fill="none"
            stroke="currentColor"
            opacity="0.4"
            strokeDasharray="5 5"
            strokeWidth="2"
          />
          <polyline
            points={line(points)}
            fill="none"
            stroke="var(--chart-1)"
            strokeWidth="2.5"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </svg>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <Result label={t("lowPoint")} value={money(low.balance)} note={formatDate(low.date)} />
          <Result label={t("endBalance")} value={money(last.balance)} note={formatDate(end)} />
          <Result
            label={t("difference")}
            value={shekels(Math.round(last.balance - baseline.balance), locale, "always")}
            note={t("versusBaseline")}
          />
        </div>
      </CardShell>

      <CardShell label={t("title")}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Field id="plan-date" label={t("when")}>
            <Input
              id="plan-date"
              type="date"
              min={start}
              max={end}
              value={date || start}
              aria-label={t("when")}
              onChange={(event) => setDate(event.target.value)}
            />
          </Field>
          <Field id="plan-expense" label={t("expense")}>
            <NumberInput
              id="plan-expense"
              label={t("expense")}
              value={expense}
              onChange={setExpense}
            />
          </Field>
          <Field id="plan-saving" label={t("saving")}>
            <NumberInput id="plan-saving" label={t("saving")} value={saving} onChange={setSaving} />
          </Field>
        </div>
        <details className="group mt-2">
          <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-2 text-sm font-medium [&::-webkit-details-marker]:hidden">
            {t("more")}
            <ChevronDown
              className="size-4 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none"
              aria-hidden
            />
          </summary>
          <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Field id="plan-income" label={t("income")}>
              <NumberInput
                id="plan-income"
                label={t("income")}
                value={income}
                onChange={setIncome}
              />
            </Field>
            <Field id="plan-recurring" label={t("recurring")}>
              <NumberInput
                id="plan-recurring"
                label={t("recurring")}
                value={recurring}
                onChange={setRecurring}
              />
            </Field>
            <Field id="plan-housing" label={t("housing")}>
              <NumberInput
                id="plan-housing"
                label={t("housing")}
                value={housing}
                onChange={setHousing}
              />
            </Field>
            <Field id="plan-retirement" label={t("retirementDate")}>
              <Input
                id="plan-retirement"
                type="date"
                min={start}
                max={end}
                value={retirementDate}
                aria-label={t("retirementDate")}
                onChange={(event) => setRetirementDate(event.target.value)}
              />
            </Field>
            <Field id="plan-pension" label={t("pension")}>
              <NumberInput
                id="plan-pension"
                label={t("pension")}
                value={pension}
                onChange={setPension}
              />
            </Field>
            <Field id="plan-return" label={t("return")}>
              <Input
                id="plan-return"
                type="number"
                min="0"
                max="30"
                step="0.5"
                value={annualReturn}
                aria-label={t("return")}
                onChange={(event) => setAnnualReturn(event.target.value)}
              />
            </Field>
          </div>
        </details>
        <p className="mt-3 text-xs text-muted-foreground">{t("hint")}</p>
      </CardShell>
    </div>
  );
}

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}

function NumberInput({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <Input
      id={id}
      type="number"
      min="0"
      step="10"
      value={value}
      aria-label={label}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

function Result({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="grid grid-cols-[1fr_auto] items-center gap-x-3 rounded-2xl bg-hover px-4 py-3 sm:block">
      <p className="text-sm">{label}</p>
      <strong className="row-span-2 block text-xl sm:text-2xl">
        <bdi>{value}</bdi>
      </strong>
      <span className="text-xs text-muted-foreground">{note}</span>
    </div>
  );
}
