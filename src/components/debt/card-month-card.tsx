"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";

import { CardShell } from "@/components/home/card-shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getTransactions } from "@/lib/api";
import { cardBillingMonth, cardMonthTotals, nextChargeDate } from "@/lib/card-month";
import { israelToday } from "@/lib/dates";
import { shekels } from "@/lib/money";

export function CardMonthCard() {
  const t = useTranslations("cardMonth");
  const locale = useLocale();
  const [cycle, setCycle] = useState({ chargeDay: "15", postingDays: "3" });
  const purchases = useQuery({
    queryKey: ["card-month-transactions"],
    queryFn: () => getTransactions({ kind: "expense", limit: 50 }),
  });
  const parsedCycle = {
    chargeDay: Number(cycle.chargeDay) || 15,
    postingDays: Number(cycle.postingDays) || 0,
  };
  const rows = useMemo(
    () =>
      (purchases.data?.transactions ?? []).map((row) => ({
        date: row.date.slice(0, 10),
        amount: Math.abs(row.chargedAmount),
      })),
    [purchases.data],
  );
  const months = cardMonthTotals(rows, parsedCycle);
  const money = (value: number) => shekels(Math.round(value), locale);

  return (
    <CardShell label={t("title")}>
      <div className="grid gap-3 px-4 pb-4 sm:grid-cols-3">
        <div>
          <Label htmlFor="card-charge-day">{t("chargeDay")}</Label>
          <Input
            id="card-charge-day"
            inputMode="numeric"
            value={cycle.chargeDay}
            onChange={(event) => setCycle({ ...cycle, chargeDay: event.target.value })}
          />
        </div>
        <div>
          <Label htmlFor="card-posting-days">{t("postingDays")}</Label>
          <Input
            id="card-posting-days"
            inputMode="numeric"
            value={cycle.postingDays}
            onChange={(event) => setCycle({ ...cycle, postingDays: event.target.value })}
          />
        </div>
        <div>
          <p className="text-caption text-muted-foreground">{t("nextCharge")}</p>
          <p className="font-medium tabular-nums">{nextChargeDate(parsedCycle, israelToday())}</p>
        </div>
        <ul className="divide-y divide-border/60 sm:col-span-3">
          {months.map((month) => (
            <li key={month.month} className="flex items-center justify-between gap-2 py-2">
              <span>{month.month}</span>
              <span className="tabular-nums">
                {money(month.total)} · {month.count}
              </span>
            </li>
          ))}
          {months.length === 0 && (
            <li className="py-2 text-footnote text-muted-foreground">{t("empty")}</li>
          )}
        </ul>
        <p className="text-caption text-muted-foreground sm:col-span-3">{t("hint")}</p>
        <p className="text-caption text-muted-foreground sm:col-span-3">
          {rows[0]
            ? t("example", {
                date: rows[0].date,
                month: cardBillingMonth(rows[0].date, parsedCycle),
              })
            : null}
        </p>
      </div>
    </CardShell>
  );
}
