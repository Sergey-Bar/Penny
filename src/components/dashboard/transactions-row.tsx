"use client";

import { MerchantMark } from "@/components/transactions/merchant-mark";
import { CategoryChip } from "@/components/transactions/category-chip";
import { CategoryPicker } from "@/components/dashboard/category-picker";
import { IconButton } from "@/components/ui/icon-button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { TableCell, TableRow } from "@/components/ui/table";
import { TagChips } from "@/components/transactions/tag-chips";
import { OwnerPicker } from "@/components/transactions/owner-picker";
import { deleteWithUndo, isManualTxn } from "@/components/transactions/transaction-sheet";
import { foreignAmount, signedShekels } from "@/lib/money";
import { translateCategoryName } from "@/lib/i18n-data";
import { cn } from "@/lib/utils";
import { Check, Eye, EyeOff, HelpCircle, MoreHorizontal, Trash2 } from "lucide-react";
import type { TransactionWithCategory } from "@/lib/types";
import type { Kind, TransactionsTableState } from "./transactions-table-state";

export function TransactionsRow({
  txn,
  table,
}: {
  txn: TransactionWithCategory;
  table: TransactionsTableState;
}) {
  const {
    t,
    tManual,
    tTags,
    tCat,
    tSettingsCat,
    locale,
    selected,
    setSelected,
    updatingId,
    editing,
    isFetching,
    categoriesForKind,
    members,
    accountOwners,
    allTags,
    onTagClick,
    onEdit,
    handleCategoryChange,
    setNewCatFor,
    handleApprove,
    handleOwnerChange,
    handleKindChange,
    handleExcludeToggle,
    setSplit,
    otherKinds,
    queryClient,
    dayLabel,
  } = table;
  const isIncome = txn.chargedAmount > 0;
  // Income green with "+"; spending is plain text with "−" (a month of spending should not read as
  // a page of errors; red is kept for things that are wrong); transfers muted.
  const amountTone =
    txn.kind === "income"
      ? "text-status-on-track"
      : txn.kind === "transfer"
        ? "text-muted-foreground"
        : "text-foreground";
  const amount = signedShekels(txn.chargedAmount, locale, 2);
  // A foreign charge also shows what it was in its own currency.
  const foreign = foreignAmount(txn.originalAmount, txn.originalCurrency, locale);
  const categoryKind: Kind = isIncome ? "income" : "expense";
  const categoryName = txn.categoryName
    ? translateCategoryName(txn.categoryName, tCat)
    : t("rowUncategorized");
  const isSelected = selected.includes(txn.id);
  const categoryControl = (
    <div className="flex min-w-0 items-center gap-1.5">
      <CategoryPicker
        categories={categoriesForKind(categoryKind)}
        currentId={txn.categoryId}
        disabled={updatingId === txn.id || editing || isFetching}
        onSelect={(id) => handleCategoryChange(txn.id, id)}
        onCreate={() =>
          setNewCatFor({
            txnId: txn.id,
            kind: isIncome ? "income" : "expense",
          })
        }
        createLabel={tSettingsCat("newCategoryButton")}
        trigger={
          <CategoryChip
            color={txn.allocations?.length ? null : txn.categoryColor}
            className="cursor-pointer transition-shadow hover:ring-1 hover:ring-current/40"
          >
            {txn.allocations?.length
              ? t("splitCount", { count: txn.allocations.length })
              : categoryName}
          </CategoryChip>
        }
      />
      {txn.needsReview && (
        <IconButton
          label={t("rowApprove")}
          size="icon-xs"
          variant="outline"
          onClick={() => handleApprove(txn.id)}
          disabled={updatingId === txn.id || editing || isFetching}
          style={{
            borderColor: "color-mix(in oklch, var(--status-on-track) 35%, transparent)",
            color: "var(--status-on-track)",
          }}
        >
          <Check className="size-3" aria-hidden />
        </IconButton>
      )}
    </div>
  );
  return (
    <TableRow
      key={txn.id}
      data-state={isSelected ? "selected" : undefined}
      className={cn(
        "group/row transition-colors duration-200 hover:bg-muted/50",
        onEdit && "cursor-pointer",
        txn.isExcluded && "opacity-50",
      )}
      // Row tap edits; taps on the row's own controls (checkbox, pickers, menu, tags) keep their job.
      onClick={
        onEdit
          ? (e) => {
              if (
                !(e.target as HTMLElement).closest(
                  "button,input,select,a,label,[role=button],[role=menu],[role=menuitem],[role=dialog],[role=listbox]",
                )
              )
                onEdit(txn);
            }
          : undefined
      }
    >
      <TableCell className="max-lg:px-0.5 max-lg:pt-3.5 max-lg:align-top">
        {/* A 36px tap area around the 16px box. */}
        <label className="tap-target inline-grid size-[36px] cursor-pointer place-items-center lg:size-7">
          <input
            className="size-4"
            type="checkbox"
            aria-label={t("selectRow", { name: txn.description })}
            disabled={editing || isFetching}
            checked={isSelected}
            onChange={(e) =>
              setSelected(
                e.target.checked ? [...selected, txn.id] : selected.filter((id) => id !== txn.id),
              )
            }
          />
        </label>
      </TableCell>
      <TableCell className="whitespace-normal [overflow-wrap:anywhere] max-lg:w-full max-lg:px-0.5 lg:min-w-[11rem]">
        {/* Below lg the amount rides on the name line (iOS list style) instead of its own column, so nothing clips at 320px. */}
        <div className="flex flex-wrap items-start justify-between gap-x-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <MerchantMark name={txn.description} size={36} />
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              {onEdit ? (
                <button
                  type="button"
                  className="min-h-11 text-start text-footnote font-medium hover:underline focus-visible:outline-2 focus-visible:outline-ring lg:min-h-0"
                  aria-label={tManual("editRow", { name: txn.description })}
                  onClick={() => onEdit(txn)}
                >
                  {txn.description}
                </button>
              ) : (
                <div className="font-medium">{txn.description}</div>
              )}
              {isManualTxn(txn) && (
                <Badge variant="outline" className="text-xs font-normal">
                  {tManual("manualBadge")}
                </Badge>
              )}
              {txn.needsReview && (
                <span
                  className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs font-medium"
                  style={{
                    backgroundColor: "color-mix(in oklch, var(--status-heads-up) 18%, transparent)",
                    color: "var(--status-heads-up)",
                  }}
                  title={
                    txn.aiConfidence != null
                      ? t("rowReviewTooltipConfidence", {
                          score: txn.aiConfidence,
                        })
                      : t("rowReviewTooltipUnsure")
                  }
                >
                  <HelpCircle className="h-3 w-3" />
                  {t("rowReview")}
                  {txn.aiConfidence != null && (
                    <span className="ms-0.5 tabular-nums">{txn.aiConfidence}/7</span>
                  )}
                </span>
              )}
              {onTagClick && (
                <span className="contents xl:hidden">
                  {/* From xl tags get their own column. */}
                  {/* "Add tag" shows on row hover or keyboard focus; on touch and below lg only for a selected row (the edit sheet has tags too), so it never widens a phone row. */}
                  <TagChips
                    id={txn.id}
                    tags={txn.tags ?? []}
                    allTags={allTags}
                    onFilter={onTagClick}
                    className="mt-0"
                    addClassName="[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/row:opacity-100 group-focus-within/row:opacity-100 focus-visible:opacity-100 max-lg:hidden [@media(hover:none)]:hidden max-lg:group-data-[state=selected]/row:inline-flex [@media(hover:none)]:group-data-[state=selected]/row:inline-flex"
                  />
                </span>
              )}
            </div>
          </div>
          <span
            className={cn(
              "flex flex-wrap items-baseline justify-end font-medium leading-[2.75rem] tabular-nums lg:hidden",
              amountTone,
            )}
          >
            <span className="whitespace-nowrap">{amount}</span>
            {foreign && (
              <bdi className="ms-1 whitespace-nowrap text-xs font-normal leading-5 text-muted-foreground">
                ({foreign})
              </bdi>
            )}
          </span>
        </div>
        {/* One row, two lines, at every width: the name and the amount, then when it was, what
            kind of spending and which account. Sorting by these lives in the Sort control. */}
        <div className="-mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs tabular-nums text-muted-foreground lg:mt-0.5 lg:ps-[46px]">
          {dayLabel(txn.date)}
          {categoryControl}
          <span className="hidden min-w-0 truncate lg:inline">
            {txn.accountLabel?.trim() || txn.provider}
          </span>
        </div>
        {txn.memo && <div className="text-xs text-muted-foreground">{txn.memo}</div>}
        {txn.type === "installments" && txn.installmentNumber && txn.installmentTotal && (
          <div className="text-xs text-muted-foreground">
            {t("rowInstallment", {
              n: txn.installmentNumber,
              total: txn.installmentTotal,
            })}
          </div>
        )}
        {members.length >= 2 && (
          <div className="mt-1 xl:hidden">
            <OwnerPicker
              label={tTags("ownerLabel")}
              value={txn.owner ?? null}
              fallback={accountOwners[txn.accountNumber] ?? null}
              members={members}
              onChange={(owner) => void handleOwnerChange(txn.id, owner)}
            />
          </div>
        )}
      </TableCell>
      <TableCell className="hidden whitespace-normal xl:table-cell">
        {/* One line, like every other cell: a wrapped tags cell doubled the row's height. */}
        <div className="flex max-w-[200px] items-center gap-1 overflow-hidden">
          {members.length >= 2 && (
            <OwnerPicker
              label={tTags("ownerLabel")}
              value={txn.owner ?? null}
              fallback={accountOwners[txn.accountNumber] ?? null}
              members={members}
              onChange={(owner) => void handleOwnerChange(txn.id, owner)}
            />
          )}
          {onTagClick && (
            <TagChips
              id={txn.id}
              tags={txn.tags ?? []}
              allTags={allTags}
              onFilter={onTagClick}
              className="mt-0 flex-nowrap"
              addClassName="[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/row:opacity-100 group-focus-within/row:opacity-100 focus-visible:opacity-100"
            />
          )}
        </div>
      </TableCell>
      <TableCell
        className={cn(
          "hidden whitespace-nowrap text-end font-medium tabular-nums lg:table-cell",
          amountTone,
        )}
      >
        {amount}
        {foreign && (
          <bdi className="block text-xs font-normal text-muted-foreground">{foreign}</bdi>
        )}
      </TableCell>
      <TableCell className="text-end max-lg:px-0 max-lg:align-top">
        <DropdownMenu>
          <DropdownMenuTrigger
            className="tap-target inline-flex size-[28px] items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground lg:size-7"
            disabled={updatingId === txn.id || editing || isFetching}
            aria-label={t("rowActions")}
          >
            <MoreHorizontal className="h-4 w-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {onEdit && (
              <DropdownMenuItem onClick={() => onEdit(txn)}>
                {tManual("editTitle")}
              </DropdownMenuItem>
            )}
            {txn.kind === "expense" && txn.status === "completed" && txn.chargedAmount < 0 && (
              <DropdownMenuItem onClick={() => setSplit(txn)}>
                {t("splitCategories")}
              </DropdownMenuItem>
            )}
            {otherKinds[txn.kind].map((opt) => (
              <DropdownMenuItem key={opt.value} onClick={() => handleKindChange(txn.id, opt.value)}>
                {opt.label}
              </DropdownMenuItem>
            ))}
            {txn.isExcluded ? (
              <DropdownMenuItem onClick={() => handleExcludeToggle(txn, false)}>
                <Eye className="me-2 h-3.5 w-3.5" />
                {t("includeAction")}
              </DropdownMenuItem>
            ) : (
              <>
                <DropdownMenuItem onClick={() => handleExcludeToggle(txn, false)}>
                  <EyeOff className="me-2 h-3.5 w-3.5" />
                  {t("excludeAction")}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleExcludeToggle(txn, true)}>
                  <EyeOff className="me-2 h-3.5 w-3.5" />
                  {t("excludeMerchantAction")}
                </DropdownMenuItem>
              </>
            )}
            {/* Only a row typed in by hand can be deleted (a bank row would come back on the next
                sync); the toast that follows offers Undo for five seconds. */}
            {isManualTxn(txn) && (
              <DropdownMenuItem
                variant="destructive"
                onClick={() =>
                  void deleteWithUndo([txn.id], tManual, () => void queryClient.invalidateQueries())
                }
              >
                <Trash2 className="me-2 h-3.5 w-3.5" />
                {tManual("delete")}
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </TableCell>
    </TableRow>
  );
}
