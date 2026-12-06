import { getTranslations } from "next-intl/server";
import { AppShell, PageHeader } from "@/components/layout/app-shell";
import { TodayView } from "@/components/today/today-view";
import { ProfileGate } from "@/components/profiles/profile-gate";

import { requireOnboardingComplete } from "@/server/lib/active-workspace";
export const dynamic = "force-dynamic";

export default async function Page() {
  await requireOnboardingComplete();
  const t = await getTranslations("today");
  return (
    <AppShell>
      <ProfileGate />
      <PageHeader title={t("title")} meta={t("subtitle")} largeTitle={false} />
      <div className="mx-auto w-full max-w-[1920px] px-4 pb-8 pt-3 md:px-6 lg:px-8">
        <TodayView />
      </div>
    </AppShell>
  );
}
