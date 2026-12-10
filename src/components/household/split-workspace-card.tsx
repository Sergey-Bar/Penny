"use client";

import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  applyWorkspaceSplit,
  getHouseholdShares,
  previewWorkspaceSplit,
  type WorkspaceSplitPreview,
} from "@/lib/api";

/**
 * Separation split: choose the accounts that belong to the person leaving, preview the move, then
 * apply. Applying also removes the other household members and their sessions from this workspace.
 */
export function SplitWorkspaceCard() {
  const t = useTranslations("householdHub.split");
  const shares = useQuery({ queryKey: ["household-shares"], queryFn: getHouseholdShares });
  const [selected, setSelected] = useState<number[]>([]);
  const [name, setName] = useState("");
  const [preview, setPreview] = useState<WorkspaceSplitPreview | null>(null);
  const previewMutation = useMutation({
    mutationFn: () => previewWorkspaceSplit(selected),
    onSuccess: (data) => setPreview(data.preview),
    onError: (error: Error) => toast.error(error.message),
  });
  const applyMutation = useMutation({
    mutationFn: () => applyWorkspaceSplit(selected, name),
    onSuccess: (data) => {
      toast.success(t("done", { name: data.workspaceName }));
      setPreview(null);
      setSelected([]);
      setName("");
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const accounts = shares.data?.accounts ?? [];

  return (
    <section className="rounded-2xl border border-border bg-card p-4 sm:p-5">
      <h2 className="font-semibold text-strong">{t("title")}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{t("hint")}</p>
      <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
        {accounts.map((account) => (
          <li key={account.id}>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={selected.includes(account.id)}
                onChange={(event) =>
                  setSelected((current) =>
                    event.target.checked
                      ? [...current, account.id]
                      : current.filter((id) => id !== account.id),
                  )
                }
              />
              <span className="truncate">
                {account.label} · {account.kind}
              </span>
            </label>
          </li>
        ))}
      </ul>
      {accounts.length === 0 && <p className="mt-2 text-sm text-muted-foreground">{t("empty")}</p>}
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <label className="grid min-w-48 flex-1 gap-1 text-sm">
          {t("newName")}
          <Input
            value={name}
            maxLength={60}
            placeholder={t("newNamePlaceholder")}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <Button
          type="button"
          variant="outline"
          disabled={selected.length === 0 || previewMutation.isPending}
          onClick={() => previewMutation.mutate()}
        >
          {t("preview")}
        </Button>
        <Button
          type="button"
          disabled={!preview || !name.trim() || applyMutation.isPending}
          onClick={() => applyMutation.mutate()}
        >
          {applyMutation.isPending ? t("working") : t("apply")}
        </Button>
      </div>
      {preview && (
        <div className="mt-3 rounded-xl border border-warning/40 bg-warning/10 p-3 text-sm">
          <p>
            {t("previewLine", {
              accounts: preview.accounts.moving,
              transactions: preview.transactions.moving,
              assets: preview.assets.moving,
              goals: preview.goals.moving,
            })}
          </p>
          <p className="mt-1 text-muted-foreground">
            {t("stayLine", {
              accounts: preview.accounts.staying,
              transactions: preview.transactions.staying,
            })}
          </p>
          <p className="mt-1 text-muted-foreground">
            {preview.membersRemoved.length === 0
              ? t("noMembers")
              : t("revokeLine", { names: preview.membersRemoved.map((m) => m.name).join(", ") })}
          </p>
          {preview.warnings.map((warning) => (
            <p key={warning} className="mt-1 text-caption">
              {warning}
            </p>
          ))}
        </div>
      )}
    </section>
  );
}
