"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { uiText } from "@/content/ui-text";
import { CardShell } from "@/components/home/card-shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { PensionHolding } from "@/lib/pension-overview";
import {
  fundIncomeSource,
  householdRetirementIncome,
  nationalInsuranceSource,
} from "@/lib/retirement-income";
import { estimate161d, FORM_161D_2026 } from "@/lib/form-161d";
import { shekels } from "@/lib/money";

export function RetirementPlanningCard({ holdings }: { holdings: PensionHolding[] }) {
  const t = useTranslations("retirementPlanning");
  const locale = useLocale();
  const [years, setYears] = useState("30");
  const [pensionYears, setPensionYears] = useState("30");
  const [severance, setSeverance] = useState("0");

  const income = useMemo(() => {
    const sources = holdings.map(fundIncomeSource);
    sources.push(nationalInsuranceSource({ contributionYears: Number(years) || 0 }));
    return householdRetirementIncome([
      {
        id: "household",
        name: t("household"),
        retirementAge: 67,
        sources,
      },
    ]);
  }, [holdings, years, t]);

  const estimate = useMemo(
    () =>
      estimate161d({
        monthlyPension: income.total,
        serviceYears: Number(pensionYears) || 0,
        pastExemptSeverance: Number(severance) || 0,
        pastExemptConversion: 0,
      }),
    [income.total, pensionYears, severance],
  );
  const money = (value: number) => shekels(Math.round(value), locale);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <CardShell label={t("incomeTitle")}>
        <div className="grid gap-3 px-4 pb-4">
          <div>
            <Label htmlFor="ni-years">{t("contributionYears")}</Label>
            <Input
              id="ni-years"
              inputMode="numeric"
              value={years}
              onChange={(event) => setYears(event.target.value)}
            />
          </div>
          <dl className="grid grid-cols-2 gap-3">
            <div>
              <dt className="text-caption text-muted-foreground">{t("monthlyTotal")}</dt>
              <dd className="text-title tabular-nums">{money(income.total)}</dd>
            </div>
            <div>
              <dt className="text-caption text-muted-foreground">{t("missing")}</dt>
              <dd className="tabular-nums">
                {income.missing.length === 0 ? t("none") : income.missing.length}
              </dd>
            </div>
          </dl>
          <ul className="divide-y divide-border/60">
            {income.members[0]?.sources.map((source) => (
              <li key={source.id} className="flex items-center justify-between gap-2 py-2">
                <span className="min-w-0 truncate text-footnote">
                  {source.kind === "national_insurance"
                    ? t("nationalInsurancePension")
                    : source.label}
                </span>
                <span className="tabular-nums">
                  {source.monthlyAmount == null ? t("notReported") : money(source.monthlyAmount)}
                </span>
              </li>
            ))}
          </ul>
          <p className="text-caption text-muted-foreground">{t("incomeHint")}</p>
        </div>
      </CardShell>

      <CardShell label={t("formTitle")}>
        <div className="grid gap-3 px-4 pb-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="161d-years">{t("serviceYears")}</Label>
            <Input
              id="161d-years"
              inputMode="numeric"
              value={pensionYears}
              onChange={(event) => setPensionYears(event.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="161d-severance">{t("pastSeverance")}</Label>
            <Input
              id="161d-severance"
              inputMode="decimal"
              value={severance}
              onChange={(event) => setSeverance(event.target.value)}
            />
          </div>
          <dl className="grid grid-cols-2 gap-3 sm:col-span-2">
            <div>
              <dt className="text-caption text-muted-foreground">{t("monthlyExemption")}</dt>
              <dd className="text-title tabular-nums">{money(estimate.monthlyExemption)}</dd>
            </div>
            <div>
              <dt className="text-caption text-muted-foreground">{t("monthlyTaxable")}</dt>
              <dd className="tabular-nums">{money(estimate.monthlyTaxable)}</dd>
            </div>
            <div>
              <dt className="text-caption text-muted-foreground">{t("range")}</dt>
              <dd className="tabular-nums">
                {money(estimate.range.low)}–{money(estimate.range.high)}
              </dd>
            </div>
            <div>
              <dt className="text-caption text-muted-foreground">{t("basket")}</dt>
              <dd className="tabular-nums">{money(estimate.remainingBasket)}</dd>
            </div>
          </dl>
          <p className="text-caption text-muted-foreground sm:col-span-2">
            {uiText({ he: "טופס 161ד", en: "Form 161d" }, locale)} · {FORM_161D_2026.year} ·{" "}
            <a
              href={FORM_161D_2026.source}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-primary hover:underline"
            >
              {uiText({ he: "מקור רשמי", en: "Official source" }, locale)}
            </a>
          </p>
        </div>
      </CardShell>
    </div>
  );
}
