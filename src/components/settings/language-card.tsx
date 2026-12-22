"use client";

import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Check, Loader2 } from "lucide-react";
import { SettingCard } from "@/components/settings/section-shell";
import { getSettings, updateSettings } from "@/lib/api";
import type { AppSettings } from "@/lib/types";

type Lang = "en" | "he" | "ru" | "fr";

/** The four interface languages; one tap switches the whole app. */
export function LanguagePicker() {
  const t = useTranslations("settings.appearance");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const queryClient = useQueryClient();
  const locale = useLocale() as Lang;

  const { data: settings } = useQuery({
    queryKey: ["settings"],
    queryFn: getSettings,
  });
  const storedLang: Lang = settings?.language ?? locale;

  const mutation = useMutation({
    mutationFn: (next: Lang) => updateSettings({ language: next } as Partial<AppSettings>),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["settings"] });
      // The suggestions feed carries localized benefit-match copy from the server.
      void queryClient.invalidateQueries({ queryKey: ["suggestions"] });
      // No "saved" toast: it would show in the old language, and the whole app switching is the confirmation.
      router.refresh();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : tCommon("tryAgain"));
    },
  });

  const langOptions: { value: Lang; label: string }[] = [
    { value: "he", label: t("languageHebrew") },
    { value: "en", label: t("languageEnglish") },
    { value: "ru", label: t("languageRussian") },
    { value: "fr", label: t("languageFrench") },
  ];

  return (
    <div role="radiogroup" aria-label={t("languageCardTitle")} className="flex flex-wrap gap-2">
      {langOptions.map((o) => {
        const isActive = (mutation.isPending ? mutation.variables : storedLang) === o.value; // optimistic; reverts on error
        const isPending = mutation.isPending && mutation.variables === o.value;
        const dir = o.value === "he" ? "rtl" : "ltr";
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={isActive}
            lang={o.value}
            dir={dir}
            onClick={() => {
              if (storedLang === o.value || mutation.isPending) return;
              mutation.mutate(o.value);
            }}
            disabled={mutation.isPending}
            className={`press inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-70 ${
              isActive
                ? "bg-selection text-accent-c"
                : "bg-muted text-foreground hover:bg-hover active:bg-press"
            }`}
          >
            {o.label}
            {isPending ? (
              <Loader2 className="size-4 animate-spin" aria-label={t("languageSaving")} />
            ) : isActive ? (
              <Check className="size-4" aria-hidden />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/** The interface language, on its own settings page. */
export function LanguageCard() {
  const t = useTranslations("settings.appearance");
  return (
    <SettingCard
      id="language"
      title={t("languageCardTitle")}
      description={t("languageCardDescription")}
    >
      <LanguagePicker />
    </SettingCard>
  );
}
