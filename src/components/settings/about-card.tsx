"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { PlayCircle, RefreshCw, Sparkles } from "lucide-react";
import { Forward } from "@/components/ui/dir-chevron";
import { markProfileChosen } from "@/components/layout/workspace-switcher";
import { startDemo, useDemoState } from "@/lib/demo";
import { Button } from "@/components/ui/button";
import { SettingCard, SettingList, SettingRow } from "@/components/settings/section-shell";
import { fetchJSON } from "@/lib/api";
import { parseUpdateOffer } from "@/lib/update";

/** Settings > General: the truth about the running build and the latest release. */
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
      fetchJSON<{ update: unknown; enabled: boolean }>("/api/update", {
        headers: { "Cache-Control": "no-store" },
      }),
    retry: false,
  });
  const release = parseUpdateOffer(update.data?.update);
  const enabled = update.data?.enabled ?? true;
  const current = health.data?.version ?? release?.current ?? null;

  return (
    <SettingCard title={t("title")} description={t("description")}>
      <SettingList>
        <SettingRow label={t("currentVersion")} hint={current ?? t("unknown")}>
          <span className="text-sm font-medium tabular-nums" dir="ltr">
            {current ? `v${current.replace(/^v/, "")}` : "—"}
          </span>
        </SettingRow>
        <SettingRow
          label={t("latestRelease")}
          hint={release ? t("newerAvailable") : enabled ? t("upToDate") : t("updatesDisabled")}
        >
          {release ? (
            <a
              href={release.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring"
            >
              <Sparkles className="size-4" aria-hidden />
              <bdi dir="ltr">v{release.latest.replace(/^v/, "")}</bdi>
            </a>
          ) : (
            <span className="text-sm text-muted-foreground">
              {update.isPending
                ? t("checking")
                : update.isError
                  ? t("checkFailed")
                  : enabled
                    ? t("upToDate")
                    : t("updatesDisabled")}
            </span>
          )}
        </SettingRow>
        <SettingRow label={t("releaseCenter")} hint={t("releaseCenterHint")}>
          <Link
            href="/settings/releases"
            className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring"
          >
            {t("openReleases")}
            <Forward />
          </Link>
        </SettingRow>
      </SettingList>
      {demoState.data?.available && !demoState.data.active && (
        <SettingList>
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
        </SettingList>
      )}
      <div className="mt-3 flex justify-end">
        <Button
          variant="outline"
          size="sm"
          onClick={() => void update.refetch()}
          disabled={update.isFetching}
        >
          <RefreshCw className={update.isFetching ? "size-4 animate-spin" : "size-4"} aria-hidden />
          {t("checkNow")}
        </Button>
      </div>
    </SettingCard>
  );
}
