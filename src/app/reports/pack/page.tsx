"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { PageHeader } from "@/components/layout/app-shell";
import { fetchJSON } from "@/lib/api";
import { israelToday } from "@/lib/dates";
import type { ReportPack, ReportSavedView } from "@/lib/report-pack";

export default function ReportPackPage() {
  const t = useTranslations("reportPack");
  const today = israelToday();
  const [from, setFrom] = useState(`${today.slice(0, 4)}-01-01`);
  const [to, setTo] = useState(today);
  const query = useQuery({
    queryKey: ["report-pack", from, to],
    queryFn: () =>
      fetchJSON<ReportPack & { views: ReportSavedView[] }>(
        `/api/reports/pack?from=${from}&to=${to}`,
      ),
  });
  const pack = query.data;
  const fromParam = encodeURIComponent(from);
  const toParam = encodeURIComponent(to);
  const packCsv = (extra = "") =>
    `/api/reports/pack?from=${fromParam}&to=${toParam}&format=csv${extra}`;
  return (
    <div className="space-y-4 print:space-y-2">
      <PageHeader title={t("title")} meta={t("subtitle")} />
      <div className="flex flex-wrap items-end gap-3 print:hidden">
        <label className="text-sm">
          {t("from")}
          <input
            type="date"
            className="ms-2 h-9 rounded-md border border-input bg-background px-2"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <label className="text-sm">
          {t("to")}
          <input
            type="date"
            className="ms-2 h-9 rounded-md border border-input bg-background px-2"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </label>
        <button
          type="button"
          className="h-9 rounded-md border border-border px-3 text-sm"
          onClick={() => window.print()}
        >
          {t("print")}
        </button>
        <a className="h-9 rounded-md border border-border px-3 text-sm leading-9" href={packCsv()}>
          {t("downloadCsv")}
        </a>
      </div>
      {query.isError && <p className="text-sm text-destructive">{t("error")}</p>}
      {query.isLoading && <p className="text-sm text-muted-foreground">{t("loading")}</p>}
      {pack?.sections.map((section) => (
        <section key={section.id} className="rounded-lg border border-border p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-title">{section.title}</h2>
            <a
              className="text-caption text-primary underline print:hidden"
              href={packCsv(`&section=${encodeURIComponent(section.id)}`)}
            >
              {t("sectionCsv")}
            </a>
          </div>
          {section.rows.length === 0 ? (
            <p className="text-footnote text-muted-foreground">{t("empty")}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr>
                    {section.headers.map((header) => (
                      <th key={header} className="p-1 text-start font-medium text-muted-foreground">
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {section.rows.map((row, index) => (
                    <tr key={index} className="border-t border-border/60">
                      {row.map((cell, cellIndex) => (
                        <td key={cellIndex} className="p-1 tabular-nums">
                          {cell == null ? "—" : String(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
