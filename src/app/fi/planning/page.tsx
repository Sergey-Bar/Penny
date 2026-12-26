import { getTranslations } from "next-intl/server";
import { AppShell, PageHeader } from "@/components/layout/app-shell";
import { ScenarioPlanner } from "@/components/planning/scenario-planner";

export const dynamic = "force-dynamic";

export default async function PlanningPage() {
  const t = await getTranslations("planning");
  return (
    <AppShell>
      <PageHeader title={t("title")} meta={t("description")} />
      <div className="mx-auto w-full max-w-5xl px-4 pb-8 pt-3 md:px-6 lg:px-8">
        <ScenarioPlanner />
      </div>
    </AppShell>
  );
}
