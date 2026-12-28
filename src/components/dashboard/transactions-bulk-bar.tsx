"use client";

import { ChargeTotals } from "@/components/transactions/charge-totals";
import { transactionTotals } from "@/lib/transaction-totals";
import { Button } from "@/components/ui/button";
import { OwnerPicker } from "@/components/transactions/owner-picker";
import { translateCategoryName } from "@/lib/i18n-data";
import { normalizeTag } from "@/lib/tags";
import { EyeOff } from "lucide-react";
import type { TransactionsTableState } from "./transactions-table-state";

export function TransactionsBulkBar({ table }: { table: TransactionsTableState }) {
  const {
    selected,
    undoToken,
    remember,
    setRemember,
    editing,
    edit,
    bulkCategory,
    setBulkCategory,
    bulkCategories,
    t,
    tCat,
    tManual,
    members,
    bulkExclude,
    bulkAddTag,
    bulkTag,
    setBulkTag,
    bulkOwner,
    bulkDelete,
    selectedManual,
    setSelected,
    isFetching,
  } = table;
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl bg-muted/50 p-3">
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
        {t("rememberCategoryForFuture")}
      </label>
      {undoToken && (
        <Button
          variant="outline"
          disabled={editing}
          onClick={() => void edit({ undo: undoToken }).catch(() => {})}
        >
          {t("undoLastEdit")}
        </Button>
      )}
      {selected.length > 0 && (
        <>
          <span className="text-sm">
            {selected.length} {t("selected")}
          </span>
          <ChargeTotals totals={transactionTotals(table.selectedRows)} />
          <select
            aria-label={t("categoryForSelectedTransactions")}
            className="min-h-11 rounded-lg border bg-background px-2"
            value={bulkCategory}
            onChange={(e) => setBulkCategory(e.target.value)}
          >
            <option value="">{t("chooseCategory")}</option>
            {bulkCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {translateCategoryName(c.name, tCat)}
              </option>
            ))}
          </select>
          <Button
            disabled={
              editing || isFetching || !bulkCategories.some((c) => c.id === Number(bulkCategory))
            }
            onClick={() =>
              void edit({
                ids: selected,
                categoryId: Number(bulkCategory),
                remember,
              }).catch(() => {})
            }
          >
            {t("categorizeSelected")}
          </Button>
          <Button
            variant="outline"
            className="min-h-11"
            disabled={editing}
            onClick={() => void bulkExclude()}
          >
            <EyeOff className="size-4" aria-hidden />
            {tManual("bulkExclude")}
          </Button>
          <form
            className="flex items-center gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              void bulkAddTag();
            }}
          >
            <input
              aria-label={tManual("bulkTagLabel")}
              placeholder={tManual("bulkTagLabel")}
              maxLength={40}
              value={bulkTag}
              onChange={(e) => setBulkTag(e.target.value)}
              className="min-h-11 w-32 rounded-lg border bg-background px-2 text-sm"
            />
            <Button
              type="submit"
              variant="outline"
              className="min-h-11"
              disabled={editing || !normalizeTag(bulkTag)}
            >
              {tManual("bulkTag")}
            </Button>
          </form>
          {members.length >= 2 && (
            <OwnerPicker
              label={tManual("bulkOwnerLabel")}
              value={null}
              members={members}
              onChange={(owner) => void bulkOwner(owner)}
            />
          )}
          {selectedManual.length > 0 && (
            <Button
              variant="outline"
              className="min-h-11 text-destructive"
              disabled={editing}
              onClick={() => void bulkDelete()}
            >
              {tManual("bulkDelete")} ({selectedManual.length})
            </Button>
          )}
          <Button variant="ghost" onClick={() => setSelected([])}>
            {t("filterClearSelection")}
          </Button>
          {!bulkCategories.length && <p className="text-xs">{t("selectOnlyExpensesOr")}</p>}
        </>
      )}
    </div>
  );
}
