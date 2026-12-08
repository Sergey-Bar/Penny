"use client";

import Link from "next/link";
import { ArrowUpRight, SearchCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { shekels } from "@/lib/money";
import type { BenefitLocale, BenefitMatch } from "@/lib/benefits";
import { OfferCard } from "./offer-card";
import type { BenefitOffer } from "@/lib/benefits";

export function BenefitMatchRow({
  match,
  offer,
  locale,
  today,
  onDismiss,
}: {
  match: BenefitMatch;
  offer: BenefitOffer;
  locale: BenefitLocale;
  today: string;
  onDismiss: (match: BenefitMatch) => void;
}) {
  return (
    <OfferCard offer={offer} locale={locale} today={today} match={match} onDismiss={onDismiss} />
  );
}

export function ReviewOnlyRow({
  match,
  locale,
  onDismiss,
}: {
  match: BenefitMatch;
  locale: BenefitLocale;
  onDismiss: (match: BenefitMatch) => void;
}) {
  const t = useTranslations("benefits");
  const confidence =
    match.confidence === "high"
      ? t("confidenceHigh")
      : match.confidence === "medium"
        ? t("confidenceMedium")
        : t("confidenceLow");
  return (
    <article className="min-w-0 rounded-2xl border border-border/70 bg-card p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-caption font-medium text-muted-foreground">
            <SearchCheck className="size-3.5" aria-hidden />
            {t("reviewOnly")}
          </p>
          <h2 className="mt-2 text-lg font-bold tracking-tight">{match.title}</h2>
        </div>
        <div className="shrink-0 text-end">
          <p className="text-caption text-muted-foreground">{t("estimatedSaving")}</p>
          <p className="mt-0.5 rounded-full bg-muted px-3 py-1 text-footnote font-semibold tabular-nums">
            {shekels(match.estimatedAnnualSaving, locale)}
          </p>
        </div>
      </div>
      <p className="mt-3 text-footnote text-pretty">{match.reason}</p>
      <p className="mt-2 text-caption text-muted-foreground">
        {t("savingBasis")}: {match.savingBasis}
      </p>
      <p className="mt-1 text-caption text-muted-foreground">
        {t("confidence")}: {confidence}
      </p>
      <ul className="mt-3 list-disc space-y-0.5 ps-4 text-caption text-muted-foreground">
        {match.evidence.map((item, index) => (
          <li key={index}>{item}</li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Link
          href={match.actionHref}
          className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-border px-4 text-sm font-semibold hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {t("reviewCta")}
          <ArrowUpRight className="size-4" aria-hidden />
        </Link>
        <button
          type="button"
          onClick={() => onDismiss(match)}
          className="min-h-11 rounded-xl px-3 text-caption font-medium text-muted-foreground underline-offset-4 hover:bg-accent hover:underline focus-visible:outline-2 focus-visible:outline-ring"
        >
          {t("dismiss")}
        </button>
      </div>
    </article>
  );
}
