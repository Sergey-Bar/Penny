"use client";

import { intlLocale } from "@/i18n/locales";
import { useEffect, useRef, useState } from "react";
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
import { BenefitMatchRow, FindingRow } from "./benefit-match-row";
import { OfferCard } from "./offer-card";
import { RightsSection } from "./rights-section";
import { Fold, FoldList } from "@/components/ui/fold";
import { useBenefitsReminder } from "@/hooks/use-benefits-reminder";

type Filter = "forYou" | "all" | "bank" | "trading" | "everyday";

const FILTERS: { key: Filter; labelKey: string }[] = [
  { key: "forYou", labelKey: "forYou" },
  { key: "all", labelKey: "all" },
  { key: "bank", labelKey: "bank" },
  { key: "trading", labelKey: "trading" },
  { key: "everyday", labelKey: "everyday" },
];

function formatDate(value: string, locale: BenefitLocale): string {
  return new Intl.DateTimeFormat(intlLocale(locale), {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(`${value}T12:00:00Z`));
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

  // Opening this page is what the reminder asked for, so it goes quiet; a failure just leaves it on Home.
  const { reminder, seen } = useBenefitsReminder();
  const marked = useRef(false);
  useEffect(() => {
    if (!reminder || marked.current) return;
    marked.current = true;
    void seen().catch(() => {});
  }, [reminder, seen]);

  const active = activeBenefitOffers(offers, today);
  const personalizationOff = query.data?.benefitPersonalization === false;
  const matches = personalizationOff ? [] : (query.data?.benefitMatches ?? []);
  const forYou = forYouMatches(matches, offers, today);
  const findings = matches.filter((match) => match.kind === "reviewOnly");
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
            className="inline-flex min-h-11 items-center rounded-full bg-hover px-5 text-sm font-semibold hover:bg-press focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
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

    if (active.length === 0) {
      return <EmptyState title={t("allEmptyTitle")} description={t("allEmpty")} />;
    }
    if (filter === "all") {
      if (allStale) {
        return (
          <div className="space-y-6">
            <p className="rounded-xl bg-status-heads-up/10 p-3 text-footnote">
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
    <div className="space-y-10">
      {findings.length > 0 && (
        <section aria-labelledby="benefits-findings" className="space-y-3">
          <div className="px-1">
            <h2 id="benefits-findings" className="text-title font-semibold">
              {t("findingsTitle")}
            </h2>
            <p className="text-footnote text-pretty text-muted-foreground">{t("findingsBody")}</p>
          </div>
          <FoldList>
            {findings.map((match) => (
              <FindingRow key={match.id} match={match} locale={locale} onDismiss={dismissMatch} />
            ))}
          </FoldList>
        </section>
      )}

      <RightsSection year={Number(today.slice(0, 4))} />

      <section aria-labelledby="benefits-partners" className="space-y-4">
        <div className="px-1">
          <h2 id="benefits-partners" className="text-title font-semibold">
            {t("partnersTitle")}
          </h2>
          <p className="mt-1 text-footnote text-pretty text-muted-foreground">{t("disclosure")}</p>
          {lastVerified && (
            <p className="text-caption text-muted-foreground">
              {t("lastVerified", { date: formatDate(lastVerified, locale) })}
            </p>
          )}
        </div>

        <div role="group" aria-label={t("filtersLabel")} className="flex flex-wrap gap-1.5">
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
                    ? "bg-selection text-strong"
                    : "bg-card text-muted-foreground hover:bg-hover"
                }`}
              >
                {t(item.labelKey)}
              </button>
            );
          })}
        </div>

        {content()}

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

        <Fold title={t("howRanked")}>
          <p className="text-footnote text-pretty text-muted-foreground">{t("rankingNote")}</p>
        </Fold>
      </section>
    </div>
  );
}
