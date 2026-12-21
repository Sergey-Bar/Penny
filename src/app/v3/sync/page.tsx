import { getTranslations } from "next-intl/server";
import type { SyncConflictDto } from "@penny/contracts";
import { listWorkspaceConflicts, listWorkspaceDevices } from "@penny/db";
import type { DeviceSummary } from "@penny/db";
import { SyncConflicts } from "@/components/v3/sync-conflicts";
import { SyncDevices } from "@/components/v3/sync-devices";
import { pageAccess } from "@/server/v3/page-workspace";
import { v3Database } from "@/server/v3/db";

export const dynamic = "force-dynamic";

export default async function V3SyncPage() {
  const t = await getTranslations("v3Sync");
  const db = v3Database();
  const access = await pageAccess();
  const workspaceId = access.workspaceId;
  let conflicts: SyncConflictDto[] | null = null;
  let devices: DeviceSummary[] | null = null;
  if (db) {
    try {
      conflicts = await listWorkspaceConflicts(db, workspaceId);
      if (access.role === "admin") devices = await listWorkspaceDevices(db, workspaceId);
    } catch {
      conflicts = null;
      devices = null;
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{t("title")}</h1>
        <p className="max-w-3xl text-sm text-muted-foreground">{t("subtitle")}</p>
      </div>

      {devices ? <SyncDevices initial={devices} workspaceId={workspaceId} /> : null}
      {conflicts ? <SyncConflicts initial={conflicts} workspaceId={workspaceId} /> : null}
      {!devices && !conflicts ? (
        <p className="rounded-2xl border border-border bg-card p-4 text-sm text-muted-foreground">
          {t("setup")}
        </p>
      ) : null}
    </div>
  );
}
