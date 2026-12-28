import { useLocale, useTranslations } from "next-intl";
import { formatMoney } from "@/lib/money";
import type { transactionTotals } from "@/lib/transaction-totals";

function amount(value: bigint, currency: string, locale: string) {
  const minor = String(value < 0n ? -value : value).padStart(3, "0");
  const major = Number(`${minor.slice(0, -2)}.${minor.slice(-2)}`) * (value < 0n ? -1 : 1);
  return formatMoney(major, {
    currency,
    locale,
    digits: 2,
    sign: "always",
    currencyDisplay: currency === "ILS" ? "symbol" : "code",
  });
}

export function ChargeTotals({ totals }: { totals: ReturnType<typeof transactionTotals> }) {
  const t = useTranslations("transactions");
  const locale = useLocale();
  const tHousehold = useTranslations("householdHub");
  return (
    <div
      className="ms-auto flex max-w-full flex-col gap-1 text-xs sm:text-sm"
      role="group"
      aria-label={t("selectionTotals")}
    >
      {totals.amounts.length > 0 && <strong>{tHousehold("householdShare")}</strong>}
      {totals.amounts.map((unit) => (
        <dl key={unit.currency} className="flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
          {(["income", "expense", "net"] as const).map((key) => (
            <div key={key}>
              <dt className="text-footnote text-muted-foreground">
                {key === "net" ? t("sumNet") : key === "income" ? t("sumIncome") : t("sumExpenses")}
              </dt>
              <dd className="font-semibold" data-money>
                <bdi dir="ltr">{amount(unit[key], unit.currency, locale)}</bdi>
              </dd>
            </div>
          ))}
        </dl>
      ))}
      {totals.pending > 0 && <small>{t("includedPending", { count: totals.pending })}</small>}
      {totals.skipped > 0 && <small>{t("omittedRows", { count: totals.skipped })}</small>}
    </div>
  );
}
