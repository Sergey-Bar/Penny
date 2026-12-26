import { handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { listImportHouseholdMembers } from "@penny/db";
import { requireV3Database } from "@/server/v3/db";
import { previewImport } from "@/server/lib/import/preview";
import {
  assertBodySize,
  coerceNormalizedRows,
  requireImportEditor,
  readBody,
} from "@/server/lib/import/request";
import { safePositiveInt } from "@/server/lib/api-input";
import { ApiError } from "@/server/lib/api-error";

/** POST /api/import/preview — one status and category suggestion per row, no writes. */
export const POST = handle("import/preview", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  requireImportEditor(request, workspaceId);
  assertBodySize(request);
  const body = await readBody<{ accountId?: unknown; rows?: unknown }>(request);
  const accountId = safePositiveInt(body.accountId);
  if (accountId == null) throw new ApiError("account is required", 400, "accountMissing");
  const rows = coerceNormalizedRows(body.rows, { accountId });
  const members = (await listImportHouseholdMembers(requireV3Database(), String(workspaceId))).map(
    (m) => m.id,
  );
  return NextResponse.json(await previewImport(workspaceId, accountId, rows, { members }));
});
