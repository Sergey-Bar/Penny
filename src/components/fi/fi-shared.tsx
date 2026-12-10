"use client";

import { useTranslations } from "next-intl";
import { NumberField, numberError } from "@/components/ui/number-field";

export function Stat({
  label,
  value,
  hint,
  ltr,
}: {
  label: string;
  value: string;
  hint?: string;
  /** Percentages and figures keep their own direction inside Hebrew. */ ltr?: boolean;
}) {
  return (
    <div title={hint} className="flex flex-col">
      <dt className="text-caption text-pretty text-muted-foreground">{label}</dt>
      <dd className="figure mt-auto pt-1 text-[1.75rem] leading-tight">
        {ltr ? <bdi dir="ltr">{value}</bdi> : value}
      </dd>
    </div>
  );
}

/** Counts and ages, not money: no ₪ unit. */
const UNITLESS = /(years|Years|trades|age|factor|-km\w+)$/;

export function Field({
  id,
  label,
  value,
  placeholder,
  onChange,
  suffix,
}: {
  id: string;
  label: string;
  value: string;
  placeholder?: string;
  onChange: (v: string) => void;
  suffix?: string;
}) {
  const tc = useTranslations("calculators");
  // Some labels carry their own trailing "₪"; the unit sits in the field instead.
  const unit = suffix ?? (UNITLESS.test(id) ? undefined : "₪");
  return (
    <NumberField
      id={id}
      label={label.replace(/\s*₪\s*$/, "")}
      unit={unit}
      value={value}
      placeholder={placeholder}
      onChange={onChange}
      error={numberError(value, tc("invalid"))}
    />
  );
}

export function Row({ label, before, after }: { label: string; before: string; after: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-end tabular-nums">
        <span className="text-muted-foreground line-through decoration-1">{before}</span>
        <span className="ms-2 font-semibold">{after}</span>
      </dd>
    </div>
  );
}

export function ResultRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-semibold">{value}</dd>
    </div>
  );
}
