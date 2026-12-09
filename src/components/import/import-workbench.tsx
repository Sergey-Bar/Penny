"use client";

import { Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ImportHistoryPanel } from "./import-history-panel";
import { ImportMappingPanel } from "./import-mapping-panel";
import { ImportReviewPanel } from "./import-review-panel";
import { ImportSourcePanel } from "./import-source-panel";
import { useImportWorkbench } from "./use-import-workbench";

/** The v2 import workbench: parse, map, edit, preview, save, undo. */
export function ImportWorkbench({ defaultAccountLabel }: { defaultAccountLabel?: string }) {
  const workbench = useImportWorkbench({ defaultAccountLabel });
  const { t, parse, mapping, saved, setSaved, undo, error } = workbench;
  return (
    <div className="space-y-4">
      {!parse && <ImportSourcePanel workbench={workbench} />}

      {parse && mapping && (
        <>
          <ImportMappingPanel workbench={workbench} />
          <ImportReviewPanel workbench={workbench} />
        </>
      )}

      {saved && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-muted/30 px-3 py-2 text-footnote">
          <span>{t("savedSummary", { added: saved.added, duplicates: saved.duplicates })}</span>
          <div className="flex gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => setSaved(null)}>
              {t("savedDone")}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => void undo(saved.batchId, saved.groupId)}
            >
              <Undo2 className="size-3.5" aria-hidden />
              {t("undo")}
            </Button>
          </div>
        </div>
      )}

      {error && !parse && (
        <p className="rounded-xl bg-muted/50 px-3 py-2 text-footnote" role="status">
          {error}
        </p>
      )}

      <ImportHistoryPanel workbench={workbench} />
    </div>
  );
}
