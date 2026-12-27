import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { dataDir } from "@/server/lib/data-dir";
import { ApiError } from "@/server/lib/api-error";
import { lockReauth } from "@/server/lib/lock-reauth";
import { V3BackupError } from "@/server/v3/backup-error";
import { defineRoute } from "@/server/v3/http/define-route";
import { cloudGuard } from "@/server/runtime/cloud-guard";

export const dynamic = "force-dynamic";

function v3BackupDir(): string {
  return path.join(dataDir(), "backups", "v3");
}

/** Streams a backup from disk so a large database backup never sits whole in Node memory. */
function backupFileResponse(
  filePath: string,
  fileName: string,
  extraHeaders: Record<string, string> = {},
): Response {
  const size = fs.statSync(filePath).size;
  const body = Readable.toWeb(fs.createReadStream(filePath)) as unknown as ReadableStream;
  return new Response(body, {
    headers: {
      "content-type": "application/octet-stream",
      "content-disposition": `attachment; filename="${fileName}"`,
      "content-length": String(size),
      "cache-control": "no-store",
      ...extraHeaders,
    },
  });
}

function ownerConnectionString(): string {
  const url = process.env.PENNY_DATABASE_URL;
  if (!url) {
    throw new ApiError(
      "PostgreSQL owner connection is not configured, so a database dump cannot run",
      503,
      "backup_unavailable",
    );
  }
  return url;
}

export const GET = defineRoute({
  route: "v3/backup",
  method: "GET",
  roles: ["admin"],
  handler: async ({ request }) => {
    const blocked = cloudGuard("pg_dump_backup");
    if (blocked) return blocked;
    // Load the pg_dump-backed module only on local profiles so cloud bundles stay clean.
    const backup = await import("@/server/v3/backup");
    const dir = v3BackupDir();
    const requested = new URL(request.url).searchParams.get("file");
    if (requested) {
      const full = backup.resolveV3BackupPath(dir, requested);
      if (!full) throw new ApiError("Backup not found", 404, "not_found");
      return backupFileResponse(full, requested, {
        "x-penny-backup-format": backup.V3_BACKUP_FORMAT,
        "x-penny-backup-version": String(backup.V3_BACKUP_VERSION),
      });
    }
    return NextResponse.json({
      format: backup.V3_BACKUP_FORMAT,
      version: backup.V3_BACKUP_VERSION,
      backups: backup.listV3Backups(dir),
    });
  },
});

export const POST = defineRoute({
  route: "v3/backup",
  method: "POST",
  roles: ["admin"],
  idempotent: false,
  requireIdempotencyKey: false,
  handler: async ({ request, client }) => {
    const blocked = cloudGuard("pg_dump_backup");
    if (blocked) return blocked;
    const backup = await import("@/server/v3/backup");
    const body = ((await request.json().catch(() => null)) ?? {}) as {
      passphrase?: unknown;
      secret?: unknown;
    };
    let passphrase: string;
    try {
      passphrase = backup.validatePassphrase(body.passphrase);
    } catch (error) {
      if (error instanceof V3BackupError) {
        return NextResponse.json(
          { error: error.code, message: error.message, code: error.code },
          { status: error.status },
        );
      }
      throw error;
    }
    const refused = await lockReauth(body.secret);
    if (refused) return refused;
    const connectionString = ownerConnectionString();
    try {
      const result = await backup.createV3Backup({
        connectionString,
        passphrase,
        backupDir: v3BackupDir(),
        client,
        reason: "manual",
      });
      return backupFileResponse(result.filePath, result.manifest.fileName, {
        "x-penny-backup-format": backup.V3_BACKUP_FORMAT,
        "x-penny-backup-version": String(backup.V3_BACKUP_VERSION),
        "x-penny-backup-sha256": result.manifest.sha256,
        "x-penny-backup-created-at": result.manifest.createdAt,
      });
    } catch (error) {
      if (error instanceof V3BackupError) {
        return NextResponse.json(
          { error: error.code, message: error.message, code: error.code },
          { status: error.status },
        );
      }
      throw error;
    }
  },
});
