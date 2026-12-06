"use client";

import { motion } from "framer-motion";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { IconButton } from "@/components/ui/icon-button";
import { listIntegrations, getSettings } from "@/lib/api";
import { BANK_PROVIDERS } from "@/lib/types";
import { ProviderBadge } from "./provider-badge";
import { translateProviderName } from "@/lib/i18n-data";

interface CompleteStepProps {
  onFinish: () => void;
}

export function CompleteStep({ onFinish }: CompleteStepProps) {
  const t = useTranslations("setup");
  const tBanks = useTranslations("banks");
  const { data: integrations = [] } = useQuery({
    queryKey: ["integrations"],
    queryFn: listIntegrations,
  });
  const { data: settings } = useQuery({
    queryKey: ["settings"],
    queryFn: getSettings,
  });

  const aiLabel =
    settings?.aiProvider === "claude"
      ? t("aiSummaryClaude")
      : settings?.aiProvider === "ollama"
        ? t("aiSummaryOllama", {
            model: settings?.ollamaModel ?? t("aiSummaryOllamaFallback"),
          })
        : t("aiSummaryManual");

  return (
    <div className="mx-auto w-full max-w-[520px] space-y-7 text-center">
      <motion.div
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{
          type: "spring",
          damping: 14,
          stiffness: 160,
          delay: 0.05,
        }}
        className="mx-auto flex h-24 w-24 items-center justify-center rounded-full bg-primary/15"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- a fixed 48px local icon, nothing to optimise */}
        <img
          src="/icons/icon-192.png"
          alt="Penny"
          width={48}
          height={48}
          className="h-12 w-12 rounded-xl"
        />
      </motion.div>

      <div>
        <div className="text-xs font-bold uppercase tracking-[0.08em] text-muted-foreground">
          {t("completeStep")}
        </div>
        <motion.h1
          initial={{ y: 8, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.15 }}
          className="mt-2 font-semibold text-4xl leading-tight"
        >
          {t("completeTitle")}
        </motion.h1>
        <motion.p
          initial={{ y: 8, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.22 }}
          className="mx-auto mt-2 max-w-md text-sm text-muted-foreground"
        >
          {t("completeDescription")}
        </motion.p>
      </div>

      <motion.div
        initial={{ y: 12, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.3 }}
        className="rounded-2xl bg-card p-5 text-start"
      >
        <div className="mb-3 text-xs font-bold uppercase tracking-[0.08em] text-muted-foreground">
          {t("completeSummary")}
        </div>

        <div className="border-t border-border/40 py-3">
          <div className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
            {t("completeConnections", { count: integrations.length })}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {integrations.map((integ) => {
              const info = BANK_PROVIDERS.find((b) => b.id === integ.provider);
              if (!info) return null;
              const name = translateProviderName(info.id, info.name, tBanks);
              return (
                <span
                  key={integ.provider}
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
        </div>

        <div className="grid grid-cols-[100px_1fr] items-center gap-3 border-t border-border/40 py-3">
          <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            {t("completeAi")}
          </span>
          <span className="text-sm font-medium">{aiLabel}</span>
        </div>

        <div className="grid grid-cols-[100px_1fr] items-center gap-3 border-t border-border/40 py-3">
          <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            {t("completeStorage")}
          </span>
          <span className="text-sm font-medium">
            {t.rich("completeStorageValue", {
              dbPath: "data/penny.db",
              code: (chunks) => <code className="text-xs">{chunks}</code>,
            })}
          </span>
        </div>
      </motion.div>

      <ImportProgress
        sources={integrations.length}
        target={settings?.monthlyTarget ?? null}
        ai={settings?.aiProvider ?? "none"}
      />

      <div className="flex justify-center">
        <IconButton
          showLabel
          label={t("completeFinish")}
          variant="default"
          size="icon-lg"
          onClick={onFinish}
        >
          <Check className="size-4" aria-hidden />
        </IconButton>
      </div>
    </div>
  );
}

function ImportProgress({
  sources,
  target,
  ai,
}: {
  sources: number;
  target: number | null;
  ai: string;
}) {
  const t = useTranslations("setup");
  const items = [
    {
      id: "connect",
      label: t("completeImportConnecting"),
      done: sources > 0,
    },
    {
      id: "budgets",
      label: t("completeImportBudgets"),
      done: target != null && target > 0,
    },
    {
      id: "ai",
      label: t("completeAi"),
      done: ai !== "none",
    },
  ];
  return (
    <div className="rounded-2xl bg-card p-4 text-start">
      {items.map((item, i) => (
        <div
          key={item.id}
          className={`flex items-center gap-3 py-2 ${i > 0 ? "border-t border-border/40" : ""}`}
        >
          <span
            aria-hidden
            className={`flex h-5 w-5 items-center justify-center rounded-full text-xs font-bold ${
              item.done ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
            }`}
          >
            {item.done ? "+" : "-"}
          </span>
          <span className={item.done ? "text-sm" : "text-sm text-muted-foreground"}>
            {item.label}
          </span>
          <span className="ms-auto text-xs text-muted-foreground">
            {item.done ? t("completeReady") : t("completeOptional")}
          </span>
        </div>
      ))}
    </div>
  );
}
