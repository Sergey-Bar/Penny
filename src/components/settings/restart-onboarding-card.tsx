"use client";

import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SettingCard } from "@/components/settings/section-shell";
import { resetOnboarding } from "@/lib/api";
import { useState } from "react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

/** The escape hatch: restart the guided setup without touching any money data. */
export function RestartOnboardingCard() {
  const t = useTranslations("settings.general");
  const router = useRouter();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const reset = useMutation({
    mutationFn: resetOnboarding,
    onSuccess: () => {
      toast.success(t("restartDone"));
      router.push("/setup?force=1");
    },
    onError: () => toast.error(t("restartFailed")),
  });

  return (
    <SettingCard title={t("restartTitle")} description={t("restartBody")}>
      <Button variant="outline" disabled={reset.isPending} onClick={() => setConfirmOpen(true)}>
        <RotateCcw className="size-4" aria-hidden />
        {t("restartButton")}
      </Button>
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        description={t("restartConfirm")}
        destructive
        onConfirm={() => reset.mutate()}
      />
    </SettingCard>
  );
}
