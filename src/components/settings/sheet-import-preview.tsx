"use client";

import { Plus } from "lucide-react";
import { formatNumber } from "@/lib/money";
import { Button } from "@/components/ui/button";
import { shortDate } from "./sheet-import-types";
import type { SheetImportState } from "./use-sheet-import";

export function SheetImportPreview({ state }: { state: SheetImportState }) {
  const {
    t,
    hasRows,
    addRow,
    ready,
    summary,
    accountOptions,
    badRows,
    duplicateRows,
    check,
    parsed,
    focusCell,
    reset,
    save,
  } = state;
  if (!hasRows) return null;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button type="button" variant="outline" size="sm" onClick={addRow}>
          <Plus className="size-4" aria-hidden />
          {t("addRow")}
        </Button>
        <p className="text-caption text-muted-foreground">{t("keyboardHint")}</p>
      </div>

      <div className="grid grid-cols-2 gap-2 rounded-xl bg-muted/30 px-3 py-2.5 text-center sm:grid-cols-4">
        <div>
          <div className="text-body font-semibold tabular-nums">{formatNumber(ready, "he")}</div>
          <div className="text-caption text-muted-foreground">{t("statsRows")}</div>
        </div>
        <div>
          <div className="text-body font-semibold tabular-nums" dir="ltr">
            ₪{formatNumber(summary.expenses, "he")}
          </div>
          <div className="text-caption text-muted-foreground">{t("statsExpenses")}</div>
        </div>
        <div>
          <div className="text-body font-semibold tabular-nums" dir="ltr">
            ₪{formatNumber(summary.income, "he")}
          </div>
          <div className="text-caption text-muted-foreground">{t("statsIncome")}</div>
        </div>
        <div>
          <div className="text-body font-semibold tabular-nums" dir="ltr">
            {summary.from ? `${shortDate(summary.from)}–${shortDate(summary.to!)}` : "—"}
          </div>
          <div className="text-caption text-muted-foreground">{t("statsRange")}</div>
        </div>
      </div>

      {summary.byAccount.length > 1 && (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-caption text-muted-foreground">
          {summary.byAccount.map((a) => (
            <li key={a.account}>
              {accountOptions.find(([id]) => id === a.account)?.[1] ?? a.account}: {a.count} · ₪
              {formatNumber(a.net, "he")}
            </li>
          ))}
        </ul>
      )}

      <p
        className={`text-footnote ${badRows.length > 0 ? "text-[var(--status-over)]" : "text-muted-foreground"}`}
        aria-live="polite"
      >
        {badRows.length > 0
          ? t("errorCount", { count: badRows.length })
          : t("readyCount", { ready, duplicates: duplicateRows.size })}
        {check.isError && t("checkFailed")}
      </p>

      <div className="flex flex-wrap justify-end gap-2">
        {badRows.length > 0 && (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              const first = badRows[0];
              document
                .getElementById(`sheet-row-${first}`)
                ?.scrollIntoView({ behavior: "smooth", block: "center" });
              focusCell(first, parsed[first].errors[0].field);
            }}
          >
            {t("jumpToError")}
          </Button>
        )}
        <Button type="button" variant="outline" onClick={reset}>
          {t("cancel")}
        </Button>
        <Button
          type="button"
          disabled={ready === 0 || badRows.length > 0 || save.isPending}
          onClick={() => save.mutate()}
        >
          {save.isPending ? t("saving") : t("save", { count: ready })}
        </Button>
      </div>
    </>
  );
}
