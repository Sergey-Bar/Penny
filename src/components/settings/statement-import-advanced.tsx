"use client";

import { useTranslations } from "next-intl";
import type { Dispatch, SetStateAction } from "react";
import { IMPORT_FIELDS, type DateOrder, type ImportMap } from "@/lib/file-import";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { NONE } from "./statement-import-shared";

export function StatementImportAdvanced({
  map,
  setMap,
  header,
  table,
  headerRow,
  changeHeaderRow,
  dateOrder,
  setDateOrder,
}: {
  map: ImportMap;
  setMap: Dispatch<SetStateAction<ImportMap | null>>;
  header: string[];
  table: string[][];
  headerRow: number;
  changeHeaderRow: (next: number) => void;
  dateOrder: DateOrder;
  setDateOrder: (value: DateOrder) => void;
}) {
  const t = useTranslations("fileImport");
  return (
    <details className="rounded-xl border">
      <summary className="cursor-pointer px-3 py-2 text-footnote font-medium text-muted-foreground">
        {t("advanced")}
      </summary>
      <div className="space-y-3 border-t p-3">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {IMPORT_FIELDS.map((f) => (
            <div key={f} className="space-y-1.5">
              <Label>{t(`column_${f}`)}</Label>
              <Select
                value={map[f] == null ? NONE : String(map[f])}
                onValueChange={(v) =>
                  v && setMap((m) => m && { ...m, [f]: v === NONE ? null : Number(v) })
                }
              >
                <SelectTrigger className="w-full" aria-label={t(`column_${f}`)}>
                  <SelectValue>
                    {(v: string) =>
                      v === NONE ? t("columnNone") : header[Number(v)] || `#${Number(v) + 1}`
                    }
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>{t("columnNone")}</SelectItem>
                  {header.map((h, i) => (
                    <SelectItem key={i} value={String(i)}>
                      {h || `#${i + 1}`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="header-row">{t("headerRow")}</Label>
            <Select
              value={String(headerRow)}
              onValueChange={(v) => v && changeHeaderRow(Number(v))}
            >
              <SelectTrigger id="header-row" className="w-full">
                <SelectValue>{(v: string) => t("rowOption", { n: Number(v) + 1 })}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {table.slice(0, 10).map((row, i) => (
                  <SelectItem key={i} value={String(i)}>
                    {t("rowOption", { n: i + 1 })}
                    {row.find((c) => c.trim())
                      ? ` · ${row.find((c) => c.trim())!.slice(0, 24)}`
                      : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="date-order">{t("dateOrder")}</Label>
            <Select value={dateOrder} onValueChange={(v) => v && setDateOrder(v as DateOrder)}>
              <SelectTrigger id="date-order" className="w-full">
                <SelectValue>
                  {(v: string) => (v === "mdy" ? t("dateMdy") : t("dateDmy"))}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="dmy">{t("dateDmy")}</SelectItem>
                <SelectItem value="mdy">{t("dateMdy")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>
    </details>
  );
}
