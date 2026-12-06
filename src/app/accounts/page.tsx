import { getTranslations } from "next-intl/server";
import { AppShell, PageHeader } from "@/components/layout/app-shell";
import { AccountsOverview } from "@/components/accounts/accounts-overview";

import { requireOnboardingComplete } from "@/server/lib/active-workspace";
export const dynamic = "force-dynamic";

export default async function Page() {
  await requireOnboardingComplete();
  const t = await getTranslations("accountsView");
  return (
    <AppShell>
      <PageHeader title={t("pageTitle")} largeTitle={false} />
      <div className="mx-auto w-full max-w-[1920px] px-4 pb-8 pt-3 md:px-6 lg:px-8">
        <AccountsOverview />
      </div>
    </AppShell>
  );
}
