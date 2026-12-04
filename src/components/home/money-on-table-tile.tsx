"use client";

import { useLocale, useTranslations } from "next-intl";
import { shekels } from "@/lib/money";
import { useMoneyOnTable } from "@/components/transactions/money-on-table-card";
import { CardError, CardSkeleton } from "./card-shell";
import { Tile } from "./board-tile";

/** The yearly total the savings checks found, and the biggest two, linking to the full list. */
export function MoneyOnTableTile() {
  const t = useTranslations("moneyOnTable");
  const locale = useLocale();
  const table = useMoneyOnTable();
  if (table === "error") return <CardError label={t("title")} />;
  if (table === "loading") return <CardSkeleton label={t("title")} height={200} />;
  return (
    <Tile title={t("title")} href="/optimizations">
      <p className="text-3xl font-semibold tabular-nums">
        {shekels(table.total, locale)}
        <span className="ms-2 text-sm font-normal text-muted-foreground">{t("perYear")}</span>
      </p>
      {table.saved > 0 && (
        <p className="mt-1 text-sm text-status-on-track">
          {t("saved", { amount: shekels(table.saved, locale) })}
        </p>
      )}
      {table.items.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">{t("empty")}</p>
      ) : (
        <ul className="mt-3 space-y-2 text-sm">
          {table.items.slice(0, 3).map((i) => (
            <li key={i.key} className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate">
                {t(`${i.kind}.title`, { name: i.name ?? "" })}
              </span>
              <span className="shrink-0 tabular-nums font-medium">
                {i.yearly == null ? t("unknown") : shekels(i.yearly, locale)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Tile>
  );
}
