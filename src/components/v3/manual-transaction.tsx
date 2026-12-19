"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  createV3Account,
  createV3ManualTransaction,
  getV3Accounts,
  getV3Categories,
} from "@/lib/api/v3";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { parseAmount } from "@/lib/quick-add";

function todayInIsrael(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jerusalem",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function ManualTransactionForm({
  initialDescription = "",
  initialAmount = "",
}: {
  initialDescription?: string;
  initialAmount?: string;
} = {}) {
  const t = useTranslations("manualTxn");
  const a = useTranslations("accountForm");
  const q = useTranslations("offlineQueue");
  const queryClient = useQueryClient();
  const [date, setDate] = useState(todayInIsrael);
  const [description, setDescription] = useState(initialDescription);
  const [amount, setAmount] = useState(initialAmount);
  const [kind, setKind] = useState<"expense" | "income">("expense");
  const [account, setAccount] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [accountLabel, setAccountLabel] = useState("");
  const [accountCurrency, setAccountCurrency] = useState("ILS");
  const [creatingAccount, setCreatingAccount] = useState(false);

  const accounts = useQuery({ queryKey: ["v3-accounts"], queryFn: getV3Accounts });
  const categories = useQuery({ queryKey: ["categories", "v3"], queryFn: getV3Categories });
  const accountNumber = account || (accounts.data?.[0]?.number ?? "");
  // "1,200" and "12,5" are fine; the API takes a plain decimal string with up to two places.
  const parsed = parseAmount(amount);
  const normalized = parsed === null ? "" : String(parsed);
  const amountOk =
    /^\d+(?:\.\d{1,2})?$/.test(normalized) &&
    Number(normalized) > 0 &&
    Number(normalized) <= 10_000_000;
  const amountInvalid = amount.trim() !== "" && !amountOk;
  const canSubmit = Boolean(accountNumber) && description.trim().length > 0 && amountOk;

  const submit = async () => {
    if (!canSubmit || submitting) return;
    setSubmitting(true);
    try {
      const result = await createV3ManualTransaction({
        accountNumber,
        date,
        description: description.trim(),
        amount: normalized,
        kind,
        categoryId: categoryId ? Number(categoryId) : null,
      });
      toast.success(result.queued ? q("queued") : t("added"));
      setDescription("");
      setAmount("");
      void queryClient.invalidateQueries({ queryKey: ["control-tower"] });
      void queryClient.invalidateQueries({ queryKey: ["v3-accounts"] });
    } catch {
      toast.error(t("failed"));
    } finally {
      setSubmitting(false);
    }
  };

  const createAccount = async () => {
    if (!accountLabel.trim()) return;
    setCreatingAccount(true);
    try {
      await createV3Account({ label: accountLabel.trim(), currency: accountCurrency });
      toast.success(a("created"));
      setAccountLabel("");
      void queryClient.invalidateQueries({ queryKey: ["v3-accounts"] });
    } catch {
      toast.error(a("failed"));
    } finally {
      setCreatingAccount(false);
    }
  };

  return (
    <section className="rounded-2xl border border-border bg-card p-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          <span>{t("date")}</span>
          <Input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground sm:col-span-2">
          <span>{t("description")}</span>
          <Input
            value={description}
            placeholder={t("description")}
            onChange={(event) => setDescription(event.target.value)}
          />
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          <span>{t("amount")}</span>
          <Input
            inputMode="decimal"
            dir="ltr"
            value={amount}
            placeholder="0.00"
            aria-invalid={amountInvalid}
            aria-describedby={amountInvalid ? "v3-manual-amount-error" : undefined}
            onChange={(event) => setAmount(event.target.value)}
          />
          {amountInvalid && (
            <span id="v3-manual-amount-error" className="text-destructive" role="alert">
              {t("invalidAmount")}
            </span>
          )}
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          <span>{t("type")}</span>
          <select
            className="h-11 rounded-xl border border-input bg-background px-3"
            value={kind}
            onChange={(event) => setKind(event.target.value as "expense" | "income")}
          >
            <option value="expense">{t("expense")}</option>
            <option value="income">{t("income")}</option>
          </select>
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          <span>{t("account")}</span>
          <select
            className="h-11 rounded-xl border border-input bg-background px-3"
            value={accountNumber}
            onChange={(event) => setAccount(event.target.value)}
            disabled={!accounts.data?.length}
          >
            {(accounts.data ?? []).map((row) => (
              <option key={row.id} value={row.number}>
                {row.label}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          <span>{t("category")}</span>
          <select
            className="h-11 rounded-xl border border-input bg-background px-3"
            value={categoryId}
            onChange={(event) => setCategoryId(event.target.value)}
          >
            <option value="">{t("noCategory")}</option>
            {(categories.data ?? []).map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-end">
          <Button onClick={() => void submit()} disabled={!canSubmit || submitting}>
            {t("add")}
          </Button>
        </div>
      </div>
      {accounts.data?.length === 0 ? (
        <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-border pt-3">
          <label className="grid min-w-48 flex-1 gap-1 text-xs font-medium text-muted-foreground">
            <span>{a("label")}</span>
            <Input
              value={accountLabel}
              placeholder={a("label")}
              onChange={(event) => setAccountLabel(event.target.value)}
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            <span>{a("currency")}</span>
            <select
              className="h-11 rounded-xl border border-input bg-background px-3"
              value={accountCurrency}
              onChange={(event) => setAccountCurrency(event.target.value)}
            >
              <option value="ILS">ILS</option>
              <option value="USD">USD</option>
              <option value="EUR">EUR</option>
            </select>
          </label>
          <Button
            onClick={() => void createAccount()}
            disabled={!accountLabel.trim() || creatingAccount}
          >
            {a("add")}
          </Button>
        </div>
      ) : null}
    </section>
  );
}
