"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { Back } from "@/components/ui/dir-chevron";

interface OnboardingShellProps {
  index: number;
  labels: string[];
  onSkip?: () => void;
  onBack?: () => void;
  canGoBack?: boolean;
  children: ReactNode;
}

/** The journey's frame: back, one progress line, skip, and a single column for the step. */
export function OnboardingShell({
  index,
  labels,
  onSkip,
  onBack,
  canGoBack,
  children,
}: OnboardingShellProps) {
  const t = useTranslations("onboarding");
  const button =
    "press min-h-11 rounded-full text-sm font-medium text-muted-foreground hover:bg-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring";
  return (
    <div className="flex min-h-dvh w-full flex-col bg-background">
      <header className="mx-auto grid w-full max-w-3xl grid-cols-[5.5rem_minmax(0,1fr)_5.5rem] items-center gap-3 px-4 pt-4 md:pt-6">
        {canGoBack && onBack ? (
          <button
            type="button"
            onClick={onBack}
            aria-label={t("back")}
            className={`${button} grid size-11 place-items-center bg-card`}
          >
            <Back />
          </button>
        ) : (
          <span />
        )}
        <div className="flex items-center justify-center gap-1.5" aria-hidden>
          {labels.map((label, i) => (
            <span
              key={label}
              className={`h-1.5 w-full max-w-12 rounded-full transition-colors duration-300 ${i <= index ? "bg-accent-c" : "bg-border"}`}
            />
          ))}
        </div>
        {onSkip ? (
          <button type="button" onClick={onSkip} className={`${button} justify-self-end px-3`}>
            {t("skipShort")}
          </button>
        ) : (
          <span />
        )}
      </header>
      <p className="sr-only" aria-live="polite">
        {t("progress", { n: index + 1, total: labels.length, step: labels[index] })}
      </p>
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pt-8 pb-12 md:pt-14">{children}</main>
    </div>
  );
}
