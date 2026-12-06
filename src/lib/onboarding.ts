/**
 * First-run onboarding, in order. First value comes before trust and depth; every step after
 * welcome is skippable, and the Ready screen reports what was actually completed.
 */
export const ONBOARDING_STEPS = [
  "welcome",
  "profile",
  "connect",
  "review",
  "lock",
  "backup",
  "remote",
  "target",
  "ai",
  "investments",
  "done",
] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

export const isOnboardingStep = (v: unknown): v is OnboardingStep =>
  (ONBOARDING_STEPS as readonly unknown[]).includes(v);

const ONBOARDING_PHASES = [
  { key: "firstValue", steps: ["welcome", "profile", "connect", "review"] },
  { key: "protect", steps: ["lock", "backup", "remote"] },
  { key: "depth", steps: ["target", "ai", "investments"] },
  { key: "ready", steps: ["done"] },
] as const satisfies readonly { key: string; steps: readonly OnboardingStep[] }[];

export type OnboardingStepStatus = "pending" | "active" | "done" | "skipped";

export interface OnboardingProgressData {
  workspaceId: number;
  version: number;
  currentStep: OnboardingStep;
  statuses: Partial<Record<OnboardingStep, OnboardingStepStatus>>;
  answers: Record<string, unknown>;
  completedAt: string | null;
  skippedAt: string | null;
}

export interface OnboardingChecklistItem {
  step: OnboardingStep;
  status: OnboardingStepStatus;
}

/** Steps that do not block the app if skipped; the home checklist keeps them visible. */
export const OPTIONAL_ONBOARDING_STEPS: readonly OnboardingStep[] = [
  "connect",
  "review",
  "lock",
  "backup",
  "remote",
  "target",
  "ai",
  "investments",
];

export function phaseFor(step: OnboardingStep): string {
  return (
    ONBOARDING_PHASES.find((phase) => (phase.steps as readonly OnboardingStep[]).includes(step))
      ?.key ?? "firstValue"
  );
}

export function nextOnboardingStep(step: OnboardingStep): OnboardingStep {
  const index = ONBOARDING_STEPS.indexOf(step);
  return ONBOARDING_STEPS[Math.min(index + 1, ONBOARDING_STEPS.length - 1)];
}
