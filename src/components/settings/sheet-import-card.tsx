"use client";

import { SettingCard } from "@/components/settings/section-shell";
import { SheetImportMapping } from "./sheet-import-mapping";
import { SheetImportPaste } from "./sheet-import-paste";
import { SheetImportPreview } from "./sheet-import-preview";
import { SheetImportTable } from "./sheet-import-table";
import { useSheetImport } from "./use-sheet-import";

/**
 * The smart sheet: paste anything (a copied spreadsheet block, a bank export, a hand-written list),
 * map what was not recognised, fix cells in place and save. Rows on the cash account become manual
 * rows; rows on a real account join the statement pipeline so the next sync dedupes them.
 */
export function SheetImportCard({ defaultAccount = "" }: { defaultAccount?: string }) {
  const state = useSheetImport({ defaultAccount });
  const { t, context } = state;
  return (
    <SettingCard title={t("title")} description={t("description")}>
      <div className="space-y-4">
        <SheetImportPaste state={state} />
        <SheetImportMapping state={state} />
        <SheetImportTable state={state} />
        <SheetImportPreview state={state} />
        <datalist id="sheet-tags">
          {(context.data?.tags ?? []).map((tag) => (
            <option key={tag} value={tag} />
          ))}
        </datalist>
      </div>
    </SettingCard>
  );
}
