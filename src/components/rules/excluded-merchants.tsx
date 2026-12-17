"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Ban, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { IconButton } from "@/components/ui/icon-button";
import { SectionShell, SettingCard } from "@/components/settings/section-shell";
import { deleteExcludedMerchantRule, listExcludedMerchants } from "@/lib/api/v3-rules";

/** The v3 list of merchant keys the household chose to keep out of spending. */
export function ExcludedMerchants() {
  const t = useTranslations("rules");
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["v3-excluded-merchants"],
    queryFn: listExcludedMerchants,
  });
  const remove = useMutation({
    mutationFn: deleteExcludedMerchantRule,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["v3-excluded-merchants"] });
      toast.success(t("excludedDeleted"));
    },
    onError: () => toast.error(t("saveFailed")),
  });
  const rules = query.data?.rules ?? [];
  return (
    <SectionShell
      title={t("excludedTitle")}
      description={t("excludedDescription")}
      icon={<Ban aria-hidden />}
    >
      <SettingCard title={t("excludedTitle")}>
        {rules.length === 0 ? (
          <p className="py-1 text-footnote text-muted-foreground">{t("excludedEmpty")}</p>
        ) : (
          <ul className="divide-y divide-border">
            {rules.map((rule) => (
              <li key={rule.id} className="flex min-h-11 items-center justify-between gap-3 py-1.5">
                <span className="min-w-0 break-words">
                  <bdi className="font-medium">{rule.merchantKey}</bdi>{" "}
                  <span className="text-footnote text-muted-foreground">{rule.provider}</span>
                </span>
                <IconButton
                  label={t("deleteExcluded", { merchant: rule.merchantKey })}
                  className="text-destructive"
                  onClick={() => remove.mutate(rule.id)}
                >
                  <Trash2 className="size-4" aria-hidden />
                </IconButton>
              </li>
            ))}
          </ul>
        )}
      </SettingCard>
    </SectionShell>
  );
}
