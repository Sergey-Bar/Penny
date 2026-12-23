"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { updateSettings } from "@/lib/api";
import type { AppSettings } from "@/lib/types";

/** Every control saves on change, iOS-style; a toast confirms, an error toast asks to retry. */
export function useSettingsAutosave(extraKeys: string[] = []) {
  const t = useTranslations("settings.general");
  const tCommon = useTranslations("common");
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (patch: Partial<AppSettings>) => updateSettings(patch),
    // Optimistic, so a switch or picker moves at once; a failure refetches the truth.
    onMutate: (patch) =>
      queryClient.setQueryData<AppSettings>(["settings"], (old) =>
        old ? { ...old, ...patch } : old,
      ),
    onSuccess: () => {
      for (const key of ["settings", ...extraKeys])
        void queryClient.invalidateQueries({ queryKey: [key] });
      toast.success(tCommon("saved"));
    },
    onError: (err) => {
      void queryClient.invalidateQueries({ queryKey: ["settings"] });
      toast.error(err instanceof Error ? err.message : t("failedToSave"));
    },
  });
}
