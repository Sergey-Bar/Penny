"use client";

import { LoadingRows } from "@/components/ui/skeleton";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations, useLocale } from "next-intl";
import { toast } from "sonner";
import {
  deleteMemberBudget,
  getMemberBudgets,
  setMemberBudget,
  type MemberBudgetRow,
} from "@/lib/api-member-budgets";
import { israelToday } from "@/lib/dates";
import { translateCategoryName } from "@/lib/i18n-data";
import { shekels } from "@/lib/money";
import { useHousehold } from "@/hooks/use-household";
import { SettingCard } from "@/components/settings/section-shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

/** A member's own monthly budget, separate from the household budget. Shared spending stays household. */
export function MemberBudgetsCard() {
  const t = useTranslations("household.memberBudgets");
  const tCat = useTranslations("categoriesSeeded");
  const locale = useLocale();
  const { household } = useHousehold();
  const members = household.members ?? [];
  const [memberId, setMemberId] = useState(members[0]?.id ?? "");
  const month = israelToday().slice(0, 7);
  const qc = useQueryClient();
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["member-budgets", memberId, month],
    queryFn: () => getMemberBudgets(memberId, month),
    enabled: memberId !== "",
  });

  if (members.length === 0) return null;
  return (
    <SettingCard title={t("title")} description={t("description")}>
      <div className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="member-budget-member">{t("member")}</Label>
          <Select value={memberId} onValueChange={(value) => value && setMemberId(value)}>
            <SelectTrigger id="member-budget-member" className="w-56">
              <SelectValue>
                {(v: string) => members.find((m) => m.id === v)?.name ?? ""}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              {members.map((member) => (
                <SelectItem key={member.id} value={member.id}>
                  {member.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {isPending ? (
          <LoadingRows label={t("loading")} />
        ) : isError ? (
          <div role="alert" className="text-sm">
            <p>{t("loadFailed")}</p>
            <button type="button" className="mt-2 underline" onClick={() => void refetch()}>
              {t("retry")}
            </button>
          </div>
        ) : (
          <>
            <p className="text-sm text-muted-foreground">
              {t("spentMonth", {
                spent: shekels(data!.totalSpent, locale),
                month,
              })}
            </p>
            <ul className="max-h-96 space-y-1 overflow-y-auto pe-1">
              {data!.rows.map((row) => (
                <MemberBudgetRow
                  key={row.categoryId}
                  row={row}
                  memberId={memberId}
                  locale={locale}
                  categoryName={translateCategoryName(row.categoryName, tCat)}
                  onChanged={() =>
                    void qc.invalidateQueries({ queryKey: ["member-budgets", memberId, month] })
                  }
                />
              ))}
            </ul>
          </>
        )}
      </div>
    </SettingCard>
  );
}

function MemberBudgetRow({
  row,
  memberId,
  locale,
  categoryName,
  onChanged,
}: {
  row: MemberBudgetRow;
  memberId: string;
  locale: string;
  categoryName: string;
  onChanged: () => void;
}) {
  const t = useTranslations("household.memberBudgets");
  const [value, setValue] = useState(String(row.monthlyAmount || ""));
  const save = useMutation({
    mutationFn: (amount: number) =>
      amount === 0
        ? deleteMemberBudget(memberId, row.categoryId)
        : setMemberBudget(memberId, row.categoryId, amount),
    onSuccess: onChanged,
    onError: () => toast.error(t("saveFailed")),
  });
  const commit = () => {
    const amount = Math.round(Number(value));
    if (!Number.isFinite(amount) || amount < 0 || (amount === 0 && row.monthlyAmount === 0)) return;
    if (amount === row.monthlyAmount) return;
    save.mutate(amount);
  };
  return (
    <li className="flex items-center gap-3 py-1.5">
      <span className="min-w-0 flex-1 truncate text-sm">{categoryName}</span>
      <span className="text-caption tabular-nums text-muted-foreground">
        {t("spent", { amount: shekels(row.spent, locale) })}
      </span>
      <Input
        dir="ltr"
        type="number"
        min="0"
        step="10"
        inputMode="numeric"
        value={value}
        disabled={save.isPending}
        aria-label={t("amountFor", { category: categoryName })}
        onChange={(event) => setValue(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
        }}
        className="h-8 w-24 text-end tabular-nums"
      />
    </li>
  );
}
