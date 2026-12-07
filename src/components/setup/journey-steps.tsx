"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Forward } from "@/components/ui/dir-chevron";
import { listIntegrations } from "@/lib/api";

const title = "font-semibold text-4xl leading-[1.08] tracking-tight text-balance";

function Footer({ onComplete }: { onComplete: () => void }) {
  const t = useTranslations("onboarding");
  return (
    <footer className="flex items-center justify-end gap-3 pt-2">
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
export function ReviewStep({ onComplete }: { onComplete: () => void }) {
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
      <Footer onComplete={onComplete} />
    </Shell>
  );
}
