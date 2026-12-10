"use client";

import { Button } from "@/components/ui/button";
import { SourcePicker } from "@/components/import/source-picker";
import { post } from "./import-workbench-api";
import type { ImportWorkbenchState } from "./use-import-workbench";

export function ImportSourcePanel({ workbench }: { workbench: ImportWorkbenchState }) {
  const {
    t,
    parsing,
    setFile,
    setPasteText,
    parseSource,
    importDocument,
    pendingQuery,
    queryClient,
    reason,
  } = workbench;
  return (
    <>
      <SourcePicker
        busy={parsing}
        onFile={(next) => {
          setFile(next);
          setPasteText("");
          void parseSource({ file: next });
        }}
        onDocument={(next) => void importDocument(next)}
        onPaste={(text) => {
          setPasteText(text);
          setFile(null);
          void parseSource({ text });
        }}
        labels={{
          title: t("source.title"),
          drop: t("source.drop"),
          hint: t("source.hint"),
          paste: t("source.paste"),
          pastePlaceholder: t("source.pastePlaceholder"),
          continue: t("source.continue"),
          reading: t("source.reading"),
          pdf: t("source.pdf"),
          change: t("source.change"),
        }}
      />
      {pendingQuery.data?.files.length ? (
        <div className="rounded-xl border">
          <div className="border-b px-3 py-2 text-footnote font-medium">{t("pending.title")}</div>
          <ul className="divide-y">
            {pendingQuery.data.files.map((pendingFile) => (
              <li
                key={pendingFile.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
              >
                <div className="min-w-0">
                  <div className="truncate text-footnote">{pendingFile.fileName}</div>
                  <div className="text-caption text-muted-foreground">
                    {reason(pendingFile.reasonCode ?? "pendingRow")}
                  </div>
                </div>
                <div className="flex gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void parseSource({ pending: pendingFile.id })}
                  >
                    {t("pending.open")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      await post(`/api/import/pending/${pendingFile.id}`, {
                        action: "retry",
                      }).catch(() => null);
                      void queryClient.invalidateQueries({ queryKey: ["import-v2-pending"] });
                    }}
                  >
                    {t("pending.retry")}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  );
}
