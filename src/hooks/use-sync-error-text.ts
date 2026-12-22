import { useLocale, useTranslations } from "next-intl";
import { parseSyncError } from "@/lib/sync-errors";

// Turns a stored sync error into the user's language, keeping the raw scraper detail apart.
export function useSyncErrorText() {
  const t = useTranslations("syncErrors");
  const locale = useLocale();
  return (message: string): { message: string; detail: string | null } => {
    const { key, detail } = parseSyncError(message);
    if (key) return { message: t(key), detail: detail || null };
    // Unmapped scraper text is English; non-English apps show a generic translated line and keep
    // the raw text as detail.
    const localized = locale === "he" || locale === "ru" || locale === "fr";
    if (localized && !/[\u0590-\u05FF]/.test(message))
      return { message: t("unknown"), detail: message || null };
    return { message, detail: null };
  };
}
