"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { BadgePercent, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { dismissSuggestion, getSuggestions } from "@/lib/api";
import {
  activeBenefitOffers,
  forYouMatches,
  isStale,
  offerForMatch,
  type BenefitLocale,
  type BenefitMatch,
  type BenefitOffer,
} from "@/lib/benefits";
import { EmptyState, QueryState } from "@/components/ui/data-state";
import { Button } from "@/components/ui/button";
import { BenefitMatchRow, ReviewOnlyRow } from "./benefit-match-row";
import { OfferCard } from "./offer-card";

type Filter = "forYou" | "all" | "bank" | "trading" | "everyday" | "worth";

const FILTERS: { key: Filter; labelKey: string }[] = [
  { key: "forYou", labelKey: "forYou" },
  { key: "all", labelKey: "all" },
  { key: "bank", labelKey: "bank" },
  { key: "trading", labelKey: "trading" },
  { key: "everyday", labelKey: "everyday" },
  { key: "worth", labelKey: "worth" },
];

function formatDate(value: string, locale: BenefitLocale): string {
  return new Intl.DateTimeFormat(locale === "he" ? "he-IL" : "en-US", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(`${value}T12:00:00Z`));
}

function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="mb-3 px-1 text-footnote font-semibold text-muted-foreground">{children}</h2>
  );
}

export function BenefitsHub({
  offers,
  today,
  initialFilter = "forYou",
  catalogError = false,
}: {
  offers: BenefitOffer[];
  today: string;
  initialFilter?: Filter;
  catalogError?: boolean;
}) {
  const t = useTranslations("benefits");
  const locale = useLocale() as BenefitLocale;
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<Filter>(initialFilter);
  const query = useQuery({ queryKey: ["suggestions"], queryFn: getSuggestions });
  const dismiss = useMutation({
    mutationFn: (key: string) => dismissSuggestion(key),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["suggestions"] });
      toast.success(t("dismissed"));
    },
    onError: () => toast.error(t("dismissFailed")),
  });

  const active = activeBenefitOffers(offers, today);
  const personalizationOff = query.data?.benefitPersonalization === false;
  const matches = personalizationOff ? [] : (query.data?.benefitMatches ?? []);
  const forYou = forYouMatches(matches, offers, today);
  const worth = matches.filter((match) => match.kind === "reviewOnly");
  const featuredOffer = active.find((offer) => offer.featured);
  const featuredInList = featuredOffer
    ? filter === "all" ||
      filter === featuredOffer.category ||
      (filter === "everyday" && featuredOffer.category === "cashflow") ||
      (filter === "forYou" && forYou.some((match) => match.benefitId === featuredOffer.id))
    : false;
  const showFeatured = Boolean(featuredOffer) && !featuredInList;
  const lastVerified = active
    .map((offer) => offer.lastVerified)
    .sort()
    .at(-1);
  const allStale = active.length > 0 && active.every((offer) => isStale(offer, today));

  function chooseFilter(next: Filter) {
    setFilter(next);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("filter", next);
      window.history.replaceState(null, "", url.toString());
    }
  }

  function dismissMatch(match: BenefitMatch) {
    dismiss.mutate(match.dismissKey);
  }

  function renderGroups(list: BenefitOffer[]) {
    return (["bank", "trading", "everyday", "cashflow"] as const)
      .map((category) => ({
        category,
        items: list.filter((offer) => offer.category === category),
      }))
      .filter((group) => group.items.length > 0)
      .map((group) => (
        <section key={group.category} aria-labelledby={`benefits-${group.category}`}>
          <h2
            id={`benefits-${group.category}`}
            className="mb-3 px-1 text-footnote font-semibold text-muted-foreground"
          >
            {t(`categories.${group.category}`)}
          </h2>
          <div className="grid gap-4">
            {group.items.map((offer) => (
              <OfferCard key={offer.id} offer={offer} locale={locale} today={today} />
            ))}
          </div>
        </section>
      ));
  }

  function personalizationOffState() {
    return (
      <EmptyState
        title={t("personalizationOffTitle")}
        description={t("personalizationOff")}
        icon={<BadgePercent className="size-6" aria-hidden />}
        action={
          <Link
            href="/settings/general"
            className="inline-flex min-h-11 items-center rounded-xl border border-border px-4 text-sm font-semibold hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {t("personalizationOffCta")}
          </Link>
        }
      />
    );
  }

  function content() {
    if (filter === "forYou") {
      if (query.isLoading) return <QueryState loading>{null}</QueryState>;
      if (query.isError)
        return (
          <QueryState error onRetry={() => void query.refetch()}>
            {null}
          </QueryState>
        );
      if (forYou.length === 0) {
        if (personalizationOff) return personalizationOffState();
        if (active.length === 0) {
          return <EmptyState title={t("allEmptyTitle")} description={t("allEmpty")} />;
        }
        if (matches.length > 0) {
          return (
            <EmptyState
              title={t("noEligibleTitle")}
              description={t("noEligible")}
              icon={<BadgePercent className="size-6" aria-hidden />}
              action={
                <Button size="sm" className="min-h-11" onClick={() => chooseFilter("all")}>
                  {t("browseAll")}
                </Button>
              }
            />
          );
        }
        return (
          <EmptyState
            title={t("forYouEmptyTitle")}
            description={t("forYouEmpty")}
            icon={<BadgePercent className="size-6" aria-hidden />}
          />
        );
      }
      return (
        <div className="grid gap-4">
          {forYou.map((match) => {
            const offer = offerForMatch(match, offers);
            if (!offer) return null;
            return (
              <BenefitMatchRow
                key={match.id}
                match={match}
                offer={offer}
                locale={locale}
                today={today}
                onDismiss={dismissMatch}
              />
            );
          })}
        </div>
      );
    }

    if (filter === "worth") {
      if (query.isLoading) return <QueryState loading>{null}</QueryState>;
      if (query.isError)
        return (
          <QueryState error onRetry={() => void query.refetch()}>
            {null}
          </QueryState>
        );
      if (worth.length === 0) {
        if (personalizationOff) return personalizationOffState();
        return <EmptyState title={t("worthEmptyTitle")} description={t("worthEmpty")} />;
      }
      return (
        <div className="grid gap-4">
          {worth.map((match) => (
            <ReviewOnlyRow key={match.id} match={match} locale={locale} onDismiss={dismissMatch} />
          ))}
        </div>
      );
    }

    if (active.length === 0) {
      return <EmptyState title={t("allEmptyTitle")} description={t("allEmpty")} />;
    }
    if (filter === "all") {
      if (allStale) {
        return (
          <div className="space-y-6">
            <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-footnote">
              {t("staleCatalog")}
            </p>
            {renderGroups(active)}
          </div>
        );
      }
      return <div className="space-y-6">{renderGroups(active)}</div>;
    }
    const list = active.filter(
      (offer) =>
        offer.category === filter || (filter === "everyday" && offer.category === "cashflow"),
    );
    if (list.length === 0) {
      return <EmptyState title={t("allEmptyTitle")} description={t("allEmpty")} />;
    }
    return (
      <div className="grid gap-4">
        {list.map((offer) => (
          <OfferCard key={offer.id} offer={offer} locale={locale} today={today} />
        ))}
      </div>
    );
  }

  if (catalogError) {
    return (
      <EmptyState
        role="alert"
        title={t("loadError")}
        description={t("catalogErrorHint")}
        action={
          <Button size="sm" className="min-h-11" onClick={() => window.location.reload()}>
            <RefreshCw className="size-4" aria-hidden />
            {t("retry")}
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-border/70 bg-card p-4 sm:p-5">
        <p className="text-footnote text-pretty">{t("disclosure")}</p>
        {lastVerified && (
          <p className="mt-2 text-caption text-muted-foreground">
            {t("lastVerified", { date: formatDate(lastVerified, locale) })}
          </p>
        )}
      </section>

      {showFeatured && featuredOffer && (
        <section aria-labelledby="benefits-featured-title" className="grid gap-2">
          <h2
            id="benefits-featured-title"
            className="px-1 text-footnote font-semibold text-muted-foreground"
          >
            {t("featuredTitle")}
          </h2>
          <OfferCard
            offer={featuredOffer}
            locale={locale}
            today={today}
            id={`offer-${featuredOffer.id}-featured`}
          />
        </section>
      )}

      <div
        role="group"
        aria-label={t("filtersLabel")}
        className="sticky top-[var(--app-header-h,4rem)] z-10 -mx-1 flex flex-wrap gap-1 rounded-xl bg-background/95 px-1 py-2 backdrop-blur md:flex-nowrap md:overflow-x-auto md:[scrollbar-width:none] md:[&::-webkit-scrollbar]:hidden"
      >
        {FILTERS.map((item) => {
          const selected = filter === item.key;
          return (
            <button
              key={item.key}
              type="button"
              aria-pressed={selected}
              onClick={() => chooseFilter(item.key)}
              className={`min-h-11 shrink-0 rounded-full px-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring ${
                selected
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground hover:bg-accent"
              }`}
            >
              {t(item.labelKey)}
            </button>
          );
        })}
      </div>

      {content()}

      <SectionTitle>{t("howRanked")}</SectionTitle>
      <p className="px-1 text-caption text-pretty text-muted-foreground">{t("rankingNote")}</p>
    </div>
  );
}
