"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { uiText } from "@/content/ui-text";
import { CardShell } from "@/components/home/card-shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { mortgageMix, prepayVsInvest, rentalYield, saleProceeds } from "@/lib/housing";
import { formatMoney } from "@/lib/money";

export function HousingExtrasCard() {
  const t = useTranslations("housingExtras");
  const locale = useLocale();
  const [form, setForm] = useState({
    balance: "800000",
    rate: "4.5",
    term: "240",
    prepay: "100000",
    annualReturn: "7",
    years: "10",
    total: "1000000",
    fixedShare: "60",
    fixedRate: "4",
    fixedYears: "20",
    variableRate: "5",
    variableYears: "25",
    price: "2500000",
    rent: "6000",
    vacancy: "1",
    expenses: "12000",
    salePrice: "3000000",
    purchasePrice: "2000000",
    mortgageBalance: "1000000",
  });
  const prepay = useMemo(
    () =>
      prepayVsInvest({
        balance: Number(form.balance) || 0,
        annualRatePct: Number(form.rate) || 0,
        termMonths: Number(form.term) || 0,
        prepay: Number(form.prepay) || 0,
        annualReturnPct: Number(form.annualReturn) || 0,
        years: Number(form.years) || 0,
      }),
    [form],
  );
  const mix = useMemo(
    () =>
      mortgageMix({
        total: Number(form.total) || 0,
        fixedSharePct: Number(form.fixedShare) || 0,
        fixedRatePct: Number(form.fixedRate) || 0,
        fixedYears: Number(form.fixedYears) || 0,
        variableRatePct: Number(form.variableRate) || 0,
        variableYears: Number(form.variableYears) || 0,
      }),
    [form],
  );
  const rental = useMemo(
    () =>
      rentalYield({
        monthlyRent: Number(form.rent) || 0,
        propertyValue: Number(form.price) || 0,
        vacancyMonths: Number(form.vacancy) || 0,
        annualExpenses: Number(form.expenses) || 0,
      }),
    [form],
  );
  const sale = useMemo(
    () =>
      saleProceeds({
        salePrice: Number(form.salePrice) || 0,
        purchasePrice: Number(form.purchasePrice) || 0,
        mortgageBalance: Number(form.mortgageBalance) || 0,
      }),
    [form],
  );
  const money = (value: number) => formatMoney(value, { locale, digits: 0 });
  const field = (
    id: keyof typeof form,
    label: string,
    inputMode: "decimal" | "numeric" = "decimal",
  ) => (
    <div>
      <Label htmlFor={`housing-extra-${id}`}>{label}</Label>
      <Input
        id={`housing-extra-${id}`}
        inputMode={inputMode}
        value={form[id]}
        onChange={(event) => setForm({ ...form, [id]: event.target.value })}
      />
    </div>
  );

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <CardShell label={t("prepayTitle")}>
        <div className="grid gap-3 px-4 pb-4 sm:grid-cols-2">
          {field("balance", t("balance"))}
          {field("rate", t("rate"))}
          {field("term", t("term"), "numeric")}
          {field("prepay", t("prepay"))}
          {field("annualReturn", t("annualReturn"))}
          {field("years", t("years"), "numeric")}
          <dl className="grid grid-cols-2 gap-3 sm:col-span-2">
            <div>
              <dt className="text-caption text-muted-foreground">{t("interestSaved")}</dt>
              <dd className="tabular-nums">{money(prepay.interestSaved)}</dd>
            </div>
            <div>
              <dt className="text-caption text-muted-foreground">{t("investmentGain")}</dt>
              <dd className="tabular-nums">{money(prepay.investmentGain)}</dd>
            </div>
          </dl>
          <p className="text-caption text-muted-foreground sm:col-span-2">
            {uiText(
              {
                he: "פירעון מוקדם הוא חיסכון ודאי, ותשואה מהשקעה לא. ההשוואה לא כוללת מס, עמלות ונזילות.",
                en: prepay.note,
              },
              locale,
            )}
          </p>
        </div>
      </CardShell>

      <CardShell label={t("mixTitle")}>
        <div className="grid gap-3 px-4 pb-4 sm:grid-cols-2">
          {field("total", t("total"))}
          {field("fixedShare", t("fixedShare"))}
          {field("fixedRate", t("fixedRate"))}
          {field("fixedYears", t("fixedYears"), "numeric")}
          {field("variableRate", t("variableRate"))}
          {field("variableYears", t("variableYears"), "numeric")}
          <dl className="grid grid-cols-2 gap-3 sm:col-span-2">
            <div>
              <dt className="text-caption text-muted-foreground">{t("blendedMonthly")}</dt>
              <dd className="tabular-nums">{money(mix.blendedMonthly)}</dd>
            </div>
            <div>
              <dt className="text-caption text-muted-foreground">{t("blendedRate")}</dt>
              <dd className="tabular-nums">{mix.blendedRatePct}%</dd>
            </div>
          </dl>
        </div>
      </CardShell>

      <CardShell label={t("propertyTitle")} className="lg:col-span-2">
        <div className="grid gap-3 px-4 pb-4 sm:grid-cols-3">
          {field("price", t("price"))}
          {field("rent", t("rent"))}
          {field("vacancy", t("vacancy"), "numeric")}
          {field("expenses", t("expenses"))}
          {field("salePrice", t("salePrice"))}
          {field("purchasePrice", t("purchasePrice"))}
          {field("mortgageBalance", t("mortgageBalance"))}
          <dl className="grid grid-cols-2 gap-3 sm:col-span-3 lg:grid-cols-4">
            <div>
              <dt className="text-caption text-muted-foreground">{t("grossYield")}</dt>
              <dd className="tabular-nums">{rental.grossYield}%</dd>
            </div>
            <div>
              <dt className="text-caption text-muted-foreground">{t("netYield")}</dt>
              <dd className="tabular-nums">{rental.netYield}%</dd>
            </div>
            <div>
              <dt className="text-caption text-muted-foreground">{t("netProceeds")}</dt>
              <dd className="tabular-nums">{money(sale.netProceeds)}</dd>
            </div>
            <div>
              <dt className="text-caption text-muted-foreground">{t("capitalGainsTax")}</dt>
              <dd className="tabular-nums">{money(sale.capitalGainsTax)}</dd>
            </div>
          </dl>
          <p className="text-caption text-muted-foreground sm:col-span-3">
            {uiText(
              {
                he: "היטל השבחה, אם יש, נקבע בוועדה המקומית. כדאי לבדוק את החישוב הרשמי לפני מכירה.",
                en: sale.bettermentLevyNote,
              },
              locale,
            )}
          </p>
        </div>
      </CardShell>
    </div>
  );
}
