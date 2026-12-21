"use client";

import { useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { SettingCard, SettingRow, StatusChip } from "@/components/settings/section-shell";
import { InfoTip } from "@/components/ui/info-tip";
import { fetchJSON } from "@/lib/api";

interface UsageState {
  enabled: boolean;
  available: boolean;
  noticeSeen: boolean;
}

/** Settings > Privacy: the pseudonymous usage count, the notice, and a fresh random install ID. */
export function UsageStatsCard({ basePath = "/api/usage" }: { basePath?: string } = {}) {
  const t = useTranslations("settings.privacy");
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["usage", basePath],
    queryFn: () => fetchJSON<UsageState>(basePath),
  });
  const save = useMutation({
    mutationFn: (body: { enabled?: boolean; seen?: boolean; resetId?: boolean }) =>
      fetchJSON<UsageState>(basePath, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["usage", basePath] }),
  });

  // Opening the card is the notice: once it is on screen, the first heartbeat may wait no longer.
  const noticeSeen = q.data?.noticeSeen;
  const seenSent = useRef(false);
  useEffect(() => {
    if (noticeSeen !== false || seenSent.current) return;
    seenSent.current = true;
    save.mutate({ seen: true });
  }, [noticeSeen, save]);

  const available = q.data?.available ?? false;
  const on = available && (q.data?.enabled ?? false);
  const status = available ? (on ? t("statusOn") : t("statusOff")) : t("usageStatsUnavailable");

  return (
    <SettingCard
      title={t("usageStatsTitle")}
      description={t("usageStatsDescription")}
      aside={<StatusChip on={on} label={status} />}
    >
      <SettingRow
        label={t("usageStatsLabel")}
        htmlFor="usage-stats"
        hint={available ? undefined : t("usageStatsUnavailable")}
      >
        <div className="flex items-center gap-1">
          <InfoTip text={t("usageStatsDetails")} />
          <Switch
            id="usage-stats"
            checked={on}
            disabled={q.isLoading || !available || save.isPending}
            onCheckedChange={(enabled) => save.mutate({ enabled })}
          />
        </div>
      </SettingRow>
      {available && (
        <SettingRow label={t("usageResetLabel")} hint={t("usageResetHint")}>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={save.isPending}
            onClick={() => save.mutate({ resetId: true })}
          >
            {t("usageResetLabel")}
          </Button>
        </SettingRow>
      )}
    </SettingCard>
  );
}
