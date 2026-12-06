"use client";

import { useQuery } from "@tanstack/react-query";
import { Flame } from "lucide-react";
import { useTranslations } from "next-intl";
import { getFi } from "@/lib/api";
import { fiNumber, yearsToTarget } from "@/lib/fi";
import { CardError, CardSkeleton } from "./card-shell";
import { Tile, useMoney } from "./board-tile";

export function FireProgress() {
  const t = useTranslations("board");
  const money = useMoney();
  const q = useQuery({ queryKey: ["fi"], queryFn: getFi });
  if (q.isError) return <CardError label={t("fire")} />;
  if (!q.data) return <CardSkeleton label={t("fire")} height={240} />;
  const { netWorth, monthlyIncome, monthlyExpenses } = q.data;
  const target = fiNumber(monthlyExpenses * 12, 0.04);
  const pct = target > 0 ? Math.max(0, Math.min(100, (netWorth / target) * 100)) : 0;
  const years =
    target > 0 ? yearsToTarget(netWorth, monthlyIncome - monthlyExpenses, 0.04, target) : null;
  const r = 52,
    c = 2 * Math.PI * r;
  return (
    <Tile title={t("fire")} href="/fi">
      {monthlyExpenses <= 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">{t("noFire")}</p>
      ) : (
        <div className="flex flex-1 flex-wrap items-center gap-5">
          <div className="relative size-32 shrink-0">
            <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden>
              <circle cx="60" cy="60" r={r} fill="none" stroke="var(--muted)" strokeWidth="10" />
              <circle
                cx="60"
                cy="60"
                r={r}
                fill="none"
                stroke="var(--chart-1)"
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={`${(pct / 100) * c} ${c}`}
              />
            </svg>
            <div className="absolute inset-0 grid place-content-center text-center">
              <bdi className="text-2xl font-semibold tabular-nums">{pct.toFixed(1)}%</bdi>
              <span className="text-caption uppercase text-muted-foreground">{t("toFire")}</span>
            </div>
          </div>
          <dl className="min-w-40 flex-1 space-y-2 text-sm">
            <div>
              <dt className="flex items-center gap-1 text-caption uppercase text-primary">
                <Flame className="size-3" aria-hidden />
                {t("timeToFire")}
              </dt>
              <dd className="font-semibold">
                {years === null ? t("notOnTrack") : t("years", { n: Math.ceil(years) })}
              </dd>
            </div>
            <div className="flex justify-between gap-2 border-t border-border pt-2">
              <dt className="text-muted-foreground">{t("netWorth")}</dt>
              <dd data-money>
                <bdi>{money(netWorth)}</bdi>
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted-foreground">{t("fireNumber")}</dt>
              <dd data-money>
                <bdi>{money(target)}</bdi>
              </dd>
            </div>
          </dl>
        </div>
      )}
    </Tile>
  );
}
