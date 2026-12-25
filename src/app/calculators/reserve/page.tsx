"use client";

import { useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { AppShell, PageHeader } from "@/components/layout/app-shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { shekels } from "@/lib/money";
import { reserveDuty } from "@/lib/reserve-duty";
import { positiveOrZero } from "@/lib/finite";

const number = (value: string) => {
  const parsed = Number(value);
  return positiveOrZero(parsed);
};

export default function ReserveDutyPage() {
  const t = useTranslations("reserveDuty");
  const locale = useLocale();
  const [form, setForm] = useState({
    days: "10",
    dailyPay: "0",
    dailyGrant: "0",
    taxRate: "0",
    pensionRate: "0",
    monthlyIncome: "0",
    monthlyExpenses: "0",
  });
  const r = reserveDuty({
    days: number(form.days),
    dailyPay: number(form.dailyPay),
    dailyGrant: number(form.dailyGrant),
    taxRate: number(form.taxRate) / 100,
    pensionRate: number(form.pensionRate) / 100,
    monthlyIncome: number(form.monthlyIncome),
    monthlyExpenses: number(form.monthlyExpenses),
  });
  const money = (value: number) => shekels(value, locale);

  const fields = [
    ["days", "1"],
    ["dailyPay", "1"],
    ["dailyGrant", "1"],
    ["taxRate", "0.1"],
    ["pensionRate", "0.1"],
    ["monthlyIncome", "100"],
    ["monthlyExpenses", "100"],
  ] as const;

  return (
    <AppShell>
      <PageHeader title={t("title")} meta={t("hint")} />
      <div className="mx-auto w-full max-w-5xl space-y-5 px-4 pb-10 pt-3 md:px-6 lg:px-8">
        <section className="rounded-3xl bg-card p-5 sm:p-6">
          <div className="grid gap-3 sm:grid-cols-2">
            {fields.map(([key, step]) => (
              <div key={key} className="space-y-1.5">
                <Label htmlFor={`reserve-${key}`}>{t(key)}</Label>
                <Input
                  id={`reserve-${key}`}
                  type="number"
                  min="0"
                  step={step}
                  dir="ltr"
                  value={form[key]}
                  onChange={(event) => setForm({ ...form, [key]: event.target.value })}
                />
              </div>
            ))}
          </div>
        </section>
        <section className="rounded-3xl bg-card p-5 sm:p-6">
          <h2 className="font-semibold text-strong">{t("result")}</h2>
          <dl className="mt-3 divide-y divide-border/60 text-sm tabular-nums">
            {[
              ["grossGrant", r.grossGrant],
              ["tax", r.tax],
              ["pension", r.pension],
              ["netGrant", r.netGrant],
              ["lostIncome", r.lostIncome],
              ["cashGap", r.cashGap],
              ["reserveMonthGap", r.reserveMonthGap],
            ].map(([key, value]) => (
              <div key={key as string} className="flex items-baseline justify-between gap-3 py-2">
                <dt className="text-muted-foreground">{t(key as string)}</dt>
                <dd className="font-semibold" dir="ltr">
                  {money(value as number)}
                </dd>
              </div>
            ))}
          </dl>
        </section>
        <p className="text-caption text-muted-foreground">
          {t("disclaimer")}{" "}
          <Link href="/vault" className="text-primary underline-offset-4 hover:underline">
            {t("documents")}
          </Link>
        </p>
      </div>
    </AppShell>
  );
}
