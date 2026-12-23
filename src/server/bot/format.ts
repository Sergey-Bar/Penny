import "server-only";

import { formatCurrency } from "@/lib/money";
import { getGlobalSetting } from "../db/queries/settings";

export type BotLocale = "he" | "en" | "ru" | "fr";

interface BotButton {
  text: string;
  callback_data: string;
}

export interface BotMarkup {
  inline_keyboard: BotButton[][];
}

export const botLocale = (): BotLocale => {
  const value = getGlobalSetting("language");
  return value === "en" || value === "ru" || value === "fr" ? value : "he";
};

export const esc = (text: string): string =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const HIDDEN = "•••";

export function botMoney(value: number, hide: boolean, locale: BotLocale = botLocale()): string {
  if (hide) return HIDDEN;
  return formatCurrency(value, "ILS", locale, 0);
}

export function botDate(value: string, locale: BotLocale = botLocale()): string {
  const date = new Date(`${value.slice(0, 10)}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(
    locale === "he" ? "he-IL" : locale === "ru" ? "ru-RU" : locale === "fr" ? "fr-FR" : "en-US",
    {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    },
  ).format(date);
}

export const txt = (locale: BotLocale, he: string, en: string, fr?: string): string =>
  locale === "he" ? he : locale === "fr" && fr ? fr : en;

type BotLabel = { he: string; en: string; ru?: string; fr?: string };
export const label = (entry: BotLabel, locale: BotLocale): string => entry[locale] ?? entry.en;

export const KIND_LABEL: Record<string, BotLabel> = {
  statement: { he: "דף חשבון", en: "Statement", fr: "Relevé" },
  pension_report: { he: "דוח פנסיה", en: "Pension report", fr: "Rapport de retraite" },
  insurance_policy: { he: "פוליסת ביטוח", en: "Insurance policy", fr: "Police d’assurance" },
  receipt: { he: "קבלה", en: "Receipt", fr: "Reçu" },
  tax_form: { he: "טופס מס", en: "Tax form", fr: "Formulaire fiscal" },
  other: { he: "מסמך", en: "Document", fr: "Document" },
};

export const STATUS_LABEL: Record<string, BotLabel> = {
  pending: { he: "ממתין", en: "Pending", fr: "En attente" },
  extracting: { he: "מחלץ", en: "Extracting", fr: "Extraction" },
  needs_review: { he: "לאישור", en: "Needs review", fr: "À vérifier" },
  approved: { he: "אושר", en: "Approved", fr: "Approuvé" },
  rejected: { he: "נדחה", en: "Rejected", fr: "Rejeté" },
  failed: { he: "נכשל", en: "Failed", fr: "Échec" },
};
