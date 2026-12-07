"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { useA11y } from "@/components/a11y/a11y-menu";
import { toast } from "sonner";
import { useTranslations } from "next-intl";
import { BudgetsStep } from "@/components/setup/budgets-step";
import { CompleteStep } from "@/components/setup/complete-step";
import { WorkspaceNameStep } from "@/components/setup/workspace-name-step";
import { ConnectStep, IntroStep, ProfileStep } from "@/components/setup/onboarding-steps";
import { ReviewStep } from "@/components/setup/journey-steps";
import { HouseholdStep } from "@/components/setup/household-step";
import { EssentialsStep } from "@/components/setup/essentials-step";
import { ProtectStep } from "@/components/setup/protect-step";
import { OnboardingShell } from "@/components/setup/onboarding-shell";
import { MonthlyTargetStep } from "@/components/setup/monthly-target-step";
import { createWorkspace, saveOnboardingStep } from "@/lib/api";
import {
  ONBOARDING_STEPS,
  isOnboardingStep,
  phaseFor,
  type OnboardingStep,
} from "@/lib/onboarding";
import { setActiveWorkspaceId } from "@/lib/workspace-store";
import { useQueryClient } from "@tanstack/react-query";

export type SetupMode = "first-run" | "new-workspace";

type WizardStep = OnboardingStep | "name" | "budgets" | "target";

const NEW_WORKSPACE_STEPS: readonly WizardStep[] = ["name", "connect", "target", "budgets", "done"];

export function SetupWizard({
  mode = "first-run",
  initialStep = "welcome",
  resumable = false,
}: {
  mode?: SetupMode;
  initialStep?: OnboardingStep;
  resumable?: boolean;
}) {
  const t = useTranslations("setup");
  const tOn = useTranslations("onboarding");
  const router = useRouter();
  const queryClient = useQueryClient();
  const a11y = useA11y();
  const firstRun = mode === "first-run";
  const steps: readonly WizardStep[] = firstRun ? ONBOARDING_STEPS : NEW_WORKSPACE_STEPS;
  const [step, setStep] = useState<WizardStep>(firstRun ? initialStep : "name");
  const [creating, setCreating] = useState(false);
  const moved = useRef(false);

  const index = steps.indexOf(step);
  const go = (to: WizardStep) => {
    moved.current = true;
    setStep(to);
    // Resumable: the next visit to Home brings people back to this step.
    if (resumable && isOnboardingStep(to)) void saveOnboardingStep(to).catch(() => {});
  };
  const next = () => go(steps[Math.min(index + 1, steps.length - 1)]);
  const back = () => go(steps[Math.max(index - 1, 0)]);

  useEffect(() => {
    if (moved.current) window.scrollTo({ top: 0 });
  }, [step]);

  // After a step change, focus the new heading so keyboard and screen-reader users start at the top of it.
  const focusHeading = () => {
    if (!moved.current) return;
    const h = document.querySelector<HTMLElement>("main h1");
    h?.setAttribute("tabindex", "-1");
    h?.classList.add("outline-none");
    h?.focus();
  };

  async function handleNameSubmit(name: string) {
    setCreating(true);
    try {
      const ws = await createWorkspace(name);
      setActiveWorkspaceId(ws.id);
      void queryClient.invalidateQueries();
      go("connect");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("workspaceCreateFailed"));
    } finally {
      setCreating(false);
    }
  }

  async function handleFinish() {
    // A brand-new workspace must also be marked complete, or Home sends it into first-run setup.
    await saveOnboardingStep("complete").catch(() => {});
    const banks = queryClient.getQueryData<unknown[]>(["integrations"])?.length ?? 0;
    void queryClient.invalidateQueries();
    router.push(banks ? "/settings/connections" : "/");
  }

  async function skip() {
    await saveOnboardingStep("complete").catch(() => {});
    router.push("/");
  }

  /** Skipping one optional step records "skipped" and moves on; it never pretends the step was done. */
  async function skipStep() {
    if (firstRun && isOnboardingStep(step)) {
      await saveOnboardingStep(step, { status: "skipped" }).catch(() => {});
    }
    next();
  }

  const labels: Record<WizardStep, string> = {
    name: t("stepName"),
    welcome: tOn("stepWelcome"),
    profile: tOn("stepProfile"),
    household: tOn("stepHousehold"),
    connect: tOn("stepConnect"),
    review: tOn("stepReview"),
    essentials: tOn("stepEssentials"),
    protect: tOn("stepProtect"),
    target: t("stepTarget"),
    budgets: t("stepBudgets"),
    done: t("stepDone"),
  };

  const phase = firstRun && isOnboardingStep(step) ? phaseFor(step) : "setup";
  const stepIndex = Math.max(0, index);

  return (
    <MotionConfig reducedMotion={a11y.prefs.stopMotion ? "always" : "user"}>
      <OnboardingShell
        index={stepIndex}
        labels={steps.map((s) => labels[s])}
        phase={phase}
        onSkip={firstRun ? skip : undefined}
        onBack={back}
        canGoBack={stepIndex > 0}
      >
        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.28, ease: [0.2, 0.7, 0.3, 1] }}
            onAnimationComplete={(definition) => {
              if (definition !== "exit") focusHeading();
            }}
          >
            {step === "name" && (
              <WorkspaceNameStep onComplete={handleNameSubmit} submitting={creating} />
            )}
            {step === "welcome" && <IntroStep onComplete={next} />}
            {step === "profile" && <ProfileStep onComplete={next} />}
            {step === "household" && (
              <HouseholdStep onComplete={next} onSkip={firstRun ? skipStep : undefined} />
            )}
            {step === "connect" && (
              <ConnectStep onComplete={next} onSkip={firstRun ? skipStep : undefined} />
            )}
            {step === "review" && <ReviewStep onComplete={next} />}
            {step === "essentials" && (
              <EssentialsStep onComplete={next} onSkip={firstRun ? skipStep : undefined} />
            )}
            {step === "protect" && (
              <ProtectStep onComplete={next} onSkip={firstRun ? skipStep : undefined} />
            )}
            {step === "target" && <MonthlyTargetStep onComplete={next} onSkip={skipStep} />}
            {step === "budgets" && <BudgetsStep onComplete={next} />}
            {step === "done" && <CompleteStep onFinish={handleFinish} />}
          </motion.div>
        </AnimatePresence>
      </OnboardingShell>
    </MotionConfig>
  );
}
