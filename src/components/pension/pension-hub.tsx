"use client";

import { useTranslations } from "next-intl";
import { BriefcaseBusiness, GraduationCap, Landmark, PiggyBank, ShieldCheck } from "lucide-react";
import { PensionCards } from "@/components/investments/pension-cards";
import { ClearingHouseGuide, TrackHelper } from "@/components/more/retirement-tools";
import type { PensionHolding } from "@/lib/pension-overview";

function money(value: number): string {
  return new Intl.NumberFormat("he-IL", {
    style: "currency",
    currency: "ILS",
    maximumFractionDigits: 0,
  }).format(value);
}

export function PensionHub({ holdings }: { holdings: PensionHolding[] }) {
  const t = useTranslations("pension");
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

  const cards = [
    { label: t("total"), value: total, Icon: Landmark },
    { label: t("pension"), value: pension, Icon: BriefcaseBusiness },
    { label: t("provident"), value: provident, Icon: ShieldCheck },
    { label: t("studyFund"), value: study, Icon: GraduationCap },
  ];

  return (
    <div className="space-y-6">
      {holdings.length === 0 ? (
        <section className="rounded-3xl border border-border bg-card p-6">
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
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {cards.map(({ label, value, Icon }) => (
              <section key={label} className="rounded-2xl border border-border bg-card p-4">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                  <Icon className="size-4" aria-hidden />
                  {label}
                </div>
                <p className="mt-2 text-2xl font-semibold tabular-nums text-strong">
                  {money(value)}
                </p>
              </section>
            ))}
          </div>

          {inactive > 0 && (
            <p className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
              {t("inactiveHint", { count: inactive })}
            </p>
          )}

          <PensionCards holdings={holdings} />

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-card p-4">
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
        <section className="rounded-2xl border border-border bg-card p-5">
          <h2 className="font-semibold text-strong">{t("trackTitle")}</h2>
          <p className="mb-3 text-sm text-muted-foreground">{t("trackHint")}</p>
          <TrackHelper />
        </section>
        <section className="rounded-2xl border border-border bg-card p-5">
          <h2 className="font-semibold text-strong">{t("clearingTitle")}</h2>
          <p className="mb-3 text-sm text-muted-foreground">{t("clearingHint")}</p>
          <ClearingHouseGuide />
        </section>
      </div>
    </div>
  );
}
