import { ApiError, handle } from "@/server/lib/api-error";
import { isISODate } from "@penny/core/dates";
import { safePositiveInt } from "@/server/lib/api-input";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { findBatchBySha, getBatchByClientToken } from "@/server/db/queries/imports";
import { saveImport } from "@/server/lib/import/save";
import { deleteParse } from "@/server/lib/import/parse-store";
import { finishPending } from "@/server/lib/import/pending";
import {
  assertBodySize,
  coerceNormalizedRows,
  requireImportEditor,
  readBody,
} from "@/server/lib/import/request";
import type { ImportOrigin } from "@/lib/import/types";
import { withIdempotency } from "@/server/lib/http/idempotency";
import { writeAudit } from "@/server/audit/audit";

interface SaveBody {
  accountId?: number;
  rows?: unknown;
  origin?: ImportOrigin;
  fileName?: string | null;
  fileSha256?: string | null;
  fileSize?: number | null;
  sourceFormat?: string | null;
  groupId?: string | null;
  chunkIndex?: number | null;
  clientToken?: string | null;
  mapping?: unknown;
  header?: unknown;
  profileFingerprint?: string | null;
  force?: boolean;
  includePossible?: boolean;
  balance?: { value: number; asOf: string } | null;
  parseId?: string | null;
  pendingId?: number | null;
}

const ORIGINS = new Set<ImportOrigin>(["upload", "paste", "folder", "text", "document", "sheet"]);

/** POST /api/import/save — validates and re-classifies, then writes one batch. */
export const POST = handle("import/save", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  requireImportEditor(request, workspaceId);
  return withIdempotency(request, workspaceId, async () => {
    assertBodySize(request);
    const body = await readBody<SaveBody>(request);
    const accountId = safePositiveInt(body.accountId);
    if (accountId == null) throw new ApiError("account is required", 400, "accountMissing");
    const origin: ImportOrigin = body.origin && ORIGINS.has(body.origin) ? body.origin : "upload";
    const tokenBatch =
      body.clientToken != null ? getBatchByClientToken(workspaceId, body.clientToken) : null;
    if (body.fileSha256 && body.force !== true && !tokenBatch) {
      const existing = findBatchBySha(workspaceId, body.fileSha256, accountId);
      // An unfinished post-commit pass is resumed by saveImport, not reported as imported.
      if (existing && existing.postCommitStatus === "completed")
        return NextResponse.json(
          {
            error: "This file was already imported",
            code: "alreadyImported",
            batchId: existing.id,
          },
          { status: 409 },
        );
    }
    const pendingId = body.pendingId == null ? null : safePositiveInt(body.pendingId);
    if (body.pendingId != null && pendingId == null)
      throw new ApiError("pendingId must be a positive integer", 400, "bad_json");
    let balance: { value: number; asOf: string } | null = null;
    if (body.balance != null) {
      const raw = body.balance as { value?: unknown; asOf?: unknown };
      if (
        typeof raw !== "object" ||
        typeof raw.value !== "number" ||
        !Number.isFinite(raw.value) ||
        !isISODate(raw.asOf)
      )
        throw new ApiError(
          "balance must include a finite value and YYYY-MM-DD asOf",
          400,
          "bad_json",
        );
      balance = { value: raw.value, asOf: raw.asOf };
    }
    let chunkIndex: number | null = null;
    if (body.chunkIndex != null) {
      if (
        typeof body.chunkIndex !== "number" ||
        !Number.isSafeInteger(body.chunkIndex) ||
        body.chunkIndex < 0
      )
        throw new ApiError("chunkIndex must be a non-negative integer", 400, "bad_json");
      chunkIndex = body.chunkIndex;
    }
    let fileSize: number | null = null;
    if (body.fileSize != null) {
      if (
        typeof body.fileSize !== "number" ||
        !Number.isSafeInteger(body.fileSize) ||
        body.fileSize < 0
      )
        throw new ApiError("fileSize must be a non-negative integer", 400, "bad_json");
      fileSize = body.fileSize;
    }
    const rows = coerceNormalizedRows(body.rows, { accountId });
    const result = saveImport({
      workspaceId,
      accountId,
      origin,
      rows,
      fileName: body.fileName ?? null,
      fileSha256: body.fileSha256 ?? null,
      fileSize,
      sourceFormat: body.sourceFormat ?? null,
      groupId: body.groupId ?? null,
      chunkIndex,
      clientToken: body.clientToken ?? null,
      mappingJson: body.mapping == null ? null : JSON.stringify(body.mapping),
      headerJson: body.header == null ? null : JSON.stringify(body.header),
      profileFingerprint: body.profileFingerprint ?? null,
      balance,
      force: body.force === true,
      includePossible: body.includePossible === true,
    });
    if (pendingId != null) finishPending(workspaceId, pendingId);
    if (body.parseId) deleteParse(body.parseId);
    writeAudit({
      workspaceId,
      actor: "local",
      action: "import.commit",
      entityType: "import_batches",
      entityId: result.batchId,
      after: {
        added: result.added,
        duplicates: result.duplicates,
        skipped: result.skipped,
        origin,
        fileName: body.fileName ?? null,
      },
    });
    return NextResponse.json(result);
  });
});
