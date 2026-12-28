"use client";

import type { ReactNode } from "react";
import { Wallet, Tags } from "lucide-react";
import {
  CategoryBrowserHeader,
  CategorySectionList,
  categoryListKeyDown,
} from "@/components/dashboard/category-picker";
import {
  TransactionMultiFilter,
  MultiFilterOption,
} from "@/components/transactions/transaction-multi-filter";
import { ProviderBadge } from "@/components/setup/provider-badge";
import { isCategoryFilterChecked, toggleCategoryFilterSelection } from "@/lib/transaction-filters";
import { cn } from "@/lib/utils";
import type { Category } from "@/lib/types";
import type { TransactionsTableState } from "./transactions-table-state";

export function TransactionsFilters({
  table,
  toolbarExtra,
}: {
  table: TransactionsTableState;
  toolbarExtra?: ReactNode;
}) {
  const {
    t,
    catBrowser,
    catListId,
    categoryFilter,
    onCategoryFilterChange,
    accountFilter,
    onAccountFilterChange,
    categories,
    accountOptions,
    showAccountFilter,
    toggleFilterId,
    accountDisplayValue,
    categoryDisplayValue,
    allCategoryIds,
    allAccountIds,
  } = table;

  const catOption = (cat: Category, indented: boolean, isGroup = false) => (
    <MultiFilterOption
      key={cat.id}
      selected={isCategoryFilterChecked(cat.id, categoryFilter, categories)}
      onToggle={() =>
        onCategoryFilterChange(toggleCategoryFilterSelection(categoryFilter, cat.id, categories))
      }
      className={indented ? "ps-5" : undefined}
    >
      <div className={cn("flex min-w-0 items-center gap-2", isGroup && "font-semibold")}>
        <span
          aria-hidden
          className="size-2 shrink-0 rounded-full"
          style={{ backgroundColor: cat.color }}
        />
        <span className="truncate" title={catBrowser.label(cat)}>
          {catBrowser.label(cat)}
        </span>
      </div>
    </MultiFilterOption>
  );

  return (
    <>
      {showAccountFilter ? (
        <TransactionMultiFilter
          label={t("filterAccount")}
          icon={Wallet}
          displayValue={accountDisplayValue}
          triggerClassName="w-50"
          selectAllLabel={t("filterSelectAll")}
          clearLabel={t("filterClearSelection")}
          onSelectAll={() => onAccountFilterChange(allAccountIds)}
          onClear={() => onAccountFilterChange([])}
        >
          {accountOptions.map(({ integration, info, primary }) => (
            <MultiFilterOption
              key={integration.id}
              selected={accountFilter.includes(integration.id)}
              onToggle={() => onAccountFilterChange(toggleFilterId(accountFilter, integration.id))}
            >
              <div className="flex min-w-0 items-center gap-2">
                {info ? (
                  <ProviderBadge
                    color={info.color}
                    name={primary}
                    domain={info.domain}
                    size={16}
                    radius={5}
                  />
                ) : null}
                <span className="truncate" title={primary}>
                  {primary}
                </span>
              </div>
            </MultiFilterOption>
          ))}
        </TransactionMultiFilter>
      ) : null}
      <TransactionMultiFilter
        label={t("filterCategory")}
        icon={Tags}
        displayValue={categoryDisplayValue}
        selectAllLabel={t("filterSelectAll")}
        clearLabel={t("filterClearSelection")}
        onSelectAll={() => onCategoryFilterChange(allCategoryIds)}
        onClear={() => onCategoryFilterChange([])}
        header={<CategoryBrowserHeader browser={catBrowser} listId={catListId} />}
        onOpenChange={catBrowser.onOpenChange}
        onListKeyDown={categoryListKeyDown}
      >
        {/* TransactionMultiFilter already provides the scrolling viewport. */}
        <CategorySectionList
          className="overflow-visible"
          browser={catBrowser}
          listId={catListId}
          renderItem={(c, indented) => catOption(c, indented)}
          renderTitle={(sec) => {
            const parent = categories.find((c) => c.id === sec.parentId);
            return parent ? catOption(parent, false, true) : null;
          }}
        />
      </TransactionMultiFilter>
      {table.onTagClick && (table.allTags.length > 0 || table.tagFilter) && (
        <select
          value={table.tagFilter ?? ""}
          aria-label={table.tTags("allTags")}
          className="h-11 max-w-48 rounded-lg border bg-background px-2 text-sm"
          onChange={(e) => table.onTagClick?.(e.target.value)}
        >
          <option value="">{table.tTags("allTags")}</option>
          {table.tagFilter && !table.allTags.includes(table.tagFilter) && (
            <option value={table.tagFilter}>#{table.tagFilter}</option>
          )}
          {table.allTags.map((tag) => (
            <option key={tag} value={tag}>
              #{tag}
            </option>
          ))}
        </select>
      )}
      {toolbarExtra}
    </>
  );
}
