"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { ExternalLink, RefreshCw, Rocket } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  SectionShell,
  SettingCard,
  SettingList,
  SettingRow,
} from "@/components/settings/section-shell";
import { fetchJSON } from "@/lib/api";
import { parseUpdateOffer } from "@/lib/update";

const CHANGELOG_URL = "https://github.com/Sergey-Bar/Penny/blob/main/CHANGELOG.md";

/** The one place that answers: which version is running, which one is latest, and how to upgrade. */
export default function ReleasesSettingsPage() {
  const t = useTranslations("settings.releases");
  const qc = useQueryClient();
  const health = useQuery({
    queryKey: ["health", "releases"],
    queryFn: () => fetchJSON<{ version: string }>("/api/health"),
    staleTime: Infinity,
  });
  const update = useQuery({
    queryKey: ["update", "releases"],
    queryFn: () =>
      fetchJSON<{ update: unknown; enabled: boolean; channel?: "stable" | "beta" }>("/api/update", {
        headers: { "Cache-Control": "no-store" },
      }),
    retry: false,
  });
  const saveChannel = useMutation({
    mutationFn: (channel: "stable" | "beta") =>
      fetchJSON<{ enabled: boolean; channel: "stable" | "beta" }>("/api/update", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["update"] });
      void update.refetch();
    },
  });

  const offer = parseUpdateOffer(update.data?.update);
  const enabled = update.data?.enabled ?? true;
  const channel = update.data?.channel ?? "stable";
  const current = health.data?.version ?? offer?.current ?? null;
  const status = update.isPending
    ? t("checking")
    : update.isError
      ? t("checkFailed")
      : !enabled
        ? t("disabled")
        : offer
          ? t("available")
          : t("upToDate");

  return (
    <SectionShell title={t("title")} description={t("description")} icon={<Rocket aria-hidden />}>
      <SettingCard title={t("installed")}>
        <SettingList>
          <SettingRow label={t("installed")} hint={t("readOnlyNote")}>
            <bdi dir="ltr" className="text-sm font-medium tabular-nums">
              {current ? `v${current.replace(/^v/, "")}` : t("unknown")}
            </bdi>
          </SettingRow>
          <SettingRow label={t("latest")}>
            {offer ? (
              <Link
                href={offer.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring"
              >
                <bdi dir="ltr">v{offer.latest.replace(/^v/, "")}</bdi>
                <ExternalLink className="size-4" aria-hidden />
              </Link>
            ) : (
              <span className="text-sm text-muted-foreground">{t("unknown")}</span>
            )}
          </SettingRow>
          <SettingRow label={t("status")}>
            <span className="text-sm text-muted-foreground">{status}</span>
          </SettingRow>
        </SettingList>
        <div className="mt-3 flex justify-end">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void update.refetch()}
            disabled={update.isFetching}
          >
            <RefreshCw
              className={update.isFetching ? "size-4 animate-spin" : "size-4"}
              aria-hidden
            />
            {t("checkNow")}
          </Button>
        </div>
      </SettingCard>

      <SettingCard title={t("whatsNew")} description={t("whatsNewHint")}>
        <Link
          href={offer?.url ?? CHANGELOG_URL}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border px-3 text-sm font-medium text-primary hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
        >
          <ExternalLink className="size-4" aria-hidden />
          {t("openRelease")}
        </Link>
      </SettingCard>

      <SettingCard title={t("channel")} description={t("channelHint")}>
        <div
          role="group"
          aria-label={t("channel")}
          className="inline-flex rounded-full border border-border p-1"
        >
          {(["stable", "beta"] as const).map((value) => (
            <Button
              key={value}
              variant="ghost"
              size="sm"
              aria-pressed={channel === value}
              disabled={saveChannel.isPending || update.isPending}
              onClick={() => saveChannel.mutate(value)}
            >
              {t(value)}
            </Button>
          ))}
        </div>
      </SettingCard>

      <SettingCard title={t("upgrade")}>
        <SettingList>
          <SettingRow label={t("desktop")} />
          <SettingRow label={t("docker")} />
          <SettingRow label={t("source")} />
        </SettingList>
      </SettingCard>

      <SettingCard title={t("before")}>
        <p className="text-sm leading-6 text-muted-foreground">{t("beforeHint")}</p>
      </SettingCard>
    </SectionShell>
  );
}
