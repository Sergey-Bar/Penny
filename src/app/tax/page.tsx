import { getTranslations } from "next-intl/server";
import { AppShell, PageHeader } from "@/components/layout/app-shell";
import { TaxCenterView } from "@/components/tax/tax-center-view";
import { requireOnboardingComplete } from "@/server/lib/active-workspace";

export const dynamic = "force-dynamic";

export default async function TaxPage() {
  await requireOnboardingComplete();
  const t = await getTranslations("tax");
  return (
    <AppShell>
      <PageHeader title={t("title")} meta={t("subtitle")} />
      <div className="mx-auto w-full max-w-[1400px] px-4 pb-10 md:px-6 lg:px-8">
        <TaxCenterView />
      </div>
    </AppShell>
  );
}
