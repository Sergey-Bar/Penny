"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";

import { uiText } from "@/content/ui-text";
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
  defaultTaxProfile,
  estimateSale,
  estimateYear,
  offsetLosses,
  taxSource,
  whatIfSell,
  type TaxProfile,
} from "@/lib/tax-center";
import { formatCurrency } from "@/lib/money";

const money0 = (value: number, locale: string) => formatCurrency(value, "ILS", locale, 0);

export function TaxWhatIfCard() {
  const t = useTranslations("taxWhatIf");
  const locale = useLocale();
  const [form, setForm] = useState({
    cost: "10000",
    proceeds: "14000",
    cpi: "1.1",
    otherIncome: "0",
    carryLoss: "0",
    shareholder: "no",
    years: "2",
    annualReturn: "8",
    annualCpi: "2.5",
    gains: "20000",
    losses: "5000",
  });

  const profile: TaxProfile = useMemo(
    () => ({
      ...defaultTaxProfile(2026),
      substantialShareholder: form.shareholder === "yes",
      otherAnnualIncome: Number(form.otherIncome) || 0,
      carryForwardLoss: Number(form.carryLoss) || 0,
    }),
    [form.shareholder, form.otherIncome, form.carryLoss],
  );
  const sale = {
    acquiredAt: "2024-01-01",
    soldAt: "2026-12-08",
    costIls: Number(form.cost) || 0,
    proceedsIls: Number(form.proceeds) || 0,
    cpiFactor: Number(form.cpi) || 1,
  };
  const estimate = estimateSale(profile, sale);
  const later = whatIfSell(profile, sale, {
    years: Number(form.years) || 0,
    annualReturnPct: Number(form.annualReturn) || 0,
    annualCpiPct: Number(form.annualCpi) || 0,
  });
  const year = estimateYear(profile, Number(form.gains) || 0, Number(form.losses) || 0);
  const offset = offsetLosses(
    Number(form.gains) || 0,
    Number(form.losses) || 0,
    profile.carryForwardLoss,
  );
  const field = (
    id: keyof typeof form,
    label: string,
    inputMode: "decimal" | "numeric" = "decimal",
  ) => (
    <div className="space-y-1.5">
      <Label htmlFor={`tax-${id}`}>{label}</Label>
      <Input
        id={`tax-${id}`}
        inputMode={inputMode}
        value={form[id]}
        onChange={(event) => setForm({ ...form, [id]: event.target.value })}
      />
    </div>
  );

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <CardShell label={t("profileTitle")}>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="tax-shareholder">{t("profile")}</Label>
            <Select
              value={form.shareholder}
              onValueChange={(value) => setForm({ ...form, shareholder: value ?? "no" })}
            >
              <SelectTrigger id="tax-shareholder">
                <SelectValue>{(v) => t(v === "yes" ? "substantial" : "individual")}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="no">{t("individual")}</SelectItem>
                <SelectItem value="yes">{t("substantial")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {field("otherIncome", t("otherIncome"))}
          {field("carryLoss", t("carryLoss"))}
          {field("years", t("holdingYears"), "numeric")}
          <p className="text-caption text-muted-foreground sm:col-span-2">
            {uiText(
              {
                he: "פקודת מס הכנסה, סעיף 91: שיעור מס רווח הון",
                en: taxSource("capital-gains")?.title ?? "",
              },
              locale,
            )}
          </p>
        </div>
      </CardShell>

      <CardShell label={t("saleTitle")}>
        <div className="grid gap-3 sm:grid-cols-2">
          {field("cost", t("cost"))}
          {field("proceeds", t("proceeds"))}
          {field("cpi", t("cpi"))}
          <dl className="grid grid-cols-2 gap-3 sm:col-span-2">
            <div>
              <dt className="text-caption text-muted-foreground">{t("realGain")}</dt>
              <dd className="tabular-nums">{money0(estimate.realGain, locale)}</dd>
            </div>
            <div>
              <dt className="text-caption text-muted-foreground">{t("taxRange")}</dt>
              <dd className="tabular-nums">
                {money0(estimate.range.low, locale)}–{money0(estimate.range.high, locale)}
              </dd>
            </div>
            <div>
              <dt className="text-caption text-muted-foreground">{t("usedLoss")}</dt>
              <dd className="tabular-nums">{money0(estimate.usedLoss, locale)}</dd>
            </div>
            <div>
              <dt className="text-caption text-muted-foreground">{t("remainingLoss")}</dt>
              <dd className="tabular-nums">{money0(estimate.remainingLoss, locale)}</dd>
            </div>
          </dl>
        </div>
      </CardShell>

      <CardShell label={t("whatIfTitle")}>
        <div className="grid gap-3 sm:grid-cols-2">
          {field("annualReturn", t("annualReturn"))}
          {field("annualCpi", t("annualCpi"))}
          <dl className="grid grid-cols-2 gap-3 sm:col-span-2">
            <div>
              <dt className="text-caption text-muted-foreground">{t("keepNow")}</dt>
              <dd className="tabular-nums">{money0(later.keepNow, locale)}</dd>
            </div>
            <div>
              <dt className="text-caption text-muted-foreground">{t("keepLater")}</dt>
              <dd className="tabular-nums">{money0(later.keepLater, locale)}</dd>
            </div>
          </dl>
          <p className="text-footnote text-muted-foreground sm:col-span-2">
            {t(later.keepLater >= later.keepNow ? "waitBetter" : "sellBetter")}
          </p>
        </div>
      </CardShell>

      <CardShell label={t("lossTitle")}>
        <div className="grid gap-3 sm:grid-cols-2">
          {field("gains", t("gains"))}
          {field("losses", t("losses"))}
          <dl className="grid grid-cols-2 gap-3 sm:col-span-2">
            <div>
              <dt className="text-caption text-muted-foreground">{t("taxableGain")}</dt>
              <dd className="tabular-nums">{money0(offset.taxableGain, locale)}</dd>
            </div>
            <div>
              <dt className="text-caption text-muted-foreground">{t("carryForwardOut")}</dt>
              <dd className="tabular-nums">{money0(offset.carryForwardOut, locale)}</dd>
            </div>
            <div>
              <dt className="text-caption text-muted-foreground">{t("yearTax")}</dt>
              <dd className="tabular-nums">{money0(year.estimatedTax, locale)}</dd>
            </div>
            <div>
              <dt className="text-caption text-muted-foreground">{t("yearRange")}</dt>
              <dd className="tabular-nums">
                {money0(year.range.low, locale)}–{money0(year.range.high, locale)}
              </dd>
            </div>
          </dl>
          <p className="text-caption text-muted-foreground sm:col-span-2">{t("estimateHint")}</p>
        </div>
      </CardShell>
    </div>
  );
}
