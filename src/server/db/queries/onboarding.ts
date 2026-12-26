import "server-only";

import {
  getOnboardingProgress as repoGetOnboardingProgress,
  onboardingChecklist as repoOnboardingChecklist,
  resetOnboarding as repoResetOnboarding,
  setOnboardingStep as repoSetOnboardingStep,
  type OnboardingProgress,
} from "@penny/db";
import type { OnboardingStep, OnboardingStepStatus } from "@/lib/onboarding";
import { requireV3Database } from "@/server/v3/db";

export type { OnboardingProgress };

export async function getOnboardingProgress(workspaceId: number): Promise<OnboardingProgress> {
  return repoGetOnboardingProgress(requireV3Database(), String(workspaceId));
}

export async function setOnboardingStep(
  workspaceId: number,
  step: OnboardingStep | "complete",
  status: OnboardingStepStatus = "active",
  answers?: Record<string, unknown>,
): Promise<OnboardingProgress> {
  return repoSetOnboardingStep(requireV3Database(), String(workspaceId), step, status, answers);
}

export async function onboardingChecklist(
  workspaceId: number,
): Promise<{ step: OnboardingStep; status: OnboardingStepStatus }[]> {
  return repoOnboardingChecklist(requireV3Database(), String(workspaceId));
}

export async function resetOnboarding(workspaceId: number): Promise<OnboardingProgress> {
  return repoResetOnboarding(requireV3Database(), String(workspaceId));
}
