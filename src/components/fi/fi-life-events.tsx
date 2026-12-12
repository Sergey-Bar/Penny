"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Plus, X } from "lucide-react";
import type { LifeEvent } from "@/lib/plan";
import { fmt } from "@/lib/money";
import { Button } from "@/components/ui/button";
import { CardShell } from "@/components/home/card-shell";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const PRESETS: { key: string; amount: number; monthlyChange: number }[] = [
  { key: "apartment", amount: -400_000, monthlyChange: 0 },
  { key: "child", amount: -20_000, monthlyChange: 2_000 },
  { key: "sabbatical", amount: -120_000, monthlyChange: 0 },
  { key: "mortgageEnd", amount: 0, monthlyChange: -6_500 },
  { key: "car", amount: -150_000, monthlyChange: 500 },
];

export function LifeEvents({
  events,
  plainYears,
  years,
  onSave,
}: {
  events: LifeEvent[];
  plainYears: number | null;
  years: number | null;
  onSave: (e: LifeEvent[]) => void;
}) {
  const tt = useTranslations("tools");
  const locale = useLocale();
  // Typing edits a local copy; it is saved when a field loses focus, so the plan isn't written on every key.
  const [rows, setRows] = useState(events);
  useEffect(() => setRows(events), [events]); // eslint-disable-line react-hooks/set-state-in-effect -- follow saved plan
  const edit = (i: number, k: keyof LifeEvent, v: string) =>
    setRows(rows.map((r, j) => (j === i ? { ...r, [k]: k === "name" ? v : Number(v) || 0 } : r)));
  const add = (r: LifeEvent) => onSave([...rows, r].slice(0, 12));
  const delta = years == null || plainYears == null ? null : years - plainYears;

  return (
    <CardShell label={tt("eventsTitle")} className="lg:col-span-2">
      <p className="text-footnote text-pretty">
        {!events.length
          ? tt("eventsEmpty")
          : years == null
            ? tt("eventsNever")
            : delta == null || Math.abs(delta) < 0.05
              ? tt("eventsNoEffect")
              : delta > 0
                ? tt("eventsDelay", { years: fmt(delta, locale, 1) })
                : tt("eventsSooner", { years: fmt(-delta, locale, 1) })}
      </p>
      {rows.length > 0 && (
        <ul className="mt-4 space-y-3">
          {rows.map((r, i) => (
            <li
              key={i}
              className="grid grid-cols-[1fr_5rem_7rem_7rem_auto] items-end gap-2"
              onBlur={() => onSave(rows)}
            >
              <EventInput
                id={`ev-name-${i}`}
                label={tt("eventName")}
                value={r.name}
                onChange={(v) => edit(i, "name", v)}
                text
              />
              <EventInput
                id={`ev-year-${i}`}
                label={tt("eventYear")}
                value={String(r.year)}
                onChange={(v) => edit(i, "year", v)}
              />
              <EventInput
                id={`ev-amount-${i}`}
                label={tt("eventAmount")}
                value={String(r.amount)}
                onChange={(v) => edit(i, "amount", v)}
              />
              <EventInput
                id={`ev-monthly-${i}`}
                label={tt("eventMonthly")}
                value={String(r.monthlyChange)}
                onChange={(v) => edit(i, "monthlyChange", v)}
              />
              <IconButton
                label={tt("eventRemove", { name: r.name || "" })}
                variant="ghost"
                onClick={() => onSave(rows.filter((_, j) => j !== i))}
              >
                <X className="size-4" aria-hidden />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
      {rows.length < 12 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <Button
              key={p.key}
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                add({
                  name: tt(`preset_${p.key}`),
                  year: new Date().getFullYear() + 2,
                  amount: p.amount,
                  monthlyChange: p.monthlyChange,
                })
              }
            >
              <Plus className="size-3.5" aria-hidden />
              {tt(`preset_${p.key}`)}
            </Button>
          ))}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() =>
              add({ name: "", year: new Date().getFullYear() + 1, amount: 0, monthlyChange: 0 })
            }
          >
            <Plus className="size-3.5" aria-hidden />
            {tt("eventCustom")}
          </Button>
        </div>
      )}
      <p className="mt-3 text-caption text-muted-foreground">{tt("eventsNote")}</p>
    </CardShell>
  );
}

function EventInput({
  id,
  label,
  value,
  onChange,
  text,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  text?: boolean;
}) {
  return (
    <div className="min-w-0 space-y-1">
      <Label htmlFor={id} className="text-caption text-muted-foreground">
        {label}
      </Label>
      <Input
        id={id}
        type={text ? "text" : "number"}
        inputMode={text ? undefined : "numeric"}
        dir={text ? undefined : "ltr"}
        maxLength={40}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="tabular-nums"
      />
    </div>
  );
}
