"use client";

import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ImportWorkbenchState } from "./use-import-workbench";

export function ImportHistoryPanel({ workbench }: { workbench: ImportWorkbenchState }) {
  const { t, historyQuery, undo } = workbench;
  return (
    <details className="rounded-xl border" open={false}>
      <summary className="cursor-pointer px-3 py-2 text-footnote font-medium text-muted-foreground">
        {t("history.title")}
      </summary>
      <div className="border-t">
        {historyQuery.isLoading ? (
          <div className="flex items-center gap-2 px-3 py-3 text-footnote text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" aria-hidden />
            {t("history.loading")}
          </div>
        ) : (
          <ul className="divide-y">
            {(historyQuery.data?.batches ?? []).map((batch) => (
              <li
                key={batch.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
              >
                <div className="min-w-0">
                  <div className="truncate text-footnote" dir="auto">
                    {batch.fileName || t("history.noFile")}
                  </div>
                  <div className="text-caption text-muted-foreground">
                    {t("history.row", {
                      date: batch.createdAt.slice(0, 10),
                      account: batch.accountLabel || "—",
                      added: batch.added,
                      duplicates: batch.duplicates,
                      errors: batch.errors,
                    })}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-caption text-muted-foreground">
                    {t(`status.${batch.status}`)}
                  </span>
                  {batch.status !== "undone" && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        void undo(batch.id, batch.groupCount > 1 ? batch.groupId : null)
                      }
                    >
                      {batch.groupCount > 1 ? t("history.undoGroup") : t("history.undo")}
                    </Button>
                  )}
                </div>
              </li>
            ))}
            {(historyQuery.data?.batches ?? []).length === 0 && (
              <li className="px-3 py-3 text-footnote text-muted-foreground">
                {t("history.empty")}
              </li>
            )}
          </ul>
        )}
      </div>
    </details>
  );
}
