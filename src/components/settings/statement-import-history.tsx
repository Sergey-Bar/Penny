"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { listStatementImports, undoStatementImport } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { shortDate } from "./statement-import-shared";

/** Past statement imports (file and folder), each with its own undo. */
export function StatementImportHistory() {
  const t = useTranslations("fileImport");
  const queryClient = useQueryClient();
  const history = useQuery({ queryKey: ["import-history"], queryFn: listStatementImports });
  const undo = useMutation({
    mutationFn: undoStatementImport,
    onSuccess: (res) => {
      for (const key of ["import-history", "transactions", "summary", "home", "file-import-check"])
        void queryClient.invalidateQueries({ queryKey: [key] });
      toast.success(t("historyUndone", { count: res.removed }));
    },
    onError: () => toast.error(t("saveFailed")),
  });
  const imports = history.data?.imports ?? [];
  return (
    <details className="rounded-xl border">
      <summary className="cursor-pointer px-3 py-2 text-footnote font-medium text-muted-foreground">
        {t("historyTitle")}
      </summary>
      <ul className="divide-y border-t">
        {imports.length === 0 && (
          <li className="px-3 py-2 text-footnote text-muted-foreground">{t("historyEmpty")}</li>
        )}
        {imports.map((imp) => (
          <li key={imp.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
            <div className="min-w-0">
              <div className="truncate text-footnote font-medium" dir="auto">
                {imp.fileName || "—"}
              </div>
              <div className="text-caption text-muted-foreground">
                {t("historyRow", {
                  date: shortDate(imp.createdAt.slice(0, 10)),
                  account: imp.account,
                  rows: imp.rows,
                })}
              </div>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={undo.isPending}
              onClick={() => undo.mutate(imp.ref)}
            >
              {t("historyUndo")}
            </Button>
          </li>
        ))}
      </ul>
    </details>
  );
}
