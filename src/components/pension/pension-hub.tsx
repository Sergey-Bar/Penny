"use client";

import { useLocale, useTranslations } from "next-intl";
import { PiggyBank } from "lucide-react";
import { PensionCards } from "@/components/investments/pension-cards";
import { ClearingHouseGuide, TrackHelper } from "@/components/more/retirement-tools";
import type { PensionHolding } from "@/lib/pension-overview";
import { FigureHero } from "@/components/ui/figure-hero";
import { formatCurrency } from "@/lib/money";

export function PensionHub({ holdings }: { holdings: PensionHolding[] }) {
  const t = useTranslations("pension");
  const locale = useLocale();
  const money = (value: number) => formatCurrency(value, "ILS", locale, 0);
  const total = holdings.reduce((sum, fund) => sum + fund.balance, 0);
  const pension = holdings
    .filter((fund) => fund.type === "pension")
    .reduce((sum, fund) => sum + fund.balance, 0);
  const provident = holdings
    .filter((fund) => fund.type === "provident")
    .reduce((sum, fund) => sum + fund.balance, 0);
  const study = holdings
    .filter((fund) => fund.type === "study_fund")
    .reduce((sum, fund) => sum + fund.balance, 0);
  const inactive = holdings.filter((fund) => fund.status === "inactive" && fund.balance > 0).length;

  return (
    <div className="space-y-6">
      {holdings.length === 0 ? (
        <section className="rounded-3xl bg-card p-6">
          <div className="flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-2xl bg-selection text-primary">
              <PiggyBank className="size-5" aria-hidden />
            </span>
            <div>
              <h2 className="font-semibold text-strong">{t("emptyTitle")}</h2>
              <p className="text-sm text-muted-foreground">{t("emptyHint")}</p>
            </div>
          </div>
          <a
            href="/settings/connections?tab=investments"
            className="mt-4 inline-flex text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            {t("manageFunds")}
          </a>
        </section>
      ) : (
        <>
          <FigureHero
            name={t("total")}
            label={t("total")}
            amount={total}
            stats={[
              { key: "pension", label: t("pension"), n: pension },
              { key: "provident", label: t("provident"), n: provident },
              { key: "study", label: t("studyFund"), n: study },
            ].map(({ n, ...x }) => ({ ...x, value: <bdi data-money>{money(n)}</bdi> }))}
          />

          {inactive > 0 && (
            <p className="rounded-2xl bg-status-heads-up/10 p-4 text-sm">
              {t("inactiveHint", { count: inactive })}
            </p>
          )}

          <PensionCards holdings={holdings} />

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-3xl bg-card p-4">
            <p className="text-sm text-muted-foreground">{t("accuracyHint")}</p>
            <a
              href="/settings/connections?tab=investments"
              className="text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              {t("manageFunds")}
            </a>
          </div>
        </>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-3xl bg-card p-5">
          <h2 className="font-semibold text-strong">{t("trackTitle")}</h2>
          <p className="mb-3 text-sm text-muted-foreground">{t("trackHint")}</p>
          <TrackHelper />
        </section>
        <section className="rounded-3xl bg-card p-5">
          <h2 className="font-semibold text-strong">{t("clearingTitle")}</h2>
          <p className="mb-3 text-sm text-muted-foreground">{t("clearingHint")}</p>
          <ClearingHouseGuide />
        </section>
      </div>
    </div>
  );
}
