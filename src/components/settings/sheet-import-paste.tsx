"use client";

import { ClipboardPaste, Copy, Download, FileText, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { MAX_SHEET_ROWS, parseSheetPaste } from "@/lib/sheet-import";
import type { SheetImportState } from "./use-sheet-import";

export function SheetImportPaste({ state }: { state: SheetImportState }) {
  const {
    t,
    hasRows,
    pasteOpen,
    paste,
    setPaste,
    loadTable,
    applyPaste,
    readWithAI,
    reading,
    readDocument,
    clipboard,
    pasteFromClipboard,
    downloadTemplate,
    copyHeader,
  } = state;
  if (hasRows || !pasteOpen) return null;
  return (
    <div className="space-y-2">
      <Label htmlFor="sheet-paste">{t("pasteLabel")}</Label>
      <textarea
        id="sheet-paste"
        value={paste}
        onChange={(e) => setPaste(e.target.value)}
        onPaste={(e) => {
          const text = e.clipboardData.getData("text");
          if (text.trim()) {
            e.preventDefault();
            setPaste(text);
            const rows = parseSheetPaste(text);
            if (rows.length > 0 && rows.length <= MAX_SHEET_ROWS + 1) loadTable(rows);
          }
        }}
        rows={4}
        placeholder={t("pastePlaceholder")}
        className="w-full resize-y rounded-xl border border-input bg-background px-3 py-2 text-footnote outline-none focus-visible:border-primary"
        dir="auto"
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" onClick={applyPaste} disabled={!paste.trim()}>
          <ClipboardPaste className="size-4" aria-hidden />
          {t("loadRows")}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => void readWithAI()}
          disabled={!paste.trim() || reading}
          title={t("aiHint")}
        >
          <Sparkles className="size-4" aria-hidden />
          {reading ? t("aiReading") : t("aiRead")}
        </Button>
        <label
          htmlFor="sheet-document"
          title={t("docHint")}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-input px-3 text-sm font-medium hover:bg-muted/50 has-[:disabled]:pointer-events-none has-[:disabled]:opacity-50"
        >
          <FileText className="size-4" aria-hidden />
          {reading ? t("aiReading") : t("docRead")}
          <input
            id="sheet-document"
            type="file"
            accept=".pdf,application/pdf,image/png,image/jpeg,image/webp,image/gif"
            className="sr-only"
            disabled={reading}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void readDocument(file);
            }}
          />
        </label>
        {clipboard && (
          <Button type="button" variant="outline" onClick={() => void pasteFromClipboard()}>
            {t("fromClipboard")}
          </Button>
        )}
        <Button type="button" variant="ghost" onClick={downloadTemplate}>
          <Download className="size-4" aria-hidden />
          {t("template")}
        </Button>
        {clipboard && (
          <Button type="button" variant="ghost" onClick={() => void copyHeader()}>
            <Copy className="size-4" aria-hidden />
            {t("copyHeader")}
          </Button>
        )}
      </div>
      {!clipboard && (
        <p className="text-caption text-muted-foreground">{t("clipboardUnavailable")}</p>
      )}
      <p className="text-caption text-muted-foreground">{t("pasteHint")}</p>
    </div>
  );
}
