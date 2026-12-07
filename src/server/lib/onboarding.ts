import "server-only";

import { getDb } from "@/server/db/index";
import { getGlobalSetting, setGlobalSetting } from "@/server/db/queries/settings";
import {
  getOnboardingProgress,
  setOnboardingStep as setProgressStep,
} from "@/server/db/queries/onboarding";
import { isFeatureEnabled } from "@/server/lib/feature-flags";
import { normalizeOnboardingStep, type OnboardingStep } from "@/lib/onboarding";

const KEY = "onboarding_step";

function firstWorkspaceId(): number {
  const row = getDb().prepare("SELECT id FROM workspaces ORDER BY id LIMIT 1").get() as
    { id: number } | undefined;
  if (!row) throw new Error("No workspace exists. Migration 013_workspaces did not run.");
  return row.id;
}

/**
 * Where first-run onboarding stands for a workspace: a step to resume, or null when it is finished,
 * skipped, or never needed. With the v2 flag off, the legacy global key keeps the old wizard usable
 * for support.
 */
export function onboardingStep(workspaceId = firstWorkspaceId()): OnboardingStep | null {
  if (isFeatureEnabled(workspaceId, "onboarding_v2")) {
    const progress = getOnboardingProgress(workspaceId);
    if (progress.completedAt || progress.currentStep === "done") return null;
    return progress.currentStep;
  }

  const stored = getGlobalSetting(KEY);
  if (stored === "complete") return null;
  const normalized = normalizeOnboardingStep(stored);
  if (normalized) return normalized;
  // Never started: only a brand-new install goes through it; people who already have data are never pushed in.
  const row = getDb()
    .prepare(
      "SELECT EXISTS(SELECT 1 FROM bank_credentials WHERE workspace_id = ?) OR EXISTS(SELECT 1 FROM transactions WHERE workspace_id = ?) AS has",
    )
    .get(workspaceId, workspaceId) as { has: number };
  return row.has ? null : "welcome";
}

/** A step to resume from, or "complete" (finished or skipped). */
export function setOnboardingStep(
  step: OnboardingStep | "complete",
  workspaceId = firstWorkspaceId(),
): void {
  if (isFeatureEnabled(workspaceId, "onboarding_v2")) {
    setProgressStep(workspaceId, step, step === "complete" ? "done" : "active");
    return;
  }
  setGlobalSetting(KEY, step);
}
