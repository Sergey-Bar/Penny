"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SettingCard } from "@/components/settings/section-shell";
import { fetchJSON } from "@/lib/api";

interface DeadJob {
  id: number;
  type: string;
  workspaceId: number | null;
  attempts: number;
  lastErrorCode: string | null;
  updatedAt: string;
}

interface OpsStatus {
  queue?: { dead?: DeadJob[] };
}

async function fetchOpsStatus(): Promise<OpsStatus> {
  return fetchJSON<OpsStatus>("/api/ops/status");
}

/** API-09: the dead-letter list with a retry action, visible only to an ops admin. */
export function DeadLetterCard() {
  const t = useTranslations("settings.syncLogs");
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["ops-status"],
    queryFn: fetchOpsStatus,
    retry: false,
    staleTime: 15_000,
  });
  const retry = useMutation({
    mutationFn: (id: number) =>
      fetchJSON<{ success: boolean }>(`/api/ops/jobs/${id}/retry`, { method: "POST" }),
    onSuccess: () => {
      toast.success(t("deadRetryQueued"));
      void queryClient.invalidateQueries({ queryKey: ["ops-status"] });
    },
    onError: () => toast.error(t("deadRetryFailed")),
  });

  if (query.isError) return null;
  const dead = query.data?.queue?.dead ?? [];
  if (query.isLoading || dead.length === 0) return null;

  return (
    <SettingCard title={t("deadTitle")} description={t("deadDescription")}>
      <ul className="space-y-2">
        {dead.map((job) => (
          <li
            key={job.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-background/60 p-3"
          >
            <div className="min-w-0">
              <p className="text-sm font-medium">{job.type}</p>
              <p className="text-footnote text-muted-foreground">
                #{job.id} · {t("deadAttempts", { count: job.attempts })}
                {job.lastErrorCode ? ` · ${job.lastErrorCode}` : ""}
              </p>
            </div>
            <Button
              size="sm"
              variant="outline"
              disabled={retry.isPending}
              onClick={() => retry.mutate(job.id)}
            >
              <RotateCcw aria-hidden />
              {t("deadRetry")}
            </Button>
          </li>
        ))}
      </ul>
    </SettingCard>
  );
}
