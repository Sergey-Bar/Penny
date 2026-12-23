"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { SuggestionsCard } from "@/components/home/suggestions-card";
import { NavRow, groupedList } from "@/components/more/calculators";
import { Search } from "lucide-react";
import { DailyTip } from "@/components/tips/tips";
import { ALL_NAV_PAGES, NAVIGATION_GROUPS } from "@/lib/navigation";

// From the menu itself, so an area can never be missing here. Home is one tap away everywhere.
const GROUP_ORDER = [
  ...NAVIGATION_GROUPS.map((group) => group.key).filter((k) => k !== "home"),
  "more",
];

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
          className="min-h-12 w-full rounded-full bg-card ps-11 pe-4 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </label>
      {groups.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">{t("noResults")}</p>
      ) : (
        <div className="gap-x-6 lg:columns-2">
          {groups.map((group) => (
            <section
              key={group.key}
              aria-labelledby={`more-${group.key}`}
              className="mb-6 break-inside-avoid"
            >
              <h2
                id={`more-${group.key}`}
                className="mb-2 px-1 text-footnote font-semibold text-muted-foreground"
              >
                {tNav(`groups.${group.key}`)}
              </h2>
              <ul className={groupedList}>
                {group.items.map((page) => (
                  <li key={`${group.key}-${page.href}`}>
                    <NavRow href={page.href} Icon={page.Icon} title={tNav(`pages.${page.key}`)} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      <SuggestionsCard limit={50} />
      <DailyTip />
    </div>
  );
}
