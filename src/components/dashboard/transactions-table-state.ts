"use client";

import { intlLocale } from "@/i18n/locales";
import { useId, useState, type ReactNode } from "react";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { useCategoryBrowser } from "@/components/dashboard/category-picker";
import {
  editTransactions,
  setTransactionKind,
  approveTransactionCategory,
  getCategories,
  setTransactionExcluded,
  setTransactionOwner,
  setTransactionTags,
  updateTransactionFields,
} from "@/lib/api";
import { formatMultiFilterDisplay, getCategoryDescendantIds } from "@/lib/transaction-filters";
import { groupByDay, localToday, nearDay } from "@/lib/days";
import { translateCategoryName, translateProviderName } from "@/lib/i18n-data";
import { getAccountDisplayLabel } from "@/components/transactions/transaction-source-cell";
import { BANK_PROVIDERS } from "@/lib/types";
import { deleteWithUndo, isManualTxn } from "@/components/transactions/transaction-sheet";
import { normalizeTag } from "@/lib/tags";
import type { TransactionWithCategory, Category, Integration } from "@/lib/types";
import type { Locale } from "@/i18n/routing";
import type { HouseholdMember } from "@/lib/household";
import type { AccountOwners } from "@/lib/tags";
import type { SortOrder, TransactionSortField } from "@/lib/transaction-sort";

export type Kind = "expense" | "income" | "transfer";

export interface TransactionsTableProps {
  transactions: TransactionWithCategory[];
  total: number;
  /** Net per day over the whole filtered range, computed by the server. */
  dayTotals?: Record<string, number>;
  categories: Category[];
  integrations: Integration[];
  loading: boolean;
  search: string;
  onSearchChange: (search: string) => void;
  categoryFilter: number[];
  onCategoryFilterChange: (categoryIds: number[]) => void;
  cardId?: number;
  onClearCard?: () => void;
  accountFilter: number[];
  onAccountFilterChange: (credentialIds: number[]) => void;
  page: number;
  onPageChange: (page: number) => void;
  sortField: TransactionSortField;
  sortOrder: SortOrder;
  onSortChange: (field: TransactionSortField) => void;
  isFetching?: boolean;
  /** Tags and owners; optional so other callers keep working. */
  allTags?: string[];
  tagFilter?: string | null;
  onTagClick?: (tag: string) => void;
  members?: HouseholdMember[];
  accountOwners?: AccountOwners;
  /** Opens the edit sheet for a row (row tap, description, or the row menu). */
  onEdit?: (txn: TransactionWithCategory) => void;
  /** Shows a "+" (add transaction) button after the category filter, desktop only. */
  onAdd?: () => void;
  /** Leads the filter bar (the income/expense switch), so the list's filters read as one group. */
  kindFilter?: ReactNode;
  /** More of the page's filters (people, trash, saved views), after the category filter in the same bar. */
  toolbarExtra?: ReactNode;
}

export const PAGE_SIZE = 50;

export function useTransactionsTable({
  transactions,
  total,
  dayTotals,
  categories,
  integrations,
  loading,
  search,
  onSearchChange,
  categoryFilter,
  onCategoryFilterChange,
  cardId,
  onClearCard,
  accountFilter,
  onAccountFilterChange,
  page,
  onPageChange,
  sortField,
  sortOrder,
  onSortChange,
  isFetching = false,
  allTags = [],
  tagFilter,
  onTagClick,
  members = [],
  accountOwners = {},
  onEdit,
  onAdd,
}: TransactionsTableProps) {
  const catBrowser = useCategoryBrowser(categories);
  const catListId = useId();
  const filtersId = useId();
  const tManual = useTranslations("manualTxn");
  const tTags = useTranslations("tags");
  const t = useTranslations("transactions");
  const tCat = useTranslations("categoriesSeeded");
  const tBanks = useTranslations("banks");
  const tSettingsCat = useTranslations("settings.categories");
  const [newCatFor, setNewCatFor] = useState<{ txnId: number; kind: "expense" | "income" } | null>(
    null,
  );
  const locale = useLocale() as Locale;
  const queryClient = useQueryClient();
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [remember, setRemember] = useState(false);
  const [bulkCategory, setBulkCategory] = useState("");
  const [editing, setEditing] = useState(false);
  const [split, setSplit] = useState<TransactionWithCategory | null>(null);
  const [undoToken, setUndoToken] = useState<string | null>(null);
  // Selection is scoped to the current query: a new filter, search, sort or page clears it so no
  // invisible row stays selected. A refetch of the same query only drops rows that disappeared.
  const selectionScope = [
    search,
    categoryFilter.join(","),
    accountFilter.join(","),
    page,
    sortField,
    sortOrder,
  ].join("|");
  const [prevSelectionScope, setPrevSelectionScope] = useState(selectionScope);
  if (selectionScope !== prevSelectionScope) {
    setPrevSelectionScope(selectionScope);
    setSelected([]);
  }
  const visibleIds = new Set(transactions.map((t) => t.id));
  const visibleSelected = selected.filter((id) => visibleIds.has(id));
  if (visibleSelected.length !== selected.length) setSelected(visibleSelected);
  const selectedRows = transactions.filter((t) => visibleSelected.includes(t.id));
  const selectedKind = selectedRows[0]?.kind;
  const bulkCategories = categories.filter(
    (c) =>
      c.kind === selectedKind &&
      selectedRows.every((r) => r.kind === c.kind) &&
      !categories.some((child) => child.parentId === c.id),
  );
  async function edit(input: Parameters<typeof editTransactions>[0]) {
    setEditing(true);
    try {
      const result = await editTransactions(input);
      setUndoToken(result.undoToken);
      setSelected([]);
      await queryClient.invalidateQueries();
      toast.success(t("changesSaved"));
    } catch (error) {
      toast.error(error instanceof Error && error.message ? error.message : t("saveFailed"));
      throw error;
    } finally {
      setEditing(false);
    }
  }
  const selectedManual = selectedRows.filter(isManualTxn).map((r) => r.id);
  async function bulk(run: () => Promise<unknown>) {
    setEditing(true);
    try {
      await run();
      setSelected([]);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : tManual("failed"));
      await queryClient.invalidateQueries();
    } finally {
      setEditing(false);
    }
  }
  const bulkExclude = () =>
    bulk(async () => {
      await Promise.all(selectedRows.map((r) => updateTransactionFields(r.id, { excluded: true })));
      await queryClient.invalidateQueries();
      toast.success(tManual("bulkExcluded", { count: selectedRows.length }));
    });
  // Batch edit: tag or assign many rows at once.
  const [bulkTag, setBulkTag] = useState("");
  const bulkAddTag = () =>
    bulk(async () => {
      const tag = normalizeTag(bulkTag);
      if (!tag) return;
      await Promise.all(
        selectedRows.map((r) => setTransactionTags(r.id, [...new Set([...(r.tags ?? []), tag])])),
      );
      setBulkTag("");
      await queryClient.invalidateQueries();
      toast.success(tManual("bulkTagged", { count: selectedRows.length, tag }));
    });
  const bulkOwner = (owner: string | null) =>
    bulk(async () => {
      await Promise.all(selectedRows.map((r) => setTransactionOwner(r.id, owner)));
      await queryClient.invalidateQueries();
      toast.success(tManual("bulkOwned", { count: selectedRows.length }));
    });
  const bulkDelete = () =>
    bulk(() => deleteWithUndo(selectedManual, tManual, () => void queryClient.invalidateQueries()));
  const totalPages = Math.ceil(total / PAGE_SIZE);

  const otherKinds: Record<Kind, Array<{ value: Kind; label: string }>> = {
    expense: [
      { value: "income", label: t("markAsIncome") },
      { value: "transfer", label: t("markAsTransfer") },
    ],
    income: [
      { value: "expense", label: t("markAsExpense") },
      { value: "transfer", label: t("markAsTransfer") },
    ],
    transfer: [
      { value: "expense", label: t("markAsExpense") },
      { value: "income", label: t("markAsIncome") },
    ],
  };

  const handleCategoryChange = async (txnId: number, categoryId: number) => {
    setUpdatingId(txnId);
    try {
      await edit({ ids: [txnId], categoryId, remember });
    } catch {
      /* edit reports the error */
    } finally {
      setUpdatingId(null);
    }
  };

  const handleKindChange = async (txnId: number, next: Kind) => {
    setUpdatingId(txnId);
    try {
      await setTransactionKind(txnId, next);
      void queryClient.invalidateQueries({ queryKey: ["transactions"] });
      void queryClient.invalidateQueries({ queryKey: ["summary"] });
      void queryClient.invalidateQueries({ queryKey: ["transactions-summary"] });
      void queryClient.invalidateQueries({ queryKey: ["categories"] });
    } finally {
      setUpdatingId(null);
    }
  };

  const handleApprove = async (txnId: number) => {
    setUpdatingId(txnId);
    try {
      await approveTransactionCategory(txnId);
      void queryClient.invalidateQueries({ queryKey: ["transactions"] });
      void queryClient.invalidateQueries({ queryKey: ["summary"] });
      void queryClient.invalidateQueries({ queryKey: ["transactions-summary"] });
    } finally {
      setUpdatingId(null);
    }
  };

  const handleOwnerChange = async (txnId: number, owner: string | null) => {
    try {
      await setTransactionOwner(txnId, owner);
      void queryClient.invalidateQueries({ queryKey: ["transactions"] });
      void queryClient.invalidateQueries({ queryKey: ["owners"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    }
  };

  const invalidateAfterExclude = () => {
    void queryClient.invalidateQueries({ queryKey: ["transactions"] });
    void queryClient.invalidateQueries({ queryKey: ["summary"] });
    void queryClient.invalidateQueries({ queryKey: ["transactions-summary"] });
    void queryClient.invalidateQueries({ queryKey: ["home"] });
    void queryClient.invalidateQueries({ queryKey: ["categories"] });
    void queryClient.invalidateQueries({ queryKey: ["excluded-merchants"] });
  };

  const handleExcludeToggle = async (txn: TransactionWithCategory, alwaysForMerchant = false) => {
    const nextExcluded = !txn.isExcluded;
    setUpdatingId(txn.id);
    try {
      await setTransactionExcluded(txn.id, nextExcluded, alwaysForMerchant);
      invalidateAfterExclude();
      if (nextExcluded) {
        toast.success(
          alwaysForMerchant
            ? t("excludeMerchantToast", { merchant: txn.description })
            : t("excludeToast"),
        );
      } else {
        toast.success(t("includeToast"));
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setUpdatingId(null);
    }
  };

  const incomeCategoriesQuery = useQuery({
    queryKey: ["categories", "income"],
    queryFn: () => getCategories("income"),
  });
  const expenseCategoriesQuery = useQuery({
    queryKey: ["categories", "expense"],
    queryFn: () => getCategories("expense"),
  });

  const categoriesForKind = (rowKind: Kind): Category[] => {
    if (rowKind === "income") return incomeCategoriesQuery.data ?? [];
    if (rowKind === "expense") return expenseCategoriesQuery.data ?? [];
    return [];
  };

  const accountOptions = integrations
    .map((integration) => {
      const info = BANK_PROVIDERS.find((b) => b.id === integration.provider);
      const providerName = translateProviderName(
        integration.provider,
        info?.name ?? integration.provider,
        tBanks,
      );
      const { primary } = getAccountDisplayLabel(providerName, integration.label);
      return { integration, info, providerName, primary };
    })
    .sort((a, b) => a.primary.localeCompare(b.primary));

  const showAccountFilter = accountOptions.length > 1;

  const toggleFilterId = (ids: number[], id: number): number[] =>
    ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];

  const accountLabels = accountFilter
    .map((id) => accountOptions.find((o) => o.integration.id === id)?.primary)
    .filter((name): name is string => name != null);

  const accountDisplayValue = formatMultiFilterDisplay(accountLabels, t("filterAny"), (count) =>
    t("filterSelectedCount", { count }),
  );

  const categoryLabels = categoryFilter
    .map((id) => categories.find((c) => c.id === id))
    .filter((c): c is Category => c != null)
    .map((c) => translateCategoryName(c.name, tCat));

  const categoryDisplayValue = formatMultiFilterDisplay(categoryLabels, t("filterAny"), (count) =>
    t("filterSelectedCount", { count }),
  );

  const activeFilterCount = [
    categoryFilter.length,
    accountFilter.length,
    tagFilter,
    cardId !== undefined,
  ].filter(Boolean).length;
  const hasActiveFilters = activeFilterCount > 0;
  // The filters fold behind one button at every width: search and the list are what the screen is for, and the
  // filters are one tap away; open from the start if one is already set.
  const [filtersOpen, setFiltersOpen] = useState(hasActiveFilters);

  const bcp = intlLocale(locale);
  const utc = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  const shortDay = new Intl.DateTimeFormat(bcp, {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
  const longDay = new Intl.DateTimeFormat(bcp, {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });
  /** The date inside a row: only where the list is not already split by day. */
  const rowDate = (iso: string) => (sortField === "date" ? null : shortDay.format(utc(iso)));
  const today = localToday();
  /** "Today", "Yesterday", or the full date. */
  const dayHeading = (iso: string) => {
    const near = nearDay(iso, today);
    return near === null
      ? longDay.format(utc(iso))
      : new Intl.RelativeTimeFormat(bcp, { numeric: "auto" }).format(near, "day");
  };
  // Days only make sense in date order; other sorts show one flat list. Totals come from the server
  // over the whole filtered range, so a day split across two pages shows the same total on each.
  const days =
    sortField === "date" ? groupByDay(transactions) : [{ date: "", items: transactions }];
  const dayNet = (day: (typeof days)[number]) =>
    day.date && dayTotals?.[day.date] !== undefined
      ? dayTotals[day.date]
      : day.items
          .filter((x) => !x.isExcluded && x.kind !== "transfer")
          .reduce((s, x) => s + x.chargedAmount, 0);

  const handleClearFilters = () => {
    onCategoryFilterChange([]);
    onAccountFilterChange([]);
    onClearCard?.();
    if (tagFilter) onTagClick?.("");
    onPageChange(0);
  };

  const allCategoryIds = [
    ...new Set(categories.flatMap((c) => getCategoryDescendantIds(c.id, categories))),
  ];
  const allAccountIds = accountOptions.map((o) => o.integration.id);

  return {
    catBrowser,
    catListId,
    filtersId,
    tManual,
    tTags,
    t,
    tCat,
    tBanks,
    tSettingsCat,
    newCatFor,
    setNewCatFor,
    locale,
    queryClient,
    updatingId,
    selected: visibleSelected,
    setSelected,
    remember,
    setRemember,
    bulkCategory,
    setBulkCategory,
    editing,
    split,
    setSplit,
    undoToken,
    selectedRows,
    selectedKind,
    bulkCategories,
    edit,
    selectedManual,
    bulkExclude,
    bulkTag,
    setBulkTag,
    bulkAddTag,
    bulkOwner,
    bulkDelete,
    totalPages,
    otherKinds,
    handleCategoryChange,
    handleKindChange,
    handleApprove,
    handleOwnerChange,
    handleExcludeToggle,
    categoriesForKind,
    accountOptions,
    showAccountFilter,
    toggleFilterId,
    accountDisplayValue,
    categoryDisplayValue,
    activeFilterCount,
    hasActiveFilters,
    filterCount: activeFilterCount,
    tagFilter,
    filtersOpen,
    setFiltersOpen,
    rowDate,
    days,
    dayNet,
    dayHeading,
    handleClearFilters,
    allCategoryIds,
    allAccountIds,
    search,
    onSearchChange,
    onPageChange,
    onCategoryFilterChange,
    onAccountFilterChange,
    categoryFilter,
    accountFilter,
    categories,
    integrations,
    loading,
    isFetching,
    allTags,
    onTagClick,
    members,
    accountOwners,
    onEdit,
    onAdd,
    transactions,
    total,
    page,
    sortField,
    sortOrder,
    onSortChange,
  };
}

export type TransactionsTableState = ReturnType<typeof useTransactionsTable>;
