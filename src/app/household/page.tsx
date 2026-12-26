import { getTranslations } from "next-intl/server";
import { AppShell, PageHeader } from "@/components/layout/app-shell";
import { HouseholdHub } from "@/components/household/household-hub";
import { HouseholdPanel } from "@/server/v3/finance360/panels";
import { requireOnboardingComplete } from "@/server/lib/active-workspace";

export const dynamic = "force-dynamic";

export default async function HouseholdPage() {
  await requireOnboardingComplete();
  const t = await getTranslations("householdHub");
  return (
    <AppShell>
      <PageHeader title={t("title")} meta={t("subtitle")} />
      <div className="mx-auto w-full max-w-5xl px-4 pb-10 md:px-6 lg:px-8">
        <HouseholdPanel />
        <HouseholdHub />
      </div>
    </AppShell>
  );
}
