import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { dataDir } from "@/server/lib/data-dir";
import { ApiError } from "@/server/lib/api-error";
import { lockReauth } from "@/server/lib/lock-reauth";
import { dumpPostgres } from "@/server/v3/pg-dump";
import {
  V3_BACKUP_FORMAT,
  V3_BACKUP_VERSION,
  V3BackupError,
  restoreV3Backup,
  secureV3TempDir,
  validatePassphrase,
} from "@/server/v3/backup";
import { storeMultipartUpload } from "@/server/v3/multipart-upload";
import { defineRoute } from "@/server/v3/http/define-route";
import { cloudGuard } from "@/server/runtime/cloud-guard";

export const dynamic = "force-dynamic";

function ownerConnectionString(): string {
  const url = process.env.PENNY_DATABASE_URL;
  if (!url) {
    throw new ApiError(
      "PostgreSQL owner connection is not configured, so a restore cannot run",
      503,
      "backup_unavailable",
    );
  }
  return url;
}

export const POST = defineRoute({
  route: "v3/backup/restore",
  method: "POST",
  roles: ["admin"],
  idempotent: false,
  requireIdempotencyKey: false,
  // Restoring runs DDL outside the workspace transaction that RLS context would hold open.
  transaction: false,
  handler: async ({ request, client }) => {
    const blocked = cloudGuard("pg_dump_backup");
    if (blocked) return blocked;
    const work = secureV3TempDir("upload");
    try {
      let fields: Record<string, string>;
      let uploadPath: string;
      try {
        const upload = await storeMultipartUpload(request, {
          directory: work,
          fileName: "upload.pennyv3",
          fileField: "file",
        });
        fields = upload.fields;
        uploadPath = upload.filePath;
      } catch (error) {
        if (error instanceof V3BackupError) {
          return NextResponse.json(
            { error: error.code, message: error.message, code: error.code },
            { status: error.status },
          );
        }
        throw error;
      }
      let passphrase: string;
      try {
        passphrase = validatePassphrase(fields.passphrase ?? "");
      } catch (error) {
        if (error instanceof V3BackupError) {
          return NextResponse.json(
            { error: error.code, message: error.message, code: error.code },
            { status: error.status },
          );
        }
        throw error;
      }
      const confirm = String(fields.confirm ?? "").trim();
      if (confirm !== "restore" && confirm !== "שחזור" && confirm !== "восстановить") {
        return NextResponse.json(
          { error: "confirm_required", code: "confirm_required" },
          { status: 400 },
        );
      }
      const refused = await lockReauth(fields.secret);
      if (refused) return refused;
      const connectionString = ownerConnectionString();
      fs.mkdirSync(path.join(dataDir(), "backups", "v3"), { recursive: true, mode: 0o700 });
      try {
        const result = await restoreV3Backup({
          filePath: uploadPath,
          passphrase,
          connectionString,
          beforeRestore: () => {
            // Always keep a dump of the current database before replacing it.
            dumpPostgres("before-restore");
          },
        });
        const tables = await client
          .get<{ n: string }>(
            `SELECT count(*)::text AS n FROM information_schema.tables
            WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`,
          )
          .catch(() => undefined);
        return NextResponse.json({
          ok: true,
          format: V3_BACKUP_FORMAT,
          version: V3_BACKUP_VERSION,
          restoredAt: result.restoredAt,
          archiveEntries: result.archiveEntries,
          tables: Number(tables?.n ?? 0),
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
    } finally {
      fs.rmSync(work, { recursive: true, force: true });
    }
  },
});
