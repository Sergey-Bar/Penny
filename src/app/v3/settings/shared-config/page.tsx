import { getTranslations } from "next-intl/server";
import { V3SharedConfigCard } from "@/components/v3/shared-config-card";
import { V3PageHeading, V3SetupNote } from "@/components/v3/page-parts";
import { pageAccess } from "@/server/v3/page-workspace";
import { v3Database } from "@/server/v3/db";

export const dynamic = "force-dynamic";

/** Shared household configuration: export, preview and import categories, budgets and rules. */
export default async function V3SharedConfigPage() {
  const t = await getTranslations("v3SharedConfig");
  const db = v3Database();
  if (!db) return <V3SetupNote title={t("title")} text={t("setup")} />;
  const access = await pageAccess();
  return (
    <div className="space-y-6">
      <V3PageHeading title={t("title")} subtitle={t("subtitle")} />
      <V3SharedConfigCard
        workspaceId={access.workspaceId}
        canImport={access.role === "admin" || access.role === "editor"}
      />
    </div>
  );
}
