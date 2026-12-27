import { ApiError, handle } from "@/server/lib/api-error";
import { NextResponse } from "next/server";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import { importV2Enabled, setImportV2 } from "@/server/lib/import/flag";
import { requireImportEditor, readBody } from "@/server/lib/import/request";

/** GET /api/import/flag — whether the workspace sees the v2 workbench. */
export const GET = handle("import/flag", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  return NextResponse.json({ enabled: await importV2Enabled(workspaceId) });
});

/** PUT /api/import/flag { enabled } — opt in/out of the v2 workbench. */
export const PUT = handle("import/flag", async (request: Request) => {
  const workspaceId = getWorkspaceIdFromRequest(request);
  requireImportEditor(request, workspaceId);
  const body = await readBody<{ enabled?: unknown }>(request);
  if (typeof body.enabled !== "boolean")
    throw new ApiError("enabled must be a boolean", 400, "bad_json");
  await setImportV2(workspaceId, body.enabled);
  return NextResponse.json({ enabled: await importV2Enabled(workspaceId) });
});
