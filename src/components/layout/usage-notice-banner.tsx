"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Activity } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fetchJSON } from "@/lib/api";

interface UsageState {
  enabled: boolean;
  available: boolean;
  noticeSeen: boolean;
}

/** The one-time notice before the first heartbeat; the app count is on by default. */
export function UsageNoticeBanner() {
  const t = useTranslations("settings.privacy");
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["usage"],
    queryFn: () => fetchJSON<UsageState>("/api/usage"),
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
  const patch = useMutation({
    mutationFn: (body: { enabled?: boolean; seen?: boolean }) =>
      fetchJSON<UsageState>("/api/usage", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["usage"] }),
  });

  const data = q.data;
  if (!data?.available || data.noticeSeen) return null;

  const turnOff = () => patch.mutate({ enabled: false, seen: true });
  const continueOn = () =>
    patch.mutate(
      { seen: true },
      {
        // The first heartbeat happens immediately after the notice, not on a later mount.
        onSuccess: () => void fetchJSON("/api/usage/ping", { method: "POST" }).catch(() => {}),
      },
    );

  return (
    <div
      role="status"
      data-testid="usage-notice-banner"
      className="flex flex-wrap items-start gap-x-3 gap-y-2 border-b bg-primary/10 px-4 py-3 text-footnote md:px-6"
    >
      <Activity className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
      <span className="font-semibold">{t("usageNoticeTitle")}</span>
      <span className="min-w-0 flex-1 text-muted-foreground">{t("usageNoticeBody")}</span>
      <Button type="button" variant="ghost" size="sm" disabled={patch.isPending} onClick={turnOff}>
        {t("usageNoticeTurnOff")}
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={patch.isPending}
        onClick={continueOn}
      >
        {t("usageNoticeContinue")}
      </Button>
    </div>
  );
}
