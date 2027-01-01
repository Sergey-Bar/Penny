"use client";

import { useTranslations } from "next-intl";
import { Trash2 } from "lucide-react";
import { translateCategoryName } from "@/lib/i18n-data";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { SheetField } from "@/lib/sheet-import";
import { CELL, NONE, SHARED } from "./sheet-import-types";
import type { SheetImportState } from "./use-sheet-import";

export function SheetImportTable({ state }: { state: SheetImportState }) {
  const tCat = useTranslations("categoriesSeeded");
  const {
    t,
    hasRows,
    drafts,
    parsed,
    duplicateRows,
    keptSet,
    suggestions,
    showExtra,
    accountOptions,
    context,
    patch,
    onCellKeyDown,
    removeRow,
    setExcluded,
    setManualInclude,
  } = state;
  if (!hasRows) return null;
  return (
    <div className="relative overflow-x-auto rounded-xl border">
      <table className="w-full min-w-[760px] border-collapse text-footnote">
        <caption className="sr-only">{t("tableCaption")}</caption>
        <thead className="bg-muted/40 text-muted-foreground">
          <tr>
            <th scope="col" className="w-8 px-1 py-2">
              <span className="sr-only">{t("column_include")}</span>
            </th>
            <th scope="col" className="px-2 py-2 text-start font-medium">
              {t("column_date")}
            </th>
            <th scope="col" className="px-2 py-2 text-start font-medium">
              {t("column_description")}
            </th>
            <th scope="col" className="px-2 py-2 text-start font-medium">
              {t("column_amount")}
            </th>
            <th scope="col" className="px-2 py-2 text-start font-medium">
              {t("column_kind")}
            </th>
            <th scope="col" className="px-2 py-2 text-start font-medium">
              {t("column_account")}
            </th>
            <th scope="col" className="px-2 py-2 text-start font-medium">
              {t("column_category")}
            </th>
            {showExtra && (
              <>
                <th scope="col" className="px-2 py-2 text-start font-medium">
                  {t("column_tags")}
                </th>
                <th scope="col" className="px-2 py-2 text-start font-medium">
                  {t("column_owner")}
                </th>
                <th scope="col" className="px-2 py-2 text-start font-medium">
                  {t("column_business")}
                </th>
                <th scope="col" className="px-2 py-2 text-start font-medium">
                  {t("column_memo")}
                </th>
              </>
            )}
            <th scope="col" className="w-8 px-1 py-2">
              <span className="sr-only">{t("column_remove")}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {drafts.map((draft, index) => {
            const row = parsed[index];
            const fields = new Set(row.errors.map((e) => e.field));
            const duplicate = duplicateRows.has(index);
            const kept = keptSet.has(index);
            const invalid = (field: SheetField) => fields.has(field);
            const suggestionsForRow = suggestions.get(index);
            return (
              <tr
                key={index}
                id={`sheet-row-${index}`}
                className={`border-t ${kept ? "" : "opacity-55"}`}
              >
                <td className="px-1 py-1 text-center align-top">
                  <input
                    type="checkbox"
                    checked={kept}
                    aria-label={t("includeRow", { row: index + 1 })}
                    onChange={(e) => {
                      const on = e.target.checked;
                      setExcluded((s) => {
                        const next = new Set(s);
                        if (on) next.delete(index);
                        else next.add(index);
                        return next;
                      });
                      setManualInclude((s) => {
                        const next = new Set(s);
                        if (on) next.add(index);
                        else next.delete(index);
                        return next;
                      });
                    }}
                    className="mt-1.5 size-4 accent-[var(--primary)]"
                  />
                </td>
                <td className="px-1 py-1 align-top">
                  <Input
                    id={`sheet-cell-${index}-date`}
                    aria-label={t("column_date")}
                    value={draft.date}
                    onChange={(e) => patch(index, "date", e.target.value)}
                    onKeyDown={(e) => onCellKeyDown(e, index, "date")}
                    aria-invalid={invalid("date")}
                    className={`${CELL} w-24 ${invalid("date") ? "border-[var(--status-over)]" : ""}`}
                    placeholder={t("datePlaceholder")}
                    dir="ltr"
                  />
                </td>
                <td className="px-1 py-1 align-top">
                  <Input
                    id={`sheet-cell-${index}-description`}
                    aria-label={t("column_description")}
                    value={draft.description}
                    onChange={(e) => patch(index, "description", e.target.value)}
                    onKeyDown={(e) => onCellKeyDown(e, index, "description")}
                    aria-invalid={invalid("description")}
                    className={`${CELL} min-w-40 ${invalid("description") ? "border-[var(--status-over)]" : ""}`}
                  />
                  {duplicate && (
                    <span className="px-1.5 text-caption text-muted-foreground">
                      {t("duplicateRow")}
                    </span>
                  )}
                  {suggestionsForRow && !draft.category && (
                    <span className="px-1.5 text-caption text-primary">
                      {t("suggestionChip", { name: suggestionsForRow })}
                    </span>
                  )}
                </td>
                <td className="px-1 py-1 align-top">
                  <Input
                    id={`sheet-cell-${index}-amount`}
                    aria-label={t("column_amount")}
                    value={draft.amount}
                    onChange={(e) => patch(index, "amount", e.target.value)}
                    onKeyDown={(e) => onCellKeyDown(e, index, "amount")}
                    aria-invalid={invalid("amount")}
                    className={`${CELL} w-24 text-end tabular-nums ${invalid("amount") ? "border-[var(--status-over)]" : ""}`}
                    inputMode="decimal"
                    dir="ltr"
                  />
                </td>
                <td className="px-1 py-1 align-top">
                  <Select
                    value={row.values.kind}
                    onValueChange={(v) => v && patch(index, "kind", v)}
                  >
                    <SelectTrigger
                      className="h-8 w-24 border-transparent bg-transparent px-1.5"
                      aria-label={t("column_kind")}
                    >
                      <SelectValue>
                        {(v: string) => (v === "income" ? t("kindIncome") : t("kindExpense"))}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="expense">{t("kindExpense")}</SelectItem>
                      <SelectItem value="income">{t("kindIncome")}</SelectItem>
                    </SelectContent>
                  </Select>
                </td>
                <td className="px-1 py-1 align-top">
                  <Select
                    value={draft.account || NONE}
                    onValueChange={(v) => v && patch(index, "account", v === NONE ? "" : v)}
                  >
                    <SelectTrigger
                      className={`h-8 w-32 border-transparent bg-transparent px-1.5 ${invalid("account") ? "border-[var(--status-over)]" : ""}`}
                      aria-label={t("column_account")}
                      aria-invalid={invalid("account")}
                    >
                      <SelectValue>
                        {(v: string) =>
                          v === NONE
                            ? t("accountNone")
                            : (accountOptions.find(([id]) => id === v)?.[1] ?? v)
                        }
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>{t("accountNone")}</SelectItem>
                      {accountOptions.map(([id, label]) => (
                        <SelectItem key={id} value={id}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </td>
                <td className="px-1 py-1 align-top">
                  <Select
                    value={draft.category || NONE}
                    onValueChange={(v) => v && patch(index, "category", v === NONE ? "" : v)}
                  >
                    <SelectTrigger
                      className="h-8 w-36 border-transparent bg-transparent px-1.5"
                      aria-label={t("column_category")}
                    >
                      <SelectValue>
                        {(v: string) =>
                          v === NONE ? t("columnNone") : translateCategoryName(v, tCat)
                        }
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>{t("columnNone")}</SelectItem>
                      {(context.data?.categories ?? [])
                        .filter((c) => c.kind === row.values.kind)
                        .map((c) => (
                          <SelectItem key={c.id} value={c.name}>
                            {translateCategoryName(c.name, tCat)}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </td>
                {showExtra && (
                  <>
                    <td className="px-1 py-1 align-top">
                      <Input
                        id={`sheet-cell-${index}-tags`}
                        aria-label={t("column_tags")}
                        value={draft.tags}
                        onChange={(e) => patch(index, "tags", e.target.value)}
                        onKeyDown={(e) => onCellKeyDown(e, index, "tags")}
                        className={`${CELL} w-28`}
                        list="sheet-tags"
                      />
                    </td>
                    <td className="px-1 py-1 align-top">
                      <Select
                        value={draft.owner || NONE}
                        onValueChange={(v) => v && patch(index, "owner", v === NONE ? "" : v)}
                      >
                        <SelectTrigger
                          className="h-8 w-28 border-transparent bg-transparent px-1.5"
                          aria-label={t("column_owner")}
                        >
                          <SelectValue>
                            {(v: string) =>
                              v === NONE
                                ? t("columnNone")
                                : v === SHARED
                                  ? t("ownerShared")
                                  : (context.data?.members.find((m) => m.id === v)?.name ?? v)
                            }
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={NONE}>{t("columnNone")}</SelectItem>
                          <SelectItem value={SHARED}>{t("ownerShared")}</SelectItem>
                          {(context.data?.members ?? []).map((m) => (
                            <SelectItem key={m.id} value={m.id}>
                              {m.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </td>
                    <td className="px-1 py-1 align-top">
                      <Input
                        id={`sheet-cell-${index}-business`}
                        aria-label={t("column_business")}
                        value={draft.business}
                        onChange={(e) => patch(index, "business", e.target.value)}
                        onKeyDown={(e) => onCellKeyDown(e, index, "business")}
                        aria-invalid={invalid("business")}
                        className={`${CELL} w-16 text-end tabular-nums ${invalid("business") ? "border-[var(--status-over)]" : ""}`}
                        inputMode="numeric"
                        dir="ltr"
                      />
                    </td>
                    <td className="px-1 py-1 align-top">
                      <Input
                        id={`sheet-cell-${index}-memo`}
                        aria-label={t("column_memo")}
                        value={draft.memo}
                        onChange={(e) => patch(index, "memo", e.target.value)}
                        onKeyDown={(e) => onCellKeyDown(e, index, "memo")}
                        className={`${CELL} w-32`}
                      />
                    </td>
                  </>
                )}
                <td className="px-1 py-1 text-center align-top">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => removeRow(index)}
                    aria-label={t("removeRow", { row: index + 1 })}
                  >
                    <Trash2 className="size-3.5" aria-hidden />
                  </Button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
