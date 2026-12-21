"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { X } from "lucide-react";
import { useHousehold } from "@/hooks/use-household";
import { shouldShowWelcome } from "@/lib/household";
import { usePlan } from "@/hooks/use-plan";

/**
 * Calm "let's get to know you" invite on first run; never blocks Home. Reopen any time from More or Help.
 * `pip` is the small bubble that lives with the pet on Home, instead of a card dropped into the page.
 */
export function WelcomePrompt({ variant = "card" }: { variant?: "card" | "pip" }) {
  const t = useTranslations("welcome");
  const tc = useTranslations("common");
  const { household, loading, save } = useHousehold();
  const { plan, loaded, update } = usePlan();
  if (loading || !loaded || plan.profile.onboarded || !shouldShowWelcome(household)) return null;
  const dismiss = () => {
    save({ welcomeDismissed: true });
    void update({ profile: { ...plan.profile, onboarded: true } }).catch(() =>
      toast.error(tc("saveFailed")),
    );
  };
  if (variant === "pip") {
    return (
      <Link
        href="/welcome"
        className="mt-1 block max-w-28 rounded-2xl rounded-bl-sm border border-border/60 bg-card/95 px-2 py-1 text-center shadow-sm transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
      >
        <span className="line-clamp-2 block text-caption font-medium leading-tight">
          {t("prompt")}
        </span>
      </Link>
    );
  }
  return (
    <div className="mb-4 flex items-center gap-2 rounded-2xl border border-border/60 bg-card p-2 md:mb-5">
      <Link
        href="/welcome"
        className="min-w-0 flex-1 rounded-xl px-3 py-2 hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
      >
        <span className="block text-footnote font-medium">{t("prompt")}</span>
        <span className="block text-footnote text-muted-foreground">{t("promptHint")}</span>
      </Link>
      <button
        type="button"
        aria-label={t("dismiss")}
        onClick={dismiss}
        className="grid size-11 place-items-center rounded-full text-muted-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
      >
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}
