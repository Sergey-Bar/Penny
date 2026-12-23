"use client";

import { intlLocale } from "@/i18n/locales";
import { useEffect, useMemo, useState } from "react";
import { useHousehold } from "@/hooks/use-household";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  approveTransactionCategory,
  getCategories,
  getTransactions,
  setTransactionExcluded,
  unapproveTransaction,
  updateTransactionCategory,
  type TransactionKindFilter,
} from "@/lib/api";
import {
  getV3Categories,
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
  kind: TransactionKindFilter | "transfer";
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
  const [draft, setDraft] = useState<Filters>(initialFilters);
  const [applied, setApplied] = useState<Filters>(initialFilters);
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

  const query = {
    from: applied.from || undefined,
    to: applied.to || undefined,
    search: applied.search.trim() || undefined,
    kind: applied.kind === "transfer" ? ("all" as const) : applied.kind,
    category: applied.category ? Number(applied.category) : undefined,
    owner: applied.owner.trim() || undefined,
    account: applied.account.trim() || undefined,
    hidden: applied.hidden ? "1" : undefined,
    sort: "date",
    order: "desc" as const,
    limit: PAGE_SIZE,
    offset: page * PAGE_SIZE,
  };
  const transactions = useQuery({
    queryKey: ["control-tower", source, applied, page],
    queryFn: () => (source === "v3" ? getV3Transactions(query) : getTransactions(query)),
  });

  const categories = useQuery({
    queryKey: ["categories", source],
    queryFn: () => (source === "v3" ? getV3Categories() : getCategories()),
  });
  const { household } = useHousehold();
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

  const apply = () => {
    setApplied(draft);
    setPage(0);
    setSelected(new Set());
  };
  const reset = () => {
    const next = initialFilters();
    setDraft(next);
    setApplied(next);
    setPage(0);
    setSelected(new Set());
  };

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

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["control-tower"] });
  const excludeOne = source === "v3" ? setV3TransactionExcluded : setTransactionExcluded;
  const categoryOne = source === "v3" ? setV3TransactionCategory : updateTransactionCategory;
  const approveOne =
    source === "v3"
      ? (id: number) => setV3TransactionReviewed(id, true)
      : approveTransactionCategory;
  const unapproveOne =
    source === "v3" ? (id: number) => setV3TransactionReviewed(id, false) : unapproveTransaction;

  const refreshSavedViews = (next: SavedView[]) => {
    setViews(next);
    void storePreference(PREFERENCE_KEY, next).catch(() => toast.error(t("failed")));
  };

  const saveView = () => {
    const name = viewName.trim();
    if (!name) return;
    refreshSavedViews([...views, { id: String(Date.now()), name, filters: applied }]);
    setViewName("");
  };

  const deleteView = (id: string) => {
    refreshSavedViews(views.filter((view) => view.id !== id));
  };

  const applyView = (id: string) => {
    const view = views.find((entry) => entry.id === id);
    if (!view) return;
    setDraft(view.filters);
    setApplied(view.filters);
    setPage(0);
    setSelected(new Set());
  };

  const bulk = async (action: "exclude" | "include" | "categorize" | "approve") => {
    if (selectedRows.length === 0) return;
    try {
      if (action === "exclude" || action === "include") {
        const excluded = action === "exclude";
        const previous = selectedRows.map((row) => ({ id: row.id, excluded: row.isExcluded }));
        await Promise.all(selectedRows.map((row) => excludeOne(row.id, excluded)));
        toast.success(`${selectedRows.length} ${t("updated")}`, {
          action: {
            label: t("undo"),
            onClick: () => {
              void Promise.all(previous.map((entry) => excludeOne(entry.id, entry.excluded))).then(
                invalidate,
              );
            },
          },
        });
      } else if (action === "approve") {
        const previous = selectedRows.filter((row) => row.needsReview).map((row) => row.id);
        await Promise.all(selectedRows.map((row) => approveOne(row.id)));
        toast.success(`${selectedRows.length} ${t("updated")}`, {
          action: {
            label: t("undo"),
            onClick: () => {
              void Promise.all(previous.map((id) => unapproveOne(id))).then(invalidate);
            },
          },
        });
      } else {
        if (!categoryToApply) return;
        const categoryId = Number(categoryToApply);
        const previous = selectedRows.map((row) => ({ id: row.id, categoryId: row.categoryId }));
        await Promise.all(selectedRows.map((row) => categoryOne(row.id, categoryId)));
        toast.success(`${selectedRows.length} ${t("updated")}`, {
          action: {
            label: t("undo"),
            onClick: () => {
              void Promise.all(
                previous.map((entry) =>
                  entry.categoryId ? categoryOne(entry.id, entry.categoryId) : Promise.resolve(),
                ),
              ).then(invalidate);
            },
          },
        });
      }
      setSelected(new Set());
      void invalidate();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("failed"));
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
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            <span>{t("from")}</span>
            <Input
              type="date"
              value={draft.from}
              onChange={(event) => setDraft({ ...draft, from: event.target.value })}
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            <span>{t("to")}</span>
            <Input
              type="date"
              value={draft.to}
              onChange={(event) => setDraft({ ...draft, to: event.target.value })}
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground sm:col-span-2">
            <span>{t("searchPlaceholder")}</span>
            <Input
              type="search"
              value={draft.search}
              placeholder={t("searchPlaceholder")}
              onChange={(event) => setDraft({ ...draft, search: event.target.value })}
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            <span>{t("kind")}</span>
            <select
              className="h-11 rounded-xl border border-input bg-background px-3"
              value={draft.kind}
              onChange={(event) =>
                setDraft({ ...draft, kind: event.target.value as Filters["kind"] })
              }
            >
              <option value="all">{t("allKinds")}</option>
              <option value="expense">{t("expense")}</option>
              <option value="income">{t("income")}</option>
              <option value="transfer">{t("transfer")}</option>
            </select>
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            <span>{t("category")}</span>
            <select
              className="h-11 rounded-xl border border-input bg-background px-3"
              value={draft.category}
              onChange={(event) => setDraft({ ...draft, category: event.target.value })}
            >
              <option value="">{t("allCategories")}</option>
              {(categories.data ?? []).map((category) => (
                <option key={category.id} value={category.id}>
                  {translateCategoryName(category.name, tCat)}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            <span>{t("owner")}</span>
            <Input
              value={draft.owner}
              placeholder={t("allOwners")}
              onChange={(event) => setDraft({ ...draft, owner: event.target.value })}
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            <span>{t("account")}</span>
            <Input
              value={draft.account}
              placeholder={t("allAccounts")}
              onChange={(event) => setDraft({ ...draft, account: event.target.value })}
            />
          </label>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4"
              checked={draft.hidden}
              onChange={(event) => setDraft({ ...draft, hidden: event.target.checked })}
            />
            <span>{t("hiddenOnly")}</span>
          </label>
          <div className="flex items-end gap-2">
            <Button onClick={apply}>{t("apply")}</Button>
            <Button variant="ghost" onClick={reset}>
              {t("reset")}
            </Button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-border pt-3">
          <label className="grid min-w-40 flex-1 gap-1 text-xs font-medium text-muted-foreground">
            <span>{t("saveView")}</span>
            <Input
              value={viewName}
              placeholder={t("viewNamePlaceholder")}
              onChange={(event) => setViewName(event.target.value)}
            />
          </label>
          <Button variant="outline" onClick={saveView} disabled={!viewName.trim()}>
            {t("saveView")}
          </Button>
          <label className="grid min-w-44 gap-1 text-xs font-medium text-muted-foreground">
            <span>{t("savedViews")}</span>
            <select
              className="h-11 rounded-xl border border-input bg-background px-3"
              defaultValue=""
              onChange={(event) => applyView(event.target.value)}
            >
              <option value="" disabled>
                {views.length === 0 ? t("noViews") : t("savedViews")}
              </option>
              {views.map((view) => (
                <option key={view.id} value={view.id}>
                  {view.name}
                </option>
              ))}
            </select>
          </label>
          {views.length > 0 ? (
            <Button
              variant="ghost"
              onClick={() => {
                const current = views[views.length - 1];
                if (current) deleteView(current.id);
              }}
            >
              {t("deleteView")}
            </Button>
          ) : null}
        </div>
      </section>

      <section className="rounded-3xl bg-card shadow-sm">
        <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
          <span className="text-sm text-muted-foreground">
            {selectedRows.length} {t("selected")} · {total} {t("rows")}
          </span>
          <div className="ms-auto flex max-w-full min-w-0 flex-wrap items-center gap-2">
            <select
              className="h-11 max-w-full min-w-0 rounded-xl border border-input bg-background px-3"
              value={categoryToApply}
              onChange={(event) => setCategoryToApply(event.target.value)}
              aria-label={t("categorize")}
            >
              <option value="">{t("categorize")}</option>
              {(categories.data ?? []).map((category) => (
                <option key={category.id} value={category.id}>
                  {translateCategoryName(category.name, tCat)}
                </option>
              ))}
            </select>
            <Button
              variant="outline"
              disabled={selectedRows.length === 0 || !categoryToApply}
              onClick={() => void bulk("categorize")}
            >
              {t("categorize")}
            </Button>
            <Button
              variant="outline"
              disabled={selectedRows.length === 0}
              onClick={() => void bulk("exclude")}
            >
              {t("exclude")}
            </Button>
            <Button
              variant="outline"
              disabled={selectedRows.length === 0}
              onClick={() => void bulk("include")}
            >
              {t("include")}
            </Button>
            <Button
              variant="outline"
              disabled={selectedRows.length === 0}
              onClick={() => void bulk("approve")}
            >
              {t("approve")}
            </Button>
            <Button
              variant="ghost"
              disabled={selectedRows.length === 0}
              onClick={() => setSelected(new Set())}
            >
              {t("clear")}
            </Button>
          </div>
        </div>

        {transactions.isError ? (
          <div className="p-6 text-sm text-destructive">
            {transactions.error instanceof Error ? transactions.error.message : t("failed")}
          </div>
        ) : transactions.isLoading ? (
          <div className="p-6 text-sm text-muted-foreground">{t("loading")}</div>
        ) : rows.length === 0 ? (
          <div className="p-6 text-sm text-muted-foreground">{t("empty")}</div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">
                  <input
                    type="checkbox"
                    className="size-4"
                    checked={allSelected}
                    onChange={toggleAll}
                    aria-label={t("clear")}
                  />
                </TableHead>
                <TableHead>{t("colDate")}</TableHead>
                <TableHead>{t("colDescription")}</TableHead>
                <TableHead>{t("colAccount")}</TableHead>
                <TableHead>{t("colCategory")}</TableHead>
                <TableHead>{t("colOwner")}</TableHead>
                <TableHead className="text-end">{t("colAmount")}</TableHead>
                <TableHead>{t("colFlags")}</TableHead>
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
                  <TableCell className="text-sm">
                    {dateFormat.format(new Date(`${row.date}T12:00:00`))}
                  </TableCell>
                  <TableCell className="max-w-72 truncate text-sm" title={row.description}>
                    {row.description}
                  </TableCell>
                  <TableCell className="text-sm">
                    {row.accountLabel?.trim() ||
                      translateProviderName(row.provider, row.provider, tBanks)}
                  </TableCell>
                  <TableCell className="text-sm">
                    <span className="inline-flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="size-2.5 rounded-full border border-border"
                        style={{ backgroundColor: row.categoryColor ?? "transparent" }}
                      />
                      {row.categoryName ? translateCategoryName(row.categoryName, tCat) : "—"}
                    </span>
                  </TableCell>
                  <TableCell className="text-sm">{ownerName(row.owner)}</TableCell>
                  <TableCell className="text-end text-sm">
                    <Money value={row.chargedAmount} currency={row.chargedCurrency ?? "ILS"} tone />
                  </TableCell>
                  <TableCell>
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
      </section>
    </div>
  );
}
