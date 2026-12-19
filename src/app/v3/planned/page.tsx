import { getTranslations } from "next-intl/server";
import { israelToday } from "@penny/core/dates";
import { getPlannedPayload, listCategories, listHouseholdMembers } from "@penny/db";
import { PlannedPage } from "@/components/planned/planned-page";
import { pageWorkspaceId } from "@/server/v3/page-workspace";
import { v3Database } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export default async function V3PlannedPage() {
  const t = await getTranslations("planned");
  const v3 = await getTranslations("v3");
  const db = v3Database();
  if (!db) {
    return (
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-sm font-medium">{v3("setupTitle")}</p>
        <p className="text-sm text-muted-foreground">{v3("setupBody")}</p>
      </div>
    );
  }
  const workspaceId = await pageWorkspaceId();
  const [payload, categories, members] = await Promise.all([
    getPlannedPayload(db, workspaceId, {
      today: israelToday(),
      billingDay: Number(process.env.CARD_BILLING_DAY) || 10,
    }),
    listCategories(db, workspaceId),
    listHouseholdMembers(db, workspaceId),
  ]);
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>
      <PlannedPage
        mode="v3"
        initialData={payload}
        categories={categories
          .filter((category) => category.kind === "expense")
          .map((category) => ({
            id: category.id,
            name: category.name,
            parentId: category.parentId,
          }))}
        members={members}
      />
    </div>
  );
}
