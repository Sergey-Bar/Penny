"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { toast } from "sonner";
import { Check, Copy, Download, ExternalLink, RefreshCw, Rocket } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  SectionShell,
  SettingCard,
  SettingList,
  SettingRow,
} from "@/components/settings/section-shell";
import { AboutCard } from "@/components/settings/about-card";
import { InstallAppCard } from "@/components/settings/install-app-card";
import { RestartOnboardingCard } from "@/components/settings/restart-onboarding-card";
import { StarBanner } from "@/components/settings/star-banner";
import { fetchJSON } from "@/lib/api";
import { parseUpdateOffer } from "@/lib/update";

const CHANGELOG_URL = "https://github.com/Sergey-Bar/Penny/blob/main/CHANGELOG.md";
const RELEASE_URL = "https://github.com/Sergey-Bar/Penny/releases/latest";
const INSTALL_URL = "https://sergey-bar.github.io/Penny/install.html";
const DOCKER_COMMAND = "docker compose pull && docker compose up -d";
const SOURCE_COMMANDS = "git pull && npm ci && npm run build";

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
          className="inline-flex min-h-11 items-center gap-2 rounded-full bg-muted px-4 text-sm font-medium text-primary hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
        >
          <ExternalLink className="size-4" aria-hidden />
          {t("openRelease")}
        </Link>
      </SettingCard>

      <SettingCard title={t("channel")} description={t("channelHint")}>
        <div
          role="group"
          aria-label={t("channel")}
          className="inline-flex rounded-full bg-muted p-1"
        >
          {(["stable", "beta"] as const).map((value) => (
            <Button
              key={value}
              variant="ghost"
              size="sm"
              aria-pressed={channel === value}
              className={channel === value ? "bg-card shadow-sm hover:bg-card" : undefined}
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
          <SettingRow label={t("desktop")}>
            <Link
              href={RELEASE_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-primary hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
            >
              <Download className="size-4" aria-hidden />
              {t("desktopAction")}
            </Link>
          </SettingRow>
          <SettingRow label={t("docker")}>
            <CopyCommand label={t("copyDocker")} command={DOCKER_COMMAND} />
          </SettingRow>
          <SettingRow label={t("source")}>
            <CopyCommand label={t("copySource")} command={SOURCE_COMMANDS} />
          </SettingRow>
        </SettingList>
        <div className="mt-3">
          <Link
            href={INSTALL_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-10 items-center gap-1.5 text-sm font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-ring"
          >
            <ExternalLink className="size-4" aria-hidden />
            {t("openInstall")}
          </Link>
        </div>
      </SettingCard>

      <SettingCard title={t("before")}>
        <p className="text-sm leading-6 text-muted-foreground">{t("beforeHint")}</p>
      </SettingCard>

      <AboutCard />
      <InstallAppCard />
      <RestartOnboardingCard />
      <StarBanner />
    </SectionShell>
  );
}

function CopyCommand({ label, command }: { label: string; command: string }) {
  const t = useTranslations("settings.releases");
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      toast.success(t("copied"));
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(t("copyFailed"));
    }
  }
  return (
    <span className="flex items-center gap-2">
      <code
        dir="ltr"
        className="hidden max-w-64 truncate rounded-lg bg-muted px-2 py-1 font-mono text-caption text-muted-foreground sm:inline"
      >
        {command}
      </code>
      <Button variant="outline" size="sm" onClick={() => void copy()}>
        {copied ? (
          <Check className="size-4" aria-hidden />
        ) : (
          <Copy className="size-4" aria-hidden />
        )}
        <span className="ms-1.5">{label}</span>
      </Button>
    </span>
  );
}
