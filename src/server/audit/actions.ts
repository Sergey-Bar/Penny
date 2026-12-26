import "server-only";

import { writeAudit } from "./audit";

/**
 * Sensitive workspace actions that are not a single row edit: export, backup and restore. The audit
 * log is the durable record, so the action name is stable and the detail never carries a secret,
 * passphrase or file bytes.
 */
export type WorkspaceAuditAction = "data.export" | "backup.create" | "backup.restore";

export async function auditWorkspaceAction(
  workspaceId: number,
  action: WorkspaceAuditAction,
  detail: string,
): Promise<void> {
  await writeAudit({
    workspaceId,
    actor: "user",
    action,
    entityType: "workspace",
    entityId: workspaceId,
    after: { detail: detail.slice(0, 120) },
  });
}
