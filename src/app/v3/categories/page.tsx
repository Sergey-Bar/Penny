import { getTranslations } from "next-intl/server";
import { CategoriesManager } from "@/components/v3/categories-manager";
import { V3PageHeading } from "@/components/v3/page-parts";
import { v3Database } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export default async function V3CategoriesPage() {
  const t = await getTranslations("v3Categories");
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
      <V3PageHeading title={t("title")} subtitle={t("subtitle")} />
      <CategoriesManager />
    </div>
  );
}
