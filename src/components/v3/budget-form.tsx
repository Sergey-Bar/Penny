"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { createV3Budget, getV3Categories } from "@/lib/api/v3";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function BudgetForm() {
  const t = useTranslations("budgetForm");
  const q = useTranslations("offlineQueue");
  const router = useRouter();
  const categories = useQuery({ queryKey: ["categories", "v3"], queryFn: getV3Categories });
  const [categoryId, setCategoryId] = useState("");
  const [amount, setAmount] = useState("");
  const [saving, setSaving] = useState(false);
  const valid = Boolean(categoryId) && /^\d+(?:\.\d{1,2})?$/.test(amount) && Number(amount) > 0;

  const submit = async () => {
    if (!valid || saving) return;
    setSaving(true);
    try {
      const result = await createV3Budget({
        categoryId: Number(categoryId),
        monthlyAmount: amount,
      });
      toast.success(result.queued ? q("queued") : t("created"));
      setAmount("");
      router.refresh();
    } catch {
      toast.error(t("failed"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-2xl border border-border bg-card p-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          <span>{t("category")}</span>
          <select
            className="h-11 rounded-xl border border-input bg-background px-3"
            value={categoryId}
            onChange={(event) => setCategoryId(event.target.value)}
          >
            <option value="">{t("category")}</option>
            {(categories.data ?? []).map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          <span>{t("amount")}</span>
          <Input
            inputMode="decimal"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
          />
        </label>
        <div className="flex items-end">
          <Button onClick={() => void submit()} disabled={!valid || saving}>
            {t("add")}
          </Button>
        </div>
      </div>
    </section>
  );
}
