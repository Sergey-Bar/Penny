import { getTranslations } from "next-intl/server";
import { AppShell, PageHeader } from "@/components/layout/app-shell";
import { LifeStages } from "@/components/life/life-stages";
import { LifePlanningHub } from "@/components/life/life-planning-hub";
import { PlaybooksPanel } from "@/server/v3/finance360/panels";

export const dynamic = "force-dynamic";

export default async function Page() {
  const t = await getTranslations("life");
  return (
    <AppShell>
      <PageHeader title={t("title")} largeTitle={false} />
      <div className="mx-auto w-full max-w-5xl px-4 pb-8 pt-3 md:px-6 lg:px-8">
        <PlaybooksPanel />
        <LifeStages />
        <div className="mt-4">
          <LifePlanningHub />
        </div>
      </div>
    </AppShell>
  );
}
