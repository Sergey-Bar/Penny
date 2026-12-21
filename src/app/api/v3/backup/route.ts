import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { dataDir } from "@/server/lib/data-dir";
import { ApiError } from "@/server/lib/api-error";
import { lockReauth } from "@/server/lib/lock-reauth";
import {
  V3_BACKUP_FORMAT,
  V3_BACKUP_VERSION,
  V3BackupError,
  createV3Backup,
  listV3Backups,
  resolveV3BackupPath,
  validatePassphrase,
} from "@/server/v3/backup";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

function v3BackupDir(): string {
  return path.join(dataDir(), "backups", "v3");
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
    const dir = v3BackupDir();
    const requested = new URL(request.url).searchParams.get("file");
    if (requested) {
      const full = resolveV3BackupPath(dir, requested);
      if (!full) throw new ApiError("Backup not found", 404, "not_found");
      const bytes = fs.readFileSync(full);
      return new NextResponse(new Uint8Array(bytes), {
        headers: {
          "content-type": "application/octet-stream",
          "content-disposition": `attachment; filename="${requested}"`,
          "content-length": String(bytes.length),
          "cache-control": "no-store",
          "x-penny-backup-format": V3_BACKUP_FORMAT,
          "x-penny-backup-version": String(V3_BACKUP_VERSION),
        },
      });
    }
    return NextResponse.json({
      format: V3_BACKUP_FORMAT,
      version: V3_BACKUP_VERSION,
      backups: listV3Backups(dir),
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
    const body = ((await request.json().catch(() => null)) ?? {}) as {
      passphrase?: unknown;
      secret?: unknown;
    };
    let passphrase: string;
    try {
      passphrase = validatePassphrase(body.passphrase);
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
      const result = await createV3Backup({
        connectionString,
        passphrase,
        backupDir: v3BackupDir(),
        client,
        reason: "manual",
      });
      const bytes = fs.readFileSync(result.filePath);
      return new NextResponse(new Uint8Array(bytes), {
        headers: {
          "content-type": "application/octet-stream",
          "content-disposition": `attachment; filename="${result.manifest.fileName}"`,
          "content-length": String(bytes.length),
          "cache-control": "no-store",
          "x-penny-backup-format": V3_BACKUP_FORMAT,
          "x-penny-backup-version": String(V3_BACKUP_VERSION),
          "x-penny-backup-sha256": result.manifest.sha256,
          "x-penny-backup-created-at": result.manifest.createdAt,
        },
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
