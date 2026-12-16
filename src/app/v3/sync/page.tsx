import { getTranslations } from "next-intl/server";
import { listWorkspaceConflicts } from "@penny/db";
import { SyncConflicts } from "@/components/v3/sync-conflicts";
import { v3Database } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export default async function V3SyncPage() {
  const t = await getTranslations("v3Sync");
  const db = v3Database();
  const workspaceId = process.env.PENNY_WORKSPACE_ID ?? "1";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>

      {db ? (
        <SyncConflicts initial={await listWorkspaceConflicts(db, workspaceId)} />
      ) : (
        <p className="rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground">
          {t("setup")}
        </p>
      )}
    </div>
  );
}
