"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { CardShell } from "@/components/home/card-shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  affordability,
  cashToClose,
  mortgageMetrics,
  ownershipCosts,
  purchaseTax,
  rentalYield,
  type PurchaseKind,
} from "@/lib/housing";
import { formatMoney } from "@/lib/money";

const KINDS: PurchaseKind[] = ["first", "additional", "immigrant", "non_residential"];

export function HousingCockpit() {
  const t = useTranslations("housing");
  const locale = useLocale();
  const [form, setForm] = useState({
    price: "2500000",
    kind: "first" as PurchaseKind,
    downPayment: "750000",
    rate: "4.5",
    years: "30",
    income: "22000",
    arnona: "6000",
    vaad: "400",
    insurance: "2400",
    maintenance: "3600",
    rent: "6000",
    vacancy: "1",
    expenses: "12000",
  });

  const price = Number(form.price) || 0;
  const tax = useMemo(() => purchaseTax(price, form.kind), [price, form.kind]);
  const cash = useMemo(
    () =>
      cashToClose({
        price,
        downPayment: Number(form.downPayment) || 0,
        purchaseKind: form.kind,
      }),
    [price, form.downPayment, form.kind],
  );
  const mortgage = useMemo(
    () =>
      mortgageMetrics({
        price,
        downPayment: Number(form.downPayment) || 0,
        annualRatePct: Number(form.rate) || 0,
        termYears: Number(form.years) || 30,
        monthlyIncome: Number(form.income) || 0,
      }),
    [price, form.downPayment, form.rate, form.years, form.income],
  );
  const own = useMemo(
    () =>
      ownershipCosts({
        arnonaYearly: Number(form.arnona) || 0,
        vaadMonthly: Number(form.vaad) || 0,
        insuranceYearly: Number(form.insurance) || 0,
        maintenanceYearly: Number(form.maintenance) || 0,
      }),
    [form.arnona, form.vaad, form.insurance, form.maintenance],
  );
  const rental = useMemo(
    () =>
      rentalYield({
        monthlyRent: Number(form.rent) || 0,
        propertyValue: price,
        vacancyMonths: Number(form.vacancy) || 0,
        annualExpenses: Number(form.expenses) || 0,
      }),
    [form.rent, price, form.vacancy, form.expenses],
  );
  const line = useMemo(
    () =>
      affordability({
        monthlyIncome: Number(form.income) || 0,
        equity: Number(form.downPayment) || 0,
        annualRatePct: Number(form.rate) || 0,
        termYears: Number(form.years) || 30,
      }),
    [form.income, form.downPayment, form.rate, form.years],
  );

  const money = (value: number) => formatMoney(value, { locale, digits: 0 });
  const field = (
    id: keyof typeof form,
    label: string,
    inputMode: "decimal" | "numeric" = "decimal",
  ) => (
    <div>
      <Label htmlFor={`housing-${id}`}>{label}</Label>
      <Input
        id={`housing-${id}`}
        inputMode={inputMode}
        value={form[id]}
        onChange={(event) => setForm({ ...form, [id]: event.target.value })}
      />
    </div>
  );

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <CardShell label={t("inputs")}>
        <div className="grid gap-3 px-4 pb-4 sm:grid-cols-2">
          {field("price", t("price"))}
          <div>
            <Label htmlFor="housing-kind">{t("purchaseKind")}</Label>
            <Select
              value={form.kind}
              onValueChange={(value) => setForm({ ...form, kind: value as PurchaseKind })}
            >
              <SelectTrigger id="housing-kind">
                <SelectValue>{(v: PurchaseKind) => t(`kind_${v}`)}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {KINDS.map((kind) => (
                  <SelectItem key={kind} value={kind}>
                    {t(`kind_${kind}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {field("downPayment", t("downPayment"))}
          {field("rate", t("rate"))}
          {field("years", t("years"), "numeric")}
          {field("income", t("income"))}
        </div>
      </CardShell>

      <CardShell label={t("costs")}>
        <dl className="grid grid-cols-2 gap-3 px-4 pb-4">
          <div>
            <dt className="text-caption text-muted-foreground">{t("purchaseTax")}</dt>
            <dd className="tabular-nums">{money(tax.tax)}</dd>
          </div>
          <div>
            <dt className="text-caption text-muted-foreground">{t("effectiveRate")}</dt>
            <dd className="tabular-nums">{tax.effectiveRate}%</dd>
          </div>
          <div>
            <dt className="text-caption text-muted-foreground">{t("closing")}</dt>
            <dd className="tabular-nums">{money(cash.total - cash.purchaseTax)}</dd>
          </div>
          <div>
            <dt className="text-caption text-muted-foreground">{t("cashRequired")}</dt>
            <dd className="tabular-nums">{money(cash.cashRequired)}</dd>
          </div>
        </dl>
        <p className="px-4 pb-4 text-caption text-muted-foreground">{t("taxSource")}</p>
      </CardShell>

      <CardShell label={t("mortgage")}>
        <dl className="grid grid-cols-2 gap-3 px-4 pb-4">
          <div>
            <dt className="text-caption text-muted-foreground">{t("loan")}</dt>
            <dd className="tabular-nums">{money(mortgage.loan)}</dd>
          </div>
          <div>
            <dt className="text-caption text-muted-foreground">{t("ltv")}</dt>
            <dd className="tabular-nums">{mortgage.ltv}%</dd>
          </div>
          <div>
            <dt className="text-caption text-muted-foreground">{t("monthly")}</dt>
            <dd className="tabular-nums">{money(mortgage.monthly)}</dd>
          </div>
          <div>
            <dt className="text-caption text-muted-foreground">{t("pti")}</dt>
            <dd className="tabular-nums">{mortgage.pti == null ? "—" : `${mortgage.pti}%`}</dd>
          </div>
          <div>
            <dt className="text-caption text-muted-foreground">{t("stress")}</dt>
            <dd className="tabular-nums">{money(mortgage.stressMonthly)}</dd>
          </div>
          <div>
            <dt className="text-caption text-muted-foreground">{t("paymentShock")}</dt>
            <dd className="tabular-nums">{mortgage.paymentShockPct}%</dd>
          </div>
          <div className="col-span-2">
            <dt className="text-caption text-muted-foreground">{t("affordability")}</dt>
            <dd className="tabular-nums">
              {money(line.maxPrice)} · {t(`binding_${line.bindingLimit}`)}
            </dd>
          </div>
        </dl>
      </CardShell>

      <CardShell label={t("ownership")}>
        <div className="grid gap-3 px-4 pb-2 sm:grid-cols-2">
          {field("arnona", t("arnona"))}
          {field("vaad", t("vaad"))}
          {field("insurance", t("insurance"))}
          {field("maintenance", t("maintenance"))}
        </div>
        <dl className="grid grid-cols-2 gap-3 px-4 pb-4">
          <div>
            <dt className="text-caption text-muted-foreground">{t("monthlyOwnership")}</dt>
            <dd className="tabular-nums">{money(own.totalMonthly)}</dd>
          </div>
          <div>
            <dt className="text-caption text-muted-foreground">{t("yearlyOwnership")}</dt>
            <dd className="tabular-nums">{money(own.totalYearly)}</dd>
          </div>
        </dl>
      </CardShell>

      <CardShell label={t("rental")} className="lg:col-span-2">
        <div className="grid gap-3 px-4 pb-2 sm:grid-cols-3">
          {field("rent", t("rent"))}
          {field("vacancy", t("vacancy"), "numeric")}
          {field("expenses", t("annualExpenses"))}
        </div>
        <dl className="grid grid-cols-2 gap-3 px-4 pb-4 sm:grid-cols-4">
          <div>
            <dt className="text-caption text-muted-foreground">{t("grossYield")}</dt>
            <dd className="tabular-nums">{rental.grossYield}%</dd>
          </div>
          <div>
            <dt className="text-caption text-muted-foreground">{t("netYield")}</dt>
            <dd className="tabular-nums">{rental.netYield}%</dd>
          </div>
          <div>
            <dt className="text-caption text-muted-foreground">{t("annualRent")}</dt>
            <dd className="tabular-nums">{money(rental.annualRent)}</dd>
          </div>
          <div>
            <dt className="text-caption text-muted-foreground">{t("netIncome")}</dt>
            <dd className="tabular-nums">{money(rental.netIncome)}</dd>
          </div>
        </dl>
      </CardShell>
    </div>
  );
}
