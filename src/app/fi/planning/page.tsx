import { getTranslations } from "next-intl/server";
import { AppShell, PageHeader } from "@/components/layout/app-shell";
import { ScenarioPlanner } from "@/components/planning/scenario-planner";

export const dynamic = "force-dynamic";

export default async function PlanningPage() {
  const t = await getTranslations("planning");
  return (
    <AppShell>
      <PageHeader title={t("title")} meta={t("description")} />
      <ScenarioPlanner />
    </AppShell>
  );
}
