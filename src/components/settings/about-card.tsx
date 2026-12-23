"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { PlayCircle } from "lucide-react";
import { markProfileChosen } from "@/components/layout/workspace-switcher";
import { startDemo, useDemoState } from "@/lib/demo";
import { Button } from "@/components/ui/button";
import { SettingCard, SettingList, SettingRow } from "@/components/settings/section-shell";
import { fetchJSON } from "@/lib/api";

/** The launcher's own update, when there is one, and the door to the demo. */
export function AboutCard() {
  const t = useTranslations("settings.about");
  const router = useRouter();
  const qc = useQueryClient();
  const demoState = useDemoState();
  const demo = useMutation({
    mutationFn: () => startDemo(),
    onSuccess: () => {
      markProfileChosen();
      void qc.invalidateQueries();
      router.push("/");
      router.refresh();
    },
  });
  const health = useQuery({
    queryKey: ["health", "about"],
    queryFn: () => fetchJSON<{ version: string }>("/api/health"),
    staleTime: Infinity,
  });
  const update = useQuery({
    queryKey: ["update", "about"],
    queryFn: () =>
      fetchJSON<{
        update: unknown;
        enabled: boolean;
        launcher?: {
          phase: "idle" | "checking" | "downloading" | "ready" | "error";
          version: string | null;
          available: string | null;
          progress: number | null;
          restartRequired: boolean;
        } | null;
      }>("/api/update", {
        headers: { "Cache-Control": "no-store" },
      }),
    retry: false,
  });
  const current = health.data?.version ?? null;
  const launcher = update.data?.launcher ?? null;
  const launcherHint = !launcher
    ? null
    : launcher.restartRequired || launcher.phase === "ready"
      ? t("launcherRestart")
      : launcher.phase === "downloading"
        ? `${t("launcherDownloading")}${
            launcher.progress != null ? ` ${Math.round(launcher.progress * 100)}%` : ""
          }`
        : launcher.phase === "checking"
          ? t("launcherChecking")
          : launcher.phase === "error"
            ? t("launcherError")
            : t("launcherIdle");

  const canOpenDemo = demoState.data?.available && !demoState.data.active;
  if (!launcher && !canOpenDemo) return null;

  return (
    <SettingCard>
      <SettingList>
        {launcher && (
          <SettingRow label={t("launcherUpdate")} hint={launcherHint ?? t("launcherIdle")}>
            {launcher.available ? (
              <bdi dir="ltr" className="text-sm font-medium tabular-nums">
                v{launcher.available.replace(/^v/, "")}
              </bdi>
            ) : (
              <span className="text-sm text-muted-foreground">
                {launcher.phase === "downloading" && launcher.progress != null
                  ? `${Math.round(launcher.progress * 100)}%`
                  : current
                    ? `v${current.replace(/^v/, "")}`
                    : "—"}
              </span>
            )}
          </SettingRow>
        )}
        {canOpenDemo && (
          <SettingRow label={t("demo")} hint={t("demoHint")}>
            <Button
              variant="outline"
              size="sm"
              onClick={() => demo.mutate()}
              disabled={demo.isPending}
            >
              <PlayCircle className="size-4" aria-hidden />
              {demo.isPending ? t("demoStarting") : t("demoOpen")}
            </Button>
          </SettingRow>
        )}
      </SettingList>
    </SettingCard>
  );
}
