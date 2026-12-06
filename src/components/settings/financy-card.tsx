"use client";

import { useTranslations } from "next-intl";
import { BadgeCheck, ExternalLink, Landmark, ShieldCheck } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { BetaBadge, SettingCard } from "@/components/settings/section-shell";
import type { Integration } from "@/lib/types";

/**
 * The supported open-banking path: the household creates the connection in Financy's own UI,
 * and Penny reads it with a client id + secret. No raw XS2A endpoint is involved.
 */
export function FinancyCard({
  connected,
  onConnect,
  onOpen,
}: {
  connected: Integration | null;
  onConnect: () => void;
  onOpen: () => void;
}) {
  const t = useTranslations("settings.financy");
  const tBank = useTranslations("settings.bank");

  if (connected) {
    return (
      <SettingCard
        title={t("connectedTitle")}
        aside={
          <span className="flex items-center gap-2">
            <BadgeCheck className="size-4 text-status-on-track" aria-hidden />
            <BetaBadge label={tBank("beta")} />
          </span>
        }
      >
        <div className="flex flex-wrap items-center gap-3 px-4 pb-4">
          <span className="flex size-9 items-center justify-center rounded-xl bg-primary/12 text-primary">
            <Landmark className="size-4" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{connected.label}</p>
            <p className="text-footnote text-muted-foreground">{t("connectedHint")}</p>
          </div>
          <Button variant="outline" size="sm" onClick={onOpen}>
            {t("manage")}
          </Button>
        </div>
      </SettingCard>
    );
  }

  return (
    <SettingCard title={t("title")} aside={<BetaBadge label={tBank("beta")} />}>
      <div className="space-y-4 px-4 pb-4">
        <p className="text-footnote text-pretty text-muted-foreground">{t("description")}</p>
        <ul className="space-y-2 text-footnote text-muted-foreground">
          {[t("point1"), t("point2"), t("point3")].map((point) => (
            <li key={point} className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
              <span className="text-pretty">{point}</span>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={onConnect}>
            <Landmark className="size-4" aria-hidden />
            {t("connect")}
          </Button>
          <a
            href="https://docs-financy.open-finance.ai/docs/getting-started"
            target="_blank"
            rel="noreferrer"
            className={buttonVariants({ variant: "outline" })}
          >
            <ExternalLink className="size-4" aria-hidden />
            {t("providerSite")}
          </a>
        </div>
      </div>
    </SettingCard>
  );
}
