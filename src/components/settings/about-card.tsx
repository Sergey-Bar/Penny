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
          error: string | null;
          restartRequired: boolean;
        } | null;
      }>("/api/update", {
        headers: { "Cache-Control": "no-store" },
      }),
    retry: false,
  });
  const launcherAction = useMutation({
    mutationFn: async (action: "check" | "restart") => {
      const result = await fetchJSON<{ ok: boolean }>("/api/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (!result.ok) throw new Error("launcher unavailable");
      return action;
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: ["update", "about"] }),
  });
  const current = health.data?.version ?? null;
  const launcher = update.data?.launcher ?? null;
  const launcherHint = !launcher
    ? null
    : launcher.phase === "error" && launcher.error
      ? `${t("launcherError")}: ${launcher.error}`
      : launcher.restartRequired || launcher.phase === "ready"
        ? t("launcherRestart")
        : launcher.phase === "downloading"
          ? `${t("launcherDownloading")}${
              launcher.progress != null ? ` ${Math.round(launcher.progress * 100)}%` : ""
            }`
          : launcher.phase === "checking"
            ? t("launcherChecking")
            : t("launcherIdle");

  const canOpenDemo = demoState.data?.available && !demoState.data.active;
  if (!launcher && !canOpenDemo) return null;

  return (
    <SettingCard>
      <SettingList>
        {launcher && (
          <SettingRow label={t("launcherUpdate")} hint={launcherHint ?? t("launcherIdle")}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-muted-foreground">
                {t("launcherCurrent")}{" "}
                <bdi dir="ltr" className="font-medium tabular-nums">
                  {current ? `v${current.replace(/^v/, "")}` : "—"}
                </bdi>
              </span>
              {launcher.available ? (
                <bdi dir="ltr" className="text-sm font-medium tabular-nums">
                  → v{launcher.available.replace(/^v/, "")}
                </bdi>
              ) : null}
              <Button
                variant="outline"
                size="sm"
                onClick={() => launcherAction.mutate("check")}
                disabled={
                  launcherAction.isPending ||
                  launcher.phase === "checking" ||
                  launcher.phase === "downloading"
                }
              >
                {t("launcherCheckNow")}
              </Button>
              {(launcher.restartRequired || launcher.phase === "ready") && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => launcherAction.mutate("restart")}
                  disabled={launcherAction.isPending}
                >
                  {t("launcherRestartNow")}
                </Button>
              )}
            </div>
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
