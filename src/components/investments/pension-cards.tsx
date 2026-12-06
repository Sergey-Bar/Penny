"use client";

import { useLocale, useTranslations } from "next-intl";
import { CardShell } from "@/components/home/card-shell";
import { formatPercent, shekels } from "@/lib/money";
import { IL } from "@/lib/il-defaults";
import {
  inactivePensionFunds,
  studyFundLiquidityEvents,
  type PensionHolding,
} from "@/lib/pension-overview";

const dateLabel = (locale: string, date: string) =>
  new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric" }).format(
    new Date(`${date}T12:00:00`),
  );

/** Study-fund liquidity dates and inactive pension funds, from the user's own imported report. */
export function PensionCards({ holdings }: { holdings: PensionHolding[] }) {
  return (
    <>
      <StudyFundLiquidityCard holdings={holdings} />
      <InactiveFundsCard holdings={holdings} />
    </>
  );
}

export function StudyFundLiquidityCard({ holdings }: { holdings: PensionHolding[] }) {
  const t = useTranslations("investments.liquidity");
  const locale = useLocale();
  const funds = studyFundLiquidityEvents(holdings);
  if (funds.length === 0) return null;
  return (
    <CardShell label={t("title")}>
      <p className="text-footnote text-pretty text-muted-foreground">{t("hint")}</p>
      <ul className="mt-3 divide-y divide-border/60">
        {funds.map((fund) => (
          <li key={fund.assetId} className="flex items-baseline justify-between gap-3 py-2.5">
            <span className="min-w-0">
              <span className="block truncate text-footnote font-medium" title={fund.name}>
                {fund.name}
              </span>
              <span className="block text-caption text-muted-foreground">
                {t("date", { date: dateLabel(locale, fund.date) })}
              </span>
            </span>
            <span className="shrink-0 text-footnote font-semibold tabular-nums">
              {shekels(fund.amount, locale)}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-caption text-pretty text-muted-foreground">
        {t("note", { year: IL.year })}{" "}
        <a
          href={funds[0].source}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          {t("source")}
        </a>
      </p>
    </CardShell>
  );
}

export function InactiveFundsCard({ holdings }: { holdings: PensionHolding[] }) {
  const t = useTranslations("investments.inactiveFunds");
  const locale = useLocale();
  const funds = inactivePensionFunds(holdings);
  if (funds.length === 0) return null;
  return (
    <CardShell label={t("title")}>
      <p className="text-footnote text-pretty text-muted-foreground">{t("hint")}</p>
      <ul className="mt-3 divide-y divide-border/60">
        {funds.map(({ fund, action }) => (
          <li key={fund.assetId} className="py-3">
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0">
                <span className="block truncate text-footnote font-medium" title={fund.name}>
                  {fund.name}
                </span>
                <span className="block text-caption text-muted-foreground">
                  {fund.member ? `${fund.member} · ` : ""}
                  {t("asOf", { date: fund.balanceAsOf ?? "—" })}
                </span>
              </span>
              <span className="shrink-0 text-footnote font-semibold tabular-nums">
                {shekels(fund.balance, locale)}
              </span>
            </div>
            <p className="mt-1 text-caption text-muted-foreground">
              {t("fees", {
                deposit: fund.feeDeposit == null ? "—" : formatPercent(fund.feeDeposit, locale, 2),
                balance: fund.feeBalance == null ? "—" : formatPercent(fund.feeBalance, locale, 2),
              })}
            </p>
            <p className="mt-1 text-caption text-pretty">
              {t(
                action === "merge"
                  ? "actionMerge"
                  : action === "move"
                    ? "actionMove"
                    : "actionClaim",
              )}
            </p>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-caption text-pretty text-muted-foreground">
        {t("note")}{" "}
        <a
          href="https://gemelnet.cma.gov.il"
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          {t("source")}
        </a>
      </p>
    </CardShell>
  );
}
