"use client";

import { intlLocale } from "@/i18n/locales";
import { useEffect, useMemo, useState } from "react";
import { useHousehold } from "@/hooks/use-household";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { ChevronDown, X } from "lucide-react";
import { toast } from "sonner";
import {
  approveTransactionCategory,
  getCategories,
  getOwners,
  getTransactions,
  setTransactionExcluded,
  unapproveTransaction,
  updateTransactionCategory,
  type TransactionKindFilter,
} from "@/lib/api";
import {
  getV3Categories,
  getV3Today,
  getV3Transactions,
  setV3TransactionCategory,
  setV3TransactionExcluded,
  setV3TransactionReviewed,
} from "@/lib/api/v3";
import type { TransactionWithCategory } from "@/lib/types";
import { loadPreference, storePreference } from "@/lib/preference-sync";
import { translateCategoryName, translateProviderName } from "@/lib/i18n-data";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Money } from "@/components/ui/money";
import { Segmented } from "@/components/ui/segmented";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface Filters {
  from: string;
  to: string;
  search: string;
  kind: TransactionKindFilter;
  category: string;
  owner: string;
  account: string;
  hidden: boolean;
}

interface SavedView {
  id: string;
  name: string;
  filters: Filters;
}

const PREFERENCE_KEY = "control-tower-views";
const PAGE_SIZE = 100;

/** The same calls against each backend, so the component never asks which one it talks to. */
const SOURCES = {
  legacy: {
    transactions: getTransactions,
    categories: getCategories,
    accounts: async () => {
      const today = todayInIsrael();
      const known = await getOwners(`${Number(today.slice(0, 4)) - 1}${today.slice(4)}`, today);
      return known.accounts.map((a) => ({
        number: a.accountNumber,
        label: a.label,
        provider: a.provider,
      }));
    },
    exclude: (id: number, excluded: boolean) => setTransactionExcluded(id, excluded),
    categorize: (id: number, categoryId: number) => updateTransactionCategory(id, categoryId),
    approve: approveTransactionCategory,
    unapprove: unapproveTransaction,
  },
  v3: {
    transactions: getV3Transactions,
    categories: getV3Categories,
    accounts: async () =>
      (await getV3Today()).accounts.map((a) => ({
        number: a.number,
        label: a.label,
        provider: "",
      })),
    exclude: setV3TransactionExcluded,
    categorize: setV3TransactionCategory,
    approve: (id: number) => setV3TransactionReviewed(id, true),
    unapprove: (id: number) => setV3TransactionReviewed(id, false),
  },
};

/** An empty field means no filter. */
const filled = (value: string) => value || undefined;

function todayInIsrael(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jerusalem",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function initialFilters(): Filters {
  const today = todayInIsrael();
  return {
    from: `${today.slice(0, 7)}-01`,
    to: today,
    search: "",
    kind: "all",
    category: "",
    owner: "",
    account: "",
    hidden: false,
  };
}

function isSavedView(value: unknown): value is SavedView {
  if (!value || typeof value !== "object") return false;
  const view = value as SavedView;
  return typeof view.id === "string" && typeof view.name === "string" && !!view.filters;
}

export function ControlTower({ source = "legacy" }: { source?: "legacy" | "v3" } = {}) {
  const t = useTranslations("controlTower");
  const tCat = useTranslations("categoriesSeeded");
  const tBanks = useTranslations("banks");
  const locale = useLocale();
  const queryClient = useQueryClient();
  const [filters, setFilters] = useState<Filters>(initialFilters);
  // Every filter works at once; typing waits for a short pause.
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [categoryToApply, setCategoryToApply] = useState("");
  const [views, setViews] = useState<SavedView[]>([]);
  const [viewName, setViewName] = useState("");

  useEffect(() => {
    let active = true;
    void loadPreference(PREFERENCE_KEY)
      .then((value) => {
        if (!active || !Array.isArray(value)) return;
        setViews(value.filter(isSavedView));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const id = setTimeout(() => setSearch(filters.search.trim()), 250);
    return () => clearTimeout(id);
  }, [filters.search]);

  const api = SOURCES[source];
  const query = {
    from: filled(filters.from),
    to: filled(filters.to),
    search: filled(search),
    kind: filters.kind === "all" ? undefined : filters.kind,
    category: filters.category ? Number(filters.category) : undefined,
    owner: filled(filters.owner),
    account: filled(filters.account),
    hidden: filters.hidden ? "1" : undefined,
    sort: "date",
    order: "desc" as const,
    limit: PAGE_SIZE,
    offset: page * PAGE_SIZE,
  };
  const transactions = useQuery({
    queryKey: ["control-tower", source, query],
    queryFn: () => api.transactions(query),
    placeholderData: keepPreviousData,
  });

  const categories = useQuery({
    queryKey: ["categories", source],
    queryFn: () => api.categories(),
  });
  const categoryList = categories.data ?? [];
  const accounts = useQuery({
    queryKey: ["control-tower-accounts", source],
    queryFn: api.accounts,
  });
  // The household member filter reads legacy SQLite settings; v3 must not call that endpoint.
  const { household } = useHousehold({ enabled: source === "legacy" });
  const tPlanned = useTranslations("planned");
  const ownerName = (owner: string | null | undefined) =>
    !owner
      ? "—"
      : owner === "shared"
        ? tPlanned("shared")
        : (household.members.find((m) => m.id === owner)?.name ?? owner);
  const rows = useMemo(
    () => (transactions.data?.transactions ?? []) as TransactionWithCategory[],
    [transactions.data],
  );
  const total = transactions.data?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const allSelected = rows.length > 0 && rows.every((row) => selected.has(row.id));
  const selectedRows = rows.filter((row) => selected.has(row.id));

  const show = (next: Filters) => {
    setFilters(next);
    setPage(0);
    setSelected(new Set());
  };
  const change = (patch: Partial<Filters>) => show({ ...filters, ...patch });
  const reset = () => show(initialFilters());
  const start = initialFilters();
  const narrowed = (["from", "to", "category", "owner", "account", "hidden"] as const).filter(
    (key) => filters[key] !== start[key],
  ).length;

  const toggleAll = () => {
    setSelected(allSelected ? new Set() : new Set(rows.map((row) => row.id)));
  };
  const toggle = (id: number) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const errorText = (error: unknown) => (error instanceof Error ? error.message : t("failed"));
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["control-tower"] });

  const refreshSavedViews = (next: SavedView[]) => {
    setViews(next);
    void storePreference(PREFERENCE_KEY, next).catch(() => toast.error(t("failed")));
  };

  const saveView = () => {
    const name = viewName.trim();
    if (!name) return;
    refreshSavedViews([...views, { id: String(Date.now()), name, filters }]);
    setViewName("");
  };

  const deleteView = (id: string) => {
    refreshSavedViews(views.filter((view) => view.id !== id));
  };

  const bulk = async (action: "exclude" | "include" | "categorize" | "approve") => {
    try {
      if (action === "approve") {
        const previous = selectedRows.filter((row) => row.needsReview).map((row) => row.id);
        await Promise.all(selectedRows.map((row) => api.approve(row.id)));
        toast.success(`${selectedRows.length} ${t("updated")}`, {
          action: {
            label: t("undo"),
            onClick: () => {
              void Promise.all(previous.map((id) => api.unapprove(id))).then(invalidate);
            },
          },
        });
      } else if (action === "categorize") {
        const categoryId = Number(categoryToApply);
        const previous = selectedRows.map((row) => ({ id: row.id, categoryId: row.categoryId }));
        await Promise.all(selectedRows.map((row) => api.categorize(row.id, categoryId)));
        toast.success(`${selectedRows.length} ${t("updated")}`, {
          action: {
            label: t("undo"),
            onClick: () => {
              void Promise.all(
                previous.map((entry) =>
                  entry.categoryId ? api.categorize(entry.id, entry.categoryId) : Promise.resolve(),
                ),
              ).then(invalidate);
            },
          },
        });
      } else {
        const excluded = action === "exclude";
        const previous = selectedRows.map((row) => ({ id: row.id, excluded: row.isExcluded }));
        await Promise.all(selectedRows.map((row) => api.exclude(row.id, excluded)));
        toast.success(`${selectedRows.length} ${t("updated")}`, {
          action: {
            label: t("undo"),
            onClick: () => {
              void Promise.all(previous.map((entry) => api.exclude(entry.id, entry.excluded))).then(
                invalidate,
              );
            },
          },
        });
      }
      setSelected(new Set());
      void invalidate();
    } catch (error) {
      toast.error(errorText(error));
    }
  };

  const dateFormat = useMemo(
    () =>
      new Intl.DateTimeFormat(intlLocale(locale), {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      }),
    [locale],
  );

  return (
    <div className="space-y-5">
      <section aria-label={t("filters")} className="rounded-3xl bg-card p-4 shadow-sm">
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <Input
            type="search"
            className="md:flex-1"
            value={filters.search}
            placeholder={t("searchPlaceholder")}
            aria-label={t("searchPlaceholder")}
            onChange={(event) => change({ search: event.target.value })}
          />
          <Segmented
            label={t("kind")}
            value={filters.kind}
            onChange={(kind) => change({ kind })}
            className="max-md:[&>button]:px-1.5"
            options={[
              { value: "all", label: t("all") },
              { value: "expense", label: t("expense") },
              { value: "income", label: t("income") },
              { value: "transfer", label: t("transfer") },
            ]}
          />
        </div>

        {views.length > 0 ? (
          <ul aria-label={t("savedViews")} className="mt-3 flex flex-wrap gap-2">
            {views.map((view) => (
              <li key={view.id} className="flex items-center rounded-full bg-hover">
                <button
                  type="button"
                  className="press min-h-11 rounded-full ps-4 pe-1 text-sm font-medium"
                  onClick={() => show(view.filters)}
                >
                  {view.name}
                </button>
                <button
                  type="button"
                  aria-label={`${t("deleteView")}: ${view.name}`}
                  className="press grid size-11 place-items-center rounded-full text-muted-foreground hover:text-foreground"
                  onClick={() => deleteView(view.id)}
                >
                  <X className="size-4" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        ) : null}

        <details className="group mt-1">
          <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-2 text-sm font-medium [&::-webkit-details-marker]:hidden">
            {t("filters")}
            {narrowed > 0 ? (
              <span className="grid size-5 place-items-center rounded-full bg-primary text-xs text-primary-foreground">
                {narrowed}
              </span>
            ) : null}
            <ChevronDown
              className="size-4 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none"
              aria-hidden
            />
          </summary>
          <div className="mt-2 grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-5">
            <label className="grid min-w-0 gap-1 text-xs font-medium text-muted-foreground">
              <span>{t("from")}</span>
              <Input
                type="date"
                value={filters.from}
                onChange={(event) => change({ from: event.target.value })}
              />
            </label>
            <label className="grid min-w-0 gap-1 text-xs font-medium text-muted-foreground">
              <span>{t("to")}</span>
              <Input
                type="date"
                value={filters.to}
                onChange={(event) => change({ to: event.target.value })}
              />
            </label>
            <Choice
              label={t("category")}
              all={t("allCategories")}
              value={filters.category}
              onChange={(category) => change({ category })}
              options={categoryList.map((category) => ({
                value: String(category.id),
                label: translateCategoryName(category.name, tCat),
              }))}
            />
            {household.members.length > 0 ? (
              <Choice
                label={t("owner")}
                all={t("allOwners")}
                value={filters.owner}
                onChange={(owner) => change({ owner })}
                options={[
                  ...household.members.map((m) => ({ value: m.id, label: m.name })),
                  { value: "shared", label: tPlanned("shared") },
                ]}
              />
            ) : null}
            <Choice
              label={t("account")}
              all={t("allAccounts")}
              value={filters.account}
              onChange={(account) => change({ account })}
              options={(accounts.data ?? []).map((a) => ({
                value: a.number,
                label:
                  a.label?.trim() ||
                  `${translateProviderName(a.provider, a.provider, tBanks)} ${a.number}`,
              }))}
            />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                className="size-4 accent-primary"
                checked={filters.hidden}
                onChange={(event) => change({ hidden: event.target.checked })}
              />
              <span>{t("hiddenOnly")}</span>
            </label>
            <Button variant="ghost" onClick={reset}>
              {t("reset")}
            </Button>
            <form
              className="flex min-w-0 items-center gap-2 max-sm:w-full sm:ms-auto"
              onSubmit={(event) => {
                event.preventDefault();
                saveView();
              }}
            >
              <Input
                className="min-w-0 flex-1 sm:w-44"
                value={viewName}
                placeholder={t("viewNamePlaceholder")}
                aria-label={t("viewNamePlaceholder")}
                onChange={(event) => setViewName(event.target.value)}
              />
              <Button type="submit" variant="outline" disabled={!viewName.trim()}>
                {t("saveView")}
              </Button>
            </form>
          </div>
        </details>
      </section>

      <section className="rounded-3xl bg-card shadow-sm">
        <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
          <span className="text-sm text-muted-foreground">
            {selectedRows.length > 0 ? `${selectedRows.length} ${t("selected")} · ` : ""}
            {total} {t("rows")}
          </span>
          {selectedRows.length > 0 ? (
            <div className="ms-auto flex max-w-full min-w-0 flex-wrap items-center gap-2">
              <select
                className="h-11 max-w-full min-w-0 rounded-xl border border-input bg-background px-3"
                value={categoryToApply}
                onChange={(event) => setCategoryToApply(event.target.value)}
                aria-label={t("categorize")}
              >
                <option value="">{t("categorize")}</option>
                {categoryList.map((category) => (
                  <option key={category.id} value={category.id}>
                    {translateCategoryName(category.name, tCat)}
                  </option>
                ))}
              </select>
              <Button
                variant="outline"
                disabled={!categoryToApply}
                onClick={() => void bulk("categorize")}
              >
                {t("categorize")}
              </Button>
              <Button variant="outline" onClick={() => void bulk("exclude")}>
                {t("exclude")}
              </Button>
              <Button variant="outline" onClick={() => void bulk("include")}>
                {t("include")}
              </Button>
              <Button variant="outline" onClick={() => void bulk("approve")}>
                {t("approve")}
              </Button>
              <Button variant="ghost" onClick={() => setSelected(new Set())}>
                {t("clear")}
              </Button>
            </div>
          ) : null}
        </div>

        {transactions.isError ? (
          <div className="p-6 text-sm text-destructive">{errorText(transactions.error)}</div>
        ) : transactions.isLoading ? (
          <div className="p-6 text-sm text-muted-foreground">{t("loading")}</div>
        ) : rows.length === 0 ? (
          <div className="p-6 text-sm text-muted-foreground">{t("empty")}</div>
        ) : (
          <Table className="max-md:table-fixed">
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">
                  <input
                    type="checkbox"
                    className="size-4"
                    checked={allSelected}
                    onChange={toggleAll}
                    aria-label={t("selectAll")}
                  />
                </TableHead>
                <TableHead className="max-md:hidden">{t("colDate")}</TableHead>
                <TableHead>{t("colDescription")}</TableHead>
                <TableHead className="max-md:hidden">{t("colAccount")}</TableHead>
                <TableHead className="max-md:hidden">{t("colCategory")}</TableHead>
                <TableHead className="max-md:hidden">{t("colOwner")}</TableHead>
                <TableHead className="text-end max-md:w-28">{t("colAmount")}</TableHead>
                <TableHead className="max-md:hidden">{t("colFlags")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.id} data-state={selected.has(row.id) ? "selected" : undefined}>
                  <TableCell>
                    <input
                      type="checkbox"
                      className="size-4"
                      checked={selected.has(row.id)}
                      onChange={() => toggle(row.id)}
                      aria-label={`${t("selected")} ${row.description}`}
                    />
                  </TableCell>
                  <TableCell className="text-sm max-md:hidden">
                    {dateFormat.format(new Date(`${row.date}T12:00:00`))}
                  </TableCell>
                  <TableCell className="max-w-72 truncate text-sm" title={row.description}>
                    {row.description}
                    <span className="block truncate text-caption text-muted-foreground md:hidden">
                      {dateFormat.format(new Date(`${row.date}T12:00:00`))}
                      {row.categoryName
                        ? ` · ${translateCategoryName(row.categoryName, tCat)}`
                        : ""}
                    </span>
                  </TableCell>
                  <TableCell className="text-sm max-md:hidden">
                    {row.accountLabel?.trim() ||
                      translateProviderName(row.provider, row.provider, tBanks)}
                  </TableCell>
                  <TableCell className="text-sm max-md:hidden">
                    <span className="inline-flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="size-2.5 rounded-full border border-border"
                        style={{ backgroundColor: row.categoryColor ?? "transparent" }}
                      />
                      {row.categoryName ? translateCategoryName(row.categoryName, tCat) : "—"}
                    </span>
                  </TableCell>
                  <TableCell className="text-sm max-md:hidden">{ownerName(row.owner)}</TableCell>
                  <TableCell className="text-end text-sm">
                    <Money value={row.chargedAmount} currency={row.chargedCurrency ?? "ILS"} tone />
                  </TableCell>
                  <TableCell className="max-md:hidden">
                    <span className="flex flex-wrap gap-1">
                      {row.isExcluded ? (
                        <span className="rounded-full bg-muted px-2 py-0.5 text-[0.6875rem]">
                          {t("excludedFlag")}
                        </span>
                      ) : null}
                      {row.needsReview ? (
                        <span className="rounded-full bg-warning/15 px-2 py-0.5 text-[0.6875rem] text-warning">
                          {t("reviewFlag")}
                        </span>
                      ) : null}
                      {row.owner === "shared" ? (
                        <span className="rounded-full bg-muted px-2 py-0.5 text-[0.6875rem]">
                          {t("sharedFlag")}
                        </span>
                      ) : null}
                    </span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}

        {pageCount > 1 ? (
          <div className="flex items-center justify-between border-t border-border p-3 text-sm">
            <span className="text-muted-foreground">
              {page + 1} {t("of")} {pageCount}
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                disabled={page === 0}
                onClick={() => {
                  setSelected(new Set());
                  setPage((p) => p - 1);
                }}
              >
                {t("previous")}
              </Button>
              <Button
                variant="outline"
                disabled={page + 1 >= pageCount}
                onClick={() => {
                  setSelected(new Set());
                  setPage((p) => p + 1);
                }}
              >
                {t("next")}
              </Button>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}

function Choice({
  label,
  all,
  value,
  onChange,
  options,
}: {
  label: string;
  all: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <label className="grid min-w-0 gap-1 text-xs font-medium text-muted-foreground">
      <span>{label}</span>
      <select
        className="h-11 w-full min-w-0 rounded-xl border border-input bg-background px-3 text-sm text-foreground"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">{all}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}
