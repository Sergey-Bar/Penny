"use client";

import { Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SHEET_FIELDS, type DateOrder } from "@/lib/sheet-import";
import { NONE } from "./sheet-import-types";
import type { SheetImportState } from "./use-sheet-import";

export function SheetImportMapping({ state }: { state: SheetImportState }) {
  const {
    t,
    hasRows,
    account,
    setAccount,
    setDrafts,
    dateOrder,
    setDateOrder,
    applyDate,
    setApplyDate,
    setAllDates,
    positiveIsExpense,
    setPositiveIsExpense,
    showExtra,
    setShowExtra,
    showMapping,
    setShowMapping,
    suggest,
    suggestions,
    acceptSuggestions,
    map,
    remap,
    table,
    headerRow,
    accountOptions,
  } = state;
  if (!hasRows) return null;
  return (
    <>
      <div className="flex flex-wrap items-end gap-2 rounded-xl bg-muted/30 px-3 py-2.5">
        <div className="min-w-40 flex-1 space-y-1">
          <Label htmlFor="sheet-account" className="text-caption">
            {t("account")}
          </Label>
          <Select
            value={account || NONE}
            onValueChange={(v) => {
              const next = v === NONE ? "" : v!;
              setAccount(next);
              if (next) setDrafts((ds) => ds.map((d) => ({ ...d, account: d.account || next })));
            }}
          >
            <SelectTrigger id="sheet-account" className="w-full">
              <SelectValue>
                {(v: string) =>
                  v === NONE
                    ? t("accountNone")
                    : (accountOptions.find(([id]) => id === v)?.[1] ?? v)
                }
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>{t("accountNone")}</SelectItem>
              {accountOptions.map(([id, label]) => (
                <SelectItem key={id} value={id}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="sheet-date-order" className="text-caption">
            {t("dateOrder")}
          </Label>
          <Select value={dateOrder} onValueChange={(v) => v && setDateOrder(v as DateOrder)}>
            <SelectTrigger id="sheet-date-order" className="w-full">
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
        <div className="flex items-center gap-2">
          <Input
            type="date"
            aria-label={t("applyDate")}
            value={applyDate}
            onChange={(e) => setApplyDate(e.target.value)}
            className="w-40"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!applyDate}
            onClick={setAllDates}
          >
            {t("applyDateAll")}
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-caption text-muted-foreground">
        <button
          type="button"
          className="rounded-full bg-muted px-2.5 py-1 hover:bg-muted/70"
          onClick={() => setPositiveIsExpense((v) => !v)}
        >
          {positiveIsExpense ? t("signExpense") : t("signIncome")}
        </button>
        <button
          type="button"
          className="rounded-full bg-muted px-2.5 py-1 hover:bg-muted/70"
          onClick={() => setShowExtra((v) => !v)}
        >
          {showExtra ? t("hideExtra") : t("showExtra")}
        </button>
        <button
          type="button"
          className="rounded-full bg-muted px-2.5 py-1 hover:bg-muted/70"
          onClick={() => setShowMapping((v) => !v)}
        >
          {showMapping ? t("hideMapping") : t("showMapping")}
        </button>
        <button
          type="button"
          className="rounded-full bg-muted px-2.5 py-1 hover:bg-muted/70"
          onClick={() => suggest.mutate()}
        >
          <Wand2 className="me-1 inline size-3.5" aria-hidden />
          {suggest.isPending ? t("suggesting") : t("suggest")}
        </button>
        {suggestions.size > 0 && (
          <button
            type="button"
            className="rounded-full bg-primary/10 px-2.5 py-1 text-primary hover:bg-primary/15"
            onClick={acceptSuggestions}
          >
            {t("acceptAll", { count: suggestions.size })}
          </button>
        )}
      </div>

      {showMapping && map && (
        <div className="rounded-xl border p-3">
          <p className="mb-2 text-caption text-muted-foreground">{t("mappingHint")}</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {SHEET_FIELDS.map((field) => (
              <div key={field} className="space-y-1">
                <Label className="text-caption">{t(`column_${field}`)}</Label>
                <Select
                  value={map[field] == null ? NONE : String(map[field])}
                  onValueChange={(v) => v && remap(field, v)}
                >
                  <SelectTrigger className="w-full" aria-label={t(`column_${field}`)}>
                    <SelectValue>
                      {(v: string) =>
                        v === NONE
                          ? t("columnNone")
                          : table[headerRow]?.[Number(v)] || `#${Number(v) + 1}`
                      }
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>{t("columnNone")}</SelectItem>
                    {(table[headerRow] ?? []).map((h, i) => (
                      <SelectItem key={i} value={String(i)}>
                        {h || `#${i + 1}`}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
