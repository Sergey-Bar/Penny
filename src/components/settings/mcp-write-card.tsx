"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { ShieldAlert } from "lucide-react";

import { SettingCard } from "@/components/settings/section-shell";
import { getSettings, updateSettings } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

/**
 * The MCP write switch. Off by default, with a plain warning; turning it on only exposes five
 * draft tools. Nothing is applied until a person approves the draft.
 */
export function McpWriteCard() {
  const t = useTranslations("mcpWrite");
  const settings = useQuery({ queryKey: ["settings"], queryFn: getSettings });
  const enabled =
    ((settings.data as { mcpWrite?: boolean } | undefined)?.mcpWrite ?? false) === true;

  const mutation = useMutation({
    mutationFn: (value: boolean) => updateSettings({ mcpWrite: value }),
    onSuccess: async () => {
      await settings.refetch();
      toast.success(enabled ? t("disabledToast") : t("enabledToast"));
    },
    onError: (error: Error) => toast.error(error.message || t("failed")),
  });

  return (
    <SettingCard title={t("title")} description={t("description")}>
      <div className="space-y-3 p-4 pt-0">
        <div className="flex items-start gap-3 rounded-xl border border-warning/40 bg-warning/10 p-3 text-sm">
          <ShieldAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
          <p className="text-pretty">{t("warning")}</p>
        </div>
        <p className="text-footnote text-muted-foreground">{t("scope")}</p>
        <Button
          variant={enabled ? "outline" : "default"}
          onClick={() => mutation.mutate(!enabled)}
          disabled={mutation.isPending || settings.isLoading}
        >
          {mutation.isPending ? t("saving") : enabled ? t("turnOff") : t("turnOn")}
        </Button>
        <p className="text-caption text-muted-foreground">
          {enabled ? t("stateOn") : t("stateOff")}
        </p>
      </div>
    </SettingCard>
  );
}
