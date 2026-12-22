"use client";

import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Accessibility, Moon, Palette, Sun } from "lucide-react";
import { SettingCard, SettingList, SettingRow } from "@/components/settings/section-shell";
import { Button } from "@/components/ui/button";
import { useStudio } from "@/components/studio-provider";
import { useA11y } from "@/components/a11y/a11y-menu";
import { LOCALE_COOKIE, type Locale } from "@/i18n/routing";

const LOCALES: { value: Locale; label: string }[] = [
  { value: "he", label: "עברית" },
  { value: "en", label: "English" },
  { value: "ru", label: "Русский" },
  { value: "fr", label: "Français" },
];

export function V3PreferencesCard() {
  const t = useTranslations("v3");
  const locale = useLocale() as Locale;
  const router = useRouter();
  const { preferences, save, resolvedStudioTheme } = useStudio();
  const { setOpen: openA11y } = useA11y();
  const dark = resolvedStudioTheme === "midnight";

  function changeLocale(next: Locale) {
    // eslint-disable-next-line react-hooks/immutability -- the locale cookie is the persistence mechanism
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
    router.refresh();
  }

  return (
    <SettingCard title={t("settingsPreferences")}>
      <SettingList>
        <SettingRow label={t("language")} hint={t("settingsLanguageHint")}>
          <div className="flex flex-wrap gap-1" role="group" aria-label={t("language")}>
            {LOCALES.map((option) => (
              <Button
                key={option.value}
                type="button"
                size="sm"
                variant={locale === option.value ? "default" : "outline"}
                aria-pressed={locale === option.value}
                lang={option.value}
                onClick={() => changeLocale(option.value)}
              >
                {option.label}
              </Button>
            ))}
          </div>
        </SettingRow>
        <SettingRow
          label={t("settingsTheme")}
          hint={t("settingsThemeHint")}
          icon={<Palette className="size-4" aria-hidden />}
        >
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => save({ ...preferences, theme: dark ? "pearl" : "midnight" })}
            aria-pressed={dark}
          >
            {dark ? (
              <Sun className="size-4" aria-hidden />
            ) : (
              <Moon className="size-4" aria-hidden />
            )}
            {dark ? t("themeToLight") : t("themeToDark")}
          </Button>
        </SettingRow>
        <SettingRow
          label={t("settingsAccessibility")}
          hint={t("settingsAccessibilityHint")}
          icon={<Accessibility className="size-4" aria-hidden />}
        >
          <Button type="button" size="sm" variant="outline" onClick={() => openA11y(true)}>
            {t("settingsOpenAccessibility")}
          </Button>
        </SettingRow>
      </SettingList>
    </SettingCard>
  );
}
