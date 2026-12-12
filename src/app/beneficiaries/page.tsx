"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { AppShell, PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { getInsurance, getPreference, getVaultDocuments, putPreference } from "@/lib/api";
import { beneficiarySources } from "@/lib/beneficiary-review";
import { israelToday } from "@/lib/dates";

export default function BeneficiariesPage() {
  const t = useTranslations("beneficiaries");
  const qc = useQueryClient();
  const insurance = useQuery({ queryKey: ["insurance"], queryFn: getInsurance });
  const vault = useQuery({ queryKey: ["vault"], queryFn: getVaultDocuments });
  const review = useQuery({
    queryKey: ["beneficiary-review"],
    queryFn: () => getPreference("beneficiary-review"),
  });

  const reviewedAt =
    review.data?.value && typeof review.data.value === "object"
      ? (review.data.value as { reviewedAt?: unknown }).reviewedAt
      : null;

  const save = useMutation({
    mutationFn: () =>
      putPreference(
        "beneficiary-review",
        { reviewedAt: israelToday() },
        review.data?.revision ?? 0,
      ),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["beneficiary-review"] });
      toast.success(t("saved"));
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const items = beneficiarySources(insurance.data?.policies ?? [], vault.data?.documents ?? []);

  return (
    <AppShell>
      <PageHeader
        title={t("title")}
        meta={
          typeof reviewedAt === "string"
            ? t("lastReviewed", { date: reviewedAt })
            : t("neverReviewed")
        }
      />
      <div className="mx-auto w-full max-w-3xl space-y-5 px-4 pb-10 pt-3 md:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4">
          <p className="text-sm text-muted-foreground">{t("hint")}</p>
          <Button onClick={() => save.mutate()} disabled={save.isPending}>
            {t("markReviewed")}
          </Button>
        </div>
        {items.length === 0 ? (
          <p className="rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground">
            {t("empty")}
          </p>
        ) : (
          <ul className="divide-y divide-border/60 rounded-2xl border border-border bg-card px-4">
            {items.map((item) => (
              <li key={item.key} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{item.title}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {t(`source_${item.source}`)} · {item.detail}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="text-caption text-muted-foreground">{t("disclaimer")}</p>
      </div>
    </AppShell>
  );
}
