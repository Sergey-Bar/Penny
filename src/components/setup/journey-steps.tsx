"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { ArrowUpRight, CheckCircle2, Cloud, DatabaseBackup, Lock, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Back, Forward } from "@/components/ui/dir-chevron";
import { getLockStatus } from "@/components/settings/app-lock-card";
import { listIntegrations } from "@/lib/api";

const title = "font-semibold text-4xl leading-[1.08] tracking-tight text-balance";

function Footer({ onBack, onComplete }: { onBack: () => void; onComplete: () => void }) {
  const t = useTranslations("onboarding");
  return (
    <footer className="flex items-center justify-between gap-3 pt-2">
      <Button variant="outline" size="lg" onClick={onBack}>
        <Back /> {t("back")}
      </Button>
      <Button size="lg" onClick={onComplete}>
        {t("next")} <Forward />
      </Button>
    </footer>
  );
}

function Shell({
  eyebrow,
  heading,
  body,
  children,
}: {
  eyebrow: string;
  heading: string;
  body: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-[560px] space-y-6">
      <header className="space-y-2">
        <div className="text-xs font-bold uppercase tracking-[0.18em] text-muted-foreground">
          {eyebrow}
        </div>
        <h1 className={title}>{heading}</h1>
        <p className="text-sm text-muted-foreground">{body}</p>
      </header>
      {children}
    </div>
  );
}

/** What actually arrived from the source that was just connected; never fabricate progress. */
export function ReviewStep({ onComplete, onBack }: { onComplete: () => void; onBack: () => void }) {
  const t = useTranslations("onboarding");
  const integrations = useQuery({ queryKey: ["integrations"], queryFn: listIntegrations });
  const count = integrations.data?.length ?? 0;
  const loading = integrations.isPending;
  return (
    <Shell eyebrow={t("stepReview")} heading={t("reviewTitle")} body={t("reviewBody")}>
      <div className="rounded-2xl border border-border bg-card p-5">
        <p className="text-sm font-medium">
          {integrations.isError
            ? t("reviewError")
            : loading
              ? t("reviewLoading")
              : count > 0
                ? t("reviewConnected", { count })
                : t("reviewEmpty")}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {integrations.isError
            ? t("reviewErrorHint")
            : loading
              ? t("reviewLoadingHint")
              : count > 0
                ? t("reviewConnectedHint")
                : t("reviewEmptyHint")}
        </p>
        {integrations.isError && (
          <Button
            variant="outline"
            size="sm"
            className="mt-2"
            onClick={() => void integrations.refetch()}
          >
            {t("retry")}
          </Button>
        )}
        <Link
          href="/settings/connections"
          className="mt-3 inline-flex min-h-10 items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          {t("reviewOpen")} <ArrowUpRight className="size-4" aria-hidden />
        </Link>
      </div>
      <Footer onBack={onBack} onComplete={onComplete} />
    </Shell>
  );
}

export function LockStep({ onComplete, onBack }: { onComplete: () => void; onBack: () => void }) {
  const t = useTranslations("onboarding");
  const lock = useQuery({ queryKey: ["lock"], queryFn: getLockStatus });
  return (
    <Shell eyebrow={t("stepLock")} heading={t("lockTitle")} body={t("lockBody")}>
      <div className="flex items-start gap-3 rounded-2xl border border-border bg-card p-5">
        <Lock className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
        <div className="min-w-0">
          <p className="text-sm font-medium">
            {lock.isError
              ? t("lockError")
              : lock.isPending
                ? t("lockLoading")
                : lock.data?.enabled
                  ? t("lockOn")
                  : t("lockOff")}
          </p>
          {lock.isError && (
            <Button
              variant="outline"
              size="sm"
              className="mt-2"
              onClick={() => void lock.refetch()}
            >
              {t("retry")}
            </Button>
          )}
          <Link
            href="/settings/privacy"
            className="mt-2 inline-flex min-h-10 items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            {t("lockOpen")} <ArrowUpRight className="size-4" aria-hidden />
          </Link>
        </div>
      </div>
      <p className="text-footnote text-muted-foreground">{t("lockSkipHint")}</p>
      <Footer onBack={onBack} onComplete={onComplete} />
    </Shell>
  );
}

export function BackupStep({ onComplete, onBack }: { onComplete: () => void; onBack: () => void }) {
  const t = useTranslations("onboarding");
  return (
    <Shell eyebrow={t("stepBackup")} heading={t("backupTitle")} body={t("backupBody")}>
      <div className="flex items-start gap-3 rounded-2xl border border-border bg-card p-5">
        <DatabaseBackup className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
        <div>
          <p className="text-sm font-medium">{t("backupHint")}</p>
          <Link
            href="/settings/data"
            className="mt-2 inline-flex min-h-10 items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            {t("backupOpen")} <ArrowUpRight className="size-4" aria-hidden />
          </Link>
        </div>
      </div>
      <Footer onBack={onBack} onComplete={onComplete} />
    </Shell>
  );
}

export function RemoteStep({ onComplete, onBack }: { onComplete: () => void; onBack: () => void }) {
  const t = useTranslations("onboarding");
  return (
    <Shell eyebrow={t("stepRemote")} heading={t("remoteTitle")} body={t("remoteBody")}>
      <div className="flex items-start gap-3 rounded-2xl border border-border bg-card p-5">
        <Cloud className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
        <div>
          <p className="text-sm font-medium">{t("remoteHint")}</p>
          <Link
            href="/settings/privacy"
            className="mt-2 inline-flex min-h-10 items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            {t("remoteOpen")} <ArrowUpRight className="size-4" aria-hidden />
          </Link>
        </div>
      </div>
      <Footer onBack={onBack} onComplete={onComplete} />
    </Shell>
  );
}

export function InvestmentsStep({
  onComplete,
  onBack,
}: {
  onComplete: () => void;
  onBack: () => void;
}) {
  const t = useTranslations("onboarding");
  return (
    <Shell eyebrow={t("stepInvestments")} heading={t("investTitle")} body={t("investBody")}>
      <div className="flex items-start gap-3 rounded-2xl border border-border bg-card p-5">
        <TrendingUp className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
        <div>
          <p className="text-sm font-medium">{t("investHint")}</p>
          <Link
            href="/settings/connections?tab=add"
            className="mt-2 inline-flex min-h-10 items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            {t("investOpen")} <ArrowUpRight className="size-4" aria-hidden />
          </Link>
        </div>
      </div>
      <p className="flex items-center gap-2 text-footnote text-muted-foreground">
        <CheckCircle2 className="size-4" aria-hidden /> {t("investOptional")}
      </p>
      <Footer onBack={onBack} onComplete={onComplete} />
    </Shell>
  );
}
