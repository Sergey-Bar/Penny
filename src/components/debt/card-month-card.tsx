"use client";

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";

import { intlLocale } from "@/i18n/locales";
import { CardShell } from "@/components/home/card-shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getInboxAccounts, getTransactions, updateAccountCardCycle } from "@/lib/api";
import {
  cardBillingMonth,
  cardMonthTotals,
  nextChargeDate,
  parseCardCycle,
  type CardCycle,
} from "@/lib/card-month";
import { israelToday } from "@/lib/dates";
import { shekels } from "@/lib/money";

export function CardMonthCard() {
  const t = useTranslations("cardMonth");
  const locale = useLocale();
  const qc = useQueryClient();
  const accounts = useQuery({ queryKey: ["accounts"], queryFn: getInboxAccounts });
  const cards = useMemo(
    () => (accounts.data?.accounts ?? []).filter((account) => account.kind === "card"),
    [accounts.data],
  );
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const selected = cards.find((card) => card.id === selectedId) ?? cards[0] ?? null;
  const storedCycle: CardCycle = {
    chargeDay: selected?.cardChargeDay ?? 15,
    postingDays: selected?.cardPostingDays ?? 3,
  };
  const [draft, setDraft] = useState<{
    key: string;
    chargeDay: string;
    postingDays: string;
  } | null>(null);
  const key = `${selected?.id ?? "none"}:${storedCycle.chargeDay}:${storedCycle.postingDays}`;
  const cycle = draft?.key === key ? draft : null;
  const chargeDay = cycle?.chargeDay ?? String(storedCycle.chargeDay);
  const postingDays = cycle?.postingDays ?? String(storedCycle.postingDays);
  const parsedCycle = {
    chargeDay: Number(chargeDay) || 15,
    postingDays: Number(postingDays) || 0,
  };
  const purchases = useQuery({
    queryKey: ["card-month-transactions", selected?.number ?? "all"],
    queryFn: () =>
      getTransactions({
        kind: "expense",
        limit: 50,
        ...(selected ? { account: selected.number } : {}),
      }),
  });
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

  const day = (iso: string) =>
    new Intl.DateTimeFormat(intlLocale(locale), {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(new Date(`${iso}T12:00:00`));
  const monthName = (month: string) =>
    new Intl.DateTimeFormat(intlLocale(locale), { month: "long", year: "numeric" }).format(
      new Date(`${month}-15T12:00:00`),
    );

  const persist = () => {
    if (!selected) return;
    const parsed = parseCardCycle({ chargeDay, postingDays });
    if (typeof parsed === "string") {
      toast.error(parsed);
      return;
    }
    if (
      parsed.chargeDay === storedCycle.chargeDay &&
      parsed.postingDays === storedCycle.postingDays
    )
      return;
    void updateAccountCardCycle(selected.id, {
      cardChargeDay: parsed.chargeDay,
      cardPostingDays: parsed.postingDays,
    })
      .then(() => qc.invalidateQueries({ queryKey: ["accounts"] }))
      .catch((error: unknown) =>
        toast.error(error instanceof Error ? error.message : t("saveFailed")),
      );
  };

  return (
    <CardShell label={t("title")}>
      <div className="grid gap-3 px-4 pb-4 sm:grid-cols-3">
        {cards.length > 1 && (
          <div className="sm:col-span-3">
            <Label htmlFor="card-month-account">{t("card")}</Label>
            <select
              id="card-month-account"
              className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={selected?.id ?? ""}
              onChange={(event) => setSelectedId(Number(event.target.value) || null)}
            >
              {cards.map((card) => (
                <option key={card.id} value={card.id}>
                  {card.label}
                </option>
              ))}
            </select>
          </div>
        )}
        <div>
          <Label htmlFor="card-charge-day">{t("chargeDay")}</Label>
          <Input
            id="card-charge-day"
            inputMode="numeric"
            value={chargeDay}
            onChange={(event) => setDraft({ key, chargeDay: event.target.value, postingDays })}
            onBlur={persist}
          />
        </div>
        <div>
          <Label htmlFor="card-posting-days">{t("postingDays")}</Label>
          <Input
            id="card-posting-days"
            inputMode="numeric"
            value={postingDays}
            onChange={(event) => setDraft({ key, chargeDay, postingDays: event.target.value })}
            onBlur={persist}
          />
        </div>
        <div>
          <p className="text-caption text-muted-foreground">{t("nextCharge")}</p>
          <p className="font-medium tabular-nums">
            {day(nextChargeDate(parsedCycle, israelToday()))}
          </p>
        </div>
        <ul className="divide-y divide-border/60 sm:col-span-3">
          {months.map((month) => (
            <li key={month.month} className="flex items-center justify-between gap-2 py-2">
              <span>{monthName(month.month)}</span>
              <span className="tabular-nums">{money(month.total)}</span>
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
                date: day(rows[0].date),
                month: monthName(cardBillingMonth(rows[0].date, parsedCycle)),
              })
            : null}
        </p>
      </div>
    </CardShell>
  );
}
