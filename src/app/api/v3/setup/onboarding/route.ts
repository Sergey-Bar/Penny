import {
  getOnboardingProgress,
  isOnboardingV2Enabled,
  onboardingChecklist,
  resetOnboarding,
  setOnboardingStep,
} from "@penny/db";
import { normalizeOnboardingStep, type OnboardingStepStatus } from "@penny/core/onboarding";
import { ApiError } from "@/server/lib/api-error";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

const STATUSES: readonly OnboardingStepStatus[] = ["pending", "active", "done", "skipped"];

export const GET = defineRoute({
  route: "v3/setup/onboarding",
  method: "GET",
  readOnly: false,
  handler: async ({ client, workspace }) => {
    const enabled = await isOnboardingV2Enabled(client, workspace.workspaceId);
    const progress = await getOnboardingProgress(client, workspace.workspaceId);
    return {
      workspaceId: Number(workspace.workspaceId),
      enabled,
      progress,
      checklist: await onboardingChecklist(client, workspace.workspaceId),
    };
  },
});

export const PUT = defineRoute({
  route: "v3/setup/onboarding",
  method: "PUT",
  idempotent: true,
  handler: async ({ client, workspace, body }) => {
    const raw = body as {
      step?: unknown;
      status?: unknown;
      answers?: unknown;
      reset?: unknown;
    } | null;
    if (!raw || typeof raw !== "object" || Array.isArray(raw))
      throw new ApiError("invalid body", 400, "bad_request");

    if (raw.reset === true) {
      const progress = await resetOnboarding(client, workspace.workspaceId);
      return { success: true, progress };
    }

    const step = raw.step === "complete" ? "complete" : normalizeOnboardingStep(raw.step);
    if (!step) throw new ApiError("invalid step", 400, "bad_request");
    const status = STATUSES.includes(raw.status as OnboardingStepStatus)
      ? (raw.status as OnboardingStepStatus)
      : step === "complete"
        ? "done"
        : "active";
    const answers =
      raw.answers && typeof raw.answers === "object" && !Array.isArray(raw.answers)
        ? (raw.answers as Record<string, unknown>)
        : undefined;
    const progress = await setOnboardingStep(client, workspace.workspaceId, step, status, answers);
    return { success: true, progress };
  },
});
