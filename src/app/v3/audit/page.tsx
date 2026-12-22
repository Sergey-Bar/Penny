import { getTranslations } from "next-intl/server";
import { V3AuditLogCard } from "@/components/v3/audit-log-card";
import { V3AdminForbidden, V3PageHeading, V3SetupNote } from "@/components/v3/page-parts";
import { pageAccess } from "@/server/v3/page-workspace";
import { v3Database } from "@/server/v3/db";

export const dynamic = "force-dynamic";

/** Admin-only audit history: who did what, newest first, with before/after details on demand. */
export default async function V3AuditPage() {
  const t = await getTranslations("v3Audit");
  const db = v3Database();
  if (!db) return <V3SetupNote title={t("title")} text={t("setup")} />;
  const access = await pageAccess();
  if (access.role !== "admin") {
    return (
      <V3AdminForbidden
        eyebrow={t("title")}
        title={t("forbiddenTitle")}
        hint={t("forbiddenHint")}
      />
    );
  }
  return (
    <div className="space-y-6">
      <V3PageHeading title={t("title")} subtitle={t("subtitle")} />
      <V3AuditLogCard workspaceId={access.workspaceId} />
    </div>
  );
}
