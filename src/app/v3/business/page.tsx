import { getTranslations } from "next-intl/server";
import { BusinessAutopilot } from "@/components/business/business-autopilot";
import { BusinessReportView } from "@/components/business/business-report";
import { v3Database } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export default async function V3BusinessPage() {
  const t = await getTranslations("business");
  const v3 = await getTranslations("v3");
  if (!v3Database()) {
    return (
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-sm font-medium">{v3("setupTitle")}</p>
        <p className="text-sm text-muted-foreground">{v3("setupBody")}</p>
      </div>
    );
  }
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
      <BusinessAutopilot />
      <BusinessReportView />
    </div>
  );
}
