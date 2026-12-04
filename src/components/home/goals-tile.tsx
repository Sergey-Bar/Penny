"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { getPlan } from "@/lib/api";
import { shekels } from "@/lib/money";
import { CardSkeleton } from "./card-shell";
import { Tile } from "./board-tile";

/** Savings goals, closest to done first, each with its bar. */
export function GoalsTile() {
  const t = useTranslations("board");
  const locale = useLocale();
  const { data } = useQuery({ queryKey: ["plan"], queryFn: getPlan });
  if (!data) return <CardSkeleton label={t("goals")} height={200} />;
  const goals = [...data.goals]
    .sort((a, b) => b.savedAmount / b.targetAmount - a.savedAmount / a.targetAmount)
    .slice(0, 4);
  return (
    <Tile title={t("goals")} href="/journey">
      {goals.length === 0 ? (
        <Link
          href="/journey"
          className="block py-6 text-center text-sm text-primary hover:underline"
        >
          {t("noGoals")}
        </Link>
      ) : (
        <ul className="space-y-3">
          {goals.map((g) => {
            const p = Math.min(1, g.savedAmount / g.targetAmount);
            return (
              <li key={g.id}>
                <div className="flex items-baseline gap-2 text-sm">
                  <span className="min-w-0 flex-1 truncate font-medium" title={g.name}>
                    {g.name}
                  </span>
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {Math.round(p * 100)}%
                  </span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                  <div
                    className={`h-full rounded-full ${p >= 1 ? "bg-status-on-track" : "bg-primary"}`}
                    style={{ width: `${p * 100}%` }}
                  />
                </div>
                <p className="mt-1 text-xs tabular-nums text-muted-foreground" data-money>
                  {shekels(Math.round(g.savedAmount), locale)} /{" "}
                  {shekels(Math.round(g.targetAmount), locale)}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </Tile>
  );
}
