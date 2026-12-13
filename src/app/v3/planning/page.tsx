import { getTranslations } from "next-intl/server";
import { PlanningLab } from "@/components/v3/planning-lab";

export default async function V3PlanningPage() {
  const t = await getTranslations("v3");
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("planning")}</h1>
        <p className="text-sm text-muted-foreground">{t("planningLead")}</p>
      </div>
      <PlanningLab />
    </div>
  );
}
