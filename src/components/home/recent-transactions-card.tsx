"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { CardShell, CardAction } from "./card-shell";
import { MerchantMark } from "@/components/transactions/merchant-mark";
import { CategoryIcon } from "@/components/ui/category-icon";
import { merchantMark } from "@/lib/merchant-mark";
import { formatMoney } from "@/lib/money";
import { localCalendarDate } from "@/lib/formatters";
import { translateCategoryName } from "@/lib/i18n-data";
import type { HomeRecentTransaction } from "@/lib/types";

interface Props {
  items: HomeRecentTransaction[];
}

export function RecentTransactionsCard({ items }: Props) {
  const t = useTranslations("home");
  const tCat = useTranslations("categoriesSeeded");
  const locale = useLocale();
  const day = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" });
  if (items.length === 0) {
    return (
      <CardShell label={t("recentActivity")}>
        <div className="flex flex-1 items-center justify-center py-6 text-sm text-muted-foreground">
          {t("noTransactionsYet")}
        </div>
      </CardShell>
    );
  }

  return (
    <CardShell
      label={t("recentActivity")}
      action={<CardAction href="/transactions">{t("allTransactions")}</CardAction>}
    >
      <ul className="-mx-2">
        {/* A glance, not a ledger: the full list lives on Transactions. */}
        {items.slice(0, 5).map((txn) => (
          <li key={txn.id}>
            <Link
              href={`/transactions?month=${txn.date.slice(0, 7)}&search=${encodeURIComponent(txn.description)}`}
              className="flex min-h-16 items-center gap-3.5 rounded-2xl px-2 py-2 transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring"
            >
              {merchantMark(txn.description).logo ? (
                <MerchantMark name={txn.description} size={44} />
              ) : (
                <CategoryIcon
                  icon={txn.categoryIcon}
                  color={txn.categoryColor ?? "var(--muted-foreground)"}
                  size="lg"
                />
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{txn.description}</span>
                <span className="block truncate text-footnote text-muted-foreground">
                  {txn.categoryName
                    ? translateCategoryName(txn.categoryName, tCat)
                    : t("uncategorized")}
                  {" · "}
                  {day.format(localCalendarDate(txn.date))}
                </span>
              </span>
              {/* Spending is plain; only money coming in takes a colour and a plus. */}
              <bdi
                data-money
                className={`shrink-0 text-sm font-medium tabular-nums ${txn.kind === "income" ? "text-status-on-track" : ""}`}
              >
                {formatMoney(
                  txn.kind === "expense" ? -Math.abs(txn.chargedAmount) : txn.chargedAmount,
                  {
                    locale,
                    currency: txn.chargedCurrency || "ILS",
                    digits: 2,
                    sign: txn.kind === "income" ? "always" : "auto",
                  },
                )}
              </bdi>
            </Link>
          </li>
        ))}
      </ul>
    </CardShell>
  );
}
