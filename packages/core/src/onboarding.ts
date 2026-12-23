/**
 * First-run onboarding, in order. First value comes before trust and depth; every step after
 * welcome is skippable, and the Ready screen reports what was actually completed.
 */
export const ONBOARDING_STEPS = [
  "welcome",
  "profile",
  "household",
  "connect",
  "review",
  "essentials",
  "protect",
  "done",
] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

export const isOnboardingStep = (v: unknown): v is OnboardingStep =>
  (ONBOARDING_STEPS as readonly unknown[]).includes(v);

/** What first-run setup shows. The other stored steps are answered inside these, or later from Settings. */
export const SETUP_FLOW: readonly OnboardingStep[] = [
  "welcome",
  "household",
  "connect",
  "essentials",
  "done",
];

/** Steps that lost their own screen, and the screen that now answers them. */
const MOVED: Partial<Record<OnboardingStep, OnboardingStep>> = {
  profile: "welcome",
  review: "essentials",
  protect: "done",
};
export const setupStepFor = (step: OnboardingStep): OnboardingStep => MOVED[step] ?? step;

/** Old v1 keys and where their work lives in the eight-screen flow. */
export const LEGACY_ONBOARDING_STEP_MAP: Record<string, OnboardingStep> = {
  target: "essentials",
  budgets: "essentials",
  lock: "protect",
  backup: "protect",
  remote: "protect",
  ai: "protect",
  investments: "protect",
};

/**
 * Deep links and stored progress may still carry a v1 key. Completed users keep their finish;
 * everyone else continues at the equivalent new step. Unknown values return null.
 */
export function normalizeOnboardingStep(
  value: unknown,
  legacyComplete = false,
): OnboardingStep | null {
  if (isOnboardingStep(value)) return value;
  const mapped = typeof value === "string" ? LEGACY_ONBOARDING_STEP_MAP[value] : undefined;
  if (!mapped) return null;
  return legacyComplete ? "done" : mapped;
}

const ONBOARDING_PHASES = [
  { key: "firstValue", steps: ["welcome", "profile", "household", "connect", "review"] },
  { key: "setup", steps: ["essentials", "protect"] },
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
  "household",
  "connect",
  "review",
  "essentials",
  "protect",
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
