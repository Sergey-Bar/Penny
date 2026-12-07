"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { ArrowUpRight, CheckCircle2, Cloud, DatabaseBackup, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Forward } from "@/components/ui/dir-chevron";
import { getLockStatus } from "@/components/settings/app-lock-card";
import { getAutoBackup, type AutoBackupConfig } from "@/lib/api";
import { fetchJSON } from "@/lib/api";

const title = "font-semibold text-4xl leading-[1.08] tracking-tight text-balance";
const eyebrow = "text-xs font-bold uppercase tracking-[0.18em] text-muted-foreground";

interface LanStatus {
  enabled: boolean;
}

/** Protection in one screen: lock, backup and phone access, each with its real status. */
export function ProtectStep({
  onComplete,
  onSkip,
}: {
  onComplete: () => void;
  onSkip?: () => void;
}) {
  const t = useTranslations("onboarding.protect");
  const tOn = useTranslations("onboarding");
  const lock = useQuery({ queryKey: ["lock"], queryFn: getLockStatus });
  const backup = useQuery({ queryKey: ["auto-backup"], queryFn: getAutoBackup });
  const lan = useQuery({
    queryKey: ["lan"],
    queryFn: () => fetchJSON<LanStatus>("/api/lan"),
  });

  const cards = [
    {
      key: "lock",
      Icon: Lock,
      href: "/settings/privacy#lock",
      enabled: lock.data?.enabled,
      pending: lock.isPending,
    },
    {
      key: "backup",
      Icon: DatabaseBackup,
      href: "/settings/data",
      enabled: (backup.data as AutoBackupConfig | undefined)?.enabled,
      pending: backup.isPending,
    },
    {
      key: "remote",
      Icon: Cloud,
      href: "/settings/privacy",
      enabled: lan.data?.enabled,
      pending: lan.isPending,
    },
  ] as const;

  return (
    <div className="mx-auto w-full max-w-[620px] space-y-7">
      <header className="space-y-2">
        <div className={eyebrow}>{tOn("stepProtect")}</div>
        <h1 className={title}>{t("title")}</h1>
        <p className="text-sm leading-6 text-muted-foreground">{t("body")}</p>
      </header>

      <div className="grid gap-3">
        {cards.map(({ key, Icon, href, enabled, pending }) => (
          <Link
            key={key}
            href={href}
            className="group flex items-start gap-4 rounded-2xl border border-border bg-card p-5 transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring"
          >
            <span className="mt-0.5 grid size-11 shrink-0 place-items-center rounded-2xl bg-primary/12 text-primary">
              <Icon className="size-5" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                {t(`card_${key}`)}
                {!pending && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-caption font-medium ${
                      enabled
                        ? "bg-status-on-track/15 text-status-on-track"
                        : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {enabled && <CheckCircle2 className="size-3" aria-hidden />}
                    {enabled ? t("on") : t("off")}
                  </span>
                )}
              </span>
              <span className="mt-1 block text-footnote leading-5 text-muted-foreground">
                {t(`card_${key}_body`)}
              </span>
              <span className="mt-2 inline-flex items-center gap-1 text-footnote font-medium text-primary">
                {t("openSettings")} <ArrowUpRight className="size-3.5" aria-hidden />
              </span>
            </span>
          </Link>
        ))}
      </div>

      <p className="rounded-2xl bg-muted/60 px-4 py-3 text-footnote leading-5 text-muted-foreground">
        {t("laterNote")}
      </p>

      <footer className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="flex items-center gap-2">
          {onSkip && (
            <Button type="button" variant="ghost" size="lg" onClick={onSkip}>
              {tOn("later")}
            </Button>
          )}
          <Button type="button" size="lg" onClick={onComplete}>
            {tOn("next")} <Forward />
          </Button>
        </div>
      </footer>
    </div>
  );
}
