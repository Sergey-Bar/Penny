"use client";

import Link from "next/link";
import { ArrowUpLeft, SearchCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { shekels } from "@/lib/money";
import type { BenefitLocale, BenefitMatch } from "@/lib/benefits";
import { Button, buttonVariants } from "@/components/ui/button";
import { Fold } from "@/components/ui/fold";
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

/** A saving found in the household's own data, with no partner behind it. The figure is on the row, the working inside. */
export function FindingRow({
  match,
  locale,
  onDismiss,
}: {
  match: BenefitMatch;
  locale: BenefitLocale;
  onDismiss: (match: BenefitMatch) => void;
}) {
  const t = useTranslations("benefits");
  return (
    <Fold
      Icon={SearchCheck}
      title={match.title}
      hint={match.reason}
      badge={
        <span className="rounded-full bg-selection px-2.5 py-0.5 text-footnote font-semibold text-accent-c tabular-nums">
          {t("perYear", { amount: shekels(match.estimatedAnnualSaving, locale) })}
        </span>
      }
    >
      <p className="text-footnote text-pretty text-muted-foreground">
        {t("savingBasis")}: {match.savingBasis}
      </p>
      <ul className="list-disc space-y-0.5 ps-4 text-footnote text-muted-foreground">
        {match.evidence.map((item, index) => (
          <li key={index}>{item}</li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-2">
        <Link href={match.actionHref} className={buttonVariants({ variant: "outline" })}>
          {t("reviewCta")}
          <ArrowUpLeft className="size-4 ltr:rotate-90" aria-hidden />
        </Link>
        <Button variant="ghost" onClick={() => onDismiss(match)}>
          {t("dismiss")}
        </Button>
      </div>
    </Fold>
  );
}
