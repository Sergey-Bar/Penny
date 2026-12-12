"use client";

import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { ArrowUpRight, Circle, X } from "lucide-react";
import { getOnboarding } from "@/lib/api";
import { OPTIONAL_ONBOARDING_STEPS, type OnboardingStep } from "@/lib/onboarding";

export type OnboardingData = Awaited<ReturnType<typeof getOnboarding>>;

const LABEL: Record<OnboardingStep, string> = {
  welcome: "stepWelcome",
  profile: "stepProfile",
  household: "stepHousehold",
  connect: "stepConnect",
  review: "stepReview",
  essentials: "stepEssentials",
  protect: "stepProtect",
  done: "stepDone",
};

/**
 * The post-setup checklist, driven by the same per-workspace progress as the journey. It only
 * lists optional steps that are still open, and disappears when there is nothing left to do.
 */
export function SetupChecklist({ initialData }: { initialData?: OnboardingData } = {}) {
  const t = useTranslations("setupChecklist");
  const tOn = useTranslations("onboarding");
  const [dismissed, setDismissed] = useState(false);
  const onboarding = useQuery({
    queryKey: ["onboarding"],
    queryFn: getOnboarding,
    initialData,
  });
  const checklist = onboarding.data?.checklist ?? [];
  if (dismissed || checklist.length === 0) return null;

  return (
    <section
      aria-labelledby="setup-checklist-title"
      className="rounded-2xl border border-border bg-card p-5 shadow-sm"
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 id="setup-checklist-title" className="text-sm font-semibold">
            {t("title")}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{t("body")}</p>
        </div>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label={t("dismiss")}
          className="grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
      <ul className="mt-3 divide-y divide-border">
        {checklist
          .filter((item) => OPTIONAL_ONBOARDING_STEPS.includes(item.step))
          .map((item) => (
            <li key={item.step}>
              <Link
                href={`/setup?step=${item.step}`}
                className="flex min-h-11 items-center gap-2 py-2 text-sm hover:text-primary focus-visible:outline-2 focus-visible:outline-ring"
              >
                <Circle className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span className="flex-1">{tOn(LABEL[item.step])}</span>
                <ArrowUpRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          ))}
      </ul>
      <Link
        href={`/setup?step=${checklist[0]?.step ?? "welcome"}`}
        className="mt-2 inline-flex min-h-10 items-center text-sm font-medium text-primary underline-offset-4 hover:underline"
      >
        {t("resume")}
      </Link>
    </section>
  );
}
