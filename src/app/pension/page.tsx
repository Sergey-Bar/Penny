import { getTranslations } from "next-intl/server";
import { AppShell, PageHeader } from "@/components/layout/app-shell";
import { PensionHub } from "@/components/pension/pension-hub";
import { loadPensionHoldings } from "@/server/pension/holdings";
import { activeWorkspaceId, requireOnboardingComplete } from "@/server/lib/active-workspace";

export const dynamic = "force-dynamic";

export default async function PensionPage() {
  await requireOnboardingComplete();
  const t = await getTranslations("pension");
  return (
    <AppShell>
      <PageHeader title={t("title")} meta={t("subtitle")} />
      <div className="mx-auto w-full max-w-[1400px] px-4 pb-10 md:px-6 lg:px-8">
        <PensionHub holdings={loadPensionHoldings(await activeWorkspaceId())} />
      </div>
    </AppShell>
  );
}
