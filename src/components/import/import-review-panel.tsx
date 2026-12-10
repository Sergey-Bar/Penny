"use client";

import { Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ImportGrid } from "@/components/import/import-grid";
import { SummaryBar } from "@/components/import/summary-bar";
import type { ImportWorkbenchState } from "./use-import-workbench";

export function ImportReviewPanel({ workbench }: { workbench: ImportWorkbenchState }) {
  const {
    t,
    parse,
    account,
    drafts,
    previewMap,
    accounts,
    categories,
    metaQuery,
    updateRow,
    removeRow,
    reason,
    includePossible,
    setIncludePossible,
    preview,
    checking,
    saving,
    normalized,
    warnings,
    doSave,
    alreadyImported,
    undo,
    error,
    reset,
  } = workbench;
  if (!parse) return null;
  return (
    <>
      {account && (
        <ImportGrid
          key={parse.parseId}
          drafts={drafts}
          preview={previewMap}
          accounts={accounts}
          categories={categories}
          members={metaQuery.data?.members ?? []}
          onChange={updateRow}
          onRemove={removeRow}
          labels={{
            include: t("grid.include"),
            date: t("mapping.fields.date"),
            description: t("mapping.fields.description"),
            amount: t("mapping.fields.amount"),
            kind: t("mapping.fields.kind"),
            account: t("mapping.account"),
            category: t("grid.category"),
            memo: t("mapping.fields.memo"),
            owner: t("grid.owner"),
            business: t("grid.business"),
            tags: t("grid.tags"),
            remove: t("grid.remove"),
            page: (page, pages) => t("grid.page", { page, pages }),
            prev: t("grid.prev"),
            next: t("grid.next"),
            status: (status, code) => (code ? reason(code) : t(`status.${status}`)),
            kinds: {
              auto: t("kinds.auto"),
              expense: t("kinds.expense"),
              income: t("kinds.income"),
              transfer: t("kinds.transfer"),
              refund: t("kinds.refund"),
            },
            none: t("mapping.none"),
            shared: t("grid.shared"),
          }}
        />
      )}

      {!account && (
        <p className="rounded-xl bg-muted/40 px-3 py-2 text-footnote">
          {t("mapping.accountRequired")}
        </p>
      )}

      <label className="flex items-center gap-2 text-caption text-muted-foreground">
        <input
          type="checkbox"
          checked={includePossible}
          onChange={(event) => setIncludePossible(event.target.checked)}
          className="size-3.5 accent-[var(--primary)]"
        />
        {t("summary.includePossible")}
      </label>
      <SummaryBar
        summary={preview?.summary ?? null}
        checking={checking}
        saving={saving}
        canSave={!!account && normalized.length > 0 && !checking}
        warnings={warnings}
        onSave={() => void doSave()}
        onCancel={() => {
          if (alreadyImported) void doSave(true);
          else reset();
        }}
        labels={{
          ready: t("summary.ready"),
          duplicates: t("summary.duplicates"),
          possible: t("summary.possible"),
          errors: t("summary.errors"),
          review: t("summary.review"),
          categorized: t("summary.categorized"),
          net: t("summary.net"),
          save: (count) => t("summary.save", { count }),
          saving: t("summary.saving"),
          cancel: alreadyImported ? t("alreadyImportedForce") : t("summary.cancel"),
          checking: t("summary.checking"),
          warnings: t("summary.warnings"),
        }}
      />

      {alreadyImported != null && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[color-mix(in_oklch,var(--status-over)_8%,transparent)] px-3 py-2 text-footnote">
          <span>{t("alreadyImported")}</span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void undo(alreadyImported)}
          >
            <Undo2 className="size-3.5" aria-hidden />
            {t("undoExisting")}
          </Button>
        </div>
      )}

      {error && (
        <p className="rounded-xl bg-muted/50 px-3 py-2 text-footnote" role="status">
          {error}
        </p>
      )}
    </>
  );
}
