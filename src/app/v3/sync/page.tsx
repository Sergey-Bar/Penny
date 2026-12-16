import { cookies, headers } from "next/headers";
import { getTranslations } from "next-intl/server";
import type { SyncConflictDto } from "@penny/contracts";
import { chooseWorkspaceId, listWorkspaceConflicts, listWorkspaceDevices } from "@penny/db";
import type { DeviceSummary } from "@penny/db";
import { SyncConflicts } from "@/components/v3/sync-conflicts";
import { SyncDevices } from "@/components/v3/sync-devices";
import { WORKSPACE_COOKIE } from "@/lib/workspace-cookie";
import { v3Database } from "@/server/v3/db";
import { currentUser, defaultWorkspace, membership } from "@/server/lib/user-access";

export const dynamic = "force-dynamic";

export default async function V3SyncPage() {
  const t = await getTranslations("v3Sync");
  const db = v3Database();
  const user = currentUser(
    new Request("http://localhost", { headers: new Headers(await headers()) }),
  );
  const workspaceId = String(
    chooseWorkspaceId({
      cookie: Number((await cookies()).get(WORKSPACE_COOKIE)?.value),
      env: Number(process.env.PENNY_WORKSPACE_ID ?? 1),
      defaultWorkspace: user ? defaultWorkspace(user) : null,
      hasUser: user !== null,
      isAdmin: user?.isAdmin === true,
      isMember: (ws) => (user ? membership(user, ws) !== null : false),
    }),
  );
  let conflicts: SyncConflictDto[] | null = null;
  let devices: DeviceSummary[] | null = null;
  if (db) {
    try {
      conflicts = await listWorkspaceConflicts(db, workspaceId);
      devices = await listWorkspaceDevices(db, workspaceId);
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
