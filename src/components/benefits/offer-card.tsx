"use client";

import { useState } from "react";
import { ChevronDown, Copy, ExternalLink, ShieldCheck } from "lucide-react";
import { useTranslations } from "next-intl";
import { shekels } from "@/lib/money";
import {
  isActive,
  isStale,
  type BenefitLocale,
  type BenefitMatch,
  type BenefitOffer,
} from "@/lib/benefits";

function formatDate(value: string, locale: BenefitLocale): string {
  return new Intl.DateTimeFormat(locale === "he" ? "he-IL" : "en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(`${value}T12:00:00Z`));
}

function BadgeRow({ match }: { match: BenefitMatch }) {
  const t = useTranslations("benefits");
  const eligibility =
    match.eligibility === "likely"
      ? t("eligibilityLikely")
      : match.eligibility === "unlikely"
        ? t("eligibilityUnlikely")
        : t("eligibilityCheck");
  const confidence =
    match.confidence === "high"
      ? t("confidenceHigh")
      : match.confidence === "medium"
        ? t("confidenceMedium")
        : t("confidenceLow");
  return (
    <div className="mt-3 flex flex-wrap gap-1.5 text-caption">
      <span className="rounded-full bg-muted px-2.5 py-1">
        {t("eligibility")}: {eligibility}
      </span>
      <span className="rounded-full bg-muted px-2.5 py-1">
        {t("confidence")}: {confidence}
      </span>
    </div>
  );
}

export function OfferCard({
  offer,
  locale,
  today,
  match,
  onDismiss,
  id,
}: {
  offer: BenefitOffer;
  locale: BenefitLocale;
  today: string;
  match?: BenefitMatch;
  onDismiss?: (match: BenefitMatch) => void;
  id?: string;
}) {
  const t = useTranslations("benefits");
  const [copied, setCopied] = useState(false);
  const [linkCopy, setLinkCopy] = useState<"idle" | "copied" | "failed">("idle");
  const text = offer.translations[locale];
  const stale = isStale(offer, today);
  if (!isActive(offer, today)) return null;
  const code = offer.eligibility.requiresCode;
  const anchorId = id ?? `offer-${offer.id}`;

  async function copyCode() {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      // Clipboard access can be blocked; the code stays visible for manual copy.
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(offer.ctaUrl);
      setLinkCopy("copied");
    } catch {
      // Clipboard access can be blocked; the full address stays visible for manual copy.
      setLinkCopy("failed");
    }
  }

  return (
    <article
      id={anchorId}
      className="min-w-0 rounded-2xl border border-border/70 bg-card p-5 shadow-[0_1px_2px_rgb(0_0_0/4%)] sm:p-6"
    >
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-caption font-medium text-muted-foreground">
            {t(`categories.${offer.category}`)}
          </p>
          <h2 className="mt-1 text-xl font-bold tracking-tight">{text.title}</h2>
        </div>
        <p className="shrink-0 rounded-full bg-primary/10 px-3 py-1 text-footnote font-semibold text-primary tabular-nums">
          {text.valueLabel}
        </p>
      </header>

      <p className="mt-3 text-footnote text-pretty text-muted-foreground">{text.summary}</p>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-caption text-muted-foreground">
        <p>{t("checked", { date: formatDate(offer.lastVerified, locale) })}</p>
        <p>
          {offer.validUntil
            ? t("expires", { date: formatDate(offer.validUntil, locale) })
            : t("noExpiry")}
        </p>
      </div>
      {stale && (
        <p className="mt-2 inline-flex rounded-full bg-amber-500/15 px-2.5 py-1 text-caption text-amber-700 dark:text-amber-300">
          {t("stale")}
        </p>
      )}

      {match && (
        <div className="mt-4 rounded-xl bg-muted/50 p-3 md:grid md:grid-cols-2 md:gap-4">
          <div>
            <p className="text-caption font-semibold text-muted-foreground">{t("why")}</p>
            <p className="mt-1 text-footnote text-pretty">{match.reason}</p>
          </div>
          <div className="mt-3 md:mt-0">
            <p className="text-caption font-semibold text-muted-foreground">
              {t("estimatedSaving")}
            </p>
            <p className="mt-1 text-lg font-bold tabular-nums">
              {shekels(match.estimatedAnnualSaving, locale)}
            </p>
            <p className="mt-2 text-caption font-semibold text-muted-foreground">
              {t("savingBasis")}
            </p>
            <p className="mt-1 text-caption text-pretty text-muted-foreground">
              {match.savingBasis}
            </p>
            <BadgeRow match={match} />
            <p className="mt-3 text-caption font-semibold text-muted-foreground">{t("evidence")}</p>
            <ul className="mt-1 list-disc space-y-0.5 ps-4 text-caption text-muted-foreground">
              {match.evidence.map((item, index) => (
                <li key={index}>{item}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {offer.referralLink && (
        <div className="mt-3 min-w-0 rounded-xl border border-border/60 bg-background p-3">
          <p className="text-caption font-semibold text-muted-foreground">
            {t("referralLinkLabel")}
          </p>
          <div className="mt-2 flex min-w-0 flex-wrap items-center gap-2">
            <bdi
              dir="ltr"
              className="min-w-0 max-w-full break-all rounded-lg bg-muted/60 px-2 py-1 text-xs font-medium text-foreground"
            >
              {offer.ctaUrl}
            </bdi>
            <button
              type="button"
              onClick={copyLink}
              aria-live="polite"
              className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 py-1 text-caption font-medium text-primary hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
            >
              <Copy className="size-3.5" aria-hidden />
              {linkCopy === "copied"
                ? t("copied")
                : linkCopy === "failed"
                  ? t("copyFailed")
                  : t("copyLink")}
            </button>
          </div>
        </div>
      )}

      <details className="group mt-4 rounded-xl border border-border/60 px-3 py-2">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-footnote font-semibold [&::-webkit-details-marker]:hidden">
          {t("stepsAndTerms")}
          <ChevronDown
            className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
            aria-hidden
          />
        </summary>
        <div className="mt-3 space-y-3 text-footnote text-pretty">
          <div>
            <p className="font-semibold">{t("steps")}</p>
            <ol className="mt-1 list-decimal space-y-1 ps-5 text-muted-foreground">
              {text.steps.map((step, index) => (
                <li key={index}>{step}</li>
              ))}
            </ol>
          </div>
          <div>
            <p className="font-semibold">{t("terms")}</p>
            <p className="mt-1 text-muted-foreground">{text.terms}</p>
          </div>
          <div>
            <p className="font-semibold">{t("eligibility")}</p>
            <p className="mt-1 text-muted-foreground">{text.eligibilityNote}</p>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-caption text-muted-foreground">
            <a
              href={offer.termsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-9 items-center gap-1 font-medium text-primary underline-offset-4 hover:underline"
            >
              {t("termsLink")}
              <span className="sr-only"> {t("opensInNewTab")}</span>
            </a>
            <a
              href={offer.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-9 items-center gap-1 font-medium text-primary underline-offset-4 hover:underline"
            >
              <ShieldCheck className="size-3.5" aria-hidden />
              {t("source")}
              <span className="sr-only"> {t("opensInNewTab")}</span>
            </a>
          </div>
        </div>
      </details>

      <footer className="mt-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={offer.ctaUrl}
            target="_blank"
            rel="sponsored noopener noreferrer"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {t("openOffer")}
            <ExternalLink className="size-4" aria-hidden />
            <span className="sr-only"> {t("opensInNewTab")}</span>
          </a>
          {code && (
            <span className="inline-flex items-center gap-1 rounded-xl border border-border bg-background px-2 py-1">
              <bdi dir="ltr" className="text-xs font-medium tabular-nums">
                {code}
              </bdi>
              <button
                type="button"
                onClick={copyCode}
                aria-label={t("copyCode")}
                className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 py-1 text-caption font-medium text-primary hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
              >
                <Copy className="size-3.5" aria-hidden />
                {copied ? t("copied") : t("copyCode")}
              </button>
            </span>
          )}
          {match && onDismiss && (
            <button
              type="button"
              onClick={() => onDismiss(match)}
              className="min-h-11 rounded-xl px-3 text-caption font-medium text-muted-foreground underline-offset-4 hover:bg-accent hover:underline focus-visible:outline-2 focus-visible:outline-ring"
            >
              {t("dismiss")}
            </button>
          )}
        </div>
        <p className="text-caption text-pretty text-muted-foreground">{offer.disclosure[locale]}</p>
      </footer>
    </article>
  );
}
