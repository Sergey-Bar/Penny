"use client";

import { useTranslations } from "next-intl";
import { formatNumber } from "@/lib/money";
import type { ImportRow } from "@/lib/file-import";
import { PREVIEW_ROWS, shortDate } from "./statement-import-shared";

export function StatementImportPreview({
  rows,
  range,
  expensesTotal,
}: {
  rows: ImportRow[];
  range: { from: string; to: string } | null;
  expensesTotal: number;
}) {
  const t = useTranslations("fileImport");
  return (
    <>
      <div className="grid grid-cols-3 gap-2 rounded-xl bg-muted/30 px-3 py-2.5 text-center">
        <div>
          <div className="text-body font-semibold tabular-nums">
            {formatNumber(rows.length, "he")}
          </div>
          <div className="text-caption text-muted-foreground">{t("statsRows")}</div>
        </div>
        <div>
          <div className="text-body font-semibold tabular-nums" dir="ltr">
            {range ? `${shortDate(range.from)}–${shortDate(range.to)}` : "—"}
          </div>
          <div className="text-caption text-muted-foreground">{t("statsRange")}</div>
        </div>
        <div>
          <div className="text-body font-semibold tabular-nums" dir="ltr">
            ₪{formatNumber(Math.round(expensesTotal), "he")}
          </div>
          <div className="text-caption text-muted-foreground">{t("statsExpenses")}</div>
        </div>
      </div>

      <div className="relative overflow-x-auto rounded-xl border">
        <table className="w-full text-footnote">
          <caption className="sr-only">{t("previewCaption")}</caption>
          <thead className="bg-muted/40 text-muted-foreground">
            <tr>
              <th scope="col" className="px-3 py-2 text-start font-medium">
                {t("column_date")}
              </th>
              <th scope="col" className="px-3 py-2 text-start font-medium">
                {t("column_description")}
              </th>
              <th scope="col" className="px-3 py-2 text-end font-medium">
                {t("column_amount")}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, PREVIEW_ROWS).map((r, i) => (
              <tr key={`${r.date}-${i}`} className="border-t">
                <td className="whitespace-nowrap px-3 py-1.5 tabular-nums" dir="ltr">
                  {shortDate(r.date)}
                </td>
                <td className="max-w-56 truncate px-3 py-1.5">{r.description}</td>
                <td className="whitespace-nowrap px-3 py-1.5 text-end tabular-nums" dir="ltr">
                  {formatNumber(r.amount, "he", 2)}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={3} className="px-3 py-3 text-center text-muted-foreground">
                  {t("noRows")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {rows.length > PREVIEW_ROWS && (
          <p className="border-t bg-muted/20 px-3 py-1.5 text-caption text-muted-foreground">
            {t("previewNote", { shown: PREVIEW_ROWS, total: rows.length })}
          </p>
        )}
      </div>
    </>
  );
}
