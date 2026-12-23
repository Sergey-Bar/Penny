"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { QueryState } from "@/components/ui/data-state";
import { SettingCard } from "@/components/settings/section-shell";
import { shekels } from "@/lib/money";
import { fetchJSON } from "@/lib/api";

interface TrashedTransaction {
  id: number;
  date: string;
  description: string;
  chargedAmount: number;
  chargedCurrency: string | null;
  deletedAt: string;
}

async function loadTrash(): Promise<TrashedTransaction[]> {
  const data = await fetchJSON<{ transactions?: TrashedTransaction[] }>("/api/trash");
  return data.transactions ?? [];
}

export function TrashList() {
  const t = useTranslations("trash");
  const locale = useLocale();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["trash"], queryFn: loadTrash });
  const date = (value: string) =>
    new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" }).format(
      new Date(`${value.slice(0, 10)}T12:00:00`),
    );

  async function restore(id: number) {
    try {
      await fetchJSON("/api/trash", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "restore", id }),
      });
    } catch {
      return toast.error(t("restore"));
    }
    await qc.invalidateQueries({ queryKey: ["trash"] });
    toast.success(t("restored"));
  }

  async function purge() {
    try {
      await fetchJSON("/api/trash", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "purge" }),
      });
    } catch {
      return toast.error(t("purge"));
    }
    await qc.invalidateQueries({ queryKey: ["trash"] });
    toast.success(t("purged"));
  }

  return (
    <SettingCard card description={t("description")}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">{t("purgeHint")}</p>
        <Button variant="outline" size="sm" onClick={purge} disabled={(q.data?.length ?? 0) === 0}>
          <Trash2 className="size-4" aria-hidden />
          {t("purge")}
        </Button>
      </div>
      <QueryState
        bare
        loading={q.isPending}
        error={q.isError}
        empty={q.data?.length === 0}
        emptyState={<p className="py-6 text-center text-sm text-muted-foreground">{t("empty")}</p>}
        onRetry={() => void q.refetch()}
      >
        <ul className="divide-y divide-border">
          {q.data?.map((txn) => (
            <li key={txn.id} className="flex min-h-14 flex-wrap items-center gap-3 py-2">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{txn.description}</div>
                <div className="text-xs text-muted-foreground">
                  {date(txn.date)} · {t("deletedAt")} {date(txn.deletedAt)}
                </div>
              </div>
              <span className="text-sm font-medium tabular-nums">
                {shekels(txn.chargedAmount, locale)}
              </span>
              <Button variant="outline" size="sm" onClick={() => restore(txn.id)}>
                <RotateCcw className="size-4" aria-hidden />
                {t("restore")}
              </Button>
            </li>
          ))}
        </ul>
      </QueryState>
    </SettingCard>
  );
}
