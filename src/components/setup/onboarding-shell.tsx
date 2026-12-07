"use client";

import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { useTranslations } from "next-intl";
import { Back } from "@/components/ui/dir-chevron";
import { Lock, Sparkles, Wallet } from "lucide-react";

interface OnboardingShellProps {
  index: number;
  labels: string[];
  phase: string;
  onSkip?: () => void;
  onBack?: () => void;
  canGoBack?: boolean;
  children: ReactNode;
}

/**
 * The journey's frame: a brand/value panel on desktop, a compact header on a phone, one
 * segmented progress line, and the step content. The wizard keeps the motion behaviour.
 */
export function OnboardingShell({
  index,
  labels,
  phase,
  onSkip,
  onBack,
  canGoBack,
  children,
}: OnboardingShellProps) {
  const t = useTranslations("onboarding");
  return (
    <div className="profiles-screen relative min-h-screen w-full">
      <div className="relative z-10 mx-auto grid min-h-screen w-full max-w-[1440px] lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)]">
        <aside className="relative hidden overflow-hidden border-e border-border/60 p-10 lg:flex lg:flex-col lg:justify-between xl:p-14">
          <div
            aria-hidden
            className="pointer-events-none absolute -start-24 -top-24 size-80 rounded-full bg-primary/15 blur-3xl"
          />
          <div className="relative">
            <BrandMark />
            <p className="mt-14 text-xs font-bold uppercase tracking-[0.2em] text-primary">
              {t("brandEyebrow")}
            </p>
            <h2 className="mt-3 max-w-sm text-3xl leading-tight font-semibold tracking-tight text-balance xl:text-4xl">
              {t("brandTitle")}
            </h2>
            <p className="mt-3 max-w-sm text-sm leading-6 text-muted-foreground">
              {t("brandBody")}
            </p>
          </div>
          <ul className="relative mt-10 space-y-3.5">
            {[
              { Icon: Wallet, key: "brandPointClarity" },
              { Icon: Sparkles, key: "brandPointPreset" },
              { Icon: Lock, key: "brandPointPrivate" },
            ].map(({ Icon, key }) => (
              <li key={key} className="flex items-start gap-3 text-sm">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-card text-primary ring-1 ring-border ring-inset">
                  <Icon className="size-4" aria-hidden />
                </span>
                <span className="pt-2 leading-5">{t(key)}</span>
              </li>
            ))}
          </ul>
        </aside>

        <main className="flex min-w-0 flex-col px-5 pb-12 pt-5 sm:px-8 lg:px-10 xl:px-16">
          <header className="flex items-center justify-between gap-3 pb-4 lg:pt-2">
            <div className="lg:hidden">
              <BrandMark />
            </div>
            <div className="hidden min-w-0 flex-1 lg:block">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                {t(`phase_${phase}`)}
              </p>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {t("progressShort", { n: index + 1, total: labels.length })}
              </p>
            </div>
            <div className="flex items-center gap-1">
              {canGoBack && onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  aria-label={t("back")}
                  className="grid size-10 place-items-center rounded-full text-muted-foreground hover:bg-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <Back />
                </button>
              )}
              {onSkip && (
                <button
                  type="button"
                  onClick={onSkip}
                  className="min-h-10 rounded-full px-3 text-sm text-muted-foreground hover:bg-hover hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                >
                  {t("skip")}
                </button>
              )}
            </div>
          </header>

          <div className="mb-7 flex items-center gap-1.5 lg:mb-10" aria-hidden role="presentation">
            {labels.map((label, i) => (
              <motion.span
                key={label}
                animate={{
                  backgroundColor:
                    i < index
                      ? "var(--primary)"
                      : i === index
                        ? "var(--foreground)"
                        : "var(--border)",
                  scaleY: i === index ? 1.5 : 1,
                }}
                transition={{ duration: 0.3 }}
                className="h-1.5 flex-1 rounded-full"
              />
            ))}
          </div>
          <p className="sr-only" aria-live="polite">
            {t("progress", { n: index + 1, total: labels.length, step: labels[index] })}
          </p>

          <div className="min-w-0 flex-1">{children}</div>
        </main>
      </div>
    </div>
  );
}

function BrandMark() {
  return (
    <div className="flex items-center gap-2.5" lang="en" dir="ltr">
      <span
        aria-hidden
        className="flex size-8 items-center justify-center gap-1 rounded-[10px] bg-primary"
      >
        <i className="h-3 w-1 rounded-full bg-primary-foreground" />
        <i className="h-3 w-1 rounded-full bg-primary-foreground" />
      </span>
      <span className="text-lg font-semibold tracking-tight">Penny</span>
    </div>
  );
}
