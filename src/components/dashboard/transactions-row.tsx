"use client";

import { CardBadge } from "@/components/transactions/card-badge";
import { MerchantMark } from "@/components/transactions/merchant-mark";
import { CategoryIcon } from "@/components/ui/category-icon";
import { merchantMark } from "@/lib/merchant-mark";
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
import { translateCategoryName, translateProviderName } from "@/lib/i18n-data";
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
    tBanks,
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
    rowDate,
    categories,
  } = table;
  const date = rowDate(txn.date);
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
          <span className="cursor-pointer truncate rounded-sm hover:text-foreground hover:underline">
            {txn.allocations?.length
              ? t("splitCount", { count: txn.allocations.length })
              : categoryName}
          </span>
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
        "group/row transition-colors duration-150 hover:bg-hover",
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
      <TableCell className="w-full max-w-0 rounded-s-2xl px-2 py-2.5 whitespace-normal [overflow-wrap:anywhere]">
        <div className="flex min-w-0 items-center gap-3.5">
          {/* The logo is also the row's checkbox: it shows on hover, on focus, and on every row once one is picked.
              On touch, a tap on the logo picks the row. */}
          <span className="relative size-11 shrink-0">
            {merchantMark(txn.description).logo ? (
              <MerchantMark name={txn.description} size={44} />
            ) : (
              <CategoryIcon
                icon={categories.find((c) => c.id === txn.categoryId)?.icon}
                color={txn.categoryColor ?? "var(--muted-foreground)"}
                size="lg"
              />
            )}
            <label
              className={cn(
                "absolute inset-0 grid cursor-pointer place-items-center rounded-full border border-interactive bg-card transition-opacity duration-150 has-focus-visible:opacity-100",
                selected.length === 0 &&
                  "opacity-0 [@media(hover:hover)]:group-hover/row:opacity-100",
              )}
            >
              <input
                className="size-4"
                type="checkbox"
                aria-label={t("selectRow", { name: txn.description })}
                disabled={editing || isFetching}
                checked={isSelected}
                onChange={(e) =>
                  setSelected(
                    e.target.checked
                      ? [...selected, txn.id]
                      : selected.filter((id) => id !== txn.id),
                  )
                }
              />
            </label>
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
              {onEdit ? (
                <button
                  type="button"
                  className="min-w-0 text-start text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring"
                  aria-label={tManual("editRow", { name: txn.description })}
                  onClick={() => onEdit(txn)}
                >
                  {txn.description}
                </button>
              ) : (
                <div className="text-sm font-medium">{txn.description}</div>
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
                // "Add tag" shows on hover or keyboard focus; on touch only for a picked row (the edit sheet has tags too).
                <TagChips
                  id={txn.id}
                  tags={txn.tags ?? []}
                  allTags={allTags}
                  onFilter={onTagClick}
                  className="mt-0"
                  addClassName="[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/row:opacity-100 group-focus-within/row:opacity-100 focus-visible:opacity-100 max-lg:hidden [@media(hover:none)]:hidden max-lg:group-data-[state=selected]/row:inline-flex [@media(hover:none)]:group-data-[state=selected]/row:inline-flex"
                />
              )}
            </div>
            <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 text-footnote text-muted-foreground">
              {date && (
                <>
                  <span className="tabular-nums">{date}</span>
                  <span aria-hidden>·</span>
                </>
              )}
              {categoryControl}
              <span aria-hidden className="max-lg:hidden">
                ·
              </span>
              {txn.card ? (
                <CardBadge card={txn.card} />
              ) : (
                <span className="min-w-0 truncate max-lg:hidden">
                  {txn.accountLabel?.trim() ||
                    translateProviderName(txn.provider, txn.provider, tBanks)}
                </span>
              )}
              {txn.type === "installments" && txn.installmentNumber && txn.installmentTotal && (
                <>
                  <span aria-hidden>·</span>
                  <span>
                    {t("rowInstallment", {
                      n: txn.installmentNumber,
                      total: txn.installmentTotal,
                    })}
                  </span>
                </>
              )}
            </div>
            {txn.memo && <div className="text-footnote text-muted-foreground">{txn.memo}</div>}
            {/* Whose it is: a question for a picked row, not for every row of the list. The edit sheet asks it too. */}
            {isSelected && members.length >= 2 && (
              <div className="mt-1.5">
                <OwnerPicker
                  label={tTags("ownerLabel")}
                  value={txn.owner ?? null}
                  fallback={accountOwners[txn.accountNumber] ?? null}
                  members={members}
                  onChange={(owner) => void handleOwnerChange(txn.id, owner)}
                />
              </div>
            )}
          </div>
        </div>
      </TableCell>
      <TableCell
        data-money
        className={cn("px-2 text-end text-sm font-medium tabular-nums", amountTone)}
      >
        <bdi>{amount}</bdi>
        {foreign && (
          <bdi className="block text-xs font-normal text-muted-foreground">{foreign}</bdi>
        )}
      </TableCell>
      <TableCell className="w-10 rounded-e-2xl px-0 text-end">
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
