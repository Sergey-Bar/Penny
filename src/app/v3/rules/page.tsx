import { getTranslations } from "next-intl/server";
import { ExcludedMerchants } from "@/components/rules/excluded-merchants";
import { RulesView } from "@/components/rules/rules-view";
import { V3PageHeading } from "@/components/v3/page-parts";
import { v3Database } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export default async function V3RulesPage() {
  const v3 = await getTranslations("v3");
  const db = v3Database();
  if (!db) {
    return (
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">{v3("rules")}</h1>
        <p className="text-sm font-medium">{v3("setupTitle")}</p>
        <p className="text-sm text-muted-foreground">{v3("setupBody")}</p>
      </div>
    );
  }
  return (
    <div className="space-y-5">
      <V3PageHeading title={v3("rules")} />
      <RulesView mode="v3" />
      <ExcludedMerchants />
    </div>
  );
}
