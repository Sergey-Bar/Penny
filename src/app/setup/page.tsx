import { redirect } from "next/navigation";
import { SetupWizard } from "@/components/setup/setup-wizard";
import { onboardingStep } from "@/server/lib/onboarding";
import { activeWorkspaceId } from "@/server/lib/active-workspace";
import { normalizeOnboardingStep } from "@/lib/onboarding";

export const dynamic = "force-dynamic";

interface SetupPageProps {
  searchParams: Promise<{ force?: string; mode?: string; step?: string }>;
}

export default async function SetupPage({ searchParams }: SetupPageProps) {
  // First-run onboarding is the v2.2 SQLite flow; a v3 process never opens the legacy store.
  if (process.env.PENNY_V3 === "1") redirect("/v3");
  const { force, mode, step: rawRequested } = await searchParams;
  const requested = normalizeOnboardingStep(rawRequested);

  if (mode === "new-workspace") return <SetupWizard mode="new-workspace" />;

  const workspaceId = await activeWorkspaceId();
  // force=1 re-opens it from Settings or Help; a specific step is also an explicit re-open.
  const step = onboardingStep(workspaceId);
  if (!step && force !== "1" && !requested) redirect("/");

  // A checklist/deep link may open one step directly; it does not skip the guard for everyone else.
  const initialStep = requested ?? step ?? "welcome";
  // Re-opened from the beginning by force=1: don't save progress, so leaving half way never pulls
  // Home back here. A deep link to one step stays resumable.
  return (
    <SetupWizard
      mode="first-run"
      initialStep={force === "1" && !requested ? "welcome" : initialStep}
      resumable={force !== "1" || !!requested}
      single={!step && !!requested && !["welcome", "profile", "review", "done"].includes(requested)}
    />
  );
}
