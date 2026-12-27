import "server-only";

import { NextResponse } from "next/server";
import { ApiError, handle } from "@/server/lib/api-error";
import { requireOpsAdmin } from "@/server/lib/ops-auth";
import { writeAudit } from "@/server/audit/audit";
import { getWorkspaceIdFromRequest } from "@/server/lib/workspace-context";
import {
  clearEmailIngestConfig,
  getEmailIngestStatus,
  saveEmailIngestConfig,
  type EmailIngestInput,
} from "@/server/email/config";

export const GET = handle("integrations/email", async (request: Request) => {
  requireOpsAdmin(request);
  return NextResponse.json(getEmailIngestStatus());
});

export const POST = handle("integrations/email", async (request: Request) => {
  requireOpsAdmin(request);
  const workspaceId = getWorkspaceIdFromRequest(request);
  const body = (await request.json().catch(() => null)) as EmailIngestInput | null;
  if (!body) throw new ApiError("Invalid JSON body.", 400, "invalid_body");
  let status;
  try {
    status = saveEmailIngestConfig(body);
  } catch (error) {
    throw new ApiError(
      error instanceof Error ? error.message : "Invalid email configuration.",
      400,
      "invalid_email_config",
    );
  }
  await writeAudit({
    workspaceId,
    actor: "admin",
    action: "email.config.update",
    entityType: "email_ingest",
    entityId: status.user ?? "email",
    after: {
      host: status.host,
      port: status.port,
      secure: status.secure,
      folder: status.folder,
      allowedSenders: status.allowedSenders,
      enabled: status.enabled,
    },
  });
  return NextResponse.json(status);
});

export const DELETE = handle("integrations/email", async (request: Request) => {
  requireOpsAdmin(request);
  const workspaceId = getWorkspaceIdFromRequest(request);
  clearEmailIngestConfig();
  await writeAudit({
    workspaceId,
    actor: "admin",
    action: "email.config.clear",
    entityType: "email_ingest",
    entityId: "email",
  });
  return NextResponse.json(getEmailIngestStatus());
});
