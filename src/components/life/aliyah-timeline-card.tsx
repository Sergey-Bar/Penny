"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { ExternalLink } from "lucide-react";
import { useHousehold } from "@/hooks/use-household";
import { aliyahTimeline, type AliyahStatus } from "@/lib/aliyah-timeline";
import { israelToday } from "@/lib/dates";
import { cn } from "@/lib/utils";

const STATUS_CLASS: Record<AliyahStatus, string> = {
  active: "bg-status-on-track/15 text-status-on-track",
  upcoming: "bg-muted text-muted-foreground",
  ended: "bg-muted text-muted-foreground",
};

/** Dated absorption benefits from the aliyah date, with the last day of each window. */
export function AliyahTimelineCard() {
  const t = useTranslations("life.aliyah");
  const locale = useLocale();
  const { household, loading } = useHousehold();
  if (loading) return null;
  if (!household.aliyahDate)
    return (
      <section className="rounded-2xl border border-border/60 bg-card px-5 py-4">
        <h2 className="card-title">{t("title")}</h2>
        <p className="mt-1 text-footnote text-muted-foreground">
          {t("noDate")}{" "}
          <Link href="/settings/household" className="text-primary underline underline-offset-4">
            {t("addDate")}
          </Link>
        </p>
      </section>
    );
  const items = aliyahTimeline(household.aliyahDate, israelToday());
  const fmt = (date: string) =>
    new Intl.DateTimeFormat(locale, { year: "numeric", month: "short", day: "numeric" }).format(
      new Date(`${date}T12:00:00`),
    );
  return (
    <section
      aria-labelledby="aliyah-timeline"
      className="rounded-2xl border border-border/60 bg-card px-5 py-4"
    >
      <h2 id="aliyah-timeline" className="card-title">
        {t("title")}
      </h2>
      <p className="mt-1 text-footnote text-pretty text-muted-foreground">
        {t("intro", { date: fmt(household.aliyahDate) })}
      </p>
      <ul className="mt-4 divide-y divide-border/60">
        {items.map((item) => (
          <li key={item.id} className="py-3 first:pt-0 last:pb-0">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-medium">
                  {locale === "en" ? item.label.en : item.label.he}
                  {item.points != null && (
                    <span className="ms-2 text-footnote font-normal text-muted-foreground">
                      {t("points", { points: item.points })}
                    </span>
                  )}
                </p>
                <p className="text-footnote tabular-nums text-muted-foreground">
                  {t("window", { start: fmt(item.start), end: fmt(item.lastDay) })}
                </p>
              </div>
              <span
                className={cn(
                  "shrink-0 rounded-full px-2.5 py-1 text-caption font-medium",
                  STATUS_CLASS[item.status],
                )}
              >
                {t(`status_${item.status}`)}
              </span>
            </div>
            <p className="mt-1 text-caption text-pretty text-muted-foreground">
              {t("source", { year: item.year, date: item.checkedOn })}{" "}
              <a
                href={item.source}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-primary underline-offset-4 hover:underline"
              >
                {t("sourceLink")}
                <ExternalLink className="size-3" aria-hidden />
              </a>
            </p>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-caption text-muted-foreground">{t("estimate")}</p>
    </section>
  );
}
