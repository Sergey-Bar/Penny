"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { ChevronLeft, ExternalLink, Landmark, UsersRound } from "lucide-react";
import { useHousehold } from "@/hooks/use-household";
import { householdRights } from "@/lib/life-profile";
import { RIGHT_INFO } from "@/lib/life-tools";

const row =
  "flex min-h-16 items-center gap-4 px-5 py-4 hover:bg-hover focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring";
const tile = "grid size-10 shrink-0 place-items-center rounded-full bg-selection text-accent-c";

/** State and city rights for this household. First on the page: nobody pays to be here. */
export function RightsSection({ year }: { year: number }) {
  const t = useTranslations("benefits");
  const tr = useTranslations("lifeTools.rights");
  const { household, loading } = useHousehold();
  if (loading) return null;
  const rights = householdRights(household, year);
  return (
    <section aria-labelledby="benefits-rights" className="space-y-3">
      <div className="px-1">
        <h2 id="benefits-rights" className="text-title font-semibold">
          {t("rightsTitle")}
        </h2>
        <p className="text-footnote text-pretty text-muted-foreground">{t("rightsBody")}</p>
      </div>
      <ul className="divide-y divide-border/60 overflow-hidden rounded-3xl bg-card">
        {rights.map((right) => (
          <li key={right}>
            <a
              href={RIGHT_INFO[right].link}
              target="_blank"
              rel="noopener noreferrer"
              className={row}
            >
              <span className={tile}>
                <Landmark className="size-5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{tr(`r_${right}`)}</span>
                <span className="block text-footnote text-pretty text-muted-foreground">
                  {tr(`r_${right}_why`)}
                </span>
              </span>
              <ExternalLink className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="sr-only">{t("opensInNewTab")}</span>
            </a>
          </li>
        ))}
        <li>
          <Link href={rights.length ? "/rights" : "/setup?step=household"} className={row}>
            <span className={tile}>
              <UsersRound className="size-5" aria-hidden />
            </span>
            <span className="min-w-0 flex-1 font-semibold text-pretty">
              {t(rights.length ? "rightsMore" : "rightsAsk")}
            </span>
            <ChevronLeft
              className="size-5 shrink-0 text-muted-foreground ltr:rotate-180"
              aria-hidden
            />
          </Link>
        </li>
      </ul>
    </section>
  );
}
