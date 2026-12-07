import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { normalizeOnboardingStep, type OnboardingStepStatus } from "@/lib/onboarding";
import {
  getOnboardingProgress,
  onboardingChecklist,
  resetOnboarding,
  setOnboardingStep as setProgressStep,
} from "@/server/db/queries/onboarding";
import { setOnboardingStep as setLegacyStep } from "@/server/lib/onboarding";
import { isFeatureEnabled } from "@/server/lib/feature-flags";

const STATUSES: readonly OnboardingStepStatus[] = ["pending", "active", "done", "skipped"];

export const GET = handle("setup/onboarding", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  return NextResponse.json({
    workspaceId,
    enabled: isFeatureEnabled(workspaceId, "onboarding_v2"),
    progress: getOnboardingProgress(workspaceId),
    checklist: onboardingChecklist(workspaceId),
  });
});

/** Saves where onboarding stands: { step } to resume there, or { step: "complete" } once finished. */
export const PUT = handle("setup/onboarding", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const body = (await request.json().catch(() => null)) as {
    step?: unknown;
    status?: unknown;
    answers?: unknown;
    reset?: unknown;
  } | null;

  if (body?.reset === true) {
    const progress = resetOnboarding(workspaceId);
    if (!isFeatureEnabled(workspaceId, "onboarding_v2")) setLegacyStep("welcome", workspaceId);
    return NextResponse.json({ success: true, progress });
  }

  const rawStep = body?.step;
  const step = rawStep === "complete" ? "complete" : normalizeOnboardingStep(rawStep);
  if (!step) return NextResponse.json({ error: "invalid step" }, { status: 400 });
  const rawStatus = body?.status;
  const status = STATUSES.includes(rawStatus as OnboardingStepStatus)
    ? (rawStatus as OnboardingStepStatus)
    : step === "complete"
      ? "done"
      : "active";
  const answers =
    body?.answers && typeof body.answers === "object" && !Array.isArray(body.answers)
      ? (body.answers as Record<string, unknown>)
      : undefined;

  const progress = setProgressStep(workspaceId, step, status, answers);
  // Support flag off: the old server page reads the global key, so keep the two stores aligned.
  if (!isFeatureEnabled(workspaceId, "onboarding_v2")) {
    setLegacyStep(step === "complete" ? "complete" : step, workspaceId);
  }
  return NextResponse.json({ success: true, progress });
});
