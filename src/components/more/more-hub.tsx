"use client";

import Link from "next/link";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { MoreHero } from "@/components/ui/page-hero";
import { SuggestionsCard } from "@/components/home/suggestions-card";
import { CalculatorTiles, NavRow, groupedList } from "@/components/more/calculators";
import { Calculator, ChevronLeft, LayoutDashboard, LifeBuoy, Search, Sparkles } from "lucide-react";
import { DailyTip } from "@/components/tips/tips";
import { ALL_NAV_PAGES } from "@/components/layout/navigation-groups";

const GROUP_ORDER = [
  "home",
  "transactions",
  "budget",
  "plan",
  "wealth",
  "insights",
  "benefits",
  "more",
];

const SHORTCUTS = [
  { href: "/recap", key: "recap", Icon: Sparkles },
  { href: "/calculators", key: "calculators", Icon: Calculator },
  { href: "/help", key: "help", Icon: LifeBuoy },
] as const;

/**
 * Everything that isn't a daily hub row, generated from the same route list as the sidebar,
 * command palette and /more search. A page cannot exist in the app and be missing here.
 */
export function MoreHub() {
  const t = useTranslations("moreHub");
  const tNav = useTranslations("navGroups");
  const [query, setQuery] = useState("");
  const needle = query.trim().toLocaleLowerCase();

  const pages = ALL_NAV_PAGES.filter((page) => {
    if (!needle) return true;
    const label = tNav(`pages.${page.key}`);
    return (
      label.toLocaleLowerCase().includes(needle) || page.href.toLocaleLowerCase().includes(needle)
    );
  });
  const groups = GROUP_ORDER.map((key) => ({
    key,
    items: pages.filter((page) => page.group === key),
  })).filter((group) => group.items.length > 0);

  return (
    <div className="space-y-8">
      <div className="grid items-stretch gap-4 lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]">
        <MoreHero
          aside={
            <div className="hero-aside-wide grid w-full grid-cols-3 gap-1.5 sm:max-w-[15rem] sm:grid-cols-1">
              {SHORTCUTS.map(({ href, key, Icon }) => (
                <Link
                  key={href}
                  href={href}
                  className="flex min-h-10 items-center justify-center gap-1.5 rounded-full bg-[var(--ov-line)] px-2 py-2 text-footnote font-medium transition-colors hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-ring sm:justify-start sm:px-3"
                >
                  <Icon className="size-4 shrink-0" aria-hidden />
                  <span className="truncate">{t(`${key}_title`)}</span>
                </Link>
              ))}
            </div>
          }
        />
        <div className="grid content-start gap-4">
          <Link
            href="/control"
            className="press flex items-center gap-4 rounded-2xl border border-rim bg-pane p-5 hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <span
              className="grid size-11 shrink-0 place-items-center rounded-2xl bg-selection text-accent-c"
              aria-hidden
            >
              <LayoutDashboard className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-caption font-semibold opacity-80">
                {t("control_badge")}
              </span>
              <span className="block text-headline font-semibold">{t("control_title")}</span>
              <span className="mt-0.5 block text-footnote text-pretty opacity-85">
                {t("control_hint")}
              </span>
            </span>
            <ChevronLeft className="size-5 shrink-0 opacity-80 ltr:rotate-180" aria-hidden />
          </Link>
          <DailyTip />
        </div>
      </div>
      <CalculatorTiles />
      <SuggestionsCard limit={50} />
      <label className="relative block">
        <span className="sr-only">{t("search")}</span>
        <Search
          className="pointer-events-none absolute start-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t("searchPlaceholder")}
          className="min-h-11 w-full rounded-xl border border-border bg-card ps-10 pe-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </label>
      {groups.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">{t("noResults")}</p>
      ) : (
        <div className="grid gap-x-6 gap-y-6 lg:grid-cols-2">
          {groups.map((group) => (
            <section key={group.key} aria-labelledby={`more-${group.key}`}>
              <h2
                id={`more-${group.key}`}
                className="mb-2 px-1 text-footnote font-semibold text-muted-foreground"
              >
                {tNav(`groups.${group.key}`)}
              </h2>
              <ul className={groupedList}>
                {group.items.map((page) => (
                  <li key={`${group.key}-${page.href}`}>
                    <NavRow
                      href={page.href}
                      Icon={page.Icon}
                      title={tNav(`pages.${page.key}`)}
                      hint={tNav(`groups.${page.group}`)}
                    />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
