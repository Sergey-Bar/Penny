import { logError } from "@/server/lib/log";
import { handle, domainMessage } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { applyBackup, MIN_PASSPHRASE } from "@/server/lib/portable-backup";
import { lockReauth } from "@/server/lib/lock-reauth";
import { readBoundedFormData } from "@/server/lib/import/request";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { demoWorkspaceBlockedResponse } from "@/server/demo/guard";
import { auditWorkspaceAction } from "@/server/audit/actions";
import { tryAcquireSync } from "@/server/sync/lock";
import { MAX_BACKUP_UPLOAD_BYTES } from "@/lib/backup-limits";

/**
 * Restores a backup: multipart { file, passphrase, secret? } (secret: the lock passphrase, when the lock is on). The passphrase must open the file, and the
 * contents must be a Penny database, before anything is replaced. The current database is copied
 * to data/backups first, so this is undoable.
 */
export const POST = handle("backup/restore", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const demoBlocked = demoWorkspaceBlockedResponse(workspaceId);
  if (demoBlocked) return demoBlocked;
  const form = await readBoundedFormData(request, MAX_BACKUP_UPLOAD_BYTES);
  const file = form.get("file");
  const passphrase =
    typeof form.get("passphrase") === "string" ? String(form.get("passphrase")) : "";
  if (!(file instanceof File) || file.size === 0)
    return NextResponse.json({ error: "fileRequired" }, { status: 400 });
  if (passphrase.length < MIN_PASSPHRASE)
    return NextResponse.json({ error: "weakPassphrase" }, { status: 400 });
  const refused = await lockReauth(form.get("secret"));
  if (refused) return refused;
  // A bank scrape still running would write into the restored database. A damaged database whose
  // lock table cannot be read must still be replaceable, and no sync can take the lock there either.
  let releaseSync: (() => void) | null;
  try {
    releaseSync = tryAcquireSync("manual");
  } catch {
    releaseSync = () => {};
  }
  if (!releaseSync)
    return NextResponse.json(
      { error: "syncRunning", message: "A sync is running. Restore again when it finishes." },
      { status: 409 },
    );
  try {
    const result = applyBackup(Buffer.from(await file.arrayBuffer()), passphrase);
    auditWorkspaceAction(workspaceId, "backup.restore", "restored");
    return NextResponse.json(result);
  } catch (e) {
    const code = domainMessage(e);
    if (!code) {
      logError("backup/restore", e);
      return NextResponse.json({ error: "restoreFailed" }, { status: 500 });
    }
    if (code === "restoreFailed") logError("backup/restore", e);
    // badPassphrase/badFile/corruptRestore/lockOn are client-side problems (4xx); unexpected
    // filesystem failures have no domain message and become 500 above.
    const status = code === "badPassphrase" ? 401 : code === "corruptRestore" ? 422 : 400;
    return NextResponse.json({ error: code }, { status });
  } finally {
    releaseSync();
  }
});
