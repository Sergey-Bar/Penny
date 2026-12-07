"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Check, Shield, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SettingCard } from "@/components/settings/section-shell";
import { fetchJSON, getSettings, listWorkspaces, updateSettings } from "@/lib/api";
import { useActiveWorkspaceId } from "@/lib/workspace-store";
import {
  DEFAULT_RISK_PROFILE,
  RECOMMENDED_VERSION,
  RISK_PROFILES,
  type RiskProfile,
} from "@/lib/recommended-setup";

interface ApplyResult {
  success: boolean;
  version: number;
}

/** One-time offer for existing households: the same professional preset onboarding applies. */
export function RecommendedSetupCard() {
  const t = useTranslations("settings.recommended");
  const qc = useQueryClient();
  const activeWorkspaceId = useActiveWorkspaceId();
  const settings = useQuery({ queryKey: ["settings"], queryFn: getSettings });
  const workspaces = useQuery({ queryKey: ["workspaces"], queryFn: listWorkspaces });
  const [risk, setRisk] = useState<RiskProfile>(DEFAULT_RISK_PROFILE);

  const current = workspaces.data?.find((w) => w.id === activeWorkspaceId);
  const isDemo = current?.isDemo === true;
  const version = settings.data?.recommendedSetupVersion ?? 0;

  const apply = useMutation({
    mutationFn: () =>
      fetchJSON<ApplyResult>("/api/setup/recommended", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ riskProfile: risk }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["settings"] });
      void qc.invalidateQueries({ queryKey: ["plan"] });
      toast.success(t("applied"));
    },
    onError: (error) => toast.error(error instanceof Error ? error.message : t("failed")),
  });

  const keep = useMutation({
    mutationFn: () => updateSettings({ recommendedSetupVersion: RECOMMENDED_VERSION }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["settings"] });
      toast.success(t("kept"));
    },
    onError: () => toast.error(t("failed")),
  });

  if (settings.isLoading || workspaces.isLoading) return null;
  if (isDemo || version >= RECOMMENDED_VERSION) return null;

  return (
    <SettingCard
      title={t("title")}
      description={t("description")}
      aside={<StatusBadge label={t("badge")} />}
    >
      <div className="rounded-2xl border border-border bg-background/60 p-4">
        <p className="text-sm font-medium">{t("riskTitle")}</p>
        <div
          className="mt-3 grid gap-2 sm:grid-cols-3"
          role="radiogroup"
          aria-label={t("riskTitle")}
        >
          {RISK_PROFILES.map((profile) => {
            const selected = profile === risk;
            return (
              <button
                key={profile}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setRisk(profile)}
                className={`relative flex min-h-11 flex-col items-start gap-1 rounded-2xl border p-3 text-start transition-colors focus-visible:outline-2 focus-visible:outline-ring ${
                  selected ? "border-primary bg-primary/10" : "border-border bg-card hover:bg-hover"
                }`}
              >
                <span className="flex w-full items-center justify-between gap-2 text-sm font-semibold">
                  {t(`risk_${profile}`)}
                  {selected && <Check className="size-4 text-primary" aria-hidden />}
                </span>
                <span className="text-footnote text-muted-foreground">
                  {t(`risk_${profile}_hint`)}
                </span>
              </button>
            );
          })}
        </div>
        <ul className="mt-4 space-y-1.5 text-footnote text-muted-foreground">
          {["allocation", "emergency", "retirement", "month", "sync", "reminders"].map((item) => (
            <li key={item} className="flex items-start gap-2">
              <Sparkles className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
              {t(`change_${item}`)}
            </li>
          ))}
        </ul>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={() => apply.mutate()} disabled={apply.isPending || keep.isPending}>
            <Shield aria-hidden />
            {apply.isPending ? t("applying") : t("apply")}
          </Button>
          <Button
            variant="ghost"
            onClick={() => keep.mutate()}
            disabled={apply.isPending || keep.isPending}
          >
            {t("keep")}
          </Button>
        </div>
      </div>
    </SettingCard>
  );
}

function StatusBadge({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center rounded-full bg-primary/12 px-2.5 py-0.5 text-xs font-medium text-primary ring-1 ring-primary/20 ring-inset">
      {label}
    </span>
  );
}
