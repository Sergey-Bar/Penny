"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Repeat } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { israelToday, utcDay } from "@/lib/dates";
import { getInsights } from "@/lib/api";
import { CardError, CardSkeleton } from "./card-shell";
import { Tile, useMoney } from "./board-tile";

const CADENCE_DAYS = { weekly: 7, monthly: 30, yearly: 365 } as const;
const PER_MONTH = { weekly: 52 / 12, monthly: 1, yearly: 1 / 12 } as const;

export function RecurringPayments() {
  const t = useTranslations("board");
  const money = useMoney();
  const locale = useLocale();
  const q = useQuery({ queryKey: ["insights"], queryFn: getInsights });
  const today = israelToday();
  const items = useMemo(
    () =>
      (q.data?.series ?? [])
        .filter((s) => s.status === "suggested")
        .map((s) => {
          const next = new Date(s.lastDate);
          while (utcDay(next) < today) next.setDate(next.getDate() + CADENCE_DAYS[s.cadence]);
          return { ...s, next: utcDay(next) };
        })
        .sort((a, b) => a.next.localeCompare(b.next)),
    [q.data, today],
  );
  if (q.isError) return <CardError label={t("recurring")} />;
  if (!q.data) return <CardSkeleton label={t("recurring")} height={240} />;
  const monthly = items.reduce((s, x) => s + x.expectedAmount * PER_MONTH[x.cadence], 0);
  return (
    <Tile title={t("recurring")} href="/recurring">
      {items.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">{t("noRecurring")}</p>
      ) : (
        <>
          <p className="text-2xl font-semibold tabular-nums" data-money>
            <bdi>{money(monthly)}</bdi>
          </p>
          <p className="text-xs text-muted-foreground">
            {t("activePerMonth", { n: items.length })}
          </p>
          <p className="mt-4 text-caption uppercase text-muted-foreground">{t("upcoming")}</p>
          <ul className="mt-1">
            {items.slice(0, 5).map((s) => (
              <li
                key={`${s.merchant}|${s.account}|${s.cadence}`}
                className="flex min-h-10 items-center gap-3 text-sm"
              >
                <Repeat className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                {/* The date sits under the name, so a narrow tile keeps the name whole. */}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium" title={s.merchant}>
                    {s.merchant}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" }).format(
                      new Date(s.next),
                    )}
                  </span>
                </span>
                <bdi data-money className="w-20 text-end font-semibold tabular-nums">
                  {money(s.expectedAmount)}
                </bdi>
              </li>
            ))}
          </ul>
        </>
      )}
    </Tile>
  );
}
