"use client";

import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { motion } from "framer-motion";
import { ArrowUpLeft, Check, ShieldCheck } from "lucide-react";
import { getSettings, getAutoBackup, listIntegrations } from "@/lib/api";
import { getLockStatus } from "@/components/settings/app-lock-card";
import { translateProviderName } from "@/lib/i18n-data";
import { BANK_PROVIDERS } from "@/lib/types";
import { RECOMMENDED_VERSION } from "@/lib/recommended-setup";
import { ProviderBadge } from "./provider-badge";

interface CompleteStepProps {
  onFinish: () => void;
}

/** The honest end of setup: what is actually configured, then one way into the dashboard. */
export function CompleteStep({ onFinish }: CompleteStepProps) {
  const t = useTranslations("setup");
  const tBanks = useTranslations("banks");
  const integrations = useQuery({ queryKey: ["integrations"], queryFn: listIntegrations });
  const settings = useQuery({ queryKey: ["settings"], queryFn: getSettings });
  const lock = useQuery({ queryKey: ["lock"], queryFn: getLockStatus });
  const backup = useQuery({ queryKey: ["auto-backup"], queryFn: getAutoBackup });

  const household = settings.data?.household;
  const members = household?.members.length ?? 0;
  const recommendationApplied =
    (settings.data?.recommendedSetupVersion ?? 0) >= RECOMMENDED_VERSION;
  const protectedNow = !!lock.data?.enabled || !!backup.data?.enabled;
  const sources = integrations.data ?? [];

  const householdValue =
    members > 0
      ? t("completeHouseholdValue", {
          count: members,
          status: household?.relationshipStatus
            ? t(`relationship_${household.relationshipStatus}`)
            : t("completeNotSet"),
        })
      : t("completeNotSet");

  const rows = [
    {
      id: "household",
      label: t("completeHousehold"),
      value: householdValue,
      done: members > 0,
    },
    {
      id: "connections",
      label: t("completeConnections", { count: sources.length }),
      value:
        sources.length > 0
          ? t("completeSources", { count: sources.length })
          : t("completeNoSources"),
      done: sources.length > 0,
    },
    {
      id: "recommended",
      label: t("completeRecommended"),
      value: recommendationApplied ? t("completeRecommendedValue") : t("completeOptional"),
      done: recommendationApplied,
    },
    {
      id: "protection",
      label: t("completeProtection"),
      value: protectedNow ? t("completeProtectionValue") : t("completeOptional"),
      done: protectedNow,
    },
  ];

  return (
    <div className="mx-auto w-full max-w-[560px] space-y-7 text-center">
      <motion.div
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", damping: 14, stiffness: 160, delay: 0.05 }}
        className="mx-auto flex size-24 items-center justify-center rounded-full bg-primary/15 ring-1 ring-primary/20 ring-inset"
      >
        <ShieldCheck className="size-10 text-primary" aria-hidden />
      </motion.div>

      <div>
        <div className="text-xs font-bold uppercase tracking-[0.16em] text-muted-foreground">
          {t("completeStep")}
        </div>
        <motion.h1
          initial={{ y: 8, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.12 }}
          className="mt-2 text-4xl leading-tight font-semibold tracking-tight"
        >
          {t("completeTitle")}
        </motion.h1>
        <motion.p
          initial={{ y: 8, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.18 }}
          className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground"
        >
          {t("completeDescription")}
        </motion.p>
      </div>

      <motion.div
        initial={{ y: 12, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.24 }}
        className="overflow-hidden rounded-2xl border border-border bg-card text-start"
      >
        <div className="border-b border-border px-5 py-3 text-xs font-bold uppercase tracking-[0.12em] text-muted-foreground">
          {t("completeSummary")}
        </div>
        {rows.map((row) => (
          <div
            key={row.id}
            className="flex items-start gap-3 border-b border-border/60 px-5 py-3.5 last:border-b-0"
          >
            <span
              aria-hidden
              className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full ${
                row.done ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
              }`}
            >
              {row.done ? <Check className="size-3.5" /> : <span className="text-xs">–</span>}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">{row.label}</span>
              <span className="mt-0.5 block text-footnote text-muted-foreground">{row.value}</span>
            </span>
          </div>
        ))}
        {sources.length > 0 && (
          <div className="flex flex-wrap gap-1.5 px-5 py-3.5">
            {sources.map((integration) => {
              const info = BANK_PROVIDERS.find((bank) => bank.id === integration.provider);
              if (!info) return null;
              const name = translateProviderName(info.id, info.name, tBanks);
              return (
                <span
                  key={integration.id}
                  className="inline-flex items-center gap-1.5 rounded-full bg-muted py-0.5 ps-0.5 pe-2.5 text-xs"
                >
                  <ProviderBadge
                    color={info.color}
                    name={name}
                    domain={info.domain}
                    size={20}
                    radius={6}
                  />
                  <span className="font-medium">{name}</span>
                </span>
              );
            })}
          </div>
        )}
      </motion.div>

      <div className="flex justify-center">
        <button
          type="button"
          onClick={onFinish}
          className="inline-flex min-h-12 items-center gap-2 rounded-full bg-primary px-7 text-sm font-semibold text-primary-foreground transition-colors hover:bg-brand-hover focus-visible:outline-2 focus-visible:outline-ring"
        >
          {t("completeFinish")}
          <ArrowUpLeft className="size-4 rtl:rotate-90" aria-hidden />
        </button>
      </div>
    </div>
  );
}
