"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { ExternalLink } from "lucide-react";
import { getAssetHistory, getAssets } from "@/lib/api";
import { useHousehold } from "@/hooks/use-household";
import { newId, type Household } from "@/lib/household";
import { shekels } from "@/lib/money";
import { pensionDivisionRows } from "@/lib/pension-overview";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

const CHECKED = "2026-12-06";
const LAW_URL =
  "https://www.kolzchut.org.il/he/%D7%97%D7%9C%D7%95%D7%A7%D7%AA_%D7%A4%D7%A0%D7%A1%D7%99%D7%94_%D7%91%D7%99%D7%9F_%D7%91%D7%A0%D7%99_%D7%96%D7%95%D7%92_%D7%A9%D7%A0%D7%A4%D7%A8%D7%93%D7%95";
const TAX_URL = "https://www.gov.il/he/service/regulation-of-tax-aspects";

const formatDay = (locale: string, date: string | null) =>
  date
    ? new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric" }).format(
        new Date(`${date}T12:00:00`),
      )
    : "—";

function earliest(household: Household, types: string[]): string | null {
  const dates = household.events
    .filter((event) => types.includes(event.type))
    .map((event) => event.date)
    .sort();
  return dates[0] ?? null;
}

function latest(household: Household, type: string): string | null {
  return (
    household.events
      .filter((event) => event.type === type)
      .map((event) => event.date)
      .sort()
      .at(-1) ?? null
  );
}

/** Read-only pension-division checklist for the divorce life stage, from the imported report. */
export function PensionDivisionCard() {
  const t = useTranslations("life.pensionDivision");
  const ti = useTranslations("investments");
  const locale = useLocale();
  const { household, save, saving } = useHousehold();
  const assets = useQuery({ queryKey: ["assets"], queryFn: getAssets });
  const history = useQuery({ queryKey: ["asset-history"], queryFn: getAssetHistory });
  const derivedStart = earliest(household, ["movedIn", "wedding"]);
  const derivedEnd = latest(household, "divorce");
  const [start, setStart] = useState<string | null>(null);
  const [end, setEnd] = useState<string | null>(null);
  const startDate = start ?? derivedStart ?? "";
  const endDate = end ?? derivedEnd ?? "";

  const updateDate = (
    events: Household["events"],
    types: string[],
    date: string,
  ): Household["events"] => {
    if (!date) return events.filter((event) => !types.includes(event.type));
    const hasExisting = events.some((event) => types.includes(event.type));
    if (hasExisting)
      return events.map((event) => (types.includes(event.type) ? { ...event, date } : event));
    return [
      ...events,
      { id: newId(), type: types[0] as Household["events"][number]["type"], date },
    ];
  };

  const saveDates = () => {
    const next = updateDate(
      updateDate(household.events, ["movedIn", "wedding"], startDate),
      ["divorce"],
      endDate,
    );
    save({ events: next });
  };

  const holdings = assets.data?.pension ?? [];
  const rows = pensionDivisionRows(
    holdings,
    startDate || null,
    endDate || null,
    history.data?.byAsset ?? {},
  );

  return (
    <section
      className="rounded-xl border border-border bg-card p-4"
      aria-labelledby="division-title"
    >
      <h4 id="division-title" className="text-footnote font-semibold">
        {t("title")}
      </h4>
      <p className="mt-1 text-caption text-pretty text-muted-foreground">{t("intro")}</p>

      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="space-y-1.5 text-caption font-medium">
          <Label htmlFor="division-start">{t("start")}</Label>
          <input
            id="division-start"
            type="date"
            value={startDate}
            onChange={(event) => setStart(event.target.value)}
            className="min-h-11 w-full rounded-md border bg-background px-3 text-sm"
          />
        </label>
        <label className="space-y-1.5 text-caption font-medium">
          <Label htmlFor="division-end">{t("end")}</Label>
          <input
            id="division-end"
            type="date"
            value={endDate}
            onChange={(event) => setEnd(event.target.value)}
            className="min-h-11 w-full rounded-md border bg-background px-3 text-sm"
          />
        </label>
      </div>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="mt-2"
        disabled={saving}
        onClick={saveDates}
      >
        {t("saveDates")}
      </Button>

      {holdings.length === 0 ? (
        <p className="mt-4 text-caption text-pretty text-muted-foreground">{t("noFunds")}</p>
      ) : (
        <ul className="mt-4 divide-y divide-border/60">
          {rows.map((row) => (
            <li key={row.assetId} className="py-3">
              <div className="flex items-baseline justify-between gap-3">
                <span className="min-w-0">
                  <span className="block truncate text-footnote font-medium" title={row.name}>
                    {row.name}
                  </span>
                  <span className="block text-caption text-muted-foreground">
                    {row.member ? `${row.member} · ` : ""}
                    {row.provider ? `${row.provider} · ` : ""}
                    {ti(`type_${row.type}`)}
                  </span>
                </span>
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2 py-0.5 text-caption",
                    row.status === "inactive" ? "bg-muted text-muted-foreground" : "bg-selection",
                  )}
                >
                  {row.status === "inactive" ? t("inactive") : t("active")}
                </span>
              </div>
              <dl className="mt-2 grid grid-cols-1 gap-2 text-caption tabular-nums sm:grid-cols-2">
                <div className="rounded-lg bg-muted/50 px-3 py-2">
                  <dt className="text-muted-foreground">{t("startBalance")}</dt>
                  <dd className="font-semibold">
                    {row.startBalance == null ? "—" : shekels(row.startBalance, locale)}
                    <span className="ms-1 font-normal text-muted-foreground">
                      {row.openedAfterStart
                        ? t("openedAfter")
                        : row.startAsOf
                          ? t("asOf", { date: formatDay(locale, row.startAsOf) })
                          : t("noSnapshot")}
                    </span>
                  </dd>
                </div>
                <div className="rounded-lg bg-muted/50 px-3 py-2">
                  <dt className="text-muted-foreground">{t("separationBalance")}</dt>
                  <dd className="font-semibold">
                    {row.separationBalance == null ? "—" : shekels(row.separationBalance, locale)}
                    <span className="ms-1 font-normal text-muted-foreground">
                      {row.separationAsOf
                        ? t("asOf", { date: formatDay(locale, row.separationAsOf) })
                        : "—"}
                    </span>
                  </dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>
      )}

      <ul className="mt-4 space-y-2 text-caption">
        {[
          ["checkActuary", LAW_URL],
          ["checkRegister", TAX_URL],
          ["checkTax", TAX_URL],
        ].map(([key, href]) => (
          <li key={key} className="flex items-start gap-2">
            <span aria-hidden>•</span>
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-start gap-1 font-medium text-primary underline-offset-2 hover:underline"
            >
              {t(key)} <ExternalLink className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            </a>
          </li>
        ))}
      </ul>
      <p className="mt-3 rounded-lg bg-muted/60 px-3 py-2 text-caption text-pretty text-muted-foreground">
        {t("estimate")} · {t("source", { date: CHECKED })}
      </p>
    </section>
  );
}
