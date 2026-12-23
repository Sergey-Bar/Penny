"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Gift, X } from "lucide-react";
import { toast } from "sonner";
import { shekels } from "@/lib/money";
import { useBenefitsReminder } from "@/hooks/use-benefits-reminder";

/** On Home: one line, twice a year or when the data shows a real chance. Opening the page or closing it is enough. */
export function BenefitsReminderCard() {
  const t = useTranslations("benefits");
  const locale = useLocale();
  const { reminder, seen } = useBenefitsReminder();
  if (!reminder) return null;
  return (
    <aside
      aria-label={t("title")}
      className="flex items-center gap-1 rounded-3xl bg-card pe-3 motion-safe:animate-in motion-safe:fade-in"
    >
      <Link
        href="/benefits"
        className="flex min-w-0 flex-1 items-center gap-4 rounded-3xl p-5 hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring"
      >
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-selection text-accent-c">
          <Gift className="size-5" aria-hidden />
        </span>
        <span className="min-w-0">
          <span className="block font-semibold text-pretty">
            {reminder.saving > 0
              ? t("reminderSaving", { amount: shekels(reminder.saving, locale) })
              : t("reminderRights", { count: reminder.count })}
          </span>
          <span className="block text-footnote text-pretty text-muted-foreground">
            {t(reminder.kind === "chance" ? "reminderChance" : "reminderHalfYear")}
          </span>
        </span>
      </Link>
      <button
        type="button"
        aria-label={t("reminderClose")}
        onClick={() => void seen().catch(() => toast.error(t("dismissFailed")))}
        className="press grid size-11 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
      >
        <X className="size-4" aria-hidden />
      </button>
    </aside>
  );
}
