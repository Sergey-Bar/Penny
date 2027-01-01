import fs from "node:fs";
import path from "node:path";
import { logError } from "@/server/lib/log";
import { handle, domainMessage } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { createBackup, listBackups, MIN_PASSPHRASE } from "@/server/lib/portable-backup";
import { dataDir } from "@/server/lib/data-dir";
import { v3Database } from "@/server/v3/db";
import { createV3Backup, listV3Backups, V3BackupError } from "@/server/v3/backup";
import { lockReauth } from "@/server/lib/lock-reauth";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { demoWorkspaceBlockedResponse } from "@/server/demo/guard";
import { auditWorkspaceAction } from "@/server/audit/actions";

/** The encrypted backups already on disk. */
export const GET = handle("backup", async (request: Request) => {
  const demoBlocked = demoWorkspaceBlockedResponse(getWorkspaceIdFromRequest(request));
  if (demoBlocked) return demoBlocked;
  if (v3Database()) {
    const dir = path.join(dataDir(), "backups", "v3");
    const backups = listV3Backups(dir).map((backup) => ({
      name: backup.fileName.replace(/\.pennyv3$/, ".pennybak"),
      size: backup.sizeBytes,
      at: backup.createdAt,
    }));
    return NextResponse.json({ backups });
  }
  return NextResponse.json({ backups: listBackups() });
});

/**
 * Creates one passphrase-encrypted backup file: { passphrase, secret? }. The response is the file itself,
 * so the browser downloads it and no copy is left in a temp folder. The file holds the key to every
 * saved login under a passphrase the caller picks, so with the app lock on the lock passphrase (secret)
 * is asked again: a borrowed session must not be enough to take it.
 */
export const POST = handle("backup", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  const demoBlocked = demoWorkspaceBlockedResponse(workspaceId);
  if (demoBlocked) return demoBlocked;
  const body = ((await request.json().catch(() => null)) ?? {}) as {
    passphrase?: unknown;
    secret?: unknown;
  };
  const passphrase = typeof body.passphrase === "string" ? body.passphrase : "";
  if (passphrase.length < MIN_PASSPHRASE)
    return NextResponse.json({ error: "weakPassphrase" }, { status: 400 });
  const refused = await lockReauth(body.secret);
  if (refused) return refused;
  const pg = v3Database();
  if (pg) {
    const connectionString = process.env.PENNY_DATABASE_URL;
    if (!connectionString) {
      return NextResponse.json({ error: "backupFailed" }, { status: 503 });
    }
    try {
      const dir = path.join(dataDir(), "backups", "v3");
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
      const result = await createV3Backup({
        connectionString,
        passphrase,
        backupDir: dir,
        client: pg,
        reason: "manual",
      });
      const bytes = fs.readFileSync(result.filePath);
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      const fileName = `penny-backup-${stamp}.pennybak`;
      await auditWorkspaceAction(workspaceId, "backup.create", fileName);
      return new Response(new Uint8Array(bytes), {
        headers: {
          "Content-Type": "application/octet-stream",
          "Content-Disposition": `attachment; filename="${fileName}"`,
          "Content-Length": String(bytes.length),
          "Cache-Control": "no-store",
        },
      });
    } catch (error) {
      const code = error instanceof V3BackupError ? error.code : "backupFailed";
      logError("backup", error);
      return NextResponse.json(
        { error: code === "weak_passphrase" ? "weakPassphrase" : "backupFailed" },
        { status: error instanceof V3BackupError ? error.status : 500 },
      );
    }
  }
  try {
    const { bytes, fileName } = createBackup(passphrase);
    await auditWorkspaceAction(workspaceId, "backup.create", fileName);
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "Content-Length": String(bytes.length),
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    const code = domainMessage(e) ?? "backupFailed";
    if (code === "backupFailed") logError("backup", e);
    return NextResponse.json({ error: code }, { status: 500 });
  }
});
