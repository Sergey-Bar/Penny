"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SettingCard } from "@/components/settings/section-shell";
import { QueryState } from "@/components/ui/data-state";
import { intlLocale } from "@/i18n/locales";
import { shekels } from "@/lib/money";
import { fetchJSON } from "@/lib/api";

interface Item {
  key: string;
  provider: string;
  accountNumber: string;
  currency: string;
  balance: number;
  asOf: string;
  drift: number;
  transactions: { id: number; date: string; description: string; amount: number; status: string }[];
}

async function load(): Promise<Item[]> {
  const data = await fetchJSON<{ items?: Item[] }>("/api/reconciliation");
  return data.items ?? [];
}

export function ReconciliationList() {
  const t = useTranslations("reconciliation");
  const locale = useLocale();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["reconciliation"], queryFn: load });
  const date = (value: string) =>
    new Intl.DateTimeFormat(intlLocale(locale), {
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(new Date(`${value.slice(0, 10)}T12:00:00`));

  async function dismiss(key: string) {
    try {
      await fetchJSON("/api/reconciliation", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ key }),
      });
    } catch {
      return toast.error(t("dismiss"));
    }
    await qc.invalidateQueries({ queryKey: ["reconciliation"] });
    toast.success(t("dismiss"));
  }

  if (q.isError || !q.data)
    return (
      <div className="rounded-3xl bg-card p-5 sm:p-6">
        <QueryState bare loading={!q.isError} error={q.isError} onRetry={() => void q.refetch()} />
      </div>
    );
  if (q.data.length === 0)
    return (
      <div className="flex flex-col items-center gap-4 rounded-3xl bg-card px-6 py-12 text-center">
        <span className="grid size-14 place-items-center rounded-full bg-selection text-accent-c">
          <CheckCircle2 className="size-6" aria-hidden />
        </span>
        <p className="text-base text-muted-foreground">{t("empty")}</p>
      </div>
    );
  return (
    <div className="space-y-4">
      {q.data.map((item) => (
        <div key={item.key} className="rounded-3xl bg-card p-5 sm:p-6">
          <SettingCard
            title={`${item.provider} - ${item.accountNumber}`}
            aside={
              <Button variant="outline" size="sm" onClick={() => dismiss(item.key)}>
                {t("dismiss")}
              </Button>
            }
          >
            <p className="mb-3 text-sm text-muted-foreground">{t("description")}</p>
            <dl className="mb-4 grid gap-3 sm:grid-cols-3">
              <div>
                <dt className="text-xs text-muted-foreground">{t("drift")}</dt>
                <dd className="font-semibold tabular-nums">{shekels(item.drift, locale)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">{t("asOf")}</dt>
                <dd className="tabular-nums">{date(item.asOf)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">{item.currency}</dt>
                <dd className="font-semibold tabular-nums">{shekels(item.balance, locale)}</dd>
              </div>
            </dl>
            <h3 className="mb-2 text-xs font-semibold text-muted-foreground">
              {t("transactions")}
            </h3>
            {item.transactions.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("empty")}</p>
            ) : (
              <ul className="divide-y divide-border">
                {item.transactions.map((txn) => (
                  <li key={txn.id} className="flex items-center gap-3 py-2 text-sm">
                    <span className="w-24 shrink-0 text-xs text-muted-foreground">
                      {date(txn.date)}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{txn.description}</span>
                    <span className="tabular-nums">{shekels(txn.amount, locale)}</span>
                  </li>
                ))}
              </ul>
            )}
          </SettingCard>
        </div>
      ))}
    </div>
  );
}
