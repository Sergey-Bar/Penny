import { getOnboardingProgress, getSetupStatus } from "@penny/db";
import { V3SetupState } from "@/components/v3/setup-state";
import { V3SetupWizard } from "@/components/v3/setup-wizard";
import { pageWorkspaceId } from "@/server/v3/page-workspace";
import { v3Database } from "@/server/v3/db";
import { classifyV3SetupError, unconfiguredSetupState } from "@/server/v3/setup-state";
import type { OnboardingProgressData } from "@penny/core/onboarding";

export const dynamic = "force-dynamic";

interface Loaded {
  progress: OnboardingProgressData;
  status: { isConfigured: boolean; hasBankCredentials: boolean; hasAIProvider: boolean };
}

export default async function V3SetupPage() {
  const db = v3Database();
  if (!db) {
    const setup = unconfiguredSetupState();
    return <V3SetupState state={setup.state} code={setup.code} />;
  }
  let loaded: Loaded | null = null;
  let failure: ReturnType<typeof classifyV3SetupError> | null = null;
  try {
    const workspaceId = await pageWorkspaceId();
    const [progress, status] = await Promise.all([
      getOnboardingProgress(db, workspaceId),
      getSetupStatus(db, workspaceId),
    ]);
    loaded = { progress, status };
  } catch (error) {
    // Next.js redirect() throws a control-flow error; let the access redirect show instead of a setup outage.
    if (
      typeof error === "object" &&
      error !== null &&
      "digest" in error &&
      String((error as { digest?: unknown }).digest ?? "").startsWith("NEXT_REDIRECT")
    )
      throw error;
    failure = classifyV3SetupError(error);
  }
  if (failure || !loaded)
    return <V3SetupState state={failure?.state ?? "transient"} code={failure?.code} />;
  return <V3SetupWizard initialProgress={loaded.progress} initialStatus={loaded.status} />;
}
