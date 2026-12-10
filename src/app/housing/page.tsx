import { getTranslations } from "next-intl/server";
import { AppShell, PageHeader } from "@/components/layout/app-shell";
import { HousingCockpit } from "@/components/housing/housing-cockpit";
import { HousingExtrasCard } from "@/components/housing/housing-extras-card";

export const dynamic = "force-dynamic";

export default async function Page() {
  const t = await getTranslations("housing");
  return (
    <AppShell>
      <PageHeader title={t("title")} meta={t("subtitle")} largeTitle={false} />
      <div className="mx-auto w-full max-w-5xl px-4 pb-8 pt-3 md:px-6 lg:px-8">
        <HousingCockpit />
        <div className="mt-4">
          <HousingExtrasCard />
        </div>
      </div>
    </AppShell>
  );
}
