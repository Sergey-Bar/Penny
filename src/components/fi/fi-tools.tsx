"use client";

import { useLocale, useTranslations } from "next-intl";
import { fmt, shekels } from "@/lib/money";
import { carCost, fiNumber, type CarInputs } from "@/lib/fi";
import { CardShell } from "@/components/home/card-shell";
import { Field } from "./fi-shared";
import { useStored } from "./fi-hooks";

const CAR_FIELDS: (keyof CarInputs)[] = [
  "purchasePrice",
  "currentValue",
  "kmDriven",
  "kmPerYear",
  "kmPerLiter",
  "fuelPrice",
  "annualTest",
  "annualInsurance",
  "annualMaintenance",
];

export function CarCalculator({ rate }: { rate: number }) {
  const t = useTranslations("fi");
  const locale = useLocale();
  const [car, setCar] = useStored<Record<keyof CarInputs, string>>("fi-car", {
    purchasePrice: "",
    currentValue: "",
    kmDriven: "",
    kmPerYear: "",
    kmPerLiter: "",
    fuelPrice: "7.2",
    annualTest: "",
    annualInsurance: "",
    annualMaintenance: "",
  });
  const values = Object.fromEntries(
    CAR_FIELDS.map((k) => [k, Number(car[k]) || 0]),
  ) as unknown as CarInputs;
  const result = carCost(values);

  return (
    <CardShell label={t("carTitle")}>
      <div className="grid grid-cols-2 gap-3">
        {CAR_FIELDS.map((k) => (
          <Field
            key={k}
            id={`car-${k}`}
            label={t(`car_${k}`)}
            value={car[k]}
            onChange={(v) => setCar({ ...car, [k]: v })}
          />
        ))}
      </div>
      {result && result.perYear > 0 ? (
        <div className="mt-5 space-y-1">
          <p className="figure text-[2rem] leading-tight">
            {t("carPerYear", { amount: shekels(result.perYear, locale) })}
          </p>
          <p className="text-footnote text-muted-foreground">
            {t("carDetail", {
              perKm: fmt(result.perKm, locale, 2),
              years: fmt(result.years, locale, 1),
              fi: shekels(fiNumber(result.perYear, rate), locale),
            })}
          </p>
        </div>
      ) : (
        <p className="mt-5 text-footnote text-muted-foreground">{t("carEmpty")}</p>
      )}
    </CardShell>
  );
}
