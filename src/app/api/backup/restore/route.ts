import fs from "node:fs";
import path from "node:path";
import { logError } from "@/server/lib/log";
import { handle, domainMessage } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { applyBackup, MIN_PASSPHRASE } from "@/server/lib/portable-backup";
import { v3Database } from "@/server/v3/db";
import {
  restoreV3Backup,
  secureV3TempDir,
  V3_BACKUP_MAGIC,
  V3BackupError,
} from "@/server/v3/backup";
import { dumpPostgres } from "@/server/v3/pg-dump";
import { lockReauth } from "@/server/lib/lock-reauth";
import { readBoundedFormData } from "@/server/lib/import/request";
import { MAX_BACKUP_UPLOAD_BYTES } from "@/lib/backup-limits";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { demoWorkspaceBlockedResponse } from "@/server/demo/guard";
import { auditWorkspaceAction } from "@/server/audit/actions";
import { tryAcquireSync } from "@/server/sync/lock";

const MAX_BACKUP_BYTES = MAX_BACKUP_UPLOAD_BYTES;

/**
 * Restores a backup: multipart { file, passphrase, secret? } (secret: the lock passphrase, when the lock is on). The passphrase must open the file, and the
 * contents must be a Penny database, before anything is replaced. The current database is copied
 * to data/backups first, so this is undoable.
 */
export const POST = handle("backup/restore", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const demoBlocked = demoWorkspaceBlockedResponse(workspaceId);
  if (demoBlocked) return demoBlocked;
  const form = await readBoundedFormData(request, MAX_BACKUP_BYTES);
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
  let releaseSync: (() => void | Promise<void>) | null;
  try {
    releaseSync = await tryAcquireSync("manual");
  } catch {
    releaseSync = () => {};
  }
  if (!releaseSync)
    return NextResponse.json(
      { error: "syncRunning", message: "A sync is running. Restore again when it finishes." },
      { status: 409 },
    );
  try {
    const bytes = Buffer.from(await file.arrayBuffer());
    const pg = v3Database();
    if (pg) {
      const connectionString = process.env.PENNY_DATABASE_URL;
      if (!connectionString) {
        return NextResponse.json({ error: "restoreFailed" }, { status: 503 });
      }
      if (
        bytes.length < V3_BACKUP_MAGIC.length ||
        !bytes.subarray(0, V3_BACKUP_MAGIC.length).equals(V3_BACKUP_MAGIC)
      ) {
        return NextResponse.json({ error: "badFile" }, { status: 400 });
      }
      const work = secureV3TempDir("restore");
      try {
        const uploadPath = path.join(work, "upload.pennyv3");
        fs.writeFileSync(uploadPath, bytes, { mode: 0o600 });
        await restoreV3Backup({
          filePath: uploadPath,
          passphrase,
          connectionString,
          beforeRestore: () => {
            dumpPostgres("before-restore");
          },
        });
        const counted = await pg
          .get<{ n: string }>(
            "SELECT count(*)::text AS n FROM transactions WHERE workspace_id = $1",
            [String(workspaceId)],
          )
          .catch(() => undefined);
        await auditWorkspaceAction(workspaceId, "backup.restore", "restored");
        return NextResponse.json({
          ok: true,
          counts: { transactions: Number(counted?.n ?? 0) },
        });
      } finally {
        fs.rmSync(work, { recursive: true, force: true });
      }
    }
    const result = applyBackup(bytes, passphrase);
    await auditWorkspaceAction(workspaceId, "backup.restore", "restored");
    return NextResponse.json(result);
  } catch (e) {
    if (e instanceof V3BackupError) {
      const mapped =
        e.code === "bad_passphrase"
          ? ("badPassphrase" as const)
          : e.code === "invalid_backup" || e.code === "backup_missing"
            ? ("badFile" as const)
            : e.code === "weak_passphrase"
              ? ("weakPassphrase" as const)
              : ("restoreFailed" as const);
      const status =
        mapped === "badPassphrase"
          ? 401
          : mapped === "badFile"
            ? 400
            : mapped === "weakPassphrase"
              ? 400
              : 500;
      return NextResponse.json({ error: mapped }, { status });
    }
    const code = domainMessage(e) ?? "restoreFailed";
    if (code === "restoreFailed") logError("backup/restore", e);
    const status = code === "badPassphrase" ? 401 : code === "corruptRestore" ? 422 : 400;
    return NextResponse.json({ error: code }, { status });
  } finally {
    await releaseSync();
  }
});
