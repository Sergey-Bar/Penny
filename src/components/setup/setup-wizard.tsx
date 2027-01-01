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
import { ConnectStep, IntroStep } from "@/components/setup/onboarding-steps";
import { HouseholdStep } from "@/components/setup/household-step";
import { EssentialsStep } from "@/components/setup/essentials-step";
import { ProtectStep } from "@/components/setup/protect-step";
import { OnboardingShell } from "@/components/setup/onboarding-shell";
import { MonthlyTargetStep } from "@/components/setup/monthly-target-step";
import {
  createWorkspace,
  getAutoBackup,
  listIntegrations,
  saveOnboardingStep,
  startSync,
} from "@/lib/api";
import { getLockStatus } from "@/components/settings/app-lock-card";
import { SETUP_FLOW, isOnboardingStep, setupStepFor, type OnboardingStep } from "@/lib/onboarding";
import { setActiveWorkspaceId } from "@/lib/workspace-store";
import { useQueryClient } from "@tanstack/react-query";

export type SetupMode = "first-run" | "new-workspace";

type WizardStep = OnboardingStep | "name" | "budgets" | "target";

const NEW_WORKSPACE_STEPS: readonly WizardStep[] = ["name", "connect", "target", "budgets", "done"];

export function SetupWizard({
  mode = "first-run",
  initialStep = "welcome",
  resumable = false,
  single = false,
}: {
  mode?: SetupMode;
  initialStep?: OnboardingStep;
  resumable?: boolean;
  /** One step opened on its own from a checklist: finish it and go back, instead of walking the rest. */
  single?: boolean;
}) {
  const t = useTranslations("setup");
  const tOn = useTranslations("onboarding");
  const router = useRouter();
  const queryClient = useQueryClient();
  const a11y = useA11y();
  const firstRun = mode === "first-run";
  const start = single ? initialStep : setupStepFor(initialStep);
  const steps: readonly WizardStep[] = single
    ? [start]
    : firstRun
      ? SETUP_FLOW
      : NEW_WORKSPACE_STEPS;
  const [step, setStep] = useState<WizardStep>(firstRun ? start : "name");
  const [creating, setCreating] = useState(false);
  const moved = useRef(false);

  const index = steps.indexOf(step);
  const go = (to: WizardStep) => {
    moved.current = true;
    setStep(to);
    // Resumable: the next visit to Home brings people back to this step.
    if (resumable && isOnboardingStep(to)) void saveOnboardingStep(to).catch(() => {});
  };
  const next = () => {
    if (!single) return go(steps[Math.min(index + 1, steps.length - 1)]);
    if (isOnboardingStep(step))
      void saveOnboardingStep(step, { status: "done" })
        .catch(() => {})
        .finally(() => router.push("/"));
  };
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

  /** Leaves setup for good. Protection is only marked done when something really protects the data. */
  async function complete() {
    if (firstRun) {
      const [lock, backup] = await Promise.all([
        getLockStatus().catch(() => null),
        getAutoBackup().catch(() => null),
      ]);
      if (!lock?.enabled && !backup?.enabled)
        await saveOnboardingStep("protect", { status: "skipped" }).catch(() => {});
    }
    // A brand-new workspace must also be marked complete, or Home sends it into first-run setup.
    await saveOnboardingStep("complete").catch(() => {});
  }

  async function handleFinish() {
    await complete();
    const banks = await listIntegrations().catch(() => []);
    // The first sync starts by itself; the side menu shows its progress and a one-time code opens its own window.
    if (banks.length > 0)
      startSync(undefined, (event) => {
        if (event.type === "complete" || event.type === "error")
          void queryClient.invalidateQueries();
      });
    void queryClient.invalidateQueries();
    router.push(firstRun ? "/?tour=1" : "/");
  }

  async function skip() {
    // What was not answered stays on Home's checklist instead of being called done.
    for (const left of steps.slice(Math.max(1, index), -1))
      if (isOnboardingStep(left))
        await saveOnboardingStep(left, { status: "skipped" }).catch(() => {});
    await complete();
    router.push("/?tour=1");
  }

  /** Skipping one optional step records "skipped" and moves on; it never pretends the step was done. */
  async function skipStep() {
    if (firstRun && isOnboardingStep(step)) {
      await saveOnboardingStep(step, { status: "skipped" }).catch(() => {});
    }
    if (single) router.push("/");
    else next();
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

  const stepIndex = Math.max(0, index);

  return (
    <MotionConfig reducedMotion={a11y.prefs.stopMotion ? "always" : "user"}>
      <OnboardingShell
        index={stepIndex}
        labels={steps.map((s) => labels[s])}
        onSkip={firstRun && !single && stepIndex > 0 ? skip : undefined}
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
            {step === "household" && (
              <HouseholdStep onComplete={next} onSkip={firstRun ? skipStep : undefined} />
            )}
            {step === "connect" && (
              <ConnectStep onComplete={next} onSkip={firstRun ? skipStep : undefined} />
            )}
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
