import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AppShell, PageHeader } from "@/components/layout/app-shell";
import { HomePage } from "@/components/home/home-page";
import { HomeBack } from "@/components/home/home-links";
import { TodayView } from "@/components/today/today-view";
import { FinancialControl } from "@/components/control/financial-control";
import { Button } from "@/components/ui/button";
import { ProfileGate } from "@/components/profiles/profile-gate";
import { onboardingStep } from "@/server/lib/onboarding";
import { activeWorkspaceId } from "@/server/lib/active-workspace";
import { homeViewFrom } from "@/lib/home-view";
import { isFeatureEnabled } from "@/server/lib/feature-flags";
import { getOnboardingProgress, onboardingChecklist } from "@/server/db/queries/onboarding";
import { hasFinancialData } from "@/server/db/queries/home";

export const dynamic = "force-dynamic";

/** The only Home. It always opens on the same page; `?view=today|full` are the two pages behind it; old /today and /focus redirect here. */
export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; tab?: string }>;
}) {
  // A fresh v3 install is a PostgreSQL app; it must not touch the legacy SQLite workspace first.
  if (process.env.PENNY_V3 === "1") redirect("/v3");
  // A new install (or one that stopped half way) goes to first-run onboarding; it can be skipped from there.
  const workspaceId = await activeWorkspaceId();
  if (onboardingStep(workspaceId)) redirect("/setup");
  const initialOnboarding = {
    workspaceId,
    enabled: isFeatureEnabled(workspaceId, "onboarding_v2"),
    progress: getOnboardingProgress(workspaceId),
    checklist: onboardingChecklist(workspaceId),
  };
  const initialFresh = !hasFinancialData(workspaceId);
  const params = await searchParams;
  const view = homeViewFrom(params.view);
  if (view === "today" && params.tab === "control") {
    const more = await getTranslations("moreHub");
    const tower = await getTranslations("controlTower");
    return (
      <AppShell>
        <ProfileGate />
        <PageHeader
          title={more("control_title")}
          forceTitle
          actions={
            <Button
              variant="outline"
              nativeButton={false}
              role="link"
              render={<Link href="/control/tower" />}
            >
              {tower("title")}
            </Button>
          }
        />
        <div className="mx-auto w-full max-w-5xl px-4 pb-8 pt-3 md:px-6 lg:px-8">
          <FinancialControl />
        </div>
      </AppShell>
    );
  }
  if (view === "today") {
    const t = await getTranslations("today");
    return (
      <AppShell>
        <ProfileGate />
        <PageHeader title={t("title")} largeTitle={false} titleSlot={<HomeBack view="today" />} />
        <div className="mx-auto w-full max-w-5xl px-4 pb-8 pt-3 md:px-6 lg:px-8">
          <TodayView />
        </div>
      </AppShell>
    );
  }
  return (
    <AppShell>
      <ProfileGate />
      <HomePage
        focus={view === "focus"}
        initialOnboarding={initialOnboarding}
        initialFresh={initialFresh}
      />
    </AppShell>
  );
}
