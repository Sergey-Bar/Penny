"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { SplitEditor } from "@/components/transactions/split-editor";
import { NewCategoryDialog } from "@/components/settings/new-category-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { IconButton } from "@/components/ui/icon-button";
import { InfoTip } from "@/components/ui/info-tip";
import { Back, Forward } from "@/components/ui/dir-chevron";
import { ArrowDown, ArrowUp, Plus, ReceiptText, SlidersHorizontal, X } from "lucide-react";
import { formatNumber, signedShekels } from "@/lib/money";
import { cn } from "@/lib/utils";
import {
  PAGE_SIZE,
  useTransactionsTable,
  type TransactionsTableProps,
} from "./transactions-table-state";
import { TransactionsBulkBar } from "./transactions-bulk-bar";
import { TransactionsFilters } from "./transactions-filters";
import { TransactionsRow } from "./transactions-row";

export function TransactionsTable(props: TransactionsTableProps) {
  const { kindFilter, toolbarExtra } = props;
  const table = useTransactionsTable(props);
  const {
    t,
    tManual,
    locale,
    filtersId,
    filtersOpen,
    setFiltersOpen,
    hasActiveFilters,
    categoryFilter,
    accountFilter,
    total,
    transactions,
    isFetching,
    loading,
    search,
    onSearchChange,
    onPageChange,
    sortField,
    sortOrder,
    onSortChange,
    onAdd,
    handleClearFilters,
    selected,
    undoToken,
    split,
    setSplit,
    edit,
    categories,
    days,
    dayHeading,
    totalPages,
    page,
  } = table;

  return (
    // overflow-clip (not hidden) so the sticky day headers can stick to the page.
    <Card className="overflow-clip rounded-3xl bg-card shadow-none">
      <NewCategoryDialog
        open={table.newCatFor !== null}
        onOpenChange={(o) => !o && table.setNewCatFor(null)}
        kind={table.newCatFor?.kind ?? "expense"}
        onCreated={(cat) =>
          table.newCatFor && void table.handleCategoryChange(table.newCatFor.txnId, cat.id)
        }
      />
      <CardHeader>
        <CardTitle className="sr-only">{t("pageTitle")}</CardTitle>
        <div className="flex flex-wrap items-center justify-between gap-3">
          {kindFilter}
          <div className="flex min-w-0 flex-wrap items-center gap-2 max-sm:w-full">
            <Input
              type="search"
              placeholder={t("search")}
              aria-label={t("search")}
              value={search}
              onChange={(e) => {
                onSearchChange(e.target.value);
                onPageChange(0);
              }}
              className="h-9 w-70 max-w-full rounded-full ps-4 max-sm:h-11 max-sm:min-w-0 max-sm:flex-1"
            />
            <button
              type="button"
              aria-expanded={filtersOpen}
              aria-controls={filtersId}
              onClick={() => setFiltersOpen(!filtersOpen)}
              className={`press inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:h-9 ${filtersOpen || hasActiveFilters ? "border-primary bg-selection text-strong" : "border-interactive active:bg-press"}`}
            >
              <SlidersHorizontal className="size-4" aria-hidden />
              {t("filters")}
              {hasActiveFilters ? (
                <span className="tabular-nums">
                  {(categoryFilter.length > 0 ? 1 : 0) + (accountFilter.length > 0 ? 1 : 0)}
                </span>
              ) : null}
            </button>
            {/* Sort: the list has no column heads, so both the field and the direction are chosen here. */}
            <div className="inline-flex h-9 shrink-0 items-center rounded-full border border-interactive ps-1 text-sm max-sm:hidden">
              <IconButton
                label={t(sortOrder === "asc" ? "sortAsc" : "sortDesc")}
                type="button"
                variant="ghost"
                size="icon-sm"
                className="rounded-full text-muted-foreground"
                onClick={() => onSortChange(sortField)}
              >
                {sortOrder === "asc" ? (
                  <ArrowUp className="size-4" aria-hidden />
                ) : (
                  <ArrowDown className="size-4" aria-hidden />
                )}
              </IconButton>
              <select
                aria-label={t("sortBy")}
                value={sortField}
                onChange={(e) => onSortChange(e.target.value as typeof sortField)}
                className="h-8 border-0! bg-transparent! py-0 ps-1 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring"
              >
                <option value="date">{t("headerDate")}</option>
                <option value="description">{t("headerDescription")}</option>
                <option value="category_name">{t("headerCategory")}</option>
                <option value="account">{t("headerAccount")}</option>
                <option value="charged_amount">{t("headerAmount")}</option>
              </select>
            </div>
            <div
              id={filtersId}
              className={`flex w-full min-w-0 flex-wrap items-center gap-2 ${filtersOpen ? "" : "hidden"}`}
            >
              <TransactionsFilters table={table} toolbarExtra={toolbarExtra} />
            </div>
            {onAdd ? (
              <IconButton
                label={tManual("addTitle")}
                type="button"
                variant="outline"
                size="icon-sm"
                className="hidden shrink-0 md:inline-flex"
                onClick={onAdd}
              >
                <Plus className="size-4" aria-hidden />
              </IconButton>
            ) : null}
            {hasActiveFilters ? (
              <IconButton
                label={t("filterClear")}
                type="button"
                size="icon-sm"
                className="shrink-0 text-muted-foreground"
                onClick={handleClearFilters}
              >
                <X className="size-4" aria-hidden />
              </IconButton>
            ) : null}
            {(hasActiveFilters || search.trim().length > 0) && (
              <InfoTip text={t("filterScopedToList")} />
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent
        className={cn(
          "max-lg:px-3",
          isFetching && !loading && "opacity-60 transition-opacity duration-200",
        )}
      >
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : transactions.length === 0 ? (
          <EmptyState
            illustration={
              <span className="grid size-14 place-items-center rounded-2xl bg-muted text-muted-foreground">
                <ReceiptText className="size-6" aria-hidden />
              </span>
            }
            title={
              search || categoryFilter.length > 0 || accountFilter.length > 0
                ? t("emptyWithFilters")
                : t("emptyNoData")
            }
          />
        ) : (
          <>
            {/* Bulk tools appear only once something is selected (or there is an edit to undo). */}
            {(selected.length > 0 || undoToken) && <TransactionsBulkBar table={table} />}
            {/* How many rows the current filters match, and all of them at once. One row is picked from its logo. */}
            <div className="mb-1 flex items-center justify-between gap-3 px-2 text-footnote text-muted-foreground max-sm:hidden">
              <p aria-live="polite">
                <bdi className="tabular-nums">{formatNumber(total, locale)}</bdi> {t("countChip")}
              </p>
              <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-lg hover:text-foreground">
                {t("selectThisPage")}
                <input
                  className="size-4"
                  type="checkbox"
                  disabled={table.editing || isFetching}
                  checked={selected.length === transactions.length}
                  onChange={(e) =>
                    table.setSelected(e.target.checked ? transactions.map((t) => t.id) : [])
                  }
                />
              </label>
            </div>
            {split && (
              <SplitEditor
                key={split.id}
                transaction={split}
                categories={categories}
                close={() => setSplit(null)}
                save={(parts) => edit({ ids: [split.id], splits: parts })}
              />
            )}
            {/* Clip instead of scroll: a scrolling box would stop the day headers from sticking. */}
            <div className="[&>[data-slot=table-container]]:overflow-x-clip">
              <Table>
                {days.map((day) => {
                  const net = day.items
                    .filter((x) => !x.isExcluded && x.kind !== "transfer")
                    .reduce((s, x) => s + x.chargedAmount, 0);
                  return (
                    <TableBody key={day.date || "all"} className="[&_tr]:border-0">
                      {day.date && (
                        <tr>
                          <th
                            colSpan={3}
                            scope="colgroup"
                            className="sticky top-[var(--app-header-h,0px)] z-10 bg-card px-2 pt-5 pb-2 text-start"
                          >
                            <span className="flex items-baseline justify-between gap-3">
                              <span className="text-sm font-semibold">{dayHeading(day.date)}</span>
                              <bdi
                                data-money
                                className="text-footnote font-medium text-muted-foreground tabular-nums"
                              >
                                {signedShekels(net, locale)}
                              </bdi>
                            </span>
                          </th>
                        </tr>
                      )}
                      {day.items.map((txn) => (
                        <TransactionsRow key={txn.id} txn={txn} table={table} />
                      ))}
                    </TableBody>
                  );
                })}
              </Table>
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-between pt-4">
                <span className="text-xs text-muted-foreground">
                  {t("paginationRange", {
                    from: page * PAGE_SIZE + 1,
                    to: Math.min((page + 1) * PAGE_SIZE, total),
                    total,
                  })}
                </span>
                <div className="flex gap-1">
                  <IconButton
                    label={t("previous")}
                    variant="outline"
                    size="icon-sm"
                    onClick={() => onPageChange(page - 1)}
                    disabled={page === 0}
                  >
                    <Back />
                  </IconButton>
                  <IconButton
                    label={t("next")}
                    variant="outline"
                    size="icon-sm"
                    onClick={() => onPageChange(page + 1)}
                    disabled={page >= totalPages - 1}
                  >
                    <Forward />
                  </IconButton>
                </div>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
