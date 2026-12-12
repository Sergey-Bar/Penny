"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { getHouseholdShares, getSettings, setHouseholdShare } from "@/lib/api";

const LABELS = {
  shared: "shared",
  totals: "totals",
  private: "private",
} as const;

/**
 * Per-account sharing for one household: share fully, show only the total, or keep it private.
 * The server filters another member's private accounts out of the transaction and summary rows.
 */
export function AccountSharesCard() {
  const t = useTranslations("householdHub.shares");
  const qc = useQueryClient();
  const shares = useQuery({ queryKey: ["household-shares"], queryFn: getHouseholdShares });
  const settings = useQuery({ queryKey: ["settings"], queryFn: getSettings });
  const members = settings.data?.household?.members ?? [];
  const update = useMutation({
    mutationFn: (body: {
      accountId: number;
      visibility: "private" | "totals" | "shared";
      ownerMemberId?: string | null;
    }) => setHouseholdShare(body),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["household-shares"] });
      toast.success(t("saved"));
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const accounts = shares.data?.accounts ?? [];
  const bulk = useMutation({
    mutationFn: async (visibility: "private" | "totals" | "shared") => {
      await Promise.all(
        accounts.map((account) =>
          setHouseholdShare({
            accountId: account.id,
            visibility,
            ownerMemberId: account.ownerMemberId,
          }),
        ),
      );
    },
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["household-shares"] });
      toast.success(t("saved"));
    },
    onError: (error: Error) => toast.error(error.message),
  });
  if (shares.isPending) {
    return (
      <div className="h-32 animate-pulse rounded-2xl bg-muted" role="status" aria-busy="true">
        <span className="sr-only">{t("loading")}</span>
      </div>
    );
  }

  return (
    <section className="rounded-2xl border border-border bg-card p-4 sm:p-5">
      <h2 className="font-semibold text-strong">{t("title")}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{t("hint")}</p>
      {accounts.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {(["shared", "totals", "private"] as const).map((visibility) => (
            <Button
              key={visibility}
              type="button"
              variant="outline"
              size="sm"
              disabled={bulk.isPending}
              onClick={() => bulk.mutate(visibility)}
            >
              {t(`shareAll_${visibility}`)}
            </Button>
          ))}
        </div>
      )}
      <ul className="mt-3 divide-y divide-border/60">
        {accounts.map((account) => (
          <li
            key={account.id}
            className="grid gap-2 py-3 sm:grid-cols-[1fr_10rem_10rem] sm:items-center"
          >
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">{account.label}</span>
              <span className="block text-caption text-muted-foreground">
                {account.kind} · {account.currency}
              </span>
            </span>
            <label className="text-caption text-muted-foreground">
              {t("visibility")}
              <select
                className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                value={account.visibility}
                onChange={(event) =>
                  update.mutate({
                    accountId: account.id,
                    visibility: event.target.value as "private" | "totals" | "shared",
                    ownerMemberId: account.ownerMemberId,
                  })
                }
              >
                {Object.keys(LABELS).map((value) => (
                  <option key={value} value={value}>
                    {t(`visibility_${value}`)}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-caption text-muted-foreground">
              {t("owner")}
              <select
                className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                value={account.ownerMemberId ?? ""}
                onChange={(event) =>
                  update.mutate({
                    accountId: account.id,
                    visibility: account.visibility,
                    ownerMemberId: event.target.value || null,
                  })
                }
              >
                <option value="">{t("ownerNone")}</option>
                {members.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name}
                  </option>
                ))}
              </select>
            </label>
          </li>
        ))}
      </ul>
      {accounts.length === 0 && <p className="mt-2 text-sm text-muted-foreground">{t("empty")}</p>}
      <p className="mt-2 text-caption text-muted-foreground">{t("ownerHint")}</p>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="mt-2 px-0"
        onClick={() => void qc.invalidateQueries({ queryKey: ["household-shares"] })}
      >
        {t("refresh")}
      </Button>
    </section>
  );
}
