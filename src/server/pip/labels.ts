import "server-only";

import en from "@/i18n/messages/en.json";
import fr from "@/i18n/messages/fr.json";
import he from "@/i18n/messages/he.json";
import ru from "@/i18n/messages/ru.json";
import { intlLocale } from "@/i18n/locales";
import type { PipLocale } from "@/lib/pip";

const SEEDED: Record<PipLocale, Record<string, string>> = {
  he: he.categoriesSeeded,
  en: en.categoriesSeeded,
  ru: ru.categoriesSeeded,
  fr: fr.categoriesSeeded,
};

/** A category's name for the reader; a household's own category keeps the name it was given. */
export function categoryLabel(name: string, locale: PipLocale): string {
  return SEEDED[locale][name] ?? name;
}

/** "28 בנובמבר" / "November 28" for an ISO day. */
export function dayLabel(day: string, locale: PipLocale): string {
  return new Date(`${day}T12:00:00`).toLocaleDateString(intlLocale(locale), {
    day: "numeric",
    month: "long",
  });
}

/** One spending total as a sentence without its full stop; a scoped total has no income. */
export function spendingSentence(
  locale: PipLocale,
  period: string,
  spent: string,
  income: string,
  scope?: string | null,
): string {
  if (scope)
    return {
      he: `על ${scope} ${period} יצאו ${spent}`,
      en: `Spending on ${scope} was ${spent} ${period}`,
      ru: `${scope} (${period}): потрачено ${spent}`,
      fr: `${scope} (${period}) : ${spent} de dépenses`,
    }[locale];
  return {
    he: `${period} יצאו ${spent} ונכנסו ${income}`,
    en: `Spending was ${spent} and income was ${income} ${period}`,
    ru: `За период (${period}): расходы ${spent}, доходы ${income}`,
    fr: `Période (${period}) : dépenses ${spent}, revenus ${income}`,
  }[locale];
}
