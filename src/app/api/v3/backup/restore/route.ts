import fs from "node:fs";
import os from "node:os";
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
  validatePassphrase,
} from "@/server/v3/backup";
import { defineRoute } from "@/server/v3/http/define-route";

export const dynamic = "force-dynamic";

const MAX_UPLOAD_BYTES = 512 * 1024 * 1024;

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
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      throw new ApiError("Send the backup file as multipart form data", 400, "bad_request");
    }
    const fileValue = form.get("file");
    const file = fileValue instanceof File ? fileValue : null;
    if (!file || file.size === 0) {
      return NextResponse.json(
        { error: "backup_file_required", code: "backup_file_required" },
        { status: 400 },
      );
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "backup_too_large", code: "backup_too_large" },
        { status: 413 },
      );
    }
    const passphraseValue = form.get("passphrase");
    let passphrase: string;
    try {
      passphrase = validatePassphrase(typeof passphraseValue === "string" ? passphraseValue : "");
    } catch (error) {
      if (error instanceof V3BackupError) {
        return NextResponse.json(
          { error: error.code, message: error.message, code: error.code },
          { status: error.status },
        );
      }
      throw error;
    }
    const confirm = String(form.get("confirm") ?? "").trim();
    if (confirm !== "restore" && confirm !== "שחזור" && confirm !== "восстановить") {
      return NextResponse.json(
        { error: "confirm_required", code: "confirm_required" },
        { status: 400 },
      );
    }
    const refused = await lockReauth(form.get("secret"));
    if (refused) return refused;
    const connectionString = ownerConnectionString();
    fs.mkdirSync(path.join(dataDir(), "backups", "v3"), { recursive: true, mode: 0o700 });
    const work = fs.mkdtempSync(path.join(os.tmpdir(), "penny-v3-upload-"));
    const uploadPath = path.join(work, "upload.pennyv3");
    try {
      const bytes = Buffer.from(await file.arrayBuffer());
      fs.writeFileSync(uploadPath, bytes, { mode: 0o600 });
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
    } finally {
      fs.rmSync(work, { recursive: true, force: true });
    }
  },
});
