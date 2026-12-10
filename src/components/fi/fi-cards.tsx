"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { fmt, shekels } from "@/lib/money";
import {
  coastCheck,
  fiBridge,
  fiNumber,
  fireVariants,
  yearsBySavingsRate,
  yearsToTarget,
} from "@/lib/fi";
import { IL } from "@/lib/il-defaults";
import { translateCategoryName } from "@/lib/i18n-data";
import { cn } from "@/lib/utils";
import type { FiPayload } from "@/lib/types";
import { CardShell } from "@/components/home/card-shell";
import { Label } from "@/components/ui/label";
import { Field, ResultRow, Row } from "./fi-shared";
import { useStored } from "./fi-hooks";

export function AggressiveSaving({
  spend,
  income,
  savings,
  annualReturn,
  rate,
}: {
  spend: number;
  income: number;
  savings: number;
  annualReturn: number;
  rate: number;
}) {
  const t = useTranslations("fi");
  const locale = useLocale();
  const [cut, setCut] = useState(1000);
  const after = Math.max(0, spend - cut);
  const before = {
    target: fiNumber(spend * 12, rate),
    years: yearsToTarget(
      savings,
      Math.max(0, income - spend),
      annualReturn,
      fiNumber(spend * 12, rate),
    ),
  };
  const next = {
    target: fiNumber(after * 12, rate),
    years: yearsToTarget(
      savings,
      Math.max(0, income - after),
      annualReturn,
      fiNumber(after * 12, rate),
    ),
  };
  const yearsText = (y: number | null) =>
    y == null ? t("never") : y === 0 ? t("already") : t("years", { years: fmt(y, locale, 1) });

  return (
    <CardShell label={t("cutTitle")}>
      <Label htmlFor="fi-cut">{t("cutLabel", { amount: shekels(cut, locale) })}</Label>
      <input
        id="fi-cut"
        type="range"
        min={0}
        max={Math.max(500, Math.round(spend / 2 / 100) * 100)}
        step={100}
        value={cut}
        onChange={(e) => setCut(Number(e.target.value))}
        className="mt-3 w-full accent-[var(--foreground)]"
      />
      <dl className="mt-5 space-y-3 text-footnote">
        <Row
          label={t("yourNumber")}
          before={shekels(before.target, locale)}
          after={shekels(next.target, locale)}
        />
        <Row label={t("timeToFi")} before={yearsText(before.years)} after={yearsText(next.years)} />
      </dl>
      <p className="mt-4 text-footnote">
        {t("cutResult", {
          factor: Math.round(12 / rate),
          amount: shekels(before.target - next.target, locale),
        })}
      </p>
    </CardShell>
  );
}

/** Assumed inflation for turning the nominal return into a real one. shortcut: fixed 2.5%; upgrade to data.inflation if it drifts. */
const BRIDGE_INFLATION = 0.025;

/** Early retirement: the gap years until pensions start, whether you can stop saving now, and years to FI by savings rate. */
export function Bridge({
  age,
  years,
  spend,
  income,
  savings,
  annualReturn,
  rate,
}: {
  age: number | null;
  years: number | null;
  spend: number;
  income: number;
  savings: number;
  annualReturn: number;
  rate: number;
}) {
  const t = useTranslations("fi");
  const locale = useLocale();
  const [v, setV] = useStored("fi-bridge", { age: "", pension: "" });
  const myAge = v.age.trim() !== "" && Number.isFinite(Number(v.age)) ? Number(v.age) : (age ?? 40);
  const pension = Number(v.pension) || 0;
  const real = Math.max(0, annualReturn - BRIDGE_INFLATION);
  const fiAge = years == null ? null : myAge + years;
  const b = fiBridge({
    fiAge: fiAge ?? IL.pensionAge,
    pensionAge: IL.pensionAge,
    monthlySpend: spend,
    monthlyPension: pension,
    withdrawalRate: rate,
    realReturn: real,
  });
  const coast = coastCheck(savings, real, IL.pensionAge - myAge, b.after);
  const table = yearsBySavingsRate(income, savings, annualReturn, rate);
  const current = income > 0 ? (income - spend) / income : 0;
  const closest = table.reduce(
    (a, r) => (Math.abs(r.rate - current) < Math.abs(a.rate - current) ? r : a),
    table[0],
  );

  return (
    <CardShell label={t("bridgeTitle")} className="lg:col-span-2">
      <p className="text-caption text-pretty text-muted-foreground">
        {t("bridgeIntro", { age: IL.pensionAge })}
      </p>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Field
          id="bridge-age"
          label={t("bridgeAge")}
          value={v.age}
          placeholder={String(myAge)}
          onChange={(x) => setV({ ...v, age: x })}
        />
        <Field
          id="bridge-pension"
          label={t("bridgePension", { age: IL.pensionAge })}
          value={v.pension}
          placeholder="0"
          onChange={(x) => setV({ ...v, pension: x })}
        />
      </div>
      <div className="mt-5 grid gap-6 md:grid-cols-3" aria-live="polite">
        <div>
          <h3 className="text-footnote font-semibold">{t("bridgeGapTitle")}</h3>
          <p className="mt-1 text-footnote text-pretty">
            {fiAge == null
              ? t("bridgeNoFi")
              : b.gapYears === 0
                ? t("bridgeNoGap", { age: IL.pensionAge })
                : t("bridgeGap", {
                    fiAge: Math.round(fiAge),
                    years: fmt(b.gapYears, locale, 0),
                    age: IL.pensionAge,
                  })}
          </p>
          {fiAge != null && b.gapYears > 0 && (
            <dl className="mt-2 space-y-1.5 text-footnote tabular-nums">
              <ResultRow label={t("bridgeCapital")} value={shekels(b.bridge, locale)} />
              <ResultRow
                label={t("bridgeAfter", { age: IL.pensionAge })}
                value={shekels(b.after, locale)}
              />
              <ResultRow label={t("bridgeTotal")} value={shekels(b.total, locale)} />
            </dl>
          )}
        </div>
        <div>
          <h3 className="text-footnote font-semibold">{t("coastTitle")}</h3>
          <p className="mt-1 text-footnote text-pretty">
            {myAge >= IL.pensionAge
              ? t("coastPast", { age: IL.pensionAge })
              : coast.canStop
                ? t("coastYes", { amount: shekels(coast.atTarget, locale), age: IL.pensionAge })
                : t("coastNo", {
                    need: shekels(coast.coastNumber, locale),
                    have: shekels(savings, locale),
                  })}
          </p>
          <p className="mt-1 text-caption text-pretty text-muted-foreground">{t("coastHint")}</p>
        </div>
        <div>
          <h3 className="text-footnote font-semibold">{t("rateTitle")}</h3>
          <div className="overflow-x-auto">
            <table className="mt-1 w-full text-footnote tabular-nums">
              <thead className="sr-only">
                <tr>
                  <th>{t("rateCol")}</th>
                  <th>{t("rateYearsCol")}</th>
                </tr>
              </thead>
              <tbody>
                {table.map((r) => (
                  <tr
                    key={r.rate}
                    className={cn(r === closest && "font-semibold text-primary")}
                    aria-current={r === closest || undefined}
                  >
                    <td className="py-0.5">
                      <bdi dir="ltr">{Math.round(r.rate * 100)}%</bdi>
                    </td>
                    <td className="py-0.5 text-end">
                      {r.years == null
                        ? t("never")
                        : r.years === 0
                          ? t("already")
                          : t("years", { years: fmt(r.years, locale, 1) })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <p className="mt-4 text-caption text-pretty text-muted-foreground">
        {t("bridgeNote", { infl: BRIDGE_INFLATION * 100 })}
      </p>
    </CardShell>
  );
}

export function Inflation({ data }: { data: FiPayload["inflation"] }) {
  const t = useTranslations("fi");
  const tCat = useTranslations("categoriesSeeded");
  const pct = (n: number) => `${n >= 0 ? "+" : "−"}${(Math.abs(n) * 100).toFixed(1)}%`;
  return (
    <CardShell label={t("inflationTitle")}>
      {data.rate == null ? (
        <p className="text-footnote text-muted-foreground">{t("inflationEmpty")}</p>
      ) : (
        <>
          <p className="figure text-[2.5rem] leading-none" dir="ltr">
            {pct(data.rate)}
          </p>
          <p className="mt-2 text-caption text-muted-foreground">{t("inflationHint")}</p>
          <ul className="mt-5 space-y-2">
            {data.categories.slice(0, 6).map((c) => (
              <li
                key={c.categoryId}
                className="flex items-baseline justify-between gap-3 text-footnote"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className="size-2 shrink-0 rounded-full"
                    style={{ backgroundColor: c.color }}
                    aria-hidden
                  />
                  <span className="truncate">{translateCategoryName(c.name, tCat)}</span>
                </span>
                <span
                  className={cn(
                    "shrink-0 font-medium tabular-nums",
                    c.change > 0 ? "text-status-over" : "text-status-on-track",
                  )}
                  dir="ltr"
                >
                  {pct(c.change)}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </CardShell>
  );
}

/** FIRE variants as cards: lean, today's life, fat, and coast. */
export function FireVariants({
  spend,
  savings,
  monthlySaving,
  annualReturn,
  rate,
  yearsToRetirement,
}: {
  spend: number;
  savings: number;
  monthlySaving: number;
  annualReturn: number;
  rate: number;
  yearsToRetirement: number | null;
}) {
  const t = useTranslations("fi");
  const locale = useLocale();
  const v = fireVariants({
    monthlySpend: spend,
    savings,
    monthlySaving,
    annualReturn,
    withdrawalRate: rate,
    yearsToRetirement,
  });
  const money = (n: number) => shekels(Math.round(n), locale);
  const when = (y: number | null) =>
    y == null
      ? t("variantNever")
      : y === 0
        ? t("variantReached")
        : t("variantIn", { years: Math.round(y * 10) / 10 });
  const cards = [
    { key: "lean", ...v.lean, hint: t("variantLeanHint") },
    { key: "regular", ...v.regular, hint: t("variantRegularHint") },
    { key: "fat", ...v.fat, hint: t("variantFatHint") },
  ];
  return (
    <CardShell label={t("variantsTitle")} className="lg:col-span-3">
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => (
          <li
            key={c.key}
            className={`rounded-xl border p-4 ${c.key === "regular" ? "border-primary bg-primary/5" : "border-border"}`}
          >
            <p className="text-xs font-semibold text-muted-foreground">{t(`variant_${c.key}`)}</p>
            <bdi data-money className="mt-1 block text-xl font-semibold tabular-nums">
              {Number.isFinite(c.target) ? money(c.target) : "—"}
            </bdi>
            <p className="mt-1 text-xs text-muted-foreground">{c.hint}</p>
            <p className="mt-2 text-sm font-medium">{when(c.years)}</p>
          </li>
        ))}
        <li className="rounded-xl border border-border p-4">
          <p className="text-xs font-semibold text-muted-foreground">{t("variant_coast")}</p>
          {v.coast ? (
            <>
              <bdi data-money className="mt-1 block text-xl font-semibold tabular-nums">
                {money(v.coast.coastNumber)}
              </bdi>
              <p className="mt-1 text-xs text-muted-foreground">{t("variantCoastHint")}</p>
              <p
                className={`mt-2 text-sm font-medium ${v.coast.canStop ? "text-status-on-track" : ""}`}
              >
                {v.coast.canStop
                  ? t("variantCoastDone")
                  : t("variantCoastLeft", { amount: money(v.coast.coastNumber - savings) })}
              </p>
            </>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">{t("variantCoastNeedsAge")}</p>
          )}
        </li>
      </ul>
    </CardShell>
  );
}
