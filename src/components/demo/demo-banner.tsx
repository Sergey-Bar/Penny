"use client";

import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { RotateCcw, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { markProfileChosen } from "@/components/layout/workspace-switcher";
import { listProfiles } from "@/lib/api";
import { startDemo, useDemoState } from "@/lib/demo";
import { setActiveProfile } from "@/lib/workspace-store";

/** The one persistent bar while the isolated sample household is open. */
export function DemoBanner() {
  const t = useTranslations("demo");
  const router = useRouter();
  const qc = useQueryClient();
  const demo = useDemoState();
  const reset = useMutation({
    mutationFn: () => startDemo(true),
    onSuccess: () => {
      markProfileChosen();
      void qc.invalidateQueries();
      router.refresh();
    },
    onError: () => toast.error(t("resetFailed")),
  });

  if (!demo.data?.active) return null;

  async function exit() {
    try {
      const profiles = await listProfiles();
      const real = profiles.find((profile) => !profile.workspaceIsDemo);
      if (real) setActiveProfile(real);
      markProfileChosen();
      void qc.invalidateQueries();
      router.replace("/");
      router.refresh();
    } catch {
      toast.error(t("exitFailed"));
    }
  }

  return (
    <div
      role="status"
      data-testid="demo-banner"
      className="relative z-30 flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-primary/25 bg-[color-mix(in_oklch,var(--primary)_12%,var(--card))] px-4 py-2 text-footnote md:px-6"
    >
      <Sparkles className="size-4 shrink-0 text-primary" aria-hidden />
      <span className="font-semibold">{t("title")}</span>
      <span className="min-w-0 flex-1 text-muted-foreground">{t("body")}</span>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => {
          if (window.confirm(t("resetConfirm"))) reset.mutate();
        }}
        disabled={reset.isPending}
        className="h-9 px-3"
      >
        <RotateCcw className={reset.isPending ? "size-4 animate-spin" : "size-4"} aria-hidden />
        {t("reset")}
      </Button>
      <Button variant="outline" size="sm" onClick={() => void exit()} className="h-9 px-3">
        <X className="size-4" aria-hidden />
        {t("exit")}
      </Button>
    </div>
  );
}
