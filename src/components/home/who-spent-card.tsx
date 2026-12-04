"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { israelToday, monthDate } from "@/lib/dates";
import { getOwners } from "@/lib/api";
import { useHousehold } from "@/hooks/use-household";
import { SHARED } from "@/lib/tags";
import { CardError, CardSkeleton } from "./card-shell";
import { Tile, useMoney } from "./board-tile";

/** Who spent what this month, per household member; each opens that member's transactions. */
export function WhoSpent() {
  const t = useTranslations("board");
  const tTags = useTranslations("tags");
  const money = useMoney();
  const { household } = useHousehold();
  const month = israelToday().slice(0, 7);
  const from = `${month}-01`;
  const to = monthDate(Number(month.slice(0, 4)), Number(month.slice(5)), 31);
  const q = useQuery({ queryKey: ["owners", from, to], queryFn: () => getOwners(from, to) });
  if (q.isError) return <CardError label={t("whoSpent")} />;
  if (!q.data) return <CardSkeleton label={t("whoSpent")} height={200} />;
  const rows = [
    ...household.members.map((m) => ({ id: m.id, name: m.name })),
    { id: SHARED, name: tTags("shared") },
  ]
    .map((r) => ({ ...r, spent: q.data.summary.byOwner[r.id] ?? 0 }))
    .filter((r) => r.spent > 0);
  const max = Math.max(1, ...rows.map((r) => r.spent));
  return (
    <Tile title={t("whoSpent")} href="/transactions">
      {rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">{t("noSpend")}</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.id}>
              <Link
                href={`/transactions?owner=${encodeURIComponent(r.id)}`}
                className="block rounded-lg p-1 hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
              >
                <span className="mb-1 flex justify-between gap-2 text-sm">
                  <span className="font-medium">{r.name}</span>
                  <bdi className="font-semibold tabular-nums" data-money>
                    {money(r.spent)}
                  </bdi>
                </span>
                <span className="block h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
                  <span
                    className="block h-full rounded-full bg-[var(--chart-1)]"
                    style={{ width: `${(r.spent / max) * 100}%` }}
                  />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {q.data.summary.settlements.length > 0 && (
        <p className="mt-3 text-xs text-muted-foreground">
          {q.data.summary.settlements
            .map((x) =>
              tTags("settlement", {
                from:
                  x.from === SHARED
                    ? tTags("shared")
                    : (household.members.find((m) => m.id === x.from)?.name ?? ""),
                to:
                  x.to === SHARED
                    ? tTags("shared")
                    : (household.members.find((m) => m.id === x.to)?.name ?? ""),
                amount: money(x.amount),
              }),
            )
            .join(" · ")}
        </p>
      )}
    </Tile>
  );
}
